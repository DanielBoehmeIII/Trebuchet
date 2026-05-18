import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { scrapeJobFromUrl } from '@/lib/url-scraper'
import { scoreJob } from '@/lib/scoring'

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const { url } = body as { url?: string }
  if (!url) return NextResponse.json({ error: 'url is required' }, { status: 400 })

  const existing = await prisma.jobPosting.findFirst({ where: { url } })
  if (existing) {
    return NextResponse.json({ jobId: existing.id, alreadyImported: true })
  }

  const result = await scrapeJobFromUrl(url)
  if (!result.success || !result.parsed) {
    return NextResponse.json(
      { error: result.error ?? 'Failed to extract job from URL', url },
      { status: 422 }
    )
  }

  const parsed = result.parsed
  const profile = await prisma.userProfile.findFirst()
  const resumes = await prisma.document.findMany({ where: { type: 'resume' } })
  const resumeSkills = resumes.flatMap(r => {
    const p = safeJson<{ skills?: string[] }>(r.parsedJson, {})
    return p.skills ?? []
  })

  const job = await prisma.jobPosting.create({
    data: {
      source: 'url',
      extractionMethod: result.extractionMethod,
      url,
      company: parsed.company ?? '',
      title: parsed.title ?? '',
      location: parsed.location ?? null,
      employmentType: parsed.employmentType ?? null,
      description: result.text?.slice(0, 10000) ?? '',
      requirements: JSON.stringify(parsed.requirements ?? []),
      keywords: JSON.stringify(parsed.keywords ?? []),
      compensation: parsed.compensation ?? null,
      deadline: parsed.deadline ?? null,
      jobStatus: 'saved',
      capturedAt: new Date(),
    },
  })

  // Auto-score
  const profileData = {
    targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
    preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
    constraints: safeJson<{ allowUnpaid?: boolean; remoteOnly?: boolean; location?: string }>(
      profile?.constraints ?? '{}',
      {}
    ),
  }
  const fitResult = scoreJob({ job: parsed, profile: profileData, resumeSkills })
  await prisma.jobFitScore.create({
    data: {
      jobId: job.id,
      profileFit: fitResult.profileFit,
      skillCoverage: fitResult.skillCoverage,
      urgency: fitResult.urgency,
      effort: fitResult.effort,
      payoff: fitResult.payoff,
      totalScore: fitResult.totalScore,
      explanation: fitResult.explanation,
      matchedSkills: JSON.stringify(fitResult.matchedSkills),
      missingSkills: JSON.stringify(fitResult.missingSkills),
      suggestedAngle: fitResult.suggestedAngle,
    },
  })

  // Create application stub
  await prisma.application.create({ data: { jobId: job.id, status: 'saved' } })

  return NextResponse.json({ jobId: job.id, alreadyImported: false, parsed })
}
