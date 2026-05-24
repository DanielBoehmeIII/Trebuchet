import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { buildMessage } from '@/lib/ai/mock'
import { getProvider } from '@/lib/ai'
import { AIProviderGenerationError } from '@/lib/tailoring'
import type { GenerationData } from '@/lib/ai/types'
import { generateAllEmailTypes, generateOutreachEmail } from '@/lib/email-voice'
import { rankProjectsForJob } from '@/lib/project-ranker'
import { extractEmailVoiceProfile } from '@/lib/template-analyzer'
import { validateGeneratedOutput, buildValidationFeedback } from '@/lib/output-validator'
import { DOCUMENT_TYPE_COVER_LETTER } from '@/lib/document-types'
import type { ContactType, EmailVoiceProfile } from '@/lib/generation-context'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contact = await prisma.outreachContact.findUnique({
    where: { id },
    include: { job: true },
  })
  if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const evidence = await prisma.evidenceItem.findMany({ take: 10 })
  const resumeDoc = await prisma.document.findFirst({ where: { type: 'resume', isDefault: true } })
    ?? await prisma.document.findFirst({ where: { type: 'resume' } })
  const coverDoc = await prisma.document.findFirst({
    where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] }, isDefault: true },
  }) ?? await prisma.document.findFirst({
    where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] } },
  })

  const resumeSkills = resumeDoc
    ? (safeJson<{ skills?: string[] }>(resumeDoc.parsedJson, {}).skills ?? [])
    : []

  const job = contact.job
  const jobKeywords = safeJson<string[]>(job?.keywords ?? '[]', [])
  const jobRequirements = safeJson<string[]>(job?.requirements ?? '[]', [])

  // Extract voice profile from uploaded cover letter example
  let voiceProfile: EmailVoiceProfile | undefined
  if (coverDoc?.rawText) {
    voiceProfile = extractEmailVoiceProfile(coverDoc.rawText)
  }

  // Rank top projects for this job
  const rankedProjects = job
    ? rankProjectsForJob(
        evidence.map(e => ({
          id: e.id,
          type: e.type,
          title: e.title,
          description: e.description,
          skills: safeJson<string[]>(e.skills, []),
          proofUrl: e.proofUrl,
          strengthScore: e.strengthScore,
        })),
        { title: job.title, company: contact.company || job.company || '', keywords: jobKeywords, requirements: jobRequirements, description: job.description },
        3
      )
    : []

  const topProjects = rankedProjects.map(p => ({
    title: p.title,
    skills: p.skills,
    matchReason: p.matchReason,
  }))

  const contactType = inferContactType(contact.role)

  // Generate grounded email
  const emailInput = {
    contactType,
    contactName: contact.name || undefined,
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
    },
    job: {
      title: job?.title ?? '',
      company: contact.company || job?.company || '',
      url: job?.url ?? null,
    },
    topProjects,
    topSkills: resumeSkills.slice(0, 5),
    voiceProfile,
  }

  const deterministic = generateOutreachEmail(emailInput)

  // Try provider upgrade
  const genData: GenerationData = {
    job: {
      title: job?.title ?? '',
      company: contact.company || job?.company || '',
      location: job?.location ?? '',
      keywords: jobKeywords,
      requirements: jobRequirements,
      description: job?.description ?? '',
      compensation: job?.compensation ?? null,
    },
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      location: profile?.location ?? '',
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
    },
    resume: {
      name: resumeDoc?.label ?? 'Resume',
      rawText: resumeDoc?.rawText ?? '',
      skills: resumeSkills,
      targetCluster: 'general',
    },
    evidence: evidence.map(e => ({
      type: e.type,
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
    })),
  }

  const draft = await generateOutreachWithProvider(genData, deterministic.body, voiceProfile).catch(error => {
    if (error instanceof AIProviderGenerationError) return error
    throw error
  })
  if (draft instanceof AIProviderGenerationError) {
    return NextResponse.json({ error: draft.message, provider: draft.provider }, { status: 502 })
  }

  // Generate all email variants (deterministic fallback)
  const allEmails = generateAllEmailTypes(emailInput)

  // Validate primary draft
  const validation = validateGeneratedOutput(draft, {
    applicantName: profile?.name ?? '',
    applicantEmail: profile?.email ?? '',
    company: contact.company || job?.company || '',
    role: job?.title ?? '',
    evidenceTitles: evidence.map(e => e.title),
  })

  const updated = await prisma.outreachContact.update({
    where: { id },
    data: { outreachDraft: draft },
  })

  return NextResponse.json({
    outreachDraft: draft,
    contact: updated,
    allEmailVariants: allEmails,
    subject: deterministic.subject,
    rankedProjects,
    validation: { valid: validation.valid, issues: validation.issues },
  })
}

function inferContactType(role: string | undefined | null): ContactType {
  const r = (role ?? '').toLowerCase()
  if (/hiring.?manager/i.test(r)) return 'hiring_manager'
  if (/engineering.?manager|em\b/i.test(r)) return 'engineering_manager'
  if (/recruit|talent/i.test(r)) return 'recruiter'
  if (/product.?manager|pm\b|product.?owner/i.test(r)) return 'pm'
  return 'swe_peer'
}

async function generateOutreachWithProvider(
  data: GenerationData,
  fallback: string,
  voiceProfile?: EmailVoiceProfile
): Promise<string> {
  const provider = getProvider()
  if (provider.name() === 'mock') return fallback

  const systemPrompt = `Write a concise outreach message (120–180 words) for the selected contact/company/role using ONLY the provided data.
Use only the resume text, user profile, job description, and evidence provided.
Mention the exact company name and role. Do not invent experience, employers, or contact info.
${voiceProfile ? `Match this writing style: greeting=${voiceProfile.greetingStyle}, formality=${voiceProfile.formality}/10, warmth=${voiceProfile.warmth}/10.` : ''}
Return only the message text.`

  const result = await provider.generateStructured({
    task: 'outreach_message',
    systemPrompt,
    userInput: JSON.stringify({ ...data, conservativeDraftToImprove: fallback }),
  })
  if (result.error) {
    throw new AIProviderGenerationError(provider.name(), result.error)
  }

  const content = result.content.trim() || fallback
  const validation = validateGeneratedOutput(content, {
    applicantName: data.profile.name,
    applicantEmail: data.profile.email,
    company: data.job.company,
    role: data.job.title,
    evidenceTitles: data.evidence.map(e => e.title),
  })
  if (!validation.valid && validation.canRetry) {
    const retry = await provider.generateStructured({
      task: 'outreach_retry',
      systemPrompt: buildValidationFeedback(validation),
      userInput: JSON.stringify(data),
    })
    if (!retry.error && retry.content.trim()) return retry.content.trim()
  }

  return content
}
