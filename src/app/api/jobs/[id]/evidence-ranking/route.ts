import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { rankProjectsForJob } from '@/lib/project-ranker'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const job = await prisma.jobPosting.findUnique({ where: { id } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const evidence = await prisma.evidenceItem.findMany()

  const jobKeywords = safeJson<string[]>(job.keywords, [])
  const jobRequirements = safeJson<string[]>(job.requirements, [])

  const ranked = rankProjectsForJob(
    evidence.map(e => ({
      id: e.id,
      type: e.type,
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
      strengthScore: e.strengthScore,
    })),
    {
      title: job.title,
      company: job.company,
      keywords: jobKeywords,
      requirements: jobRequirements,
      description: job.description,
    },
    // Return all scored items, not just top 3
    evidence.length
  )

  // All scored items; score=0 items excluded by ranker
  return NextResponse.json({
    jobTitle: job.title,
    jobCompany: job.company,
    ranked,
    total: ranked.length,
    unranked: evidence.filter(e => !ranked.some(r => r.evidenceId === e.id)).map(e => e.title),
  })
}
