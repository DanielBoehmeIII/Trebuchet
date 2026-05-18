import type { ParsedDocument } from './pdf-parser'
import { explainEvidenceMatch } from './evidence-graph'

export const COVER_TEMPLATE_TYPES = [
  'AI engineering',
  'full-stack startup',
  'data/scraping/API',
  'music tech',
  'general internship',
] as const

export type CoverTemplateType = typeof COVER_TEMPLATE_TYPES[number]

export const COVER_TEMPLATE_SLOTS = [
  'company',
  'role',
  'mission sentence',
  'matched project',
  'technical proof',
  'closing CTA',
]

export interface GeneratedCoverTemplate {
  name: string
  templateType: CoverTemplateType
  body: string
  groundedClaims: string[]
}

function pickProject(parsed: ParsedDocument['parsedJson'], type: CoverTemplateType) {
  const projects = parsed.projects ?? []
  const hints: Record<CoverTemplateType, string[]> = {
    'AI engineering': ['ai', 'ml', 'machine learning', 'pytorch', 'model', 'nlp'],
    'full-stack startup': ['react', 'next', 'node', 'api', 'prisma', 'postgres'],
    'data/scraping/API': ['api', 'data', 'scraping', 'python', 'pipeline', 'sql'],
    'music tech': ['music', 'audio', 'recommendation', 'signal', 'creative'],
    'general internship': [],
  }
  const wanted = hints[type]
  return projects
    .map(p => ({ p, score: wanted.filter(h => `${p.name} ${p.description} ${p.technologies.join(' ')}`.toLowerCase().includes(h)).length }))
    .sort((a, b) => b.score - a.score)[0]?.p ?? projects[0]
}

function humanType(type: CoverTemplateType) {
  if (type === 'data/scraping/API') return 'data, scraping, and API'
  return type.toLowerCase()
}

export function generateCoverLetterTemplatesFromResume(parsed: ParsedDocument['parsedJson']): GeneratedCoverTemplate[] {
  const skills = (parsed.skills ?? []).slice(0, 6)

  return COVER_TEMPLATE_TYPES.map(type => {
    const project = pickProject(parsed, type)
    const proof = project
      ? `${project.name}${project.technologies.length ? ` (${project.technologies.slice(0, 4).join(', ')})` : ''}`
      : skills.slice(0, 3).join(', ') || 'my project work'
    const groundedClaims = [
      ...skills.slice(0, 6),
      ...(project ? [project.name, project.description].filter(Boolean) : []),
    ].slice(0, 8)

    const body = `Dear Hiring Team at {{company}},

I'm interested in the {{role}} role at {{company}}. {{mission sentence}}

The strongest match from my background is {{matched project}}. In my resume, that is grounded in ${proof}, where I worked with ${skills.slice(0, 4).join(', ') || 'software engineering fundamentals'}.

For this role, I would emphasize {{technical proof}} rather than trying to claim experience I do not have. I am looking for ${humanType(type)} work where I can learn quickly, ship useful software, and be honest about gaps.

{{closing CTA}}

Best,
${parsed.name ?? 'Your Name'}`

    return {
      name: `${type[0].toUpperCase()}${type.slice(1)} cover letter`,
      templateType: type,
      body,
      groundedClaims,
    }
  })
}

export function renderCoverLetterTemplate(args: {
  template: { body: string; groundedClaimsJson?: string }
  job: { title: string; company: string; keywords: string[]; requirements: string[]; description?: string }
  resumeSkills: string[]
  evidence: Array<{ claimText: string; category: string; normalizedSkill: string; sourceLabel: string; sourceSpan: string }>
}) {
  const match = explainEvidenceMatch({
    job: args.job,
    resumeSkills: args.resumeSkills,
    evidence: args.evidence,
  })

  const matchedProject = match.strongestProjects[0]?.title ?? 'my closest relevant project'
  const technicalProof = match.topBullets[0] ?? `hands-on work with ${match.matchedSkills.slice(0, 3).join(', ') || args.resumeSkills.slice(0, 3).join(', ')}`
  const mission = args.job.description?.match(/(?:mission|build|help|enable|empower)[^.]{20,160}\./i)?.[0]
    ?? `I like that the team is hiring for practical work in ${args.job.keywords.slice(0, 3).join(', ') || 'software engineering'}.`

  const rendered = args.template.body
    .replaceAll('{{company}}', args.job.company)
    .replaceAll('{{role}}', args.job.title)
    .replaceAll('{{mission sentence}}', mission)
    .replaceAll('{{matched project}}', matchedProject)
    .replaceAll('{{technical proof}}', technicalProof)
    .replaceAll('{{closing CTA}}', 'I would be glad to share more detail on the project work and talk through how I can contribute.')

  return {
    rendered,
    match,
    warning: 'Review before sending. This draft is grounded only in uploaded resume evidence and may still need company-specific edits.',
  }
}
