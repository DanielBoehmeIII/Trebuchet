import type { TemplateStyleProfile, EmailVoiceProfile } from './generation-context'
import type { ParsedDocument } from './pdf-parser'

const SECTION_PATTERNS: Array<[string, RegExp]> = [
  ['contact',    /^(?:contact|personal\s+info|personal\s+information)/i],
  ['summary',    /^(?:summary|objective|profile|about\s+me)/i],
  ['skills',     /^(?:skills?|technical\s+skills?|technologies?|languages?)/i],
  ['education',  /^(?:education|academics?|schooling)/i],
  ['experience', /^(?:experience|work\s+experience|employment|professional\s+experience)/i],
  ['projects',   /^(?:projects?|personal\s+projects?|selected\s+projects?|portfolio)/i],
  ['awards',     /^(?:awards?|honors?|activities|certifications?|achievements?|publications?)/i],
]

export function analyzeTemplateStructure(
  rawText: string,
  parsedJson: ParsedDocument['parsedJson'],
  docType: 'resume' | 'cover_letter'
): TemplateStyleProfile {
  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean)
  const trimmed = rawText.trim()

  // Section order — only for resumes
  const sectionOrder: string[] = []
  if (docType === 'resume') {
    for (const line of lines) {
      for (const [key, pattern] of SECTION_PATTERNS) {
        if (pattern.test(line) && !sectionOrder.includes(key)) {
          sectionOrder.push(key)
          break
        }
      }
    }
    // Fall back to a sensible default order derived from the parsed JSON
    if (sectionOrder.length === 0) {
      if (parsedJson.skills?.length) sectionOrder.push('skills')
      if (parsedJson.education?.length) sectionOrder.push('education')
      if (parsedJson.experience?.length) sectionOrder.push('experience')
      if (parsedJson.projects?.length) sectionOrder.push('projects')
      if (parsedJson.awards?.length) sectionOrder.push('awards')
    }
  }

  // Bullet style
  const bulletCount = (rawText.match(/^[•·◦]\s/gm) ?? []).length
  const dashCount   = (rawText.match(/^[-–—]\s/gm) ?? []).length
  const arrowCount  = (rawText.match(/^[→►▶]\s/gm) ?? []).length
  const bulletStyle: TemplateStyleProfile['bulletStyle'] =
    bulletCount > dashCount && bulletCount > arrowCount ? 'bullet' :
    dashCount > arrowCount ? 'dash' :
    arrowCount > 0 ? 'arrow' : 'none'

  // Sentence rhythm
  const sentences = trimmed.match(/[^.!?]+[.!?]+/g) ?? []
  const avgWords = sentences.length > 0
    ? sentences.reduce((sum, s) => sum + s.split(/\s+/).filter(Boolean).length, 0) / sentences.length
    : 18
  const sentenceRhythm: 'short' | 'balanced' | 'long' =
    avgWords < 14 ? 'short' : avgWords > 24 ? 'long' : 'balanced'

  // Tone
  const formalSignals = /\btherefore|furthermore|I am writing to express|hereby|enclosed\b/i.test(trimmed)
  const warmSignals   = /\bexcited|drawn to|love|appreciate|genuinely|truly\b/i.test(trimmed)
  const tone: 'formal' | 'warm' | 'direct' =
    formalSignals ? 'formal' : warmSignals ? 'warm' : 'direct'

  // Contractions
  const contractions = /\b(?:I'm|I've|I'd|you're|it's|that's|can't|don't|won't|I'll)\b/i.test(trimmed)

  // Cover letter header & signoff
  const greeting = trimmed.match(/Dear\s+[^\n,]+,?/i)?.[0] ?? 'Dear Hiring Team,'
  const signoff   = trimmed.match(/(?:Sincerely|Best\s+regards?|Regards|Warm\s+regards?|Thank\s+you|Thanks|Cheers),?/i)?.[0] ?? 'Best regards,'

  // Contact block
  const hasContactBlock =
    /[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}/.test(trimmed) ||
    /linkedin\.com/i.test(trimmed) ||
    /github\.com/i.test(trimmed)

  const wordCount    = trimmed.split(/\s+/).filter(Boolean).length
  const paragraphs   = trimmed.split(/\n{2,}/).filter(p => p.trim().length > 20)

  const warmth     = warmSignals ? 7 : formalSignals ? 3 : 5
  const directness = sentenceRhythm === 'short' ? 8 : sentenceRhythm === 'long' ? 4 : 6
  const formality  = formalSignals ? 9 : contractions ? 3 : 5

  return {
    sectionOrder,
    bulletStyle,
    tone,
    sentenceRhythm,
    contractions,
    greeting,
    signoff,
    hasContactBlock,
    estimatedWordCount: wordCount,
    paragraphCount: paragraphs.length,
    warmth,
    directness,
    formality,
  }
}

export function extractEmailVoiceProfile(rawText: string): EmailVoiceProfile {
  const trimmed = rawText.trim()
  const sentences = trimmed.match(/[^.!?]+[.!?]+/g) ?? []
  const avgWords = sentences.length > 0
    ? sentences.reduce((sum, s) => sum + s.split(/\s+/).filter(Boolean).length, 0) / sentences.length
    : 18

  const contractions = /\b(?:I'm|I've|I'd|you're|it's|that's|can't|don't)\b/i.test(trimmed)
  const formalSignals = /\bDear\s+[A-Z]|I am writing|hereby|best\s+regards\b/i.test(trimmed)
  const warmSignals   = /\bHi\b|Hey\b|excited|love|appreciate\b/i.test(trimmed)

  const greetingMatch = trimmed.match(/^(Hi|Hello|Dear|Hey)\b/im)
  const rawGreeting = (greetingMatch?.[1] ?? 'hi').toLowerCase()
  const greetingStyle = (['hi', 'hello', 'dear', 'hey'].includes(rawGreeting)
    ? rawGreeting : 'hi') as EmailVoiceProfile['greetingStyle']

  const signoffMatch  = trimmed.match(/\n(Best|Regards|Thanks|Cheers|Sincerely)[,\s]/i)
  const signoffStyle  = signoffMatch ? signoffMatch[1] : 'Best'

  const paragraphs = trimmed.split(/\n{2,}/).filter(p => p.trim().length > 20)

  return {
    greetingStyle,
    sentenceLength: avgWords < 12 ? 'short' : avgWords > 22 ? 'long' : 'medium',
    directness: warmSignals ? 6 : formalSignals ? 4 : 7,
    warmth:     warmSignals ? 7 : 5,
    formality:  formalSignals ? 8 : contractions ? 3 : 5,
    paragraphStructure: paragraphs.length <= 2 ? 'single' : 'multi',
    signoffStyle,
    contractions,
    wordCount: trimmed.split(/\s+/).filter(Boolean).length,
  }
}
