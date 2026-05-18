import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding demo data…')

  // Profile
  const existing = await prisma.userProfile.findFirst()
  if (!existing) {
    await prisma.userProfile.create({
      data: {
        name: 'Alex Chen',
        email: 'alex@example.com',
        phone: '+1 555-0100',
        location: 'New York, NY',
        linkedin: 'https://linkedin.com/in/alexchen',
        github: 'https://github.com/alexchen',
        portfolio: 'https://alexchen.dev',
        summary: 'CS student passionate about full-stack development and machine learning. Looking for summer 2025 internship.',
        targetRoles: JSON.stringify(['Software Engineer Intern', 'Full Stack Developer Intern', 'ML Engineer Intern']),
        preferredJobTypes: JSON.stringify(['internship', 'part-time', 'remote']),
        constraints: JSON.stringify({ allowUnpaid: false, remoteOnly: false }),
      },
    })
    console.log('Created profile')
  }

  // Resume
  const resume = await prisma.resumeVariant.create({
    data: {
      name: 'Software Intern Resume',
      targetCluster: 'software',
      rawText: `Alex Chen | alex@example.com | linkedin.com/in/alexchen | github.com/alexchen

EDUCATION
New York University, B.S. Computer Science — GPA 3.8/4.0 (Expected May 2026)

SKILLS
Languages: Python, TypeScript, JavaScript, Java, SQL
Frameworks: React, Next.js, Node.js, FastAPI, PyTorch
Tools: Git, Docker, PostgreSQL, AWS, Figma

PROJECTS
• TuneAI – Music recommendation engine using collaborative filtering (React, FastAPI, PyTorch) — 500 users
• ChatDash – Real-time multi-user dashboard with WebSockets (Next.js, Prisma, Redis)
• OpenContrib – CLI tool for finding beginner-friendly OSS issues (Python, GitHub API) — 200 GitHub stars

EXPERIENCE
Software Engineering Intern, Startup XYZ (Summer 2024)
• Built REST API endpoints serving 10k req/day (Node.js, PostgreSQL)
• Reduced dashboard load time by 40% through query optimization

COURSEWORK
Data Structures & Algorithms, Machine Learning, Operating Systems, Distributed Systems`,
      skills: JSON.stringify([
        'React', 'Next.js', 'TypeScript', 'JavaScript', 'Python', 'Node.js',
        'PostgreSQL', 'AWS', 'Docker', 'Git', 'REST', 'PyTorch', 'Machine Learning',
        'FastAPI', 'SQL', 'Redis', 'WebSocket',
      ]),
      version: 1,
    },
  })
  console.log('Created resume:', resume.name)

  // Evidence
  const evidenceItems = [
    {
      type: 'project',
      title: 'TuneAI — Music Recommendation Engine',
      description: 'Built a music recommendation system using collaborative filtering and content-based filtering. Served 500 active users. Stack: React, FastAPI, PyTorch, PostgreSQL.',
      skills: JSON.stringify(['Python', 'PyTorch', 'Machine Learning', 'React', 'FastAPI', 'PostgreSQL']),
      proofUrl: 'https://github.com/alexchen/tuneai',
      strengthScore: 9,
    },
    {
      type: 'project',
      title: 'ChatDash — Real-time Dashboard',
      description: 'Multi-user real-time analytics dashboard with WebSocket support. Features live updates, role-based access, and interactive charts. Stack: Next.js, Prisma, Redis, Socket.io.',
      skills: JSON.stringify(['Next.js', 'TypeScript', 'Redis', 'WebSocket', 'Prisma']),
      proofUrl: 'https://github.com/alexchen/chatdash',
      strengthScore: 8,
    },
    {
      type: 'job',
      title: 'Software Engineering Intern @ Startup XYZ (Summer 2024)',
      description: 'Built and maintained REST API endpoints (Node.js, PostgreSQL). Reduced dashboard load time by 40% through N+1 query elimination. Shipped 3 features end-to-end.',
      skills: JSON.stringify(['Node.js', 'PostgreSQL', 'REST', 'JavaScript', 'SQL']),
      strengthScore: 9,
    },
    {
      type: 'course',
      title: 'Machine Learning (A+)',
      description: 'Graduate-level ML course covering supervised/unsupervised learning, neural networks, gradient descent, and model evaluation. Built final project on NLP sentiment analysis.',
      skills: JSON.stringify(['Machine Learning', 'Python', 'NumPy', 'Scikit-learn', 'NLP']),
      strengthScore: 7,
    },
    {
      type: 'achievement',
      title: 'OpenContrib — 200 GitHub Stars',
      description: 'Open source CLI tool helping developers find beginner-friendly issues across GitHub. 200+ stars, 15 contributors.',
      skills: JSON.stringify(['Python', 'GitHub API', 'CLI', 'Open Source']),
      proofUrl: 'https://github.com/alexchen/opencontrib',
      strengthScore: 8,
    },
  ]

  for (const e of evidenceItems) {
    await prisma.evidenceItem.create({ data: e })
  }
  console.log(`Created ${evidenceItems.length} evidence items`)

  // Sample job
  const job = await prisma.jobPosting.create({
    data: {
      source: 'seed',
      company: 'Acme Tech',
      title: 'Software Engineer Intern',
      location: 'New York, NY (Hybrid)',
      employmentType: 'internship',
      description: `Software Engineer Intern
Acme Tech · New York, NY · Summer 2025 Internship · $30/hr

About Acme Tech
We build developer productivity tools trusted by 50,000+ engineers.

Requirements
- Currently pursuing BS/MS in Computer Science or related field
- Strong proficiency in JavaScript/TypeScript and React
- Experience with REST APIs and backend development (Node.js or Python)
- Familiarity with SQL databases and data modeling
- Good communication skills and ability to work in a team

Nice to Have
- Experience with cloud platforms (AWS, GCP, Azure)
- Knowledge of testing frameworks
- Open source contributions

Responsibilities
- Build and ship features in our web application
- Write clean, well-tested code
- Participate in code reviews and team standups

Compensation: $30/hour, housing stipend available
Start: June 2, 2025 | End: August 15, 2025
Apply by: April 30, 2025`,
      requirements: JSON.stringify([
        'Currently pursuing BS/MS in Computer Science',
        'Strong proficiency in JavaScript/TypeScript and React',
        'Experience with REST APIs and backend development',
        'Familiarity with SQL databases',
      ]),
      keywords: JSON.stringify(['React', 'TypeScript', 'JavaScript', 'Node.js', 'SQL', 'REST', 'AWS']),
      compensation: '$30/hr',
      deadline: 'April 30, 2025',
      jobStatus: 'saved',
    },
  })

  // Score it
  await prisma.jobFitScore.create({
    data: {
      jobId: job.id,
      profileFit: 82,
      skillCoverage: 86,
      urgency: 70,
      effort: 45,
      payoff: 85,
      totalScore: 83,
      explanation: 'Title matches target role "Software Engineer Intern". Skills covered: React, TypeScript, JavaScript, Node.js, SQL. Paid internship ($30/hr) — high payoff.',
    },
  })

  await prisma.application.create({
    data: { jobId: job.id, status: 'drafting', selectedResumeId: resume.id },
  })

  console.log('Created sample job:', job.title, '@ ', job.company)
  console.log('Seed complete.')
}

main().catch(console.error).finally(() => prisma.$disconnect())
