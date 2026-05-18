import { parseDocumentText } from '../src/lib/pdf-parser'
import { buildResumeEvidence, explainEvidenceMatch } from '../src/lib/evidence-graph'
import { generateCoverLetterTemplatesFromResume, renderCoverLetterTemplate } from '../src/lib/cover-letter-templates'
import { runMockSearch } from '../src/lib/mock-search'
import { scrapeJobFromUrl } from '../src/lib/url-scraper'
import { parseJobDescription } from '../src/lib/parser'
import manifest from '../extension/manifest.json'

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message)
}

async function main() {
  const resumeText = `Alex Chen
alex@example.com

EDUCATION
New York University, B.S. Computer Science 2026

SKILLS
TypeScript, React, Next.js, Python, FastAPI, PyTorch, PostgreSQL

PROJECTS
TuneAI (React, FastAPI, PyTorch)
- Built a music recommendation engine using collaborative filtering for 500 users.

EXPERIENCE
Software Engineering Intern, Startup XYZ Summer 2024
- Built REST API endpoints and reduced dashboard load time by 40%.`

  const parsedResume = parseDocumentText(resumeText)
  assert(parsedResume.skills.includes('TypeScript'), 'resume parsing should extract skills')

  const evidence = buildResumeEvidence(parsedResume)
  assert(evidence.some(e => e.category === 'project'), 'evidence graph should include project evidence')

  const templates = generateCoverLetterTemplatesFromResume(parsedResume)
  assert(templates.length === 5, 'template generation should create all template types')

  const jobText = `AI Engineering Intern at Spotify
Location: New York, NY
Requirements
- Experience with Python and PyTorch
- Interest in music recommendation systems
- REST APIs`
  const job = parseJobDescription(jobText, 'https://example.com/job')
  assert(job.title.includes('AI Engineering Intern'), 'job parser should extract title')

  const match = explainEvidenceMatch({
    job: { title: job.title, company: job.company, keywords: job.keywords, requirements: job.requirements, description: jobText },
    resumeSkills: parsedResume.skills,
    evidence: evidence.map(e => ({
      claimText: e.claimText,
      category: e.category,
      normalizedSkill: e.normalizedSkill,
      sourceLabel: e.sourceLabel,
      sourceSpan: e.sourceSpan,
    })),
  })
  assert(match.matchedSkills.length > 0, 'evidence matching should find matched skills')

  const rendered = renderCoverLetterTemplate({
    template: templates[0],
    job: { title: job.title, company: job.company, keywords: job.keywords, requirements: job.requirements, description: jobText },
    resumeSkills: parsedResume.skills,
    evidence: evidence.map(e => ({
      claimText: e.claimText,
      category: e.category,
      normalizedSkill: e.normalizedSkill,
      sourceLabel: e.sourceLabel,
      sourceSpan: e.sourceSpan,
    })),
  })
  assert(rendered.rendered.includes(job.company), 'template rendering should include company')

  const mockJobs = runMockSearch({
    query: 'AI Engineering Intern remote NYC music startup',
    location: 'NYC',
    remotePreference: 'any',
    jobType: 'internship',
    internshipOnly: true,
    keywords: ['Python', 'Machine Learning', 'music'],
    excludeKeywords: [],
    targetCompanies: [],
  })
  assert(mockJobs.length > 0, 'mock search ingestion should return seeded jobs')

  const blocked = await scrapeJobFromUrl('https://example.invalid/job')
  assert(blocked.extractionMethod === 'url_fetch', 'URL parser should return a url_fetch result even on graceful failure')

  assert(manifest.manifest_version === 3, 'extension manifest should be MV3')
  assert(Boolean(manifest.action?.default_popup), 'extension manifest should define popup')

  console.log('Smoke checks passed')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
