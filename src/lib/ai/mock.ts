import type { AIProvider, GenerateRequest, GenerateResponse, GenerationData } from './types'

export function buildCoverLetter(data: GenerationData): string {
  const { job, profile, resume, evidence } = data
  const name = profile.name || 'Applicant'
  const topSkills = resume.skills.slice(0, 4).join(', ') || 'relevant technical skills'
  const topEvidence = evidence.slice(0, 2)
  const evidenceBullets = topEvidence.length
    ? topEvidence.map(e => `• ${e.title}: ${e.description.slice(0, 120)}`).join('\n')
    : '• [Add your strongest project or achievement here]'

  return `Dear Hiring Team at ${job.company},

I am writing to express my enthusiasm for the ${job.title} position${job.employmentType ? ` (${job.employmentType})` : ''} at ${job.company}. With a background in ${topSkills}, I am confident I can contribute meaningfully to your team from day one.

${topEvidence.length > 0 ? `My recent work demonstrates the kind of hands-on experience this role demands:

${evidenceBullets}` : '[Add 2-3 specific achievements from your resume here]'}

The ${job.title} role aligns with my background in ${topSkills} and my goal of ${profile.targetRoles.length ? `building expertise in ${profile.targetRoles[0]}` : 'growing as a developer and contributor'}.

${job.keywords.length > 0 ? `I bring practical experience with ${job.keywords.slice(0, 5).join(', ')}, which map directly to your listed requirements.` : ''}

I would love the opportunity to discuss how my background fits what you are building. Thank you for your time and consideration.

Best regards,
${name}
${profile.email ? profile.email : ''}
${profile.linkedin ? profile.linkedin : ''}
${profile.github ? profile.github : ''}`
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function buildMessage(data: GenerationData): string {
  const { job, profile, resume, evidence } = data
  const name = profile.name || 'Applicant'
  const topSkill = resume.skills[0] || 'software development'
  const topProject = evidence[0]?.title || 'projects showcasing relevant skills'

  return `Hi there,

I saw the ${job.title} role at ${job.company} and wanted to reach out. I'm a ${profile.targetRoles[0] || 'developer'} with hands-on experience in ${topSkill}${evidence.length > 0 ? `. Most recently I worked on ${topProject}` : ''}.

Would you have 15 minutes to chat this week? Happy to share more about my background or answer any questions.

Thanks,
${name}
${profile.linkedin ? profile.linkedin : ''}`
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function buildResumeNotes(data: GenerationData): string {
  const { job, resume } = data
  const matched = job.keywords.filter(kw =>
    resume.skills.some(s => s.toLowerCase().includes(kw.toLowerCase()) || kw.toLowerCase().includes(s.toLowerCase()))
  )
  const unmatched = job.keywords.filter(kw => !matched.includes(kw))

  const lines: string[] = [
    `# Resume Tailoring Notes for ${job.title} @ ${job.company}`,
    '',
    `## Best variant: ${resume.name} (${resume.targetCluster})`,
    '',
    '## Skills to emphasize:',
    ...matched.map(s => `- ✅ ${s} — already in your resume, lead with it`),
    ...unmatched.slice(0, 3).map(s => `- ⚠️  ${s} — mention any exposure, even coursework`),
    '',
    '## Suggested bullet emphasis:',
    '- Lead each bullet with a strong action verb + metric where possible',
    '- Mirror the exact job description language for ATS matching',
    `- Highlight any ${job.employmentType === 'internship' ? 'internship or school projects' : 'production or shipped work'} first`,
    '',
    '## What NOT to add:',
    '- Do not fabricate experience you do not have',
    '- Do not claim skills you cannot discuss in an interview',
    '- Remove bullets not relevant to this specific role',
  ]
  return lines.join('\n')
}

export function buildContactSuggestions(data: GenerationData): Array<{
  role: string
  company: string
  channel: string
  confidence: number
  rationale: string
}> {
  const { job } = data
  return [
    {
      role: 'Engineering Manager',
      company: job.company,
      channel: 'linkedin',
      confidence: 60,
      rationale: `Search LinkedIn for "${job.company} Engineering Manager" — most likely to have hiring authority for ${job.title} role.`,
    },
    {
      role: 'Recruiter / Talent Acquisition',
      company: job.company,
      channel: 'linkedin',
      confidence: 75,
      rationale: `Search "${job.company} Recruiter" on LinkedIn. Fastest path to getting your application flagged.`,
    },
    {
      role: 'Software Engineer (team peer)',
      company: job.company,
      channel: 'linkedin',
      confidence: 45,
      rationale: `Find someone already on the team. A warm referral from a peer carries significant weight.`,
    },
  ]
}

export class MockProvider implements AIProvider {
  isAvailable() { return true }
  name() { return 'mock' }
  modelName() { return 'mock' }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    await new Promise(r => setTimeout(r, 120))
    if (!['cover_letter', 'message', 'resume_notes'].includes(req.task)) {
      return { content: `[Mock output for task: ${req.task}]\n\n${req.userInput}`, provider: 'mock' }
    }
    try {
      const data: GenerationData = JSON.parse(req.userInput)
      let content = ''
      if (req.task === 'cover_letter') content = buildCoverLetter(data)
      else if (req.task === 'message') content = buildMessage(data)
      else if (req.task === 'resume_notes') content = buildResumeNotes(data)
      else content = `[Mock output for task: ${req.task}]\n\nInput data received. Add a real AI provider in Settings to generate actual content.`
      return { content, provider: 'mock' }
    } catch {
      return { content: req.userInput, provider: 'mock', error: 'Failed to parse input' }
    }
  }
}
