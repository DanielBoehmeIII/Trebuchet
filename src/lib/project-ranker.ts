import type { ProjectRanking } from './generation-context'

export interface EvidenceToRank {
  id: string
  type: string
  title: string
  description: string
  skills: string[]
  proofUrl?: string | null
  strengthScore?: number
}

export interface JobForRanking {
  title: string
  company: string
  keywords: string[]
  requirements: string[]
  description: string
}

function loose(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]/g, '')
  const nb = b.toLowerCase().replace(/[^a-z0-9]/g, '')
  return na.length >= 3 && nb.length >= 3 && (na.includes(nb) || nb.includes(na))
}

function domainBonus(searchText: string, company: string): number {
  const c = company.toLowerCase()
  let bonus = 0
  if ((c.includes('ai') || c.includes('ml') || c.includes('llm') || c.includes('anthropic')) &&
      /machine.?learning|ai|neural|model|training|llm|nlp|deep.?learning/i.test(searchText)) bonus += 5
  if ((c.includes('fintech') || c.includes('financ') || c.includes('bank') || c.includes('payment')) &&
      /financ|payment|transaction|compliance|risk|fraud/i.test(searchText)) bonus += 5
  if ((c.includes('health') || c.includes('med') || c.includes('bio')) &&
      /health|medical|clinical|patient|ehr/i.test(searchText)) bonus += 5
  return bonus
}

export function rankProjectsForJob(
  evidence: EvidenceToRank[],
  job: JobForRanking,
  topN = 3
): ProjectRanking[] {
  const allKeywords = Array.from(new Set([
    ...job.keywords,
    ...job.requirements.flatMap(r => r.split(/\s+/).filter(w => w.length > 3)),
    ...job.title.split(/\s+/).filter(w => w.length > 3),
  ]))

  const scored = evidence.map(ev => {
    const searchText = [ev.title, ev.description, ...ev.skills].join(' ')
    const matchedKeywords: string[] = []
    let score = 0

    for (const kw of allKeywords) {
      if (loose(searchText, kw)) {
        if (!matchedKeywords.includes(kw)) matchedKeywords.push(kw)
        score += 2
      }
    }

    // Skill-to-keyword overlap bonus
    const skillOverlap = ev.skills.filter(s => allKeywords.some(kw => loose(s, kw))).length
    score += skillOverlap * 3

    // Proof URL bonus — claim is verifiable
    if (ev.proofUrl) score += 4

    // Type bonus
    if (ev.type === 'project')     score += 3
    if (ev.type === 'achievement') score += 2
    if (ev.type === 'experience')  score += 1

    // Strength score (0–10 from EvidenceItem)
    const strength = Math.max(1, Math.min(10, ev.strengthScore ?? 5))
    score += Math.floor(strength / 2)

    // Domain relevance
    score += domainBonus(searchText, job.company)

    const matchReason = matchedKeywords.length > 0
      ? `Matches ${matchedKeywords.slice(0, 4).join(', ')}`
      : 'General engineering experience relevant to role'

    return {
      evidenceId: ev.id,
      title: ev.title,
      description: ev.description,
      skills: ev.skills,
      proofUrl: ev.proofUrl,
      score,
      matchedKeywords: matchedKeywords.slice(0, 6),
      matchReason,
      strengthScore: strength,
    } satisfies ProjectRanking
  })

  return scored
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
}
