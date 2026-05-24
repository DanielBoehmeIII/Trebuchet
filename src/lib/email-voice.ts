import type { EmailVoiceProfile, ContactType } from './generation-context'

export interface EmailGenerationInput {
  contactType: ContactType
  contactName?: string
  profile: {
    name: string
    email: string
    linkedin?: string
    github?: string
    targetRoles?: string[]
  }
  job: {
    title: string
    company: string
    url?: string | null
  }
  topProjects: Array<{
    title: string
    skills: string[]
    matchReason: string
  }>
  topSkills: string[]
  voiceProfile?: EmailVoiceProfile
}

export interface GeneratedEmail {
  contactType: ContactType
  subject: string
  body: string
  wordCount: number
}

const GREETING_MAP: Record<ContactType, string> = {
  hiring_manager:      'Hi',
  engineering_manager: 'Hi',
  recruiter:           'Hi',
  pm:                  'Hi',
  swe_peer:            'Hey',
}

function applyVoice(text: string, voice?: EmailVoiceProfile): string {
  if (!voice) return text
  if (voice.contractions) {
    return text
      .replace(/\bI am\b/g, "I'm")
      .replace(/\bI have\b/g, "I've")
      .replace(/\bI would\b/g, "I'd")
  }
  return text
    .replace(/\bI'm\b/g, 'I am')
    .replace(/\bI've\b/g, 'I have')
    .replace(/\bI'd\b/g, 'I would')
}

function trimToWordCount(text: string, maxWords: number): string {
  const words = text.split(/\s+/)
  if (words.length <= maxWords) return text
  const trimmed = words.slice(0, maxWords).join(' ')
  const lastPeriod = trimmed.lastIndexOf('.')
  return lastPeriod > trimmed.length * 0.7
    ? trimmed.slice(0, lastPeriod + 1)
    : trimmed + '.'
}

export function generateOutreachEmail(input: EmailGenerationInput): GeneratedEmail {
  const { contactType, contactName, profile, job, topProjects, topSkills, voiceProfile } = input

  const rawGreeting = voiceProfile?.greetingStyle
    ? (voiceProfile.greetingStyle.charAt(0).toUpperCase() + voiceProfile.greetingStyle.slice(1))
    : GREETING_MAP[contactType]
  const addressee    = contactName ? ` ${contactName},` : ','
  const signoff      = voiceProfile?.signoffStyle ?? 'Best'
  const topProject   = topProjects[0]
  const roleLine     = `${job.title} at ${job.company}`
  const skillSnippet = topSkills.slice(0, 3).join(', ') || 'software engineering'
  const projectLine  = topProject
    ? `I most recently built ${topProject.title}${topProject.skills.length > 0 ? ` (${topProject.skills.slice(0, 3).join(', ')})` : ''}`
    : ''

  let subject = ''
  let body = ''

  if (contactType === 'hiring_manager' || contactType === 'engineering_manager') {
    subject = `${roleLine} — ${profile.name}`
    body = `${rawGreeting}${addressee}

I saw the ${roleLine} opening and wanted to reach out directly. My background is in ${skillSnippet}${projectLine ? `, and ${projectLine} — directly relevant to this role.` : '.'}

${projectLine ? '' : 'My strongest work is already in my attached resume, so I kept this short rather than restating it here.\n\n'}I would welcome a 15-minute call to talk through the role and see if it could be a fit.

${signoff},
${profile.name}
${profile.email}${profile.linkedin ? '\n' + profile.linkedin : ''}`
  } else if (contactType === 'recruiter') {
    subject = `Interested in ${job.title} at ${job.company}`
    body = `${rawGreeting}${addressee}

I am interested in the ${roleLine} and wanted to reach out. I have hands-on experience in ${skillSnippet}${topProject ? `, and I recently built ${topProject.title}` : ''}.

Could you point me toward the hiring manager, or let me know the best way to apply?

${signoff},
${profile.name}
${profile.email}${profile.linkedin ? '\n' + profile.linkedin : ''}`
  } else if (contactType === 'pm') {
    subject = `${roleLine} — Quick question`
    body = `${rawGreeting}${addressee}

I am exploring the ${roleLine} and wanted to understand the product better before applying. My background is in ${skillSnippet}${topProject ? `, most recently building ${topProject.title}` : ''}.

Would you be open to a brief chat about what problems the team is solving?

${signoff},
${profile.name}
${profile.email}${profile.linkedin ? '\n' + profile.linkedin : ''}`
  } else {
    // swe_peer
    subject = `Engineer at ${job.company} — quick question`
    body = `${rawGreeting}${addressee}

I noticed you work at ${job.company} and wanted to reach out. I am applying for the ${job.title} role and would love to hear what the engineering team is like.

My background is in ${skillSnippet}${topProject ? `, and I recently worked on ${topProject.title}` : ''}. Any insight would be appreciated.

${signoff},
${profile.name}
${profile.linkedin ? profile.linkedin : profile.email}`
  }

  body = applyVoice(body.replace(/\n{3,}/g, '\n\n').trim(), voiceProfile)
  body = trimToWordCount(body, 180)

  return {
    contactType,
    subject,
    body,
    wordCount: body.split(/\s+/).filter(Boolean).length,
  }
}

export function generateAllEmailTypes(
  input: Omit<EmailGenerationInput, 'contactType'>
): GeneratedEmail[] {
  const types: ContactType[] = ['hiring_manager', 'engineering_manager', 'recruiter', 'pm', 'swe_peer']
  return types.map(contactType => generateOutreachEmail({ ...input, contactType }))
}
