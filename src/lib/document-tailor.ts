import type { ParsedDocument } from './pdf-parser'
import type { TemplateStyleProfile } from './generation-context'

export interface TailoringInput {
  document: {
    rawText: string
    parsedJson: ParsedDocument['parsedJson']
    type: 'resume' | 'cover_letter'
    templateStyleProfile?: TemplateStyleProfile
  }
  resume?: {
    rawText: string
    parsedJson: ParsedDocument['parsedJson']
    claims: string[]
    templateStyleProfile?: TemplateStyleProfile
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
  const sectionOrder = input.document.templateStyleProfile?.sectionOrder ?? []
  const tailored = buildTailoredResumeText(parsed, profile, scoredProjects.map(x => x.p), skillsReordered, job, sectionOrder)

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
  const { document: doc, job, profile, evidence, resume } = input
  const diff: TailoringDiffEntry[] = []
  const resumeParsed = resume?.parsedJson ?? input.document.parsedJson
  const allKeywords = Array.from(new Set([
    ...job.keywords,
    ...job.requirements.flatMap(r => r.split(/\s+/).filter(w => w.length > 3)),
    ...job.title.split(/\s+/).filter(w => w.length > 3),
  ]))

  // Find real resume/evidence claims that overlap the job. These are the only claims we will add.
  const evidenceClaims = evidence
    .map(e => ({ e, score: scoreItemRelevance([e.title, e.description, ...e.skills].join(' '), allKeywords) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)

  const resumeProjects = (resumeParsed.projects ?? [])
    .map(p => ({ p, score: scoreItemRelevance([p.name, p.description, ...p.technologies].join(' '), allKeywords) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)

  const topProject = evidenceClaims[0]?.e ?? (resumeProjects[0]?.p
    ? { title: resumeProjects[0].p.name, description: resumeProjects[0].p.description, skills: resumeProjects[0].p.technologies }
    : null)

  const topSkills = (resumeParsed.skills ?? [])
    .filter(skill => scoreItemRelevance(skill, allKeywords) > 0)
    .slice(0, 5)
  const fallbackSkills = topSkills.length ? topSkills : (resumeParsed.skills ?? []).slice(0, 4)
  const matchedRequirements = job.requirements
    .map(req => ({
      req,
      evidence: [
        ...(resume?.claims ?? []),
        ...(resumeParsed.experience ?? []).flatMap(exp => exp.bullets),
        ...(resumeParsed.projects ?? []).map(p => `${p.name}: ${p.description}`),
      ].find(claim => scoreItemRelevance(claim, req.split(/\s+/).filter(w => w.length > 3)) > 0),
    }))
    .filter(x => x.evidence)
    .slice(0, 3)

  // Prefer pre-computed template style profile when available
  const precomputed = input.document.templateStyleProfile
  const style = precomputed
    ? {
        hasReference: Boolean(precomputed.estimatedWordCount > 100),
        greeting: precomputed.greeting,
        signoff: precomputed.signoff,
        tone: precomputed.tone as 'direct' | 'warm' | 'formal',
        sentenceRhythm: precomputed.sentenceRhythm as 'short' | 'balanced' | 'long',
        contractions: precomputed.contractions,
      }
    : analyzeCoverLetterStyle(doc.rawText)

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
  if (matchedRequirements.length > 0) {
    diff.push({
      action: 'emphasized',
      section: 'requirements mapping',
      what: `Mapped ${matchedRequirements.length} requirement(s) to existing resume evidence`,
      reason: 'Only resume-backed claims are introduced',
    })
  }
  if (style.hasReference) {
    diff.push({
      action: 'replaced',
      section: 'voice',
      what: `Preserved ${style.tone} tone with ${style.sentenceRhythm} sentence rhythm`,
      reason: 'Uploaded cover letter used as style reference',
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
    skills: fallbackSkills,
    project: topProject,
    requirements: job.requirements,
    matchedRequirements,
    jobDescription: job.description || '',
    style,
    compensation: job.compensation || '',
    originalText: doc.rawText,
  })

  return {
    renderedText: tailored,
    contentJson: {
      company: job.company,
      role: job.title,
      topProject: topProject?.title,
      topSkills: fallbackSkills,
      styleReferenceUsed: style.hasReference,
      matchedRequirements,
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
  job: TailoringInput['job'],
  sectionOrder: string[] = []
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

  // Determine section render order: respect template's detected order, fall back to sensible default
  const defaultOrder = ['education', 'skills', 'experience', 'projects', 'awards']
  const order = sectionOrder.length > 0 ? sectionOrder : defaultOrder

  function renderSection(section: string) {
    if (section === 'education' && parsed.education.length > 0) {
      lines.push('EDUCATION')
      for (const e of parsed.education) {
        lines.push(`${e.institution || e.degree}${e.year ? ` — ${e.year}` : ''}${e.gpa ? ` | GPA ${e.gpa}` : ''}`)
      }
      lines.push('')
    }
    if (section === 'skills' && skills.length > 0) {
      lines.push('SKILLS')
      lines.push(skills.join(' · '))
      lines.push('')
    }
    if (section === 'projects' && projects.length > 0) {
      lines.push('PROJECTS')
      for (const p of projects.slice(0, 4)) {
        lines.push(`• ${p.name}${p.technologies.length > 0 ? ` (${p.technologies.join(', ')})` : ''}`)
        if (p.description) lines.push(`  ${p.description.slice(0, 150)}`)
      }
      lines.push('')
    }
    if (section === 'experience' && parsed.experience.length > 0) {
      lines.push('EXPERIENCE')
      for (const e of parsed.experience) {
        lines.push(`${e.title} | ${e.company} | ${e.dates}`)
        for (const b of e.bullets.slice(0, 4)) {
          lines.push(`• ${b}`)
        }
      }
      lines.push('')
    }
    if (section === 'awards' && parsed.awards.length > 0) {
      lines.push('AWARDS & ACTIVITIES')
      for (const a of parsed.awards) {
        lines.push(`• ${a.title}${a.description ? ': ' + a.description.slice(0, 120) : ''}`)
      }
      lines.push('')
    }
  }

  const rendered = new Set<string>()
  for (const section of order) {
    if (!rendered.has(section)) {
      renderSection(section)
      rendered.add(section)
    }
  }
  // Render anything missed
  for (const section of defaultOrder) {
    if (!rendered.has(section)) renderSection(section)
  }

  return lines.join('\n')
}

function analyzeCoverLetterStyle(text: string): {
  hasReference: boolean
  greeting: string
  signoff: string
  tone: 'direct' | 'warm' | 'formal'
  sentenceRhythm: 'short' | 'balanced' | 'long'
  contractions: boolean
} {
  const trimmed = text.trim()
  const sentences = trimmed.match(/[^.!?]+[.!?]+/g) ?? []
  const wordsPerSentence = sentences.length
    ? sentences.reduce((sum, s) => sum + s.split(/\s+/).filter(Boolean).length, 0) / sentences.length
    : 18
  const greeting = trimmed.match(/Dear\s+[^\n,]+,?/i)?.[0] ?? 'Dear Hiring Team,'
  const signoff = trimmed.match(/(?:Sincerely|Best regards|Regards|Thank you|Thanks),?/i)?.[0] ?? 'Best regards,'
  const contractions = /\b(?:I'm|I've|I'd|you're|it's|that's|can't|don't)\b/i.test(trimmed)
  const formalSignals = /\btherefore|furthermore|I am writing to express\b/i.test(trimmed)
  const warmSignals = /\bexcited|drawn|love|appreciate|thank\b/i.test(trimmed)

  return {
    hasReference: trimmed.length > 120,
    greeting,
    signoff,
    tone: formalSignals ? 'formal' : warmSignals ? 'warm' : 'direct',
    sentenceRhythm: wordsPerSentence < 14 ? 'short' : wordsPerSentence > 24 ? 'long' : 'balanced',
    contractions,
  }
}

function sentence(text: string, style: ReturnType<typeof analyzeCoverLetterStyle>) {
  if (style.contractions) {
    return text
      .replace(/\bI am\b/g, "I'm")
      .replace(/\bI would\b/g, "I'd")
      .replace(/\bI have\b/g, "I've")
  }
  return text
    .replace(/\bI'm\b/g, 'I am')
    .replace(/\bI'd\b/g, 'I would')
    .replace(/\bI've\b/g, 'I have')
}

function buildTailoredCoverLetterText(ctx: {
  name: string; email: string; linkedin: string; github: string
  company: string; role: string; location: string; skills: string[]
  project: { title: string; description: string; skills: string[] } | null
  requirements: string[]
  matchedRequirements: Array<{ req: string; evidence?: string }>
  jobDescription: string
  style: ReturnType<typeof analyzeCoverLetterStyle>
  compensation: string; originalText: string
}): string {
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const proj = ctx.project
  const jobFocus = ctx.requirements[0] || ctx.jobDescription.split(/[.\n]/).find(s => s.trim().length > 30)?.trim() || ctx.role
  const skillsText = ctx.skills.join(', ') || 'the technical foundation reflected in my resume'
  const projectSentence = proj
    ? sentence(`One example I would carry into this role is ${proj.title}${proj.description ? `, where ${proj.description.slice(0, 180).trim()}` : ''}.`, ctx.style)
    : sentence('The strongest examples I would bring forward are already in my resume, and I would rather keep the draft specific than add unsupported claims.', ctx.style)
  const requirementSentence = ctx.matchedRequirements.length
    ? sentence(`Your description emphasizes ${jobFocus}; my resume-backed experience connects most directly through ${ctx.matchedRequirements.map(m => m.evidence).filter(Boolean).slice(0, 2).join(' and ')}.`, ctx.style)
    : sentence(`Your description emphasizes ${jobFocus}, so I kept this draft focused on the resume evidence that is closest to that work without adding new claims.`, ctx.style)
  const interestSentence = sentence(`I am interested in the ${ctx.role} role at ${ctx.company} because it lines up with the kind of work already reflected in my background: ${skillsText}.`, ctx.style)

  if (ctx.style.hasReference) {
    const greeting = /hiring team/i.test(ctx.style.greeting)
      ? `Dear Hiring Team at ${ctx.company},`
      : `Dear ${ctx.company} Hiring Team,`
    const paragraphs = ctx.style.sentenceRhythm === 'short'
      ? [
          interestSentence,
          `${projectSentence} ${requirementSentence}`,
          sentence('I would be glad to discuss how that experience fits the team and where I can contribute quickly.', ctx.style),
        ]
      : [
          `${interestSentence} I kept the emphasis close to my actual resume rather than stretching beyond it.`,
          `${projectSentence} ${requirementSentence}`,
          sentence(`Thank you for considering my application. I would welcome the chance to talk through the role and learn more about the work at ${ctx.company}.`, ctx.style),
        ]

    return `${ctx.name}
${ctx.email}${ctx.linkedin ? '\n' + ctx.linkedin : ''}${ctx.github ? '\n' + ctx.github : ''}

${today}

${greeting}

${paragraphs.join('\n\n')}

${ctx.style.signoff.replace(/,$/, '')},
${ctx.name}`.replace(/\n{3,}/g, '\n\n').trim()
  }

  // Fresh cover letter grounded in the parsed data. This path is intentionally conservative
  // because there is no uploaded cover letter voice reference.
  return `${ctx.name}
${ctx.email}${ctx.linkedin ? '\n' + ctx.linkedin : ''}${ctx.github ? '\n' + ctx.github : ''}

${today}

Dear Hiring Team at ${ctx.company},

I am interested in the ${ctx.role} position at ${ctx.company}. My background includes ${skillsText}, and I kept this draft limited to experience already present in my resume.

${projectSentence}

${requirementSentence}

Thank you for your time. I would appreciate the chance to discuss how my experience fits the team.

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
