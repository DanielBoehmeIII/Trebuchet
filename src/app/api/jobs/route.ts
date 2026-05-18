import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { parseJobDescription } from '@/lib/parser'
import { scoreJob } from '@/lib/scoring'

function parseJob(j: { requirements: string; keywords: string; [key: string]: unknown }) {
  return {
    ...j,
    requirements: safeJson<string[]>(j.requirements, []),
    keywords: safeJson<string[]>(j.keywords, []),
  }
}

export async function GET() {
  const jobs = await prisma.jobPosting.findMany({
    orderBy: { createdAt: 'desc' },
    include: { fitScore: true, application: true },
  })
  return NextResponse.json(jobs.map(j => ({
    ...parseJob(j),
    fitScore: j.fitScore,
    application: j.application,
  })))
}

export async function POST(req: Request) {
  const body = await req.json()
  const text: string = body.description ?? ''
  const url: string | undefined = body.url

  const parsed = parseJobDescription(text, url)
  const existing = url
    ? await prisma.jobPosting.findFirst({ where: { url } })
    : parsed.company && parsed.title
      ? await prisma.jobPosting.findFirst({ where: { company: parsed.company, title: parsed.title } })
      : null
  if (existing) {
    const full = await prisma.jobPosting.findUnique({ where: { id: existing.id }, include: { fitScore: true, application: true } })
    return NextResponse.json(full ? { ...parseJob(full), fitScore: full.fitScore, application: full.application } : existing)
  }

  // Get profile + resumes for scoring
  const profile = await prisma.userProfile.findFirst()
  const resumes = await prisma.resumeVariant.findMany()
  const allSkills = resumes.flatMap(r => safeJson<string[]>(r.skills, []))

  const job = await prisma.jobPosting.create({
    data: {
      source: body.source ?? 'paste',
      extractionMethod: body.extractionMethod ?? 'pasted_text',
      url: url ?? null,
      company: body.company ?? parsed.company,
      title: body.title ?? parsed.title,
      location: body.location ?? parsed.location,
      employmentType: body.employmentType ?? parsed.employmentType,
      description: text,
      requirements: JSON.stringify(body.requirements ?? parsed.requirements),
      keywords: JSON.stringify(body.keywords ?? parsed.keywords),
      compensation: body.compensation ?? parsed.compensation,
      deadline: body.deadline ?? parsed.deadline,
      jobStatus: 'saved',
      capturedAt: new Date(),
    },
  })

  // Auto-score
  const profileData = profile ? {
    targetRoles: safeJson<string[]>(profile.targetRoles, []),
    preferredJobTypes: safeJson<string[]>(profile.preferredJobTypes, []),
    constraints: safeJson<Record<string, boolean>>(profile.constraints, {}),
  } : { targetRoles: [], preferredJobTypes: [], constraints: {} }

  const scoreData = scoreJob({
    job: {
      title: job.title,
      employmentType: job.employmentType,
      requirements: safeJson<string[]>(job.requirements, []),
      keywords: safeJson<string[]>(job.keywords, []),
      compensation: job.compensation,
      location: job.location,
      description: text,
    },
    profile: profileData,
    resumeSkills: allSkills,
  })

  await prisma.jobFitScore.create({
    data: {
      jobId: job.id,
      profileFit: scoreData.profileFit,
      skillCoverage: scoreData.skillCoverage,
      urgency: scoreData.urgency,
      effort: scoreData.effort,
      payoff: scoreData.payoff,
      totalScore: scoreData.totalScore,
      explanation: scoreData.explanation,
      matchedSkills: JSON.stringify(scoreData.matchedSkills),
      missingSkills: JSON.stringify(scoreData.missingSkills),
      suggestedAngle: scoreData.suggestedAngle,
    },
  })

  // Auto-create application stub
  await prisma.application.create({
    data: { jobId: job.id, status: 'saved' },
  })

  const fullJob = await prisma.jobPosting.findUnique({
    where: { id: job.id },
    include: { fitScore: true, application: true },
  })

  return NextResponse.json(fullJob ? {
    ...parseJob(fullJob),
    fitScore: fullJob.fitScore,
    application: fullJob.application,
  } : parseJob(job), { status: 201 })
}
