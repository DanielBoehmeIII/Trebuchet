export interface ScoringInput {
  job: {
    title: string
    employmentType: string | null
    requirements: string[]
    keywords: string[]
    compensation: string | null
    location: string | null
    description?: string
  }
  profile: {
    targetRoles: string[]
    preferredJobTypes: string[]
    constraints: {
      allowUnpaid?: boolean
      remoteOnly?: boolean
      location?: string
    }
  }
  resumeSkills: string[]
}

export interface FitScore {
  profileFit: number
  skillCoverage: number
  urgency: number
  effort: number
  payoff: number
  totalScore: number
  explanation: string
  matchedSkills: string[]
  missingSkills: string[]
  suggestedAngle: string
}

function loose(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9]/g, '')
  const nb = b.toLowerCase().replace(/[^a-z0-9]/g, '')
  return na.includes(nb) || nb.includes(na)
}

export function scoreJob(input: ScoringInput): FitScore {
  const { job, profile, resumeSkills } = input
  const reasons: string[] = []

  // Profile Fit
  let profileFit = 40

  for (const role of profile.targetRoles) {
    if (loose(job.title, role)) {
      profileFit += 25
      reasons.push(`Title matches target: "${role}"`)
      break
    }
  }

  // internship keyword match for target role
  if (/intern/i.test(job.title) && profile.preferredJobTypes.some(t => /intern/i.test(t))) {
    profileFit += 15
    reasons.push('Internship role matches preference')
  }

  if (job.employmentType && profile.preferredJobTypes.some(t => loose(t, job.employmentType!))) {
    profileFit += 10
    reasons.push(`Employment type matches: ${job.employmentType}`)
  }

  if (job.location) {
    const loc = job.location.toLowerCase()
    if (loc.includes('remote')) {
      profileFit += 10
      reasons.push('Remote option available')
    } else if (profile.constraints?.location && loose(loc, profile.constraints.location)) {
      profileFit += 8
      reasons.push('Location match')
    }
  }

  // Penalize seniority
  if (/\b(?:senior|sr\.|lead|principal|staff|director|head\s+of|vp\s+of)\b/i.test(job.title)) {
    profileFit -= 20
    reasons.push('Over-leveled: senior/lead title')
  }

  // Penalize unpaid
  if (job.compensation === 'Unpaid' && !profile.constraints?.allowUnpaid) {
    profileFit -= 25
    reasons.push('Unpaid (filtered by constraints)')
  }

  profileFit = Math.max(0, Math.min(100, profileFit))

  // Skill Coverage
  let skillCoverage = 15
  const matchedSkills: string[] = []
  const unmatchedSkills: string[] = []

  if (job.keywords.length > 0) {
    for (const kw of job.keywords) {
      if (resumeSkills.some(s => loose(s, kw))) {
        matchedSkills.push(kw)
      } else {
        unmatchedSkills.push(kw)
      }
    }
    skillCoverage = Math.round((matchedSkills.length / job.keywords.length) * 80) + 15
    if (matchedSkills.length) reasons.push(`Skills covered: ${matchedSkills.slice(0, 4).join(', ')}`)
    if (unmatchedSkills.length) reasons.push(`Skill gaps: ${unmatchedSkills.slice(0, 3).join(', ')}`)
  }

  // Also check requirements
  let reqsMet = 0
  for (const req of job.requirements) {
    if (resumeSkills.some(s => loose(req, s))) reqsMet++
  }
  if (job.requirements.length > 0) {
    const reqCov = (reqsMet / job.requirements.length) * 20
    skillCoverage = Math.min(100, skillCoverage + reqCov)
  }

  skillCoverage = Math.max(0, Math.min(100, Math.round(skillCoverage)))

  // Urgency — static for now, would factor in posting date
  const urgency = job.compensation && job.compensation !== 'Unpaid' ? 70 : 55

  // Effort (higher = more effort, shown inverted in score)
  let effort = 50
  if (job.requirements.length >= 10) { effort += 20; reasons.push('High requirement count') }
  if (job.requirements.length <= 3) { effort -= 15; reasons.push('Low requirement count') }
  if (/cover letter/i.test(job.description ?? '')) { effort += 10; reasons.push('Cover letter required') }
  effort = Math.max(0, Math.min(100, effort))

  // Payoff
  let payoff = 45
  if (job.compensation && job.compensation !== 'Unpaid') { payoff += 20; reasons.push('Paid position') }
  if (/intern/i.test(job.employmentType ?? '') || /intern/i.test(job.title)) {
    payoff += 15
    reasons.push('Internship — high career ROI')
  }
  if (/remote/i.test(job.location ?? '')) { payoff += 10; reasons.push('Remote flexibility') }
  payoff = Math.max(0, Math.min(100, payoff))

  const totalScore = Math.round(
    profileFit * 0.30 +
    skillCoverage * 0.35 +
    urgency * 0.10 +
    (100 - effort) * 0.10 +
    payoff * 0.15
  )

  return {
    profileFit,
    skillCoverage,
    urgency,
    effort,
    payoff,
    totalScore,
    explanation: reasons.join('. '),
    matchedSkills,
    missingSkills: unmatchedSkills,
    suggestedAngle: matchedSkills.length
      ? `Lead with ${matchedSkills.slice(0, 4).join(', ')} and back it with concrete project or internship evidence.`
      : 'Lead with the closest project evidence and be direct about gaps.',
  }
}

export function pickBestResume(
  job: ScoringInput['job'],
  resumes: Array<{ id: string; targetCluster: string; skills: string[] }>
): string | null {
  if (!resumes.length) return null
  let best = resumes[0]
  let bestScore = 0
  for (const r of resumes) {
    const score = scoreJob({ job, profile: { targetRoles: [], preferredJobTypes: [], constraints: {} }, resumeSkills: r.skills }).skillCoverage
    if (score > bestScore) { bestScore = score; best = r }
  }
  return best.id
}
