import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { tailorResume, tailorCoverLetter } from '@/lib/document-tailor'
import { generateResumePDF, generateCoverLetterPDF } from '@/lib/pdf-generator'
import { buildMessage } from '@/lib/ai/mock'
import type { GenerationData } from '@/lib/ai/types'
import { explainEvidenceMatch } from '@/lib/evidence-graph'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const packet = await prisma.applicationPacket.findUnique({
    where: { jobId: id },
    include: {
      resumeDocument: true,
      coverDocument: true,
      tailoredResumeVersion: true,
      tailoredCoverVersion: true,
    },
  })
  if (!packet) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...packet,
    gapAnalysisJson: safeJson(packet.gapAnalysisJson, []),
    sourceEvidenceJson: safeJson(packet.sourceEvidenceJson, []),
    tailoringDiffJson: safeJson(packet.tailoringDiffJson, []),
    topBulletsJson: safeJson(packet.topBulletsJson, []),
    applicationChecklistJson: safeJson(packet.applicationChecklistJson, []),
    missingInfoJson: safeJson(packet.missingInfoJson, []),
    tailoredResumeVersion: packet.tailoredResumeVersion ? {
      ...packet.tailoredResumeVersion,
      contentJson: safeJson(packet.tailoredResumeVersion.contentJson, {}),
      diffJson: safeJson(packet.tailoredResumeVersion.diffJson, []),
    } : null,
    tailoredCoverVersion: packet.tailoredCoverVersion ? {
      ...packet.tailoredCoverVersion,
      contentJson: safeJson(packet.tailoredCoverVersion.contentJson, {}),
      diffJson: safeJson(packet.tailoredCoverVersion.diffJson, []),
    } : null,
  })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))

  const job = await prisma.jobPosting.findUnique({ where: { id }, include: { fitScore: true } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const evidence = await prisma.evidenceItem.findMany()

  // Pick resume document (prefer default or specified)
  const resumeDocId = body.resumeDocumentId as string | undefined
  const resumeDoc = resumeDocId
    ? await prisma.document.findUnique({ where: { id: resumeDocId } })
    : await prisma.document.findFirst({ where: { type: 'resume', isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: 'resume' } })
  const resumeEvidence = await prisma.resumeEvidence.findMany({
    where: resumeDoc ? { documentId: resumeDoc.id } : undefined,
  })

  // Pick cover letter document (prefer default or specified)
  const coverDocId = body.coverLetterDocumentId as string | undefined
  const coverDoc = coverDocId
    ? await prisma.document.findUnique({ where: { id: coverDocId } })
    : await prisma.document.findFirst({ where: { type: 'cover_letter', isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: 'cover_letter' } })

  const jobKeywords = safeJson<string[]>(job.keywords, [])
  const jobRequirements = safeJson<string[]>(job.requirements, [])

  const profileData = {
    name: profile?.name ?? '',
    email: profile?.email ?? '',
    linkedin: profile?.linkedin ?? '',
    github: profile?.github ?? '',
    portfolio: profile?.portfolio ?? '',
    summary: profile?.summary ?? '',
  }

  const evidenceData = evidence.map(e => ({
    type: e.type,
    title: e.title,
    description: e.description,
    skills: safeJson<string[]>(e.skills, []),
    proofUrl: e.proofUrl,
  }))

  const jobData = {
    title: job.title,
    company: job.company,
    location: job.location,
    keywords: jobKeywords,
    requirements: jobRequirements,
    description: job.description,
    compensation: job.compensation,
  }

  // Tailor resume
  let tailoredResumeText = ''
  let tailoredResumeContentJson = {}
  let resumeDiff: unknown[] = []
  let gapAnalysis: unknown[] = []

  if (resumeDoc) {
    const parsedJson = safeJson<Parameters<typeof tailorResume>[0]['document']['parsedJson']>(resumeDoc.parsedJson, {
      education: [], skills: [], experience: [], projects: [], awards: [],
    })
    const result = tailorResume({
      document: { rawText: resumeDoc.rawText, parsedJson, type: 'resume' },
      job: jobData,
      evidence: evidenceData,
      profile: profileData,
    })
    tailoredResumeText = result.renderedText
    tailoredResumeContentJson = result.contentJson
    resumeDiff = result.diffJson
    gapAnalysis = result.gapAnalysis
  }

  // Tailor cover letter
  let tailoredCoverText = ''
  let tailoredCoverContentJson = {}
  let coverDiff: unknown[] = []

  if (coverDoc) {
    const parsedJson = safeJson<Parameters<typeof tailorCoverLetter>[0]['document']['parsedJson']>(coverDoc.parsedJson, {
      education: [], skills: [], experience: [], projects: [], awards: [],
    })
    const result = tailorCoverLetter({
      document: { rawText: coverDoc.rawText, parsedJson, type: 'cover_letter' },
      job: jobData,
      evidence: evidenceData,
      profile: profileData,
    })
    tailoredCoverText = result.renderedText
    tailoredCoverContentJson = result.contentJson
    coverDiff = result.diffJson
  } else {
    // Generate from scratch using mock AI
    const resumeSkills = resumeDoc
      ? safeJson<{ skills?: string[] }>(resumeDoc.parsedJson, {}).skills ?? []
      : []
    const genData: GenerationData = {
      job: jobData,
      profile: {
        name: profileData.name,
        email: profileData.email,
        location: profile?.location ?? '',
        targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
        preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
        linkedin: profileData.linkedin,
        github: profileData.github,
      },
      resume: {
        name: 'Default Resume',
        rawText: resumeDoc?.rawText ?? '',
        skills: resumeSkills,
        targetCluster: 'general',
      },
      evidence: evidenceData,
    }
    const { buildCoverLetter } = await import('@/lib/ai/mock')
    tailoredCoverText = buildCoverLetter(genData)
    coverDiff = [{ action: 'added', section: 'all', what: 'Generated from evidence (no cover letter uploaded)', reason: 'No base cover letter found' }]
  }

  // Generate email note and outreach message
  const resumeSkills = resumeDoc
    ? safeJson<{ skills?: string[] }>(resumeDoc.parsedJson, {}).skills ?? []
    : []

  const genDataForExtras: GenerationData = {
    job: jobData,
    profile: {
      name: profileData.name,
      email: profileData.email,
      location: profile?.location ?? '',
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
    },
    resume: { name: 'Resume', rawText: resumeDoc?.rawText ?? '', skills: resumeSkills, targetCluster: 'general' },
    evidence: evidenceData,
  }

  const emailNote = buildEmailNote(genDataForExtras)
  const outreachMessage = buildMessage(genDataForExtras)
  const evidenceMatch = explainEvidenceMatch({
    job: {
      title: job.title,
      company: job.company,
      keywords: jobKeywords,
      requirements: jobRequirements,
      description: job.description,
    },
    resumeSkills,
    evidence: resumeEvidence.map(e => ({
      claimText: e.claimText,
      category: e.category,
      normalizedSkill: e.normalizedSkill,
      sourceLabel: e.sourceLabel,
      sourceSpan: e.sourceSpan,
    })),
  })
  const applicationChecklist = [
    'Review tailored resume for accuracy',
    'Review cover letter and replace any placeholders',
    'Confirm application URL and deadline',
    'Attach the correct resume PDF',
    'Submit manually only after final review',
  ]
  const missingInfo = [
    !job.url ? 'Application URL' : '',
    !job.compensation ? 'Compensation range' : '',
    evidenceMatch.missingSkills.length ? `Skill gaps to address: ${evidenceMatch.missingSkills.slice(0, 3).join(', ')}` : '',
  ].filter(Boolean)
  const confidenceScore = Math.max(35, Math.min(95, Math.round((job.fitScore?.totalScore ?? 70) - missingInfo.length * 5)))

  // Save tailored versions
  const tailoredResumeVersion = tailoredResumeText && resumeDoc
    ? await prisma.documentVersion.create({
        data: {
          documentId: resumeDoc.id,
          versionType: 'tailored',
          jobId: id,
          renderedText: tailoredResumeText,
          contentJson: JSON.stringify(tailoredResumeContentJson),
          diffJson: JSON.stringify(resumeDiff),
        },
      })
    : null

  const tailoredCoverBaseDocumentId = coverDoc?.id ?? resumeDoc?.id
  const tailoredCoverVersion = tailoredCoverText && tailoredCoverBaseDocumentId
    ? await prisma.documentVersion.create({
        data: {
          documentId: tailoredCoverBaseDocumentId,
          versionType: 'tailored',
          jobId: id,
          renderedText: tailoredCoverText,
          contentJson: JSON.stringify(tailoredCoverContentJson),
          diffJson: JSON.stringify(coverDiff),
        },
      })
    : null

  // Upsert packet
  const packet = await prisma.applicationPacket.upsert({
    where: { jobId: id },
    create: {
      jobId: id,
      resumeDocumentId: resumeDoc?.id ?? null,
      coverLetterDocumentId: coverDoc?.id ?? null,
      tailoredResumeVersionId: tailoredResumeVersion?.id ?? null,
      tailoredCoverVersionId: tailoredCoverVersion?.id ?? null,
      emailNote,
      outreachMessage,
      tailoredResumeAngle: evidenceMatch.suggestedResumeAngle,
      topBulletsJson: JSON.stringify(evidenceMatch.topBullets),
      applicationChecklistJson: JSON.stringify(applicationChecklist),
      missingInfoJson: JSON.stringify(missingInfo),
      confidenceScore,
      gapAnalysisJson: JSON.stringify(gapAnalysis),
      sourceEvidenceJson: JSON.stringify(evidenceData.map(e => e.title)),
      tailoringDiffJson: JSON.stringify([...resumeDiff, ...coverDiff]),
      status: 'draft',
    },
    update: {
      resumeDocumentId: resumeDoc?.id ?? null,
      coverLetterDocumentId: coverDoc?.id ?? null,
      tailoredResumeVersionId: tailoredResumeVersion?.id ?? null,
      tailoredCoverVersionId: tailoredCoverVersion?.id ?? null,
      emailNote,
      outreachMessage,
      tailoredResumeAngle: evidenceMatch.suggestedResumeAngle,
      topBulletsJson: JSON.stringify(evidenceMatch.topBullets),
      applicationChecklistJson: JSON.stringify(applicationChecklist),
      missingInfoJson: JSON.stringify(missingInfo),
      confidenceScore,
      gapAnalysisJson: JSON.stringify(gapAnalysis),
      sourceEvidenceJson: JSON.stringify(evidenceData.map(e => e.title)),
      tailoringDiffJson: JSON.stringify([...resumeDiff, ...coverDiff]),
      status: 'draft',
    },
  })

  // Update application status
  const app = await prisma.application.findUnique({ where: { jobId: id } })
  if (app && app.status === 'saved') {
    await prisma.application.update({ where: { id: app.id }, data: { status: 'drafting' } })
  }

  return NextResponse.json({
    packetId: packet.id,
    tailoredResumeVersionId: tailoredResumeVersion?.id,
    tailoredCoverVersionId: tailoredCoverVersion?.id,
    tailoredResume: { text: tailoredResumeText, diff: resumeDiff },
    tailoredCover: { text: tailoredCoverText, diff: coverDiff },
    emailNote,
    outreachMessage,
    tailoredResumeAngle: evidenceMatch.suggestedResumeAngle,
    topBullets: evidenceMatch.topBullets,
    applicationChecklist,
    missingInfo,
    confidenceScore,
    reviewWarning: 'Review every generated draft before sending. Trebuchet never auto-submits applications.',
    gapAnalysis,
    sourceEvidence: evidenceData.map(e => e.title),
    resumeUsed: resumeDoc ? { id: resumeDoc.id, label: resumeDoc.label } : null,
    coverUsed: coverDoc ? { id: coverDoc.id, label: coverDoc.label } : null,
  })
}

function buildEmailNote(data: GenerationData): string {
  const { job, profile, resume, evidence } = data
  const name = profile.name || 'Applicant'
  const topSkill = resume.skills[0] || 'software development'
  const topProject = evidence[0]?.title || '[your top project]'
  return `Subject: Re: ${job.title} @ ${job.company}

Hi [Recruiter/Hiring Manager Name],

I saw the ${job.title} role at ${job.company} and wanted to reach out — I'm a ${profile.targetRoles?.[0] || 'developer'} with hands-on experience in ${topSkill}${evidence.length > 0 ? `, and I recently worked on ${topProject}` : ''}.

I've attached my resume. Would you be open to a quick call this week?

Best,
${name}
${profile.email || ''}`
}
