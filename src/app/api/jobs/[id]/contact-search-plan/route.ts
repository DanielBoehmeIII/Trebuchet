import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { generateContactSearchPlan, CONTACT_TYPE_LABELS, CONTACT_TYPE_CONFIDENCE_NOTES } from '@/lib/contact-planner'
import { generateAllEmailTypes } from '@/lib/email-voice'
import { safeJson } from '@/lib/utils'
import { rankProjectsForJob } from '@/lib/project-ranker'
import { extractEmailVoiceProfile } from '@/lib/template-analyzer'
import { DOCUMENT_TYPE_COVER_LETTER } from '@/lib/document-types'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const job = await prisma.jobPosting.findUnique({ where: { id } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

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

  const jobKeywords = safeJson<string[]>(job.keywords, [])
  const jobRequirements = safeJson<string[]>(job.requirements, [])

  // Generate contact search plan
  const plan = generateContactSearchPlan(job.company, job.title)

  // Extract voice profile if cover letter uploaded
  const voiceProfile = coverDoc?.rawText ? extractEmailVoiceProfile(coverDoc.rawText) : undefined

  // Rank projects for this job
  const rankedProjects = rankProjectsForJob(
    evidence.map(e => ({
      id: e.id,
      type: e.type,
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
      strengthScore: e.strengthScore,
    })),
    { title: job.title, company: job.company, keywords: jobKeywords, requirements: jobRequirements, description: job.description },
    3
  )

  // Pre-generate email drafts for each contact type
  const emailInput = {
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
    },
    job: { title: job.title, company: job.company, url: job.url },
    topProjects: rankedProjects.map(p => ({ title: p.title, skills: p.skills, matchReason: p.matchReason })),
    topSkills: resumeSkills.slice(0, 5),
    voiceProfile,
  }

  const emailVariants = generateAllEmailTypes(emailInput)

  // Annotate search queries with pre-written emails
  const annotatedQueries = plan.searchQueries.map(q => ({
    ...q,
    label: CONTACT_TYPE_LABELS[q.contactType],
    confidenceNote: CONTACT_TYPE_CONFIDENCE_NOTES[q.contactType],
    emailDraft: emailVariants.find(e => e.contactType === q.contactType),
  }))

  return NextResponse.json({
    company: job.company,
    role: job.title,
    searchQueries: annotatedQueries,
    emailVariants,
    rankedProjects,
    voiceProfileUsed: Boolean(voiceProfile),
    warning: 'Never claim a person works at a company unless you have verified it. These are search suggestions only.',
  })
}
