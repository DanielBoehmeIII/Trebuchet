import { getProvider } from './ai'
import { buildCoverLetter, buildMessage, buildResumeNotes, buildContactSuggestions } from './ai/mock'
import type { AIProvider, GenerationData } from './ai/types'
import { validateGeneratedOutput, buildValidationFeedback } from './output-validator'
import { logAICall } from './ai-logger'

export interface GeneratedKit {
  coverLetter: { content: string; unsupportedClaims: string[]; confidence: number }
  message: { content: string; unsupportedClaims: string[]; confidence: number }
  resumeNotes: { content: string; unsupportedClaims: string[]; confidence: number }
  contacts: Array<{ role: string; company: string; channel: string; confidence: number; rationale: string }>
  provider: string
}

export class AIProviderGenerationError extends Error {
  constructor(public provider: string, message: string) {
    super(message)
    this.name = 'AIProviderGenerationError'
  }
}

function detectUnsupportedClaims(content: string, evidence: GenerationData['evidence']): string[] {
  const claims: string[] = []
  const evidenceTitles = evidence.map(e => e.title.toLowerCase())

  const brackets = content.match(/\[([^\]]+)\]/g) ?? []
  for (const b of brackets) {
    claims.push(`Placeholder needs to be filled in: ${b}`)
  }

  if (/\bpassionate\s+about\b/i.test(content) && !evidenceTitles.some(t => content.toLowerCase().includes(t))) {
    claims.push('Generic claim ("passionate about") not directly backed by listed evidence')
  }

  return claims.slice(0, 5)
}

function buildContactsPrompt(job: GenerationData['job'], profile: GenerationData['profile']): string {
  return `You are a job search assistant. Based on the following job and profile, suggest 2-3 people the applicant should reach out to at ${job.company}.
Return ONLY a JSON array with no markdown or explanation. Each object must have these exact keys:
- role (string): the suggested contact's role at the company
- company (string): "${job.company}"
- channel (string): one of "linkedin", "email", "referral"
- confidence (number): 0-100 how likely this person is to help
- rationale (string): specific search guidance mentioning the actual company name

Example:
[{"role":"Engineering Manager","company":"${job.company}","channel":"linkedin","confidence":60,"rationale":"Search LinkedIn for '${job.company} Engineering Manager'."}]`
}

async function generateContactSuggestions(
  provider: AIProvider,
  data: GenerationData
): Promise<GeneratedKit['contacts']> {
  const contactsPrompt = buildContactsPrompt(data.job, data.profile)
  const result = await provider.generateStructured({
    task: 'contact_suggestions',
    systemPrompt: contactsPrompt,
    userInput: JSON.stringify({
      job: data.job,
      profile: data.profile,
      resume: { skills: data.resume.skills, targetCluster: data.resume.targetCluster },
      evidence: data.evidence.map(e => ({ title: e.title, description: e.description, skills: e.skills })),
    }),
  })

  if (result.error) {
    throw new AIProviderGenerationError(provider.name(), `Contact suggestions failed: ${result.error}`)
  }

  try {
    const parsed: unknown = JSON.parse(result.content)
    if (!Array.isArray(parsed)) throw new Error('Not an array')
    return parsed.map(c => ({
      role: String(c.role ?? ''),
      company: String(data.job.company),
      channel: String(c.channel ?? 'linkedin'),
      confidence: Number(c.confidence) || 50,
      rationale: String(c.rationale ?? ''),
    }))
  } catch {
    return buildContactSuggestions(data)
  }
}

export async function generateApplicationKit(data: GenerationData): Promise<GeneratedKit> {
  const provider = getProvider()
  const providerName = provider.name()
  const isMock = providerName === 'mock'

  const baseSystemPrompt = `You are a job application assistant. Generate tailored, honest application materials using ONLY the provided data.
Never fabricate experience, employers, degrees, metrics, projects, skills, or contact info.
If evidence is missing, state that explicitly rather than inventing details. Do not use bracketed placeholders.
Output should be concise, specific, professional, and ready for human review.`

  if (isMock) {
    const coverLetter = buildCoverLetter(data)
    const message = buildMessage(data)
    const resumeNotes = buildResumeNotes(data)
    const contacts = buildContactSuggestions(data)

    return {
      coverLetter: {
        content: coverLetter,
        unsupportedClaims: detectUnsupportedClaims(coverLetter, data.evidence),
        confidence: 70,
      },
      message: {
        content: message,
        unsupportedClaims: detectUnsupportedClaims(message, data.evidence),
        confidence: 70,
      },
      resumeNotes: {
        content: resumeNotes,
        unsupportedClaims: [],
        confidence: 90,
      },
      contacts,
      provider: providerName,
    }
  }

  const [clRes, msgRes, notesRes, contactsRes] = await Promise.all([
    provider.generateStructured({
      task: 'cover_letter',
      systemPrompt: `${baseSystemPrompt}
Write a cover letter for this exact role. Use resume text and evidence as the only source of claims. Use the actual company name, role title, and location from the data. Avoid generic AI phrasing and placeholders.`,
      userInput: JSON.stringify(data),
    }),
    provider.generateStructured({
      task: 'message',
      systemPrompt: `${baseSystemPrompt}
Write a short outreach or application message. Keep it brief, grounded, and specific to the company and role. Use the actual company name.`,
      userInput: JSON.stringify(data),
    }),
    provider.generateStructured({
      task: 'resume_notes',
      systemPrompt: `${baseSystemPrompt}
Write resume tailoring notes, not a rewritten resume. Identify what to emphasize, what evidence supports it, and what not to claim.`,
      userInput: JSON.stringify(data),
    }),
    generateContactSuggestions(provider, data).catch(err => {
      if (err instanceof AIProviderGenerationError) throw err
      throw new AIProviderGenerationError(providerName, err.message)
    }),
  ])

  const firstError = clRes.error || msgRes.error || notesRes.error
  if (firstError) {
    throw new AIProviderGenerationError(providerName, firstError)
  }

  if (!clRes.content?.trim()) {
    throw new AIProviderGenerationError(providerName, 'Provider returned an empty cover letter.')
  }
  if (!msgRes.content?.trim()) {
    throw new AIProviderGenerationError(providerName, 'Provider returned an empty outreach message.')
  }
  if (!notesRes.content?.trim()) {
    throw new AIProviderGenerationError(providerName, 'Provider returned empty resume notes.')
  }

  const validationCtx = {
    applicantName: data.profile.name,
    applicantEmail: data.profile.email,
    company: data.job.company,
    role: data.job.title,
    evidenceTitles: data.evidence.map(e => e.title),
  }

  // Validate cover letter; retry once on error
  let coverContent = clRes.content.trim()
  let coverValidation = validateGeneratedOutput(coverContent, validationCtx)
  if (!coverValidation.valid && coverValidation.canRetry) {
    const retryRes = await provider.generateStructured({
      task: 'cover_letter_retry',
      systemPrompt: buildValidationFeedback(coverValidation),
      userInput: JSON.stringify(data),
    })
    if (!retryRes.error && retryRes.content.trim()) {
      coverContent = retryRes.content.trim()
      coverValidation = validateGeneratedOutput(coverContent, validationCtx)
    }
  }

  logAICall({
    task: 'cover_letter',
    provider: providerName,
    model: provider.modelName(),
    contextFields: ['profile', 'resume', `evidence(${data.evidence.length})`],
    outputLength: coverContent.length,
    validationIssues: coverValidation.issues.map(i => i.message),
  })

  logAICall({
    task: 'message',
    provider: providerName,
    model: provider.modelName(),
    contextFields: ['profile', 'resume'],
    outputLength: msgRes.content.length,
  })

  return {
    coverLetter: {
      content: coverContent,
      unsupportedClaims: [
        ...detectUnsupportedClaims(coverContent, data.evidence),
        ...coverValidation.issues.filter(i => i.severity === 'error').map(i => i.message),
      ],
      confidence: coverValidation.valid ? 85 : 65,
    },
    message: {
      content: msgRes.content.trim(),
      unsupportedClaims: detectUnsupportedClaims(msgRes.content, data.evidence),
      confidence: 85,
    },
    resumeNotes: {
      content: notesRes.content.trim(),
      unsupportedClaims: [],
      confidence: 90,
    },
    contacts: contactsRes,
    provider: providerName,
  }
}
