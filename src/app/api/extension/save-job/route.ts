import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parseJobDescription } from '@/lib/parser'
import { scoreJob } from '@/lib/scoring'
import { safeJson } from '@/lib/utils'

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}

export async function POST(req: Request) {
  const body = await req.json()
  const text: string = body.text ?? body.description ?? ''
  const url: string | undefined = body.url

  if (!text && !url) {
    return NextResponse.json({ error: 'No job text provided' }, { status: 400 })
  }

  const parsed = parseJobDescription(text, url)
  if (body.probableTitle && parsed.title === 'Unknown Role') parsed.title = body.probableTitle
  if (body.probableCompany && parsed.company === 'Unknown Company') parsed.company = body.probableCompany
  if (body.probableLocation && !parsed.location) parsed.location = body.probableLocation
  const existing = url
    ? await prisma.jobPosting.findFirst({ where: { url } })
    : await prisma.jobPosting.findFirst({ where: { company: parsed.company, title: parsed.title } })
  if (existing) {
    const score = await prisma.jobFitScore.findUnique({ where: { jobId: existing.id } })
    return NextResponse.json({
      ok: true,
      jobId: existing.id,
      title: existing.title,
      company: existing.company,
      score: score?.totalScore,
      alreadyImported: true,
      dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/jobs/${existing.id}`,
    }, { headers: { 'Access-Control-Allow-Origin': '*' } })
  }

  const profile = await prisma.userProfile.findFirst()
  const resumes = await prisma.resumeVariant.findMany()
  const allSkills = resumes.flatMap(r => safeJson<string[]>(r.skills, []))

  const job = await prisma.jobPosting.create({
    data: {
      source: 'extension',
      extractionMethod: 'extension',
      url: url ?? null,
      company: parsed.company,
      title: parsed.title,
      location: parsed.location,
      employmentType: parsed.employmentType,
      description: text,
      requirements: JSON.stringify(parsed.requirements),
      keywords: JSON.stringify(parsed.keywords),
      compensation: parsed.compensation,
      deadline: parsed.deadline,
      jobStatus: 'saved',
      capturedAt: new Date(),
    },
  })

  const profileData = profile ? {
    targetRoles: safeJson<string[]>(profile.targetRoles, []),
    preferredJobTypes: safeJson<string[]>(profile.preferredJobTypes, []),
    constraints: safeJson<Record<string, boolean>>(profile.constraints, {}),
  } : { targetRoles: [], preferredJobTypes: [], constraints: {} }

  const scoreData = scoreJob({
    job: {
      title: job.title,
      employmentType: job.employmentType,
      requirements: parsed.requirements,
      keywords: parsed.keywords,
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

  await prisma.application.create({
    data: { jobId: job.id, status: 'saved' },
  })

  return NextResponse.json({
    ok: true,
    jobId: job.id,
    title: job.title,
    company: job.company,
    score: scoreData.totalScore,
    dashboardUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/jobs/${job.id}`,
  }, {
    headers: { 'Access-Control-Allow-Origin': '*' },
  })
}
