import type { ParsedDocument } from './pdf-parser'

// ── Style / Voice Profiles ──────────────────────────────────────────────────

export interface TemplateStyleProfile {
  /** Detected section order from the uploaded document */
  sectionOrder: string[]
  bulletStyle: 'dash' | 'bullet' | 'arrow' | 'none'
  tone: 'formal' | 'warm' | 'direct'
  sentenceRhythm: 'short' | 'balanced' | 'long'
  contractions: boolean
  greeting: string
  signoff: string
  hasContactBlock: boolean
  estimatedWordCount: number
  paragraphCount: number
  /** 0–10 scores */
  warmth: number
  directness: number
  formality: number
}

export interface EmailVoiceProfile {
  greetingStyle: 'hi' | 'hello' | 'dear' | 'hey'
  sentenceLength: 'short' | 'medium' | 'long'
  directness: number   // 0–10
  warmth: number       // 0–10
  formality: number    // 0–10
  paragraphStructure: 'single' | 'multi'
  signoffStyle: string
  contractions: boolean
  wordCount: number
}

// ── Project Ranking ─────────────────────────────────────────────────────────

export interface ProjectRanking {
  evidenceId: string
  title: string
  description: string
  skills: string[]
  proofUrl?: string | null
  score: number
  matchedKeywords: string[]
  matchReason: string
  strengthScore: number
}

// ── Contact Discovery ───────────────────────────────────────────────────────

export type ContactType =
  | 'hiring_manager'
  | 'engineering_manager'
  | 'recruiter'
  | 'pm'
  | 'swe_peer'

export interface ContactSearchQuery {
  query: string
  contactType: ContactType
  platform: 'linkedin' | 'google'
  priority: number
  confidence: number
  rationale: string
}

export interface ContactSearchPlan {
  company: string
  role: string
  searchQueries: ContactSearchQuery[]
}

// ── GenerationContext ───────────────────────────────────────────────────────

export interface GenerationContext {
  profile: {
    name: string
    email: string
    phone?: string
    location: string
    linkedin?: string
    github?: string
    portfolio?: string
    summary?: string
    targetRoles: string[]
    preferredJobTypes: string[]
  }
  resume: {
    documentId?: string
    label?: string
    rawText: string
    parsedJson: ParsedDocument['parsedJson']
    claims: string[]
    skills: string[]
    templateStyleProfile?: TemplateStyleProfile
  } | null
  coverTemplate: {
    documentId?: string
    label?: string
    rawText: string
    templateStyleProfile?: TemplateStyleProfile
    voiceProfile?: EmailVoiceProfile
  } | null
  evidence: Array<{
    id: string
    type: string
    title: string
    description: string
    skills: string[]
    proofUrl?: string | null
    strengthScore?: number
    rankedScore?: number
    rankReason?: string
  }>
  rankedProjects?: ProjectRanking[]
  job: {
    id?: string
    title: string
    company: string
    location?: string | null
    employmentType?: string | null
    description: string
    requirements: string[]
    keywords: string[]
    compensation?: string | null
    url?: string | null
  }
  contact?: {
    name?: string
    role?: string
    email?: string
    linkedinUrl?: string
  } | null
  _meta?: {
    resumeDocumentId?: string
    coverDocumentId?: string
    evidenceCount: number
    hasStyleProfile: boolean
    hasVoiceProfile: boolean
  }
}

/** Convert a GenerationContext into the legacy GenerationData shape (for mock builder compat). */
export function contextToLegacyData(ctx: GenerationContext): {
  job: { title: string; company: string; location?: string | null; employmentType?: string | null; requirements: string[]; keywords: string[]; compensation?: string | null; description?: string }
  profile: { name: string; email: string; location: string; targetRoles: string[]; preferredJobTypes: string[]; summary?: string; linkedin?: string; github?: string; portfolio?: string }
  resume: { name: string; rawText: string; skills: string[]; targetCluster: string }
  evidence: Array<{ type: string; title: string; description: string; skills: string[]; proofUrl?: string | null }>
} {
  return {
    job: {
      title: ctx.job.title,
      company: ctx.job.company,
      location: ctx.job.location,
      employmentType: ctx.job.employmentType,
      requirements: ctx.job.requirements,
      keywords: ctx.job.keywords,
      compensation: ctx.job.compensation,
      description: ctx.job.description,
    },
    profile: {
      name: ctx.profile.name,
      email: ctx.profile.email,
      location: ctx.profile.location,
      targetRoles: ctx.profile.targetRoles,
      preferredJobTypes: ctx.profile.preferredJobTypes,
      summary: ctx.profile.summary,
      linkedin: ctx.profile.linkedin,
      github: ctx.profile.github,
      portfolio: ctx.profile.portfolio,
    },
    resume: {
      name: ctx.resume?.label ?? 'Resume',
      rawText: ctx.resume?.rawText ?? '',
      skills: ctx.resume?.skills ?? [],
      targetCluster: 'general',
    },
    evidence: ctx.evidence.map(e => ({
      type: e.type,
      title: e.title,
      description: e.description,
      skills: e.skills,
      proofUrl: e.proofUrl,
    })),
  }
}
