import type { ParsedDocument } from './pdf-parser'

const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  nextjs: 'next.js',
  'next.js': 'next.js',
  node: 'node.js',
  nodejs: 'node.js',
  'node.js': 'node.js',
  postgres: 'postgresql',
  postgresql: 'postgresql',
  py: 'python',
  python: 'python',
  ml: 'machine learning',
  ai: 'ai',
}

export interface ResumeEvidenceNode {
  claimText: string
  category: 'skill' | 'project' | 'education' | 'experience' | 'achievement' | 'domain'
  normalizedSkill: string
  sourceLabel: string
  sourceSpan: string
  confidence: number
}

export interface EvidenceMatch {
  matchedSkills: string[]
  missingSkills: string[]
  strongestProjects: Array<{ title: string; reason: string }>
  weakestAreas: string[]
  suggestedResumeAngle: string
  topBullets: string[]
}

export function normalizeSkill(skill: string): string {
  const cleaned = skill.toLowerCase().replace(/[^a-z0-9+#.]/g, '')
  return SKILL_ALIASES[cleaned] ?? cleaned
}

function loose(a: string, b: string): boolean {
  const na = normalizeSkill(a)
  const nb = normalizeSkill(b)
  return na.includes(nb) || nb.includes(na)
}

export function buildResumeEvidence(parsed: ParsedDocument['parsedJson']): ResumeEvidenceNode[] {
  const nodes: ResumeEvidenceNode[] = []

  for (const skill of parsed.skills ?? []) {
    nodes.push({
      claimText: skill,
      category: 'skill',
      normalizedSkill: normalizeSkill(skill),
      sourceLabel: 'Skills',
      sourceSpan: skill,
      confidence: 95,
    })
  }

  for (const project of parsed.projects ?? []) {
    const technologies = project.technologies ?? []
    nodes.push({
      claimText: `${project.name}${project.description ? `: ${project.description}` : ''}`.slice(0, 700),
      category: 'project',
      normalizedSkill: technologies.map(normalizeSkill).join(','),
      sourceLabel: project.name,
      sourceSpan: project.description || project.name,
      confidence: 92,
    })
  }

  for (const exp of parsed.experience ?? []) {
    nodes.push({
      claimText: `${exp.title}${exp.company ? ` at ${exp.company}` : ''}${exp.dates ? ` (${exp.dates})` : ''}`,
      category: 'experience',
      normalizedSkill: '',
      sourceLabel: exp.company || exp.title,
      sourceSpan: exp.bullets.join(' ').slice(0, 700),
      confidence: 90,
    })
    for (const bullet of exp.bullets ?? []) {
      if (/\d|built|shipped|improved|reduced|created|launched/i.test(bullet)) {
        nodes.push({
          claimText: bullet.slice(0, 700),
          category: 'achievement',
          normalizedSkill: '',
          sourceLabel: exp.company || exp.title,
          sourceSpan: bullet,
          confidence: 86,
        })
      }
    }
  }

  for (const edu of parsed.education ?? []) {
    nodes.push({
      claimText: [edu.degree, edu.institution, edu.year].filter(Boolean).join(', '),
      category: 'education',
      normalizedSkill: '',
      sourceLabel: 'Education',
      sourceSpan: [edu.degree, edu.institution].filter(Boolean).join(' '),
      confidence: 90,
    })
  }

  return nodes.filter(n => n.claimText.trim())
}

export function explainEvidenceMatch(args: {
  job: { title: string; company: string; keywords: string[]; requirements: string[]; description?: string }
  resumeSkills: string[]
  evidence: Array<{ claimText: string; category: string; normalizedSkill: string; sourceLabel: string; sourceSpan: string }>
}): EvidenceMatch {
  const normalizedResumeSkills = new Set([
    ...args.resumeSkills.map(normalizeSkill),
    ...args.evidence.flatMap(e => e.normalizedSkill.split(',').filter(Boolean).map(normalizeSkill)),
  ])

  const desiredSkills = Array.from(new Set(args.job.keywords.map(normalizeSkill).filter(Boolean)))
  const matchedSkills = desiredSkills.filter(s => Array.from(normalizedResumeSkills).some(r => loose(r, s)))
  const missingSkills = desiredSkills.filter(s => !matchedSkills.includes(s)).slice(0, 8)

  const projectEvidence = args.evidence
    .filter(e => e.category === 'project')
    .map(e => {
      const text = `${e.claimText} ${e.normalizedSkill} ${e.sourceSpan}`
      const hits = desiredSkills.filter(skill => loose(text, skill))
      return { e, hits }
    })
    .filter(x => x.hits.length > 0)
    .sort((a, b) => b.hits.length - a.hits.length)
    .slice(0, 3)

  const strongestProjects = projectEvidence.map(x => ({
    title: x.e.sourceLabel || x.e.claimText.slice(0, 80),
    reason: `Matches ${x.hits.slice(0, 4).join(', ')}`,
  }))

  const weakestAreas = missingSkills.length
    ? missingSkills.slice(0, 5)
    : args.job.requirements.filter(req => !args.evidence.some(e => loose(e.claimText + e.sourceSpan, req))).slice(0, 3)

  const angle = strongestProjects[0]
    ? `Lead with ${strongestProjects[0].title} and emphasize ${matchedSkills.slice(0, 4).join(', ') || 'direct project proof'}.`
    : `Lead with the strongest relevant skills: ${matchedSkills.slice(0, 4).join(', ') || 'software fundamentals'}.`

  const topBullets = [
    ...strongestProjects.map(p => `${p.title}: ${p.reason}`),
    ...matchedSkills.slice(0, 5).map(skill => `Explicitly mention hands-on ${skill} experience.`),
  ].slice(0, 5)

  return {
    matchedSkills,
    missingSkills,
    strongestProjects,
    weakestAreas,
    suggestedResumeAngle: angle,
    topBullets,
  }
}
