export interface ParsedJob {
  company: string
  title: string
  location: string | null
  employmentType: string | null
  requirements: string[]
  keywords: string[]
  compensation: string | null
  deadline: string | null
}

const EMPLOYMENT_PATTERNS: Array<{ pattern: RegExp; type: string }> = [
  { pattern: /\binternship\b/i, type: 'internship' },
  { pattern: /\bco[-\s]?op\b/i, type: 'internship' },
  { pattern: /\bpart[-\s]time\b/i, type: 'part-time' },
  { pattern: /\bfull[-\s]time\b/i, type: 'full-time' },
  { pattern: /\bcontract\b/i, type: 'contract' },
  { pattern: /\bfreelance\b/i, type: 'freelance' },
  { pattern: /\btemporary\b/i, type: 'temporary' },
]

const TECH_KEYWORDS = [
  'React', 'Next.js', 'TypeScript', 'JavaScript', 'Python', 'Java', 'Go', 'Golang',
  'Node.js', 'Express', 'FastAPI', 'Django', 'Flask', 'PostgreSQL', 'MySQL',
  'MongoDB', 'Redis', 'SQLite', 'Prisma', 'AWS', 'GCP', 'Azure', 'Docker',
  'Kubernetes', 'Terraform', 'Git', 'REST', 'GraphQL', 'gRPC', 'WebSocket',
  'TensorFlow', 'PyTorch', 'Machine Learning', 'Deep Learning', 'NLP', 'LLM',
  'OpenAI', 'Langchain', 'RAG', 'SQL', 'NoSQL', 'CSS', 'HTML', 'SASS',
  'Figma', 'Tailwind', 'Vue', 'Angular', 'Svelte', 'Swift', 'Kotlin', 'Rust',
  'C++', 'C#', 'Ruby', 'PHP', 'Scala', 'Spark', 'Hadoop', 'Tableau', 'Excel',
  'Pandas', 'NumPy', 'Scikit-learn', 'Linux', 'Unix', 'Bash', 'Shell',
  'CI/CD', 'GitHub Actions', 'Jenkins', 'Agile', 'Scrum', 'JIRA',
]

export function parseJobDescription(text: string, url?: string): ParsedJob {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)

  // --- Company ---
  let company = ''
  const companyPatterns = [
    /^company[:\s]+(.+)$/im,
    /^employer[:\s]+(.+)$/im,
    /\bat\s+([A-Z][A-Za-z0-9\s&,.-]{2,40})(?:\s+we|\s+is|\s+are)/,
    /^about\s+([A-Z][A-Za-z0-9\s&.-]{2,40})$/im,
  ]
  for (const p of companyPatterns) {
    const m = text.match(p)
    if (m?.[1]) { company = m[1].trim(); break }
  }
  if (!company && url) {
    const m = url.match(/https?:\/\/(?:www\.)?([^./]+)/)
    if (m?.[1] && m[1] !== 'linkedin' && m[1] !== 'indeed' && m[1] !== 'greenhouse') {
      company = m[1].charAt(0).toUpperCase() + m[1].slice(1)
    }
  }

  // --- Title ---
  let title = ''
  const titlePatterns = [
    /^(?:job\s+)?title[:\s]+(.+)$/im,
    /^position[:\s]+(.+)$/im,
    /^role[:\s]+(.+)$/im,
    /^(?:we.re|we are|join us as an?|hiring an?)[:\s]+(.+)$/im,
  ]
  for (const p of titlePatterns) {
    const m = text.match(p)
    if (m?.[1]) { title = m[1].trim(); break }
  }
  if (!title && lines.length > 0) {
    const first = lines[0]
    const atMatch = first.match(/^(.+?)\s+at\s+(.+)$/)
    if (atMatch) {
      title = atMatch[1].trim()
      if (!company) company = atMatch[2].trim()
    } else {
      title = first
    }
  }
  if (!company && lines.length > 1 && lines[1].length < 60) {
    company = lines[1]
  }

  // --- Employment type ---
  let employmentType: string | null = null
  for (const { pattern, type } of EMPLOYMENT_PATTERNS) {
    if (pattern.test(text)) { employmentType = type; break }
  }

  // --- Location ---
  let location: string | null = null
  const locPatterns = [
    /^location[:\s]+(.+)$/im,
    /^(?:office\s+)?(?:based\s+)?in\s+([A-Z][A-Za-z\s,]+)(?:\s*\(|$)/m,
    /\b(remote|fully\s+remote|hybrid|on[-\s]?site)\b/i,
  ]
  for (const p of locPatterns) {
    const m = text.match(p)
    if (m?.[1]) { location = m[1].trim(); break }
    if (m?.[0]) { location = m[0].trim(); break }
  }
  if (!location) {
    const cityMatch = text.match(/\b(New York(?:\s+City)?|San Francisco|Seattle|Chicago|Boston|Austin|Los Angeles|NYC|SF|Bay Area|London|Toronto|Remote)\b/i)
    if (cityMatch) location = cityMatch[1]
  }

  // --- Requirements ---
  const requirements: string[] = []
  let capturingReqs = false
  const reqHeaders = /(?:requirements?|qualifications?|what\s+you.ll\s+need|must\s+have|what\s+we.re\s+looking\s+for|minimum\s+qualifications?)/i
  const reqStop = /(?:preferred|nice.to.have|responsibilities|about\s+us|benefits|what\s+you.ll\s+do|compensation|perks)/i

  for (const line of lines) {
    if (reqHeaders.test(line) && line.length < 80) { capturingReqs = true; continue }
    if (reqStop.test(line) && line.length < 80) { capturingReqs = false }
    if (capturingReqs && /^[•\-\*\d●▸►>]/.test(line) && line.length > 15) {
      requirements.push(line.replace(/^[•\-\*\d●▸►>\.]+\s*/, '').trim())
    }
  }
  // Fallback: grab explicit requirement signals
  if (requirements.length < 2) {
    for (const line of lines) {
      if (/\b(?:required|must\s+have|minimum|proficient in|experience\s+(?:with|in))\b/i.test(line) && line.length > 20 && line.length < 250) {
        const cleaned = line.replace(/^[•\-\*\d●▸►>\.]+\s*/, '').trim()
        if (!requirements.includes(cleaned)) requirements.push(cleaned)
      }
    }
  }

  // --- Keywords (tech stack) ---
  const keywords: string[] = []
  for (const kw of TECH_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const p = new RegExp(`\\b${escaped}\\b`, 'i')
    if (p.test(text)) keywords.push(kw)
  }

  // --- Compensation ---
  let compensation: string | null = null
  const compMatch = text.match(/\$[\d,]+(?:\s*[kK])?\s*(?:[-–]\s*\$[\d,]+(?:\s*[kK])?)?(?:\s*\/?\s*(?:year|yr|hour|hr|month|mo|week|wk))?/)
  if (compMatch) compensation = compMatch[0].trim()
  if (!compensation && /\bunpaid\b/i.test(text)) compensation = 'Unpaid'
  if (!compensation && /\bstipend\b/i.test(text)) {
    const stipendMatch = text.match(/stipend[^.]*/)
    if (stipendMatch) compensation = stipendMatch[0].slice(0, 60)
  }

  // --- Deadline ---
  let deadline: string | null = null
  const deadlineMatch = text.match(/(?:deadline|apply\s+by|closing\s+date|applications?\s+(?:close|due))[:\s]+([^\n]{4,40})/i)
  if (deadlineMatch) deadline = deadlineMatch[1].trim()

  return {
    company: company.slice(0, 100) || 'Unknown Company',
    title: title.slice(0, 150) || 'Unknown Role',
    location,
    employmentType,
    requirements: requirements.slice(0, 12),
    keywords,
    compensation,
    deadline,
  }
}
