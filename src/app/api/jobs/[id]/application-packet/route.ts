import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { tailorResume, tailorCoverLetter } from '@/lib/document-tailor'
import { generateResumePDF, generateCoverLetterPDF } from '@/lib/pdf-generator'
import { buildCoverLetter, buildMessage } from '@/lib/ai/mock'
import { getProvider } from '@/lib/ai'
import type { GenerationData } from '@/lib/ai/types'
import { AIProviderGenerationError } from '@/lib/tailoring'
import { explainEvidenceMatch } from '@/lib/evidence-graph'
import { DOCUMENT_TYPE_COVER_LETTER, DOCUMENT_TYPE_RESUME, isCoverLetterDocumentType, isResumeDocumentType } from '@/lib/document-types'
import { validateGeneratedOutput, buildValidationFeedback } from '@/lib/output-validator'
import { logAICall, buildContextFieldList } from '@/lib/ai-logger'
import { rankProjectsForJob } from '@/lib/project-ranker'
import type { TemplateStyleProfile } from '@/lib/generation-context'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const packet = await prisma.applicationPacket.findUnique({
    where: { jobId: id },
    include: {
      job: true,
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
  const regenerationInstruction = typeof body.instruction === 'string' ? body.instruction.slice(0, 500).trim() : ''

  const job = await prisma.jobPosting.findUnique({ where: { id }, include: { fitScore: true } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const evidence = await prisma.evidenceItem.findMany()

  // Pick resume document (prefer default or specified)
  const resumeDocId = body.resumeDocumentId as string | undefined
  const resumeDoc = resumeDocId
    ? await prisma.document.findUnique({ where: { id: resumeDocId } })
    : await prisma.document.findFirst({ where: { type: DOCUMENT_TYPE_RESUME, isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: DOCUMENT_TYPE_RESUME } })
  if (resumeDocId && !resumeDoc) return NextResponse.json({ error: 'Selected resume document not found.' }, { status: 404 })
  if (resumeDoc && !isResumeDocumentType(resumeDoc.type)) return NextResponse.json({ error: 'Selected resume document is not a resume.' }, { status: 400 })
  const resumeEvidence = await prisma.resumeEvidence.findMany({
    where: resumeDoc ? { documentId: resumeDoc.id } : undefined,
  })

  // Pick cover letter document (prefer default or specified)
  const coverDocId = body.coverLetterDocumentId as string | undefined
  const coverDoc = coverDocId
    ? await prisma.document.findUnique({ where: { id: coverDocId } })
    : await prisma.document.findFirst({ where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] }, isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] } } })
  if (coverDocId && !coverDoc) return NextResponse.json({ error: 'Selected cover letter style source not found.' }, { status: 404 })
  if (coverDoc && !isCoverLetterDocumentType(coverDoc.type)) return NextResponse.json({ error: 'Selected style source is not a cover letter.' }, { status: 400 })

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
    id: e.id,
    type: e.type,
    title: e.title,
    description: e.description,
    skills: safeJson<string[]>(e.skills, []),
    proofUrl: e.proofUrl,
    strengthScore: e.strengthScore,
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

  // Rank evidence/projects for this job
  const rankedProjects = rankProjectsForJob(
    evidenceData,
    { title: jobData.title, company: jobData.company, keywords: jobKeywords, requirements: jobRequirements, description: job.description },
    3
  )

  // Tailor resume
  let tailoredResumeText = ''
  let tailoredResumeContentJson = {}
  let resumeDiff: unknown[] = []
  let gapAnalysis: unknown[] = []

  if (resumeDoc) {
    const parsedJson = safeJson<Parameters<typeof tailorResume>[0]['document']['parsedJson']>(resumeDoc.parsedJson, {
      education: [], skills: [], experience: [], projects: [], awards: [],
    })
    const resumeStyleProfile = safeJson<TemplateStyleProfile>(resumeDoc.templateAnalysisJson, {} as TemplateStyleProfile)
    const result = tailorResume({
      document: { rawText: resumeDoc.rawText, parsedJson, type: 'resume', templateStyleProfile: resumeStyleProfile.sectionOrder ? resumeStyleProfile : undefined },
      job: jobData,
      evidence: evidenceData,
      profile: profileData,
    })
    tailoredResumeText = result.renderedText
    tailoredResumeContentJson = result.contentJson
    resumeDiff = result.diffJson
    gapAnalysis = result.gapAnalysis
    const providerResumeDraft = await maybeGenerateResumeWithProvider({
      deterministicDraft: tailoredResumeText,
      job: jobData,
      resumeText: resumeDoc.rawText,
      resumeClaims: resumeEvidence.map(e => e.claimText),
      profile: profileData,
      evidence: evidenceData,
      instruction: regenerationInstruction,
    }).catch(error => {
      if (error instanceof AIProviderGenerationError) return error
      throw error
    })
    if (providerResumeDraft instanceof AIProviderGenerationError) {
      return NextResponse.json({ error: providerResumeDraft.message, provider: providerResumeDraft.provider }, { status: 502 })
    }
    if (providerResumeDraft) {
      tailoredResumeText = providerResumeDraft
      resumeDiff.push({
        action: 'replaced',
        section: 'resume draft',
        what: 'Generated a tailored resume draft with the configured model provider',
        reason: 'Provider output was grounded with selected job, resume text, resume claims, profile, and evidence',
      })
    }
  }

  // Tailor cover letter
  let tailoredCoverText = ''
  let tailoredCoverContentJson = {}
  let coverDiff: unknown[] = []

  if (coverDoc) {
    const parsedJson = safeJson<Parameters<typeof tailorCoverLetter>[0]['document']['parsedJson']>(coverDoc.parsedJson, {
      education: [], skills: [], experience: [], projects: [], awards: [],
    })
    const coverStyleProfile = safeJson<TemplateStyleProfile>(coverDoc.templateAnalysisJson, {} as TemplateStyleProfile)
    const resumeStyleProfile2 = resumeDoc
      ? safeJson<TemplateStyleProfile>(resumeDoc.templateAnalysisJson, {} as TemplateStyleProfile)
      : undefined
    const result = tailorCoverLetter({
      document: {
        rawText: coverDoc.rawText,
        parsedJson,
        type: 'cover_letter',
        templateStyleProfile: coverStyleProfile.tone ? coverStyleProfile : undefined,
      },
      resume: resumeDoc ? {
        rawText: resumeDoc.rawText,
        parsedJson: safeJson(resumeDoc.parsedJson, { education: [], skills: [], experience: [], projects: [], awards: [] }),
        claims: resumeEvidence.map(e => e.claimText),
        templateStyleProfile: resumeStyleProfile2?.sectionOrder ? resumeStyleProfile2 : undefined,
      } : undefined,
      job: jobData,
      evidence: evidenceData,
      profile: profileData,
    })
    tailoredCoverText = result.renderedText
    tailoredCoverContentJson = result.contentJson
    coverDiff = result.diffJson
    const providerDraft = await maybeGenerateCoverWithProvider({
      deterministicDraft: tailoredCoverText,
      job: jobData,
      resumeText: resumeDoc?.rawText ?? '',
      resumeClaims: resumeEvidence.map(e => e.claimText),
      coverLetterVoice: coverDoc.rawText,
      profile: profileData,
      evidence: evidenceData,
      instruction: regenerationInstruction,
    }).catch(error => {
      if (error instanceof AIProviderGenerationError) return error
      throw error
    })
    if (providerDraft instanceof AIProviderGenerationError) {
      return NextResponse.json({ error: providerDraft.message, provider: providerDraft.provider }, { status: 502 })
    }
    if (providerDraft) {
      tailoredCoverText = providerDraft
      coverDiff.push({
        action: 'replaced',
        section: 'provider draft',
        what: 'Generated a style-preserving draft with the configured model provider',
        reason: 'Provider output was requested and grounded with job, resume, claims, and cover-letter voice reference',
      })
    }
  } else {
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
    tailoredCoverText = buildCoverLetter(genData)
    const providerDraft = await maybeGenerateCoverWithProvider({
      deterministicDraft: tailoredCoverText,
      job: jobData,
      resumeText: resumeDoc?.rawText ?? '',
      resumeClaims: resumeEvidence.map(e => e.claimText),
      coverLetterVoice: '',
      profile: profileData,
      evidence: evidenceData,
      instruction: regenerationInstruction,
    }).catch(error => {
      if (error instanceof AIProviderGenerationError) return error
      throw error
    })
    if (providerDraft instanceof AIProviderGenerationError) {
      return NextResponse.json({ error: providerDraft.message, provider: providerDraft.provider }, { status: 502 })
    }
    if (providerDraft) tailoredCoverText = providerDraft
    coverDiff = [{ action: 'added', section: 'style reference', what: 'Generated from resume evidence without uploaded cover letter voice reference', reason: 'No base cover letter found' }]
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

  const generatedExtras = await Promise.all([
    generatePacketTextWithProvider('email_note', genDataForExtras, buildEmailNote(genDataForExtras)),
    generatePacketTextWithProvider('outreach_message', genDataForExtras, buildMessage(genDataForExtras)),
  ]).catch(error => {
    if (error instanceof AIProviderGenerationError) return error
    throw error
  })
  if (generatedExtras instanceof AIProviderGenerationError) {
    return NextResponse.json({ error: generatedExtras.message, provider: generatedExtras.provider }, { status: 502 })
  }
  const [emailNote, outreachMessage] = generatedExtras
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

  if (tailoredResumeVersion && resumeDoc) {
    const parsedJson = safeJson<Parameters<typeof generateResumePDF>[1]>(
      JSON.stringify(tailoredResumeContentJson) || resumeDoc.parsedJson,
      { education: [], skills: [], experience: [], projects: [], awards: [] }
    )
    try {
      const { path } = await generateResumePDF(tailoredResumeText, parsedJson, job.title, job.company)
      await prisma.documentVersion.update({ where: { id: tailoredResumeVersion.id }, data: { pdfPath: path } })
      tailoredResumeVersion.pdfPath = path
    } catch (e) {
      console.error('Resume PDF generation failed during packet generation:', e)
    }
  }

  if (tailoredCoverVersion) {
    try {
      const { path } = await generateCoverLetterPDF(tailoredCoverText, profileData.name || 'Applicant', job.company, job.title)
      await prisma.documentVersion.update({ where: { id: tailoredCoverVersion.id }, data: { pdfPath: path } })
      tailoredCoverVersion.pdfPath = path
    } catch (e) {
      console.error('Cover letter PDF generation failed during packet generation:', e)
    }
  }

  // Validate tailored cover letter
  const validationCtx = {
    applicantName: profileData.name,
    applicantEmail: profileData.email,
    company: job.company,
    role: job.title,
    evidenceTitles: evidenceData.map(e => e.title),
  }
  const coverValidation = tailoredCoverText
    ? validateGeneratedOutput(tailoredCoverText, validationCtx)
    : null

  logAICall({
    task: 'application_packet',
    provider: getProvider().name(),
    model: getProvider().modelName(),
    contextFields: buildContextFieldList({
      hasProfile: Boolean(profileData.name),
      hasResume: Boolean(resumeDoc),
      hasCoverTemplate: Boolean(coverDoc),
      evidenceCount: evidenceData.length,
      hasRankedProjects: rankedProjects.length > 0,
      hasVoiceProfile: false,
      hasStyleProfile: Boolean(resumeDoc && safeJson<TemplateStyleProfile>(resumeDoc.templateAnalysisJson, {} as TemplateStyleProfile).tone),
      hasContact: false,
    }),
    outputLength: tailoredCoverText.length + tailoredResumeText.length,
    validationIssues: coverValidation?.issues.map(i => i.message),
  })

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
    rankedProjects,
    coverValidation: coverValidation ? { valid: coverValidation.valid, issues: coverValidation.issues } : null,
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

async function maybeGenerateCoverWithProvider(input: {
  deterministicDraft: string
  job: {
    title: string
    company: string
    location?: string | null
    keywords: string[]
    requirements: string[]
    description?: string
    compensation?: string | null
  }
  resumeText: string
  resumeClaims: string[]
  coverLetterVoice: string
  profile: { name: string; email: string; linkedin?: string; github?: string; portfolio?: string; summary?: string }
  evidence: Array<{ type: string; title: string; description: string; skills: string[]; proofUrl?: string | null }>
  instruction?: string
}): Promise<string | null> {
  const provider = getProvider()
  if (provider.name() === 'mock') return null

  const instructionClause = input.instruction
    ? `\n\nIMPORTANT regeneration instruction from the applicant: "${input.instruction}". Apply this guidance where it does not conflict with the grounding rules above.`
    : ''

  const systemPrompt = `You write lightly tailored cover letters using ONLY the provided data.
Use the uploaded cover letter only as a voice/style reference when one is provided: sentence rhythm, formality, tone, and phrasing patterns.
Use only the selected resume text, explicit resume claims, user profile, and evidence library as evidence. Do not invent experience, employers, metrics, degrees, projects, skills, or contact info.
Use the exact company name, role title, and location from the data. Adapt wording lightly for the selected job. Map real claims to requirements, and avoid generic AI phrasing.
If evidence is missing, stay conservative rather than adding unsupported claims. Do not use bracketed placeholders or fake examples.
Return only the cover letter text.${instructionClause}`

  const userInput = JSON.stringify({
    job: input.job,
    resumeText: input.resumeText.slice(0, 12000),
    resumeClaims: input.resumeClaims.slice(0, 40),
    coverLetterVoiceReference: input.coverLetterVoice.slice(0, 8000),
    profile: input.profile,
    evidence: input.evidence.slice(0, 20),
    conservativeDraftToImprove: input.deterministicDraft,
    instruction: input.instruction || undefined,
  })

  let result = await provider.generateStructured({ task: 'style_preserved_cover_letter', systemPrompt, userInput })
  if (result.error || !result.content.trim()) {
    throw new AIProviderGenerationError(provider.name(), result.error || 'Provider returned an empty cover letter.')
  }

  // Validate and retry once on hard failure
  const validationCtx = {
    applicantName: input.profile.name,
    applicantEmail: input.profile.email,
    company: input.job.company,
    role: input.job.title,
    evidenceTitles: input.evidence.map(e => e.title),
  }
  const validation = validateGeneratedOutput(result.content, validationCtx)
  if (!validation.valid && validation.canRetry) {
    const retryResult = await provider.generateStructured({
      task: 'cover_letter_retry',
      systemPrompt: buildValidationFeedback(validation),
      userInput,
    })
    if (!retryResult.error && retryResult.content.trim()) {
      result = retryResult
    }
  }

  return result.content.trim()
}

async function maybeGenerateResumeWithProvider(input: {
  deterministicDraft: string
  job: {
    title: string
    company: string
    location?: string | null
    keywords: string[]
    requirements: string[]
    description?: string
    compensation?: string | null
  }
  resumeText: string
  resumeClaims: string[]
  profile: { name: string; email: string; linkedin?: string; github?: string; portfolio?: string; summary?: string }
  evidence: Array<{ type: string; title: string; description: string; skills: string[]; proofUrl?: string | null }>
  instruction?: string
}): Promise<string | null> {
  const provider = getProvider()
  if (provider.name() === 'mock') return null

  const instructionClause = input.instruction
    ? `\n\nIMPORTANT regeneration instruction from the applicant: "${input.instruction}". Apply this guidance where it does not conflict with the grounding rules above.`
    : ''

  const result = await provider.generateStructured({
    task: 'tailored_resume',
    systemPrompt: `Tailor the selected resume for the selected job using ONLY the provided data.
Use only the selected resume text, explicit resume claims, user profile, and evidence library. Do not invent experience, employers, metrics, degrees, projects, skills, or contact info.
Use the exact company name, role title, and location from the data. Preserve a resume-like format with clear sections.
Reorder and lightly rewrite for relevance to the selected job. Do not use bracketed placeholders or fake examples.
Return only the tailored resume text.${instructionClause}`,
    userInput: JSON.stringify({
      job: input.job,
      resumeText: input.resumeText.slice(0, 16000),
      resumeClaims: input.resumeClaims.slice(0, 60),
      profile: input.profile,
      evidence: input.evidence.slice(0, 20),
      conservativeDraftToImprove: input.deterministicDraft,
      instruction: input.instruction || undefined,
    }),
  })
  if (result.error || !result.content.trim()) {
    throw new AIProviderGenerationError(provider.name(), result.error || 'Provider returned an empty tailored resume.')
  }
  return result.content.trim()
}

async function generatePacketTextWithProvider(task: 'email_note' | 'outreach_message', data: GenerationData, fallback: string): Promise<string> {
  const provider = getProvider()
  if (provider.name() === 'mock') return fallback

  const systemPrompt = task === 'email_note'
    ? `Write a concise application email note for the selected job using ONLY the provided data. Use only the selected resume text, profile, and evidence provided. Mention the exact role and actual company name. Do not invent experience, employers, or contact info. Return only the email text.`
    : `Write a concise outreach message for the selected job using ONLY the provided data. Use only the selected resume text, profile, and evidence provided. Mention the exact role and actual company name. Do not invent experience, employers, or contact info. Return only the message text.`

  const result = await provider.generateStructured({
    task,
    systemPrompt,
    userInput: JSON.stringify({ ...data, conservativeDraftToImprove: fallback }),
  })
  if (result.error) {
    throw new AIProviderGenerationError(provider.name(), result.error)
  }
  return result.content.trim() || fallback
}

function buildEmailNote(data: GenerationData): string {
  const { job, profile, resume, evidence } = data
  const name = profile.name || 'Applicant'
  const topSkill = resume.skills[0] || 'software development'
  const topProject = evidence[0]?.title || 'relevant projects'
  return `Subject: Re: ${job.title} @ ${job.company}

Hi there,

I saw the ${job.title} role at ${job.company} and wanted to reach out — I'm a ${profile.targetRoles?.[0] || 'developer'} with hands-on experience in ${topSkill}${evidence.length > 0 ? `, and I recently worked on ${topProject}` : ''}.

I've attached my resume. Would you be open to a quick call this week?

Best,
${name}
${profile.email || ''}`
}
