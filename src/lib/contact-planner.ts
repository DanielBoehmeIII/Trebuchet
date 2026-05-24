import type { ContactSearchPlan, ContactSearchQuery, ContactType } from './generation-context'

function extractTeamKeywords(roleTitle: string): string[] {
  const lower = roleTitle.toLowerCase()
  const kws: string[] = []

  if (/backend|back.end/.test(lower))              kws.push('Backend Engineer', 'Backend')
  if (/frontend|front.end/.test(lower))            kws.push('Frontend Engineer', 'Frontend')
  if (/full.?stack/.test(lower))                   kws.push('Software Engineer', 'Full Stack')
  if (/ml|machine.?learning|ai|deep.?learning/.test(lower)) kws.push('ML Engineer', 'AI Engineer', 'Machine Learning')
  if (/mobile|ios/.test(lower))                    kws.push('iOS Engineer', 'Mobile Engineer')
  if (/android/.test(lower))                       kws.push('Android Engineer', 'Mobile Engineer')
  if (/data\s+engineer|data\s+infra/.test(lower))  kws.push('Data Engineer')
  if (/data\s+sci/.test(lower))                    kws.push('Data Scientist')
  if (/infra|devops|platform|sre/.test(lower))     kws.push('Infrastructure Engineer', 'Platform Engineer', 'DevOps', 'SRE')
  if (/security/.test(lower))                      kws.push('Security Engineer')
  if (/graphics|rendering/.test(lower))            kws.push('Graphics Engineer')

  if (kws.length === 0) kws.push('Software Engineer', 'Engineer')
  return kws
}

export function generateContactSearchPlan(
  company: string,
  roleTitle: string,
): ContactSearchPlan {
  const q = (s: string) => `"${s}"`
  const teamKws = extractTeamKeywords(roleTitle)
  const queries: ContactSearchQuery[] = []

  // 1. Hiring Manager — highest authority
  queries.push({
    query: `${q(company)} "Hiring Manager" ${teamKws[0]}`.trim(),
    contactType: 'hiring_manager',
    platform: 'linkedin',
    priority: 1,
    confidence: 55,
    rationale: `Search LinkedIn for "${company}" + "Hiring Manager" to find the person with direct authority for the ${roleTitle} role.`,
  })

  // 2. Engineering Manager
  queries.push({
    query: `${q(company)} "Engineering Manager" ${teamKws[0]}`.trim(),
    contactType: 'engineering_manager',
    platform: 'linkedin',
    priority: 2,
    confidence: 62,
    rationale: `Engineering Managers at ${company} typically make hiring decisions for ${roleTitle}. Check profile for team alignment.`,
  })

  // 3. Recruiter / Talent Acquisition — fastest path to get flagged
  queries.push({
    query: `${q(company)} recruiter "talent acquisition" OR "technical recruiter"`,
    contactType: 'recruiter',
    platform: 'linkedin',
    priority: 3,
    confidence: 78,
    rationale: `Technical recruiters at ${company} can flag your application. Search LinkedIn for "${company} Recruiter" or "Talent Acquisition ${company}".`,
  })
  queries.push({
    query: `site:linkedin.com ${q(company)} recruiter`,
    contactType: 'recruiter',
    platform: 'google',
    priority: 3,
    confidence: 65,
    rationale: `Google can surface ${company} recruiter profiles with public LinkedIn URLs.`,
  })

  // 4. PM / Product — for context + warm intro
  queries.push({
    query: `${q(company)} "Product Manager" OR "PM" ${teamKws[0]}`,
    contactType: 'pm',
    platform: 'linkedin',
    priority: 4,
    confidence: 45,
    rationale: `Product Managers at ${company} can give context on what the team builds and refer you to engineering.`,
  })

  // 5. SWE peers — for referrals
  for (const kw of teamKws.slice(0, 2)) {
    queries.push({
      query: `${q(company)} ${q(kw)}`,
      contactType: 'swe_peer',
      platform: 'linkedin',
      priority: 5,
      confidence: 50,
      rationale: `Find ${kw}s at ${company} who can provide a warm referral. A peer referral meaningfully increases chances.`,
    })
  }

  return {
    company,
    role: roleTitle,
    searchQueries: queries.sort((a, b) => a.priority - b.priority),
  }
}

export const CONTACT_TYPE_LABELS: Record<ContactType, string> = {
  hiring_manager:     'Hiring Manager',
  engineering_manager:'Engineering Manager',
  recruiter:          'Recruiter',
  pm:                 'Product Manager',
  swe_peer:           'SWE Peer',
}

export const CONTACT_TYPE_CONFIDENCE_NOTES: Record<ContactType, string> = {
  hiring_manager:     'Highest hiring authority. Verify role alignment before reaching out.',
  engineering_manager:'Likely direct decision-maker. Check team page to confirm scope.',
  recruiter:          'Fastest path to get application flagged. Recruiters handle initial screening.',
  pm:                 'Useful for product context and warm intro to engineering.',
  swe_peer:           'Peer referral can carry significant weight. Confirm they still work there.',
}
