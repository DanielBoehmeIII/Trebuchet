import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { AIProviderGenerationError, generateApplicationKit, type GeneratedKit } from '@/lib/tailoring'
import { pickBestResume } from '@/lib/scoring'
import type { GenerationData } from '@/lib/ai/types'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const resumeId: string | undefined = body.resumeId

  const job = await prisma.jobPosting.findUnique({ where: { id } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const allResumes = await prisma.resumeVariant.findMany()
  const evidence = await prisma.evidenceItem.findMany()

  // Pick resume
  const resumeList = allResumes.map(r => ({
    id: r.id,
    targetCluster: r.targetCluster,
    skills: safeJson<string[]>(r.skills, []),
  }))

  const jobKeywords = safeJson<string[]>(job.keywords, [])
  const jobRequirements = safeJson<string[]>(job.requirements, [])

  const pickedId = resumeId ?? pickBestResume(
    { title: job.title, employmentType: job.employmentType, requirements: jobRequirements, keywords: jobKeywords, compensation: job.compensation, location: job.location },
    resumeList
  )

  const resume = allResumes.find(r => r.id === pickedId) ?? allResumes[0]

  const generationData: GenerationData = {
    job: {
      title: job.title,
      company: job.company,
      location: job.location,
      employmentType: job.employmentType,
      requirements: jobRequirements,
      keywords: jobKeywords,
      compensation: job.compensation,
      description: job.description,
    },
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      location: profile?.location ?? '',
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
      summary: profile?.summary ?? '',
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
      portfolio: profile?.portfolio ?? '',
    },
    resume: {
      name: resume?.name ?? 'General Resume',
      rawText: resume?.rawText ?? '',
      skills: safeJson<string[]>(resume?.skills ?? '[]', []),
      targetCluster: resume?.targetCluster ?? 'general',
    },
    evidence: evidence.map(e => ({
      type: e.type,
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
    })),
  }

  let kit: GeneratedKit
  try {
    kit = await generateApplicationKit(generationData)
  } catch (error) {
    if (error instanceof AIProviderGenerationError) {
      return NextResponse.json({ error: error.message, provider: error.provider }, { status: 502 })
    }
    throw error
  }

  // Delete old generated docs for this job
  await prisma.generatedDocument.deleteMany({ where: { jobId: id } })

  // Save new docs
  const [clDoc, msgDoc, notesDoc] = await Promise.all([
    prisma.generatedDocument.create({
      data: {
        jobId: id,
        resumeVariantId: resume?.id ?? null,
        type: 'cover_letter',
        content: kit.coverLetter.content,
        unsupportedClaims: JSON.stringify(kit.coverLetter.unsupportedClaims),
        confidence: kit.coverLetter.confidence,
      },
    }),
    prisma.generatedDocument.create({
      data: {
        jobId: id,
        resumeVariantId: resume?.id ?? null,
        type: 'message',
        content: kit.message.content,
        unsupportedClaims: JSON.stringify(kit.message.unsupportedClaims),
        confidence: kit.message.confidence,
      },
    }),
    prisma.generatedDocument.create({
      data: {
        jobId: id,
        resumeVariantId: resume?.id ?? null,
        type: 'resume_notes',
        content: kit.resumeNotes.content,
        unsupportedClaims: JSON.stringify(kit.resumeNotes.unsupportedClaims),
        confidence: kit.resumeNotes.confidence,
      },
    }),
  ])

  // Save contact suggestions
  await prisma.contactSuggestion.deleteMany({ where: { jobId: id } })
  await Promise.all(kit.contacts.map(c =>
    prisma.contactSuggestion.create({
      data: {
        jobId: id,
        role: c.role,
        company: job.company,
        channel: c.channel,
        confidence: c.confidence,
        rationale: c.rationale,
      },
    })
  ))

  // Update application with selected resume
  const app = await prisma.application.findUnique({ where: { jobId: id } })
  if (app) {
    await prisma.application.update({
      where: { id: app.id },
      data: {
        selectedResumeId: resume?.id ?? null,
        coverLetterId: clDoc.id,
        messageId: msgDoc.id,
        status: app.status === 'saved' ? 'drafting' : app.status,
      },
    })
    await prisma.applicationEvent.create({
      data: {
        applicationId: app.id,
        type: 'kit_generated',
        payload: JSON.stringify({ provider: kit.provider, resumeId: resume?.id }),
      },
    })
  }

  return NextResponse.json({
    coverLetter: { id: clDoc.id, content: clDoc.content, unsupportedClaims: kit.coverLetter.unsupportedClaims, confidence: clDoc.confidence },
    message: { id: msgDoc.id, content: msgDoc.content, unsupportedClaims: kit.message.unsupportedClaims, confidence: msgDoc.confidence },
    resumeNotes: { id: notesDoc.id, content: notesDoc.content, confidence: notesDoc.confidence },
    contacts: kit.contacts,
    provider: kit.provider,
    resumeUsed: resume ? { id: resume.id, name: resume.name } : null,
  })
}
