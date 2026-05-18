import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { scoreJob } from '@/lib/scoring'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const job = await prisma.jobPosting.findUnique({ where: { id } })
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const resumes = await prisma.resumeVariant.findMany()
  const allSkills = resumes.flatMap(r => safeJson<string[]>(r.skills, []))

  const profileData = profile ? {
    targetRoles: safeJson<string[]>(profile.targetRoles, []),
    preferredJobTypes: safeJson<string[]>(profile.preferredJobTypes, []),
    constraints: safeJson<Record<string, boolean>>(profile.constraints, {}),
  } : { targetRoles: [], preferredJobTypes: [], constraints: {} }

  const result = scoreJob({
    job: {
      title: job.title,
      employmentType: job.employmentType,
      requirements: safeJson<string[]>(job.requirements, []),
      keywords: safeJson<string[]>(job.keywords, []),
      compensation: job.compensation,
      location: job.location,
      description: job.description,
    },
    profile: profileData,
    resumeSkills: allSkills,
  })

  const score = await prisma.jobFitScore.upsert({
    where: { jobId: id },
    create: { jobId: id, ...result },
    update: { ...result },
  })

  return NextResponse.json(score)
}
