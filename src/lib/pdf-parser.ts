import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { uploadPath } from './storage'

const execFileAsync = promisify(execFile)

export interface ParsedDocument {
  rawText: string
  parsedJson: {
    name?: string
    email?: string
    phone?: string
    location?: string
    linkedin?: string
    github?: string
    portfolio?: string
    summary?: string
    education: Array<{ degree: string; institution: string; year: string; gpa?: string }>
    skills: string[]
    experience: Array<{ title: string; company: string; dates: string; bullets: string[] }>
    projects: Array<{ name: string; description: string; technologies: string[]; url?: string }>
    awards: Array<{ title: string; description: string }>
  }
}

export async function parsePdfBuffer(buffer: Buffer): Promise<string> {
  try {
    const pdfParse = (await import('pdf-parse')).default
    const data = await pdfParse(buffer)
    if (data.text?.trim()) return data.text
  } catch {
    // Fall back to the system extractor below. Some valid PDFs fail pdf-parse xref handling.
  }

  const dir = mkdtempSync(join(tmpdir(), 'trebuchet-pdf-'))
  const input = join(dir, 'input.pdf')
  const output = join(dir, 'output.txt')
  try {
    writeFileSync(input, buffer)
    await execFileAsync('pdftotext', ['-layout', input, output])
    return readFileSync(output, 'utf-8')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export async function parseDocxBuffer(buffer: Buffer): Promise<string> {
  const mammoth = await import('mammoth')
  const result = await mammoth.extractRawText({ buffer })
  return result.value ?? ''
}

export async function saveUploadedFile(buffer: Buffer, filename: string): Promise<string> {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = uploadPath(`${Date.now()}_${safe}`)
  writeFileSync(path, buffer)
  return path
}

export function parseDocumentText(text: string): ParsedDocument['parsedJson'] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)

  // Contact info — usually in first 10 lines
  const header = lines.slice(0, 10).join(' ')
  const emailMatch = header.match(/[\w.+-]+@[\w-]+\.[a-zA-Z]{2,}/)
  const phoneMatch = header.match(/[\+\(]?[\d\s\-\(\)\.]{9,15}/)
  const linkedinMatch = header.match(/linkedin\.com\/in\/[\w-]+/i)
  const githubMatch = header.match(/github\.com\/[\w-]+/i)
  const portfolioMatch = header.match(/https?:\/\/(?!linkedin|github)[\w.-]+\.[a-zA-Z]{2,}[^\s]*/i)

  // Name — usually first line
  const name = lines[0]?.match(/^[A-Z][a-z]+ [A-Z][a-z]+/) ? lines[0] : undefined

  const result: ParsedDocument['parsedJson'] = {
    name,
    email: emailMatch?.[0],
    phone: phoneMatch?.[0]?.trim(),
    linkedin: linkedinMatch ? `https://${linkedinMatch[0]}` : undefined,
    github: githubMatch ? `https://${githubMatch[0]}` : undefined,
    portfolio: portfolioMatch?.[0],
    education: [],
    skills: [],
    experience: [],
    projects: [],
    awards: [],
  }

  // Section parsing
  const SECTION_MARKERS: Record<string, RegExp> = {
    education: /^(?:education|academic|academics)$/i,
    skills: /^(?:skills?|technical skills?|technologies?|languages?)$/i,
    experience: /^(?:experience|work experience|employment|professional experience)$/i,
    projects: /^(?:projects?|personal projects?|selected projects?)$/i,
    awards: /^(?:awards?|honors?|activities|publications?|certifications?)$/i,
  }

  type SectionKey = keyof typeof SECTION_MARKERS
  let currentSection: SectionKey | null = null
  const sectionLines: Record<SectionKey, string[]> = {
    education: [], skills: [], experience: [], projects: [], awards: [],
  }

  for (const line of lines) {
    let matched = false
    for (const [key, pattern] of Object.entries(SECTION_MARKERS)) {
      if (pattern.test(line)) {
        currentSection = key as SectionKey
        matched = true
        break
      }
    }
    if (!matched && currentSection) {
      sectionLines[currentSection].push(line)
    }
  }

  // Parse skills
  const skillsText = sectionLines.skills.join(' ')
  result.skills = skillsText
    .split(/[,·|•\t\/]/)
    .map(s => s.trim())
    .filter(s => s.length > 1 && s.length < 40 && !/^\d+$/.test(s))
    .slice(0, 40)

  // If no skills section found, extract from tech keyword list
  if (result.skills.length === 0) {
    const TECH_KEYWORDS = [
      'React', 'Next.js', 'TypeScript', 'JavaScript', 'Python', 'Java', 'Go',
      'Node.js', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'AWS', 'GCP', 'Docker',
      'Kubernetes', 'Git', 'REST', 'GraphQL', 'TensorFlow', 'PyTorch', 'FastAPI',
      'Vue', 'Angular', 'SQL', 'CSS', 'HTML', 'Tailwind', 'Swift', 'Rust', 'C++',
    ]
    for (const kw of TECH_KEYWORDS) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
        result.skills.push(kw)
      }
    }
  }

  // Parse education
  for (const line of sectionLines.education) {
    const degreeMatch = line.match(/(?:B\.?S\.?|B\.?A\.?|M\.?S\.?|M\.?E\.?|Ph\.?D\.?|Bachelor|Master)\s+(?:of\s+)?(?:Science\s+in\s+|Arts?\s+in\s+)?([A-Za-z\s]+?)(?:,|\s+\d{4}|$)/i)
    const yearMatch = line.match(/\b(20\d{2})\b/)
    const gpaMatch = line.match(/GPA[:\s]+([0-9.]+)/i)
    if (degreeMatch || line.includes('University') || line.includes('College')) {
      result.education.push({
        degree: degreeMatch ? degreeMatch[0].trim().slice(0, 80) : line.slice(0, 60),
        institution: line.includes('University') || line.includes('College') ? line.slice(0, 80) : '',
        year: yearMatch?.[1] ?? '',
        gpa: gpaMatch?.[1],
      })
    }
  }

  // Parse projects — look for "Name - description" or "Name (tech)" patterns
  let currentProject: ParsedDocument['parsedJson']['projects'][0] | null = null
  for (const line of sectionLines.projects) {
    const isProjHeader = /^[A-Z]/.test(line) && line.length < 80 && !line.startsWith('•')
    if (isProjHeader) {
      if (currentProject) result.projects.push(currentProject)
      const techMatch = line.match(/\(([^)]+)\)$/)
      currentProject = {
        name: line.replace(/\s*\([^)]+\)$/, '').trim(),
        description: '',
        technologies: techMatch ? techMatch[1].split(/[,/]/).map(s => s.trim()) : [],
      }
    } else if (currentProject) {
      currentProject.description += (currentProject.description ? ' ' : '') + line.replace(/^[•\-\*]\s*/, '')
    }
  }
  if (currentProject) result.projects.push(currentProject)

  // Parse experience
  let currentExp: ParsedDocument['parsedJson']['experience'][0] | null = null
  for (const line of sectionLines.experience) {
    const datePattern = /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Summer|Fall|Spring|Winter)[\s\w]*(?:20\d{2}|\d{4})/i
    const isHeader = !line.startsWith('•') && !line.startsWith('-') && line.length < 100 && !/^[\d,]+/.test(line)
    if (isHeader && datePattern.test(line)) {
      if (currentExp) result.experience.push(currentExp)
      const dateMatch = line.match(datePattern)
      currentExp = {
        title: line.slice(0, 50).replace(datePattern, '').trim(),
        company: '',
        dates: dateMatch?.[0] ?? '',
        bullets: [],
      }
    } else if (currentExp && (line.startsWith('•') || line.startsWith('-'))) {
      currentExp.bullets.push(line.replace(/^[•\-\*]\s*/, '').trim())
    }
  }
  if (currentExp) result.experience.push(currentExp)

  return result
}
