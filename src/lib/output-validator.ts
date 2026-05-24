export interface ValidationIssue {
  severity: 'error' | 'warning'
  code: string
  message: string
}

export interface OutputValidationResult {
  valid: boolean
  issues: ValidationIssue[]
  canRetry: boolean
}

export interface ValidationContext {
  applicantName: string
  applicantEmail: string
  company: string
  role: string
  evidenceTitles: string[]
  profileLinks?: string[]
}

// ── Known hallucination signals ─────────────────────────────────────────────

const KNOWN_FAKE_FIRST_NAMES = [
  'alex', 'john', 'jane', 'michael', 'sarah', 'emily', 'david', 'jessica',
  'applicant', 'candidate',
]

const KNOWN_FAKE_EMAIL_PATTERNS = [
  /example\.com/i,
  /yourname@/i,
  /your\.email/i,
  /name@email/i,
  /applicant@/i,
  /test@test\./i,
  /user@example/i,
]

const BRACKET_PLACEHOLDER_RE = /\[([^\]]{1,80})\]/g

const DEMO_COMPANIES = [
  'stripe', 'airbnb', 'pinterest', 'snap', 'snapchat', 'twitter', 'x corp',
  'demo company', 'example corp', 'acme', 'your company',
]

const GENERIC_FLUFF: Array<[RegExp, string]> = [
  [/\bI admire your company\b/i,           'I admire your company'],
  [/\bpassionate about your mission\b/i,    'passionate about your mission'],
  [/\byour company['']?s vision\b/i,        "your company's vision"],
  [/\bmake a difference\b/i,               'make a difference'],
  [/\bfast-?paced environment\b/i,         'fast-paced environment'],
  [/\bI am a team player\b/i,              'I am a team player'],
  [/\bdynamic team\b/i,                    'dynamic team'],
  [/\bseeks to leverage\b/i,               'seeks to leverage'],
]

// ── Main validator ──────────────────────────────────────────────────────────

export function validateGeneratedOutput(
  output: string,
  ctx: ValidationContext
): OutputValidationResult {
  const issues: ValidationIssue[] = []
  const lower = output.toLowerCase()

  // 1. Bracket placeholders
  const brackets = Array.from(output.matchAll(BRACKET_PLACEHOLDER_RE))
  for (const m of brackets.slice(0, 3)) {
    issues.push({ severity: 'error', code: 'placeholder', message: `Unfilled placeholder: ${m[0]}` })
  }

  // 2. "the employer" / "the company" generic
  if (/\bthe employer\b/i.test(output)) {
    issues.push({ severity: 'error', code: 'generic_employer', message: 'Contains "the employer" instead of the actual company name.' })
  }

  // 3. Fake email domains
  for (const pattern of KNOWN_FAKE_EMAIL_PATTERNS) {
    if (pattern.test(output)) {
      issues.push({ severity: 'error', code: 'fake_email_domain', message: `Output contains a placeholder email pattern (${pattern.source}).` })
      break
    }
  }

  // 4. Fake names — only check if we know the real name
  const applicantFirst = ctx.applicantName.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  if (applicantFirst && applicantFirst.length >= 2) {
    for (const fake of KNOWN_FAKE_FIRST_NAMES) {
      if (fake !== applicantFirst && lower.includes(fake) && output.length > 200) {
        // Likely a fake signature if the fake name appears near end of document
        const tail = lower.slice(-400)
        if (tail.includes(fake)) {
          issues.push({
            severity: 'error',
            code: 'fake_name',
            message: `Possible fake name "${fake}" detected near signature. Expected "${ctx.applicantName}".`,
          })
          break
        }
      }
    }
  }

  // 5. Applicant name should appear in longer documents
  if (output.length > 300 && applicantFirst && !lower.includes(applicantFirst)) {
    issues.push({
      severity: 'warning',
      code: 'name_missing',
      message: `Applicant name "${ctx.applicantName}" not found in output.`,
    })
  }

  // 6. Wrong email in output
  if (ctx.applicantEmail) {
    const emailsInOutput = output.match(/[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}/g) ?? []
    if (emailsInOutput.length > 0) {
      const hasCorrectEmail = emailsInOutput.some(e => e.toLowerCase() === ctx.applicantEmail.toLowerCase())
      if (!hasCorrectEmail) {
        for (const pattern of KNOWN_FAKE_EMAIL_PATTERNS) {
          if (emailsInOutput.some(e => pattern.test(e))) {
            issues.push({
              severity: 'error',
              code: 'wrong_email',
              message: `Output email does not match profile email "${ctx.applicantEmail}".`,
            })
            break
          }
        }
      }
    }
  }

  // 7. Company name should appear in longer outputs
  if (output.length > 200 && ctx.company && !lower.includes(ctx.company.toLowerCase())) {
    issues.push({
      severity: 'error',
      code: 'wrong_company',
      message: `Company "${ctx.company}" not found in output — may be for a different employer.`,
    })
  }

  // 8. Known demo company names where they don't belong
  if (ctx.company) {
    const targetCompanyLower = ctx.company.toLowerCase()
    for (const demo of DEMO_COMPANIES) {
      if (!targetCompanyLower.includes(demo) && lower.includes(demo)) {
        const nearContext = new RegExp(`(?:at|to|for|@|dear)\\s+${demo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
        if (nearContext.test(output)) {
          issues.push({
            severity: 'error',
            code: 'wrong_company_name',
            message: `Output appears to address "${demo}" instead of "${ctx.company}".`,
          })
          break
        }
      }
    }
  }

  // 9. Specific percentage metrics (warn — user may have real metrics)
  const metrics = output.match(/\b\d{1,3}%\s+(?:improvement|reduction|increase|decrease|faster|growth|efficiency)\b/gi) ?? []
  for (const metric of metrics.slice(0, 2)) {
    issues.push({
      severity: 'warning',
      code: 'unverified_metric',
      message: `Verify this metric matches your actual experience: "${metric.trim()}"`,
    })
  }

  // 10. Repeated paragraphs
  const paragraphs = output.split(/\n{2,}/).map(p => p.trim()).filter(p => p.length > 60)
  const seen = new Set<string>()
  for (const para of paragraphs) {
    const key = para.toLowerCase().slice(0, 100)
    if (seen.has(key)) {
      issues.push({ severity: 'warning', code: 'repeated_paragraph', message: 'Output contains a repeated paragraph.' })
      break
    }
    seen.add(key)
  }

  // 11. Generic fluff phrases
  for (const [pattern, label] of GENERIC_FLUFF) {
    if (pattern.test(output)) {
      issues.push({
        severity: 'warning',
        code: 'generic_fluff',
        message: `Generic phrasing detected: "${label}". Consider making this more specific.`,
      })
    }
  }

  const hasErrors = issues.some(i => i.severity === 'error')
  return {
    valid: !hasErrors,
    issues: issues.slice(0, 12),
    canRetry: hasErrors,
  }
}

/** Build an error-feedback prompt for the retry loop. */
export function buildValidationFeedback(result: OutputValidationResult): string {
  const errors = result.issues.filter(i => i.severity === 'error')
  return [
    'The previous output failed validation. Fix all issues before responding:',
    ...errors.map(e => `- [${e.code}] ${e.message}`),
    'Do not use placeholders, fake names, fake emails, or wrong company names.',
    'Respond only with the corrected document text.',
  ].join('\n')
}
