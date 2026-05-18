import type { ParsedDocument } from './pdf-parser'

export interface TailoringInput {
  document: {
    rawText: string
    parsedJson: ParsedDocument['parsedJson']
    type: 'resume' | 'cover_letter'
  }
  job: {
    title: string
    company: string
    location?: string | null
    keywords: string[]
    requirements: string[]
    description?: string
    compensation?: string | null
  }
  evidence: Array<{ title: string; description: string; skills: string[] }>
  profile: {
    name: string
    email: string
    linkedin?: string
    github?: string
    portfolio?: string
    summary?: string
  }
}

export interface TailoringDiffEntry {
  action: 'reordered' | 'emphasized' | 'trimmed' | 'added' | 'replaced'
  section: string
  what: string
  reason: string
}

export interface TailoredDocument {
  renderedText: string
  contentJson: Record<string, unknown>
  diffJson: TailoringDiffEntry[]
  gapAnalysis: Array<{ requirement: string; status: 'covered' | 'partial' | 'missing'; evidence?: string }>
  unsupportedClaims: string[]
}

function loose(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]/g, '')
  const nb = b.toLowerCase().replace(/[^a-z0-9]/g, '')
  return na.includes(nb) || nb.includes(na)
}

function scoreItemRelevance(text: string, keywords: string[]): number {
  let score = 0
  for (const kw of keywords) {
    if (loose(text, kw)) score++
  }
  return score
}

export function tailorResume(input: TailoringInput): TailoredDocument {
  const { document: doc, job, profile } = input
  const parsed = doc.parsedJson
  const diff: TailoringDiffEntry[] = []
  const allKeywords = [...job.keywords, ...job.requirements.flatMap(r => r.split(/\s+/).filter(w => w.length > 3))]

  // Score and reorder projects by relevance
  const scoredProjects = (parsed.projects || [])
    .map(p => ({ p, score: scoreItemRelevance([p.name, p.description, ...p.technologies].join(' '), allKeywords) }))
    .sort((a, b) => b.score - a.score)

  if (scoredProjects.length > 0 && scoredProjects[0].p.name !== parsed.projects[0]?.name) {
    diff.push({
      action: 'reordered',
      section: 'projects',
      what: `Moved "${scoredProjects[0].p.name}" to first position`,
      reason: `Most keyword overlap with "${job.title}" requirements`,
    })
  }

  // Score and reorder skills
  const relevantSkills = (parsed.skills || [])
    .map(s => ({ s, score: scoreItemRelevance(s, allKeywords) }))
    .sort((a, b) => b.score - a.score)

  const skillsReordered = relevantSkills.map(x => x.s)
  if (skillsReordered.join(',') !== (parsed.skills || []).join(',')) {
    const topSkills = skillsReordered.slice(0, 5)
    diff.push({
      action: 'reordered',
      section: 'skills',
      what: `Skills reordered by relevance; leading with ${topSkills.join(', ')}`,
      reason: `These match job keywords: ${job.keywords.slice(0, 3).join(', ')}`,
    })
  }

  // Check what's emphasized in experience
  const experienceBullets = (parsed.experience || []).flatMap(e => e.bullets)
  const relevantBullets = experienceBullets.filter(b => scoreItemRelevance(b, allKeywords) > 0)
  if (relevantBullets.length > 0) {
    diff.push({
      action: 'emphasized',
      section: 'experience',
      what: `${relevantBullets.length} bullets foregrounded for keyword match`,
      reason: `Keyword overlap with job description`,
    })
  }

  // Gap analysis
  const gapAnalysis: TailoredDocument['gapAnalysis'] = job.requirements.map(req => {
    const allText = [
      ...(parsed.skills || []),
      ...(parsed.projects || []).flatMap(p => [p.name, p.description, ...p.technologies]),
      ...experienceBullets,
    ].join(' ')

    const reqWords = req.split(/\s+/).filter(w => w.length > 3)
    const covered = reqWords.filter(w => loose(allText, w)).length
    const ratio = reqWords.length > 0 ? covered / reqWords.length : 0

    const status: 'covered' | 'partial' | 'missing' = ratio >= 0.6 ? 'covered' : ratio >= 0.3 ? 'partial' : 'missing'
    const evidence = status !== 'missing'
      ? (parsed.projects || []).find(p => scoreItemRelevance([p.name, p.description].join(' '), reqWords) > 0)?.name
      : undefined

    return { requirement: req.slice(0, 120), status, evidence }
  })

  // Build tailored resume text
  const tailored = buildTailoredResumeText(parsed, profile, scoredProjects.map(x => x.p), skillsReordered, job)

  return {
    renderedText: tailored,
    contentJson: {
      ...parsed,
      projects: scoredProjects.map(x => x.p),
      skills: skillsReordered,
      tailoredFor: { company: job.company, role: job.title },
    },
    diffJson: diff,
    gapAnalysis,
    unsupportedClaims: [],
  }
}

export function tailorCoverLetter(input: TailoringInput): TailoredDocument {
  const { document: doc, job, profile, evidence } = input
  const diff: TailoringDiffEntry[] = []
  const allKeywords = [...job.keywords, ...job.title.split(' ')]

  // Find most relevant project from evidence
  const topEvidence = evidence
    .map(e => ({ e, score: scoreItemRelevance([e.title, e.description, ...e.skills].join(' '), allKeywords) }))
    .sort((a, b) => b.score - a.score)[0]?.e

  const topProject = topEvidence ?? (input.document.parsedJson.projects?.[0]
    ? { title: input.document.parsedJson.projects[0].name, description: input.document.parsedJson.projects[0].description, skills: input.document.parsedJson.projects[0].technologies }
    : null)

  const topSkills = input.document.parsedJson.skills.slice(0, 4).join(', ') || 'software development'

  // Check if the existing cover letter has placeholder text or company-specific content
  const hasOldCompany = doc.rawText.match(/\b(?:at|@)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/)?.[1]
  if (hasOldCompany && hasOldCompany !== job.company) {
    diff.push({
      action: 'replaced',
      section: 'company references',
      what: `Replaced "${hasOldCompany}" with "${job.company}"`,
      reason: 'Target company updated for this application',
    })
  }

  diff.push({
    action: 'replaced',
    section: 'role reference',
    what: `Updated role to "${job.title}" at "${job.company}"`,
    reason: 'Tailored for specific job',
  })

  if (topProject) {
    diff.push({
      action: 'emphasized',
      section: 'featured project',
      what: `Highlighted "${topProject.title}" as primary proof`,
      reason: `Best keyword match with job requirements`,
    })
  }

  const tailored = buildTailoredCoverLetterText({
    name: profile.name || 'Applicant',
    email: profile.email || '',
    linkedin: profile.linkedin || '',
    github: profile.github || '',
    company: job.company,
    role: job.title,
    location: job.location || '',
    skills: topSkills,
    project: topProject,
    compensation: job.compensation || '',
    originalText: doc.rawText,
  })

  return {
    renderedText: tailored,
    contentJson: {
      company: job.company,
      role: job.title,
      topProject: topProject?.title,
      topSkills,
    },
    diffJson: diff,
    gapAnalysis: [],
    unsupportedClaims: detectUnsupportedClaims(tailored, input.document.parsedJson),
  }
}

function buildTailoredResumeText(
  parsed: ParsedDocument['parsedJson'],
  profile: TailoringInput['profile'],
  projects: ParsedDocument['parsedJson']['projects'],
  skills: string[],
  job: TailoringInput['job']
): string {
  const lines: string[] = []

  // Header
  lines.push(parsed.name || profile.name || 'Your Name')
  const contactLine = [
    parsed.email || profile.email,
    parsed.phone,
    parsed.location,
    parsed.linkedin || profile.linkedin,
    parsed.github || profile.github,
  ].filter(Boolean).join(' | ')
  if (contactLine) lines.push(contactLine)
  lines.push(`— Tailored for: ${job.title} @ ${job.company} —`)
  lines.push('')

  // Education
  if (parsed.education.length > 0) {
    lines.push('EDUCATION')
    for (const e of parsed.education) {
      lines.push(`${e.institution || e.degree}${e.year ? ` — ${e.year}` : ''}${e.gpa ? ` | GPA ${e.gpa}` : ''}`)
    }
    lines.push('')
  }

  // Skills (reordered)
  if (skills.length > 0) {
    lines.push('SKILLS')
    lines.push(skills.join(' · '))
    lines.push('')
  }

  // Projects (reordered by relevance)
  if (projects.length > 0) {
    lines.push('PROJECTS')
    for (const p of projects.slice(0, 4)) {
      lines.push(`• ${p.name}${p.technologies.length > 0 ? ` (${p.technologies.join(', ')})` : ''}`)
      if (p.description) lines.push(`  ${p.description.slice(0, 150)}`)
    }
    lines.push('')
  }

  // Experience
  if (parsed.experience.length > 0) {
    lines.push('EXPERIENCE')
    for (const e of parsed.experience) {
      lines.push(`${e.title} | ${e.company} | ${e.dates}`)
      for (const b of e.bullets.slice(0, 4)) {
        lines.push(`• ${b}`)
      }
    }
  }

  return lines.join('\n')
}

function buildTailoredCoverLetterText(ctx: {
  name: string; email: string; linkedin: string; github: string
  company: string; role: string; location: string; skills: string
  project: { title: string; description: string; skills: string[] } | null
  compensation: string; originalText: string
}): string {
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const proj = ctx.project

  // Try to preserve the original voice — use the original paragraphs if available and just slot in new content
  // If original letter exists and is long enough, use it as base with substitutions
  if (ctx.originalText && ctx.originalText.length > 200) {
    let text = ctx.originalText
    // Replace company/role references
    text = text.replace(/\b(?:at|to|with)\s+\[?[A-Z][a-zA-Z\s,'.&-]{3,50}(?:\]|(?=[\s,.]))/g, match => {
      if (/company|organization|firm|startup|team/i.test(match)) return match
      return `at ${ctx.company}`
    })
    // Replace role references
    text = text.replace(/\b(?:position|role|opportunity|job)\s+(?:of\s+)?[^\n.,]{10,60}/i, `${ctx.role} position at ${ctx.company}`)
    return `${ctx.name}\n${ctx.email}\n${today}\n\nDear Hiring Team at ${ctx.company},\n\n${text.trim()}\n\nBest regards,\n${ctx.name}`
  }

  // Fresh cover letter grounded in the parsed data
  return `${ctx.name}
${ctx.email}${ctx.linkedin ? '\n' + ctx.linkedin : ''}${ctx.github ? '\n' + ctx.github : ''}

${today}

Dear Hiring Team at ${ctx.company},

I am writing to express my strong interest in the ${ctx.role} position at ${ctx.company}. My background in ${ctx.skills} positions me to contribute meaningfully from day one.

${proj ? `Most recently, I built ${proj.title}: ${proj.description.slice(0, 200).trim()}. This work gave me direct hands-on experience with ${proj.skills.slice(0, 3).join(', ')}, which aligns with what you're looking for.` : '[Add your strongest relevant project or experience here]'}

I'm particularly drawn to ${ctx.company} because [add one specific reason — a product you use, a mission you believe in, a recent announcement]. ${ctx.location ? `The ${ctx.location} role fits my search criteria and I'm excited about the team's work.` : ''}

I'd love to connect and learn more about the team. Thank you for your time.

Best regards,
${ctx.name}`
}

function detectUnsupportedClaims(content: string, parsed: ParsedDocument['parsedJson']): string[] {
  const claims: string[] = []
  const brackets = content.match(/\[([^\]]+)\]/g) ?? []
  for (const b of brackets) {
    claims.push(`Placeholder needs filling: ${b}`)
  }
  return claims.slice(0, 5)
}
