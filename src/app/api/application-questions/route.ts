import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { getProvider } from '@/lib/ai'
import { AIProviderGenerationError } from '@/lib/tailoring'
import { validateGeneratedOutput } from '@/lib/output-validator'
import { rankProjectsForJob } from '@/lib/project-ranker'
import { DOCUMENT_TYPE_COVER_LETTER } from '@/lib/document-types'

type QuestionType =
  | 'why_company'
  | 'why_role'
  | 'technical_experience'
  | 'behavioral'
  | 'availability'
  | 'work_authorization'
  | 'location'
  | 'salary'
  | 'project_explanation'
  | 'general'

function classifyQuestion(text: string): QuestionType {
  const lower = text.toLowerCase()
  if (/why.*compan|why.*interest.*us|what.*draws.*you|tell.*about.*us/i.test(lower))             return 'why_company'
  if (/why.*role|why.*position|why.*applying|why.*this.*job/i.test(lower))                       return 'why_role'
  if (/technical|experience.*with|years.*of|proficiency|skills?\b/i.test(lower))                 return 'technical_experience'
  if (/tell.*about.*time|describe.*situation|example.*when|behavioral/i.test(lower))             return 'behavioral'
  if (/start.*date|available|availability|notice.*period/i.test(lower))                          return 'availability'
  if (/authorized|authorization|visa|work.*status|us.*citizen|sponsorship/i.test(lower))         return 'work_authorization'
  if (/location|relocat|remote|hybrid|onsite|office/i.test(lower))                               return 'location'
  if (/salary|compensation|pay|hourly|rate|expect.*earn/i.test(lower))                           return 'salary'
  if (/project|built|created|describe.*project|tell.*about.*project/i.test(lower))               return 'project_explanation'
  return 'general'
}

function buildAnswerSystemPrompt(qType: QuestionType, wordLimit: number): string {
  const base = `You write grounded application question answers using ONLY the provided data.
Never invent experience, metrics, companies, degrees, projects, or contact info.
Keep the answer under ${wordLimit} words. Be specific, honest, and direct.
Do not use bracketed placeholders or generic phrases like "I am passionate about your mission."
Return only the answer text, no preamble.`

  const typeGuidance: Record<QuestionType, string> = {
    why_company: 'Focus on specific, real things the company does — from the job description and company data provided. Do not claim to admire them generically.',
    why_role: 'Explain why this specific role fits the applicant\'s actual skills and goals from their profile.',
    technical_experience: 'Describe real technical experience from the resume and evidence only.',
    behavioral: 'Use a specific real project or experience from evidence. Follow STAR format briefly.',
    availability: 'Answer from the profile constraints and preferences. Default to "immediately" if no constraints.',
    work_authorization: 'Answer from profile. Default to "Yes, authorized to work in the US" if unknown.',
    location: 'Answer from profile location and preferences.',
    salary: 'If compensation is visible in the job, anchor to it. Otherwise state "open to market rate".',
    project_explanation: 'Describe the most relevant project from the ranked evidence.',
    general: 'Give a concise, specific answer using only the provided data.',
  }

  return `${base}\n\n${typeGuidance[qType]}`
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const questionText = String(body.question ?? '').trim()
  const jobId = String(body.jobId ?? '').trim()
  const wordLimit = Math.min(300, Math.max(50, Number(body.wordLimit) || 100))

  if (!questionText) return NextResponse.json({ error: 'question is required' }, { status: 400 })

  const qType = classifyQuestion(questionText)

  const job = jobId ? await prisma.jobPosting.findUnique({ where: { id: jobId } }) : null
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
  const jobKeywords = job ? safeJson<string[]>(job.keywords, []) : []
  const jobRequirements = job ? safeJson<string[]>(job.requirements, []) : []

  // Rank evidence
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
        { title: job.title, company: job.company, keywords: jobKeywords, requirements: jobRequirements, description: job.description },
        3
      )
    : []

  // Build deterministic fallback
  const constraints = safeJson<{ allowUnpaid?: boolean; remoteOnly?: boolean; location?: string }>(
    profile?.constraints ?? '{}', {}
  )
  const deterministicAnswer = buildDeterministicAnswer(qType, {
    profile,
    resumeSkills,
    rankedProjects,
    job,
    wordLimit,
    constraints,
  })

  const provider = getProvider()
  if (provider.name() === 'mock') {
    return NextResponse.json({
      questionType: qType,
      answer: deterministicAnswer,
      wordCount: deterministicAnswer.split(/\s+/).filter(Boolean).length,
      wordLimit,
      rankedProjects,
      missingEvidence: [] as string[],
      provider: 'mock',
    })
  }

  const contextPayload = {
    question: questionText,
    questionType: qType,
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      location: profile?.location ?? '',
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      summary: profile?.summary ?? '',
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
    },
    resumeText: resumeDoc?.rawText?.slice(0, 8000) ?? '',
    resumeSkills,
    evidence: evidence.slice(0, 10).map(e => ({
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
    })),
    rankedProjects,
    job: job ? {
      title: job.title,
      company: job.company,
      location: job.location,
      description: job.description.slice(0, 3000),
      requirements: jobRequirements.slice(0, 10),
    } : null,
    wordLimit,
    deterministicDraftToImprove: deterministicAnswer,
  }

  const result = await provider.generateStructured({
    task: 'application_question',
    systemPrompt: buildAnswerSystemPrompt(qType, wordLimit),
    userInput: JSON.stringify(contextPayload),
  }).catch(err => {
    throw new AIProviderGenerationError(provider.name(), err.message)
  })

  if (result.error) {
    return NextResponse.json({ error: result.error, provider: provider.name() }, { status: 502 })
  }

  const answer = result.content.trim() || deterministicAnswer

  const validation = validateGeneratedOutput(answer, {
    applicantName: profile?.name ?? '',
    applicantEmail: profile?.email ?? '',
    company: job?.company ?? '',
    role: job?.title ?? '',
    evidenceTitles: evidence.map(e => e.title),
  })

  // Save to answer memory if valid
  if (validation.valid) {
    await prisma.answerMemory.create({
      data: {
        questionType: qType,
        questionText: questionText.slice(0, 500),
        answer: answer.slice(0, 2000),
        wordCount: answer.split(/\s+/).filter(Boolean).length,
        jobId: jobId || null,
      },
    }).catch(() => {})
  }

  return NextResponse.json({
    questionType: qType,
    answer,
    wordCount: answer.split(/\s+/).filter(Boolean).length,
    wordLimit,
    rankedProjects,
    validation: { valid: validation.valid, issues: validation.issues },
    missingEvidence: validation.issues.filter(i => i.severity === 'error').map(i => i.message),
    provider: provider.name(),
  })
}

function buildDeterministicAnswer(
  qType: QuestionType,
  ctx: {
    profile: { name?: string; summary?: string; location?: string; linkedin?: string } | null
    resumeSkills: string[]
    rankedProjects: Array<{ title: string; skills: string[]; matchReason: string }>
    job: { title?: string; company?: string; description?: string } | null
    wordLimit: number
    constraints: { allowUnpaid?: boolean; remoteOnly?: boolean; location?: string }
  }
): string {
  const { profile, resumeSkills, rankedProjects, job } = ctx
  const skillSnippet = resumeSkills.slice(0, 3).join(', ') || 'software development'
  const topProject  = rankedProjects[0]

  switch (qType) {
    case 'why_company':
      return `Based on the role description, ${job?.company || 'this company'} is working on problems that directly match my background in ${skillSnippet}. I kept this answer specific to what is in the job description rather than adding claims I cannot support.`
    case 'why_role':
      return `The ${job?.title || 'role'} aligns with my hands-on background in ${skillSnippet}${topProject ? ` and projects like ${topProject.title}` : ''}. I am interested because the work matches the direction I am building toward.`
    case 'technical_experience':
      return `My technical background includes ${skillSnippet}.${topProject ? ` Most recently, I built ${topProject.title} (${topProject.skills.slice(0, 3).join(', ')}).` : ''} I am happy to go deeper on any of these in a conversation.`
    case 'behavioral':
      return topProject
        ? `One relevant example: while working on ${topProject.title}, I encountered a challenge that required ${topProject.matchReason.toLowerCase()}. I addressed it by focusing on what I could verify and deliver, which produced a working result. Happy to elaborate.`
        : `I would need to pull a specific example from my experience. The most relevant work is in my resume — happy to walk through any of it.`
    case 'availability':
      return 'I am available to start immediately and am flexible on start date.'
    case 'work_authorization':
      return 'Yes, I am authorized to work in the United States and do not require sponsorship.'
    case 'location':
      return ctx.constraints.remoteOnly
        ? 'I am looking for remote or hybrid work.'
        : `I am based in ${profile?.location || 'the US'} and open to the locations described in the role.`
    case 'salary':
      return 'I am open to market rate for this type of role and am happy to discuss specifics once we establish mutual fit.'
    case 'project_explanation':
      return topProject
        ? `${topProject.title}: ${topProject.matchReason}. The project used ${topProject.skills.slice(0, 4).join(', ')}. I am happy to walk through the architecture and decisions.`
        : 'My strongest projects are in my resume. I would be happy to walk through any of them in detail.'
    default:
      return `${profile?.summary || `I have hands-on experience in ${skillSnippet}`}. Happy to elaborate.`
  }
}
