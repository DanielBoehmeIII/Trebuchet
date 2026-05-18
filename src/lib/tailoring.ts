import { getProvider } from './ai'
import { buildCoverLetter, buildMessage, buildResumeNotes, buildContactSuggestions } from './ai/mock'
import type { GenerationData } from './ai/types'

export interface GeneratedKit {
  coverLetter: { content: string; unsupportedClaims: string[]; confidence: number }
  message: { content: string; unsupportedClaims: string[]; confidence: number }
  resumeNotes: { content: string; unsupportedClaims: string[]; confidence: number }
  contacts: Array<{ role: string; company: string; channel: string; confidence: number; rationale: string }>
  provider: string
}

function detectUnsupportedClaims(content: string, evidence: GenerationData['evidence']): string[] {
  const claims: string[] = []
  const evidenceTitles = evidence.map(e => e.title.toLowerCase())
  const evidenceSkills = evidence.flatMap(e => e.skills.map(s => s.toLowerCase()))

  // Very conservative check: flag [bracketed placeholders] as items needing user review
  const brackets = content.match(/\[([^\]]+)\]/g) ?? []
  for (const b of brackets) {
    claims.push(`Placeholder needs to be filled in: ${b}`)
  }

  // Warn about generic superlatives not backed by evidence
  if (/\bpassionate\s+about\b/i.test(content) && !evidenceTitles.some(t => content.toLowerCase().includes(t))) {
    claims.push('Generic claim ("passionate about") not directly backed by listed evidence')
  }

  return claims.slice(0, 5)
}

export async function generateApplicationKit(data: GenerationData): Promise<GeneratedKit> {
  const provider = getProvider()

  const systemPrompt = `You are a job application assistant. Generate tailored, honest application materials
based only on the evidence provided. Never fabricate experience. Flag any claim not supported by evidence.
Output should be concise, professional, and ready to edit.`

  let coverLetter = ''
  let message = ''
  let resumeNotes = ''
  let providerName = provider.name()

  if (provider.name() === 'mock') {
    coverLetter = buildCoverLetter(data)
    message = buildMessage(data)
    resumeNotes = buildResumeNotes(data)
  } else {
    const [clRes, msgRes, notesRes] = await Promise.all([
      provider.generateStructured({ task: 'cover_letter', systemPrompt, userInput: JSON.stringify(data) }),
      provider.generateStructured({ task: 'message', systemPrompt, userInput: JSON.stringify(data) }),
      provider.generateStructured({ task: 'resume_notes', systemPrompt, userInput: JSON.stringify(data) }),
    ])
    coverLetter = clRes.content || buildCoverLetter(data)
    message = msgRes.content || buildMessage(data)
    resumeNotes = notesRes.content || buildResumeNotes(data)
  }

  const contacts = buildContactSuggestions(data)

  return {
    coverLetter: {
      content: coverLetter,
      unsupportedClaims: detectUnsupportedClaims(coverLetter, data.evidence),
      confidence: provider.name() === 'mock' ? 70 : 85,
    },
    message: {
      content: message,
      unsupportedClaims: detectUnsupportedClaims(message, data.evidence),
      confidence: provider.name() === 'mock' ? 70 : 85,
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
