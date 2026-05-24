import type { ParsedJob } from './parser'
import { locationMatches, normalizeLocation } from './location'

export interface MockJobListing extends ParsedJob {
  id?: string
  fullDescription: string
  url?: string
}

const MOCK_JOBS: MockJobListing[] = [
  {
    company: 'Anthropic', title: 'Software Engineering Intern', location: 'San Francisco, CA (Remote OK)',
    employmentType: 'internship', compensation: '$45/hr',
    requirements: ['Python or TypeScript', 'ML frameworks (PyTorch or JAX)', 'Interest in AI safety'],
    keywords: ['Python', 'TypeScript', 'PyTorch', 'Machine Learning', 'LLM', 'REST'],
    deadline: 'Rolling', url: 'https://jobs.lever.co/anthropic',
    fullDescription: `Software Engineering Intern\nAnthropic · San Francisco, CA · Summer 2025 · $45/hr\n\nAbout Anthropic\nAnthropic builds AI systems that are safe, beneficial, and understandable.\n\nRequirements\n- Strong Python or TypeScript skills\n- Experience with ML frameworks (PyTorch or JAX)\n- Interest in AI safety research\n- Strong problem-solving fundamentals\n\nCompensation: $45/hr\nApply by: Rolling`
  },
  {
    company: 'Hugging Face', title: 'ML Engineering Intern', location: 'Remote',
    employmentType: 'internship', compensation: '$40/hr',
    requirements: ['Python', 'PyTorch or TensorFlow', 'NLP / transformer models', 'Git'],
    keywords: ['Python', 'PyTorch', 'TensorFlow', 'Machine Learning', 'NLP', 'LLM', 'Git'],
    deadline: 'May 2025', url: 'https://jobs.huggingface.co',
    fullDescription: `ML Engineering Intern\nHugging Face · Remote · Summer 2025 · $40/hr\n\nRequirements\n- Proficiency in Python and PyTorch or TensorFlow\n- Experience with NLP / transformer models\n- Contributions to open source preferred\n\nCompensation: $40/hr\nApply by: May 2025`
  },
  {
    company: 'Linear', title: 'Software Engineering Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$50/hr',
    requirements: ['TypeScript', 'React', 'Node.js', 'GraphQL', 'PostgreSQL'],
    keywords: ['TypeScript', 'React', 'Node.js', 'GraphQL', 'PostgreSQL', 'Git'],
    deadline: 'April 2025',
    fullDescription: `Software Engineering Intern\nLinear · San Francisco · Summer 2025 · $50/hr\n\nRequirements\n- Strong TypeScript and React skills\n- Node.js backend experience\n- GraphQL and PostgreSQL experience\n\nCompensation: $50/hr`
  },
  {
    company: 'Vercel', title: 'Frontend Engineering Intern', location: 'Remote',
    employmentType: 'internship', compensation: '$42/hr',
    requirements: ['React', 'Next.js', 'TypeScript', 'CSS/Tailwind'],
    keywords: ['React', 'Next.js', 'TypeScript', 'CSS', 'Tailwind', 'JavaScript'],
    deadline: 'Rolling',
    fullDescription: `Frontend Engineering Intern\nVercel · Remote · Summer 2025 · $42/hr\n\nRequirements\n- React and Next.js proficiency\n- TypeScript required\n- CSS/Tailwind experience\n- Eye for design and performance\n\nCompensation: $42/hr`
  },
  {
    company: 'Supabase', title: 'Full Stack Intern', location: 'Remote',
    employmentType: 'internship', compensation: '$38/hr',
    requirements: ['React', 'TypeScript', 'PostgreSQL', 'Node.js'],
    keywords: ['React', 'TypeScript', 'PostgreSQL', 'Node.js', 'REST', 'SQL'],
    deadline: 'May 2025',
    fullDescription: `Full Stack Intern\nSupabase · Remote · Summer 2025 · $38/hr\n\nRequirements\n- React and TypeScript\n- PostgreSQL / database experience\n- Node.js backend\n\nCompensation: $38/hr`
  },
  {
    company: 'PlanetScale', title: 'Backend Engineering Intern', location: 'Remote',
    employmentType: 'internship', compensation: '$40/hr',
    requirements: ['Go or Python', 'MySQL or PostgreSQL', 'Distributed systems'],
    keywords: ['Go', 'Python', 'MySQL', 'PostgreSQL', 'SQL', 'Docker', 'Kubernetes'],
    deadline: 'April 2025',
    fullDescription: `Backend Engineering Intern\nPlanetScale · Remote · Summer 2025 · $40/hr\n\nRequirements\n- Go or Python\n- Database internals (MySQL or PostgreSQL preferred)\n- Distributed systems interest\n\nCompensation: $40/hr`
  },
  {
    company: 'Spotify', title: 'Music Technology Intern', location: 'New York, NY',
    employmentType: 'internship', compensation: '$35/hr',
    requirements: ['Python or Java', 'Machine Learning', 'Audio signal processing', 'Music interest'],
    keywords: ['Python', 'Java', 'Machine Learning', 'REST', 'AWS', 'Spark'],
    deadline: 'March 2025',
    fullDescription: `Music Technology Intern\nSpotify · New York, NY · Summer 2025 · $35/hr\n\nRequirements\n- Python or Java\n- Interest in ML applied to audio/music\n- Signal processing knowledge a plus\n\nCompensation: $35/hr`
  },
  {
    company: 'Discord', title: 'Software Engineering Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$45/hr',
    requirements: ['Python', 'Rust or Go', 'Distributed systems', 'WebSocket'],
    keywords: ['Python', 'Rust', 'Go', 'WebSocket', 'Redis', 'AWS', 'Docker'],
    deadline: 'Rolling',
    fullDescription: `Software Engineering Intern\nDiscord · San Francisco · Summer 2025 · $45/hr\n\nRequirements\n- Python and/or Rust or Go\n- Real-time systems interest (WebSocket, message queues)\n- Distributed systems knowledge\n\nCompensation: $45/hr`
  },
  {
    company: 'Retool', title: 'Full Stack Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$44/hr',
    requirements: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'GraphQL'],
    keywords: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'GraphQL', 'REST'],
    deadline: 'April 2025',
    fullDescription: `Full Stack Intern\nRetool · San Francisco · Summer 2025 · $44/hr\n\nRequirements\n- React/TypeScript frontend\n- Node.js + PostgreSQL backend\n- GraphQL preferred\n\nCompensation: $44/hr`
  },
  {
    company: 'Railway', title: 'Infrastructure Engineering Intern', location: 'Remote',
    employmentType: 'internship', compensation: '$35/hr',
    requirements: ['Go or Python', 'Docker', 'Kubernetes', 'Cloud infrastructure'],
    keywords: ['Go', 'Python', 'Docker', 'Kubernetes', 'AWS', 'Terraform', 'Linux'],
    deadline: 'Rolling',
    fullDescription: `Infrastructure Engineering Intern\nRailway · Remote · Summer 2025 · $35/hr\n\nRequirements\n- Go or Python\n- Docker and Kubernetes experience\n- Cloud infrastructure interest (AWS/GCP)\n\nCompensation: $35/hr`
  },
  {
    company: 'Notion', title: 'Software Engineering Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$46/hr',
    requirements: ['React', 'TypeScript', 'Node.js', 'strong frontend skills'],
    keywords: ['React', 'TypeScript', 'JavaScript', 'Node.js', 'GraphQL', 'CSS'],
    deadline: 'March 2025',
    fullDescription: `Software Engineering Intern\nNotion · San Francisco · Summer 2025 · $46/hr\n\nRequirements\n- Strong React and TypeScript\n- Node.js backend experience\n- High bar for product quality\n\nCompensation: $46/hr`
  },
  {
    company: 'Scale AI', title: 'AI/ML Product Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$40/hr',
    requirements: ['Python', 'Machine Learning', 'Data pipelines', 'SQL'],
    keywords: ['Python', 'Machine Learning', 'SQL', 'Pandas', 'NumPy', 'LLM'],
    deadline: 'Rolling',
    fullDescription: `AI/ML Product Intern\nScale AI · San Francisco · Summer 2025 · $40/hr\n\nRequirements\n- Python and ML experience\n- Data pipeline skills\n- SQL proficiency\n\nCompensation: $40/hr`
  },
  {
    company: 'Native Instruments', title: 'Audio/Music Software Intern', location: 'New York, NY (Hybrid)',
    employmentType: 'internship', compensation: '$28/hr',
    requirements: ['C++ or Python', 'Audio DSP fundamentals', 'Music theory helpful', 'JUCE or similar'],
    keywords: ['C++', 'Python', 'Machine Learning', 'REST'],
    deadline: 'May 2025',
    fullDescription: `Audio/Music Software Intern\nNative Instruments · New York, NY (Hybrid) · Summer 2025 · $28/hr\n\nRequirements\n- C++ or Python programming\n- Interest in audio DSP\n- JUCE or audio framework experience a plus\n\nCompensation: $28/hr`
  },
  {
    company: 'Figma', title: 'Software Engineering Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$48/hr',
    requirements: ['TypeScript', 'React', 'C++ or Rust', 'graphics or editor experience'],
    keywords: ['TypeScript', 'React', 'C++', 'Rust', 'JavaScript', 'WebSocket'],
    deadline: 'March 2025',
    fullDescription: `Software Engineering Intern\nFigma · San Francisco · Summer 2025 · $48/hr\n\nRequirements\n- TypeScript/React\n- C++ or Rust for performance-critical paths\n- Interest in graphics or collaborative editors\n\nCompensation: $48/hr`
  },
  {
    company: 'OpenAI', title: 'Research Engineer Intern', location: 'San Francisco, CA',
    employmentType: 'internship', compensation: '$55/hr',
    requirements: ['Python', 'PyTorch', 'Research experience', 'Strong ML fundamentals'],
    keywords: ['Python', 'PyTorch', 'Machine Learning', 'Deep Learning', 'NLP', 'LLM', 'NumPy'],
    deadline: 'February 2025',
    fullDescription: `Research Engineer Intern\nOpenAI · San Francisco · Summer 2025 · $55/hr\n\nRequirements\n- Python and PyTorch required\n- Research background or publications preferred\n- Strong ML theory fundamentals\n\nCompensation: $55/hr`
  },
  {
    company: 'DoorDash', title: 'Software Engineering Intern', location: 'New York, NY',
    employmentType: 'internship', compensation: '$42/hr',
    requirements: ['Java or Python', 'SQL', 'Distributed systems', 'AWS or GCP'],
    keywords: ['Java', 'Python', 'SQL', 'AWS', 'GCP', 'Docker', 'Kubernetes', 'PostgreSQL'],
    deadline: 'March 2025',
    fullDescription: `Software Engineering Intern\nDoorDash · New York, NY · Summer 2025 · $42/hr\n\nRequirements\n- Java or Python\n- Strong SQL/data skills\n- Distributed systems at scale\n\nCompensation: $42/hr`
  },
]

function loose(a: string, b: string): boolean {
  const na = a.toLowerCase().trim()
  const nb = b.toLowerCase().trim()
  return na.includes(nb) || nb.includes(na)
}

function scoreJobAgainstSearch(job: MockJobListing, search: {
  query: string
  location: string
  remotePreference: string
  jobType: string
  internshipOnly: boolean
  keywords: string[]
  excludeKeywords: string[]
  targetCompanies: string[]
}): number {
  let score = 0
  const queryWords = search.query.toLowerCase().split(/\s+/).filter(w => w.length > 2)
  const jobText = [job.title, job.company, job.fullDescription].join(' ').toLowerCase()

  // Query word matching
  for (const word of queryWords) {
    if (jobText.includes(word)) score += 3
  }

  // Keyword matching
  for (const kw of search.keywords) {
    if (job.keywords.some(k => loose(k, kw))) score += 4
  }

  // Exclude keywords
  for (const ex of search.excludeKeywords) {
    if (jobText.includes(ex.toLowerCase())) return 0
  }

  // Location preference
  const normalizedJobLocation = normalizeLocation(job.location)
  if (search.remotePreference === 'remote') {
    if (normalizedJobLocation.includes('remote')) score += 8
    else return 0
  }
  if (search.remotePreference === 'hybrid' && !normalizedJobLocation.includes('hybrid')) score -= 1
  if (search.location) {
    if (locationMatches(job.location, search.location)) score += 5
    else if (!['united states', 'usa', 'us'].includes(normalizeLocation(search.location))) return 0
  }

  // Job type
  if (search.internshipOnly && job.employmentType !== 'internship') return 0
  if (job.employmentType === 'internship' && search.jobType === 'internship') score += 3

  // Target companies
  if (search.targetCompanies.length > 0) {
    if (search.targetCompanies.some(c => loose(c, job.company))) score += 10
  }

  return score
}

export function runMockSearch(search: {
  query: string
  location: string
  remotePreference: string
  jobType: string
  internshipOnly: boolean
  keywords: string[]
  excludeKeywords: string[]
  targetCompanies: string[]
}, limit = 8): MockJobListing[] {
  return MOCK_JOBS
    .map(j => ({ j, score: scoreJobAgainstSearch(j, search) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.j)
}
