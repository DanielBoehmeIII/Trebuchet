import type { ParsedDocument } from './pdf-parser'

const TECH_KEYWORDS = [
  'React', 'Next.js', 'TypeScript', 'JavaScript', 'Python', 'Java', 'Go', 'Golang',
  'Node.js', 'Express', 'FastAPI', 'Django', 'Flask', 'PostgreSQL', 'MySQL',
  'MongoDB', 'Redis', 'SQLite', 'Prisma', 'AWS', 'GCP', 'Azure', 'Docker',
  'Kubernetes', 'Terraform', 'Git', 'REST', 'GraphQL', 'gRPC', 'WebSocket',
  'TensorFlow', 'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy', 'Machine Learning',
  'Deep Learning', 'NLP', 'LLM', 'OpenAI', 'SQL', 'NoSQL', 'CSS', 'HTML', 'SASS',
  'Figma', 'Tailwind', 'Vue', 'Angular', 'Svelte', 'Swift', 'Kotlin', 'Rust',
  'C++', 'C#', 'Ruby', 'PHP', 'Scala', 'Spark', 'Hadoop', 'Excel',
  'Pandas', 'NumPy', 'Scikit-learn', 'Linux', 'Unix', 'Bash', 'CI/CD',
  'GitHub Actions', 'Jenkins', 'Agile', 'Scrum',
]

export interface ExtractedClaim {
  text: string
  category: 'skill' | 'project' | 'education' | 'experience' | 'achievement' | 'tool' | 'domain'
  confidence: number
  normalizedKeywords: string[]
}

export function extractClaimsFromText(text: string, parsedJson: ParsedDocument['parsedJson']): ExtractedClaim[] {
  const claims: ExtractedClaim[] = []

  // Skills from parsed
  for (const skill of parsedJson.skills) {
    claims.push({ text: skill, category: 'skill', confidence: 95, normalizedKeywords: [skill.toLowerCase()] })
  }

  // Tech keywords found in raw text (de-dup with parsed skills)
  const existingSkills = new Set(parsedJson.skills.map(s => s.toLowerCase()))
  for (const kw of TECH_KEYWORDS) {
    if (existingSkills.has(kw.toLowerCase())) continue
    if (new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
      claims.push({ text: kw, category: 'skill', confidence: 85, normalizedKeywords: [kw.toLowerCase()] })
      existingSkills.add(kw.toLowerCase())
    }
  }

  // Projects
  for (const proj of parsedJson.projects) {
    claims.push({
      text: proj.name + (proj.description ? `: ${proj.description.slice(0, 100)}` : ''),
      category: 'project',
      confidence: 95,
      normalizedKeywords: [proj.name.toLowerCase(), ...proj.technologies.map(t => t.toLowerCase())],
    })
    for (const tech of proj.technologies) {
      if (!existingSkills.has(tech.toLowerCase())) {
        claims.push({ text: tech, category: 'tool', confidence: 80, normalizedKeywords: [tech.toLowerCase()] })
        existingSkills.add(tech.toLowerCase())
      }
    }
  }

  // Education
  for (const edu of parsedJson.education) {
    if (edu.degree || edu.institution) {
      claims.push({
        text: [edu.degree, edu.institution, edu.year].filter(Boolean).join(', '),
        category: 'education',
        confidence: 95,
        normalizedKeywords: [],
      })
    }
  }

  // Experience
  for (const exp of parsedJson.experience) {
    if (exp.title || exp.company) {
      claims.push({
        text: `${exp.title} @ ${exp.company} (${exp.dates})`,
        category: 'experience',
        confidence: 95,
        normalizedKeywords: [],
      })
    }
    for (const bullet of exp.bullets) {
      // Extract metrics as achievements
      if (/\d/.test(bullet) && bullet.length > 20) {
        claims.push({
          text: bullet,
          category: 'achievement',
          confidence: 90,
          normalizedKeywords: [],
        })
      }
    }
  }

  return claims
}
