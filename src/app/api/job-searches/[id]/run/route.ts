import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { runMockSearch } from '@/lib/mock-search'
import { scoreJob } from '@/lib/scoring'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const search = await prisma.jobSearch.findUnique({ where: { id } })
    if (!search) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const resumes = await prisma.document.findMany({ where: { type: 'resume' } })

  const resumeSkills = resumes.flatMap(r => {
    const parsed = safeJson<{ skills?: string[] }>(r.parsedJson, {})
    return parsed.skills ?? []
  })

  const keywords = safeJson<string[]>(search.keywords, [])
  const excludeKeywords = safeJson<string[]>(search.excludeKeywords, [])
  const targetCompanies = safeJson<string[]>(search.targetCompanies, [])
  const results = runMockSearch(
    {
      query: search.query,
      location: search.location,
      remotePreference: search.remotePreference,
      jobType: search.jobType,
      internshipOnly: search.internshipOnly,
      keywords,
      excludeKeywords,
      targetCompanies,
    },
    20
  )

  const created: string[] = []
  let newCount = 0

  for (const listing of results) {
    const existing = await prisma.jobPosting.findFirst({
      where: listing.url
        ? { url: listing.url }
        : { company: listing.company, title: listing.title },
    })
    if (existing) {
      created.push(existing.id)
      continue
    }

    const job = await prisma.jobPosting.create({
      data: {
        source: 'mock_search',
        extractionMethod: 'mock_search',
        jobSearchId: id,
        company: listing.company,
        title: listing.title,
        location: listing.location ?? null,
        employmentType: listing.employmentType ?? null,
        description: listing.fullDescription,
        requirements: JSON.stringify(listing.requirements),
        keywords: JSON.stringify(listing.keywords),
        compensation: listing.compensation ?? null,
        deadline: listing.deadline ?? null,
        url: listing.url ?? null,
        capturedAt: new Date(),
        jobStatus: 'saved',
      },
    })

    created.push(job.id)
    newCount++

    // Score against profile
    const profileData = {
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
      constraints: safeJson<{ allowUnpaid?: boolean; remoteOnly?: boolean; location?: string }>(
        profile?.constraints ?? '{}',
        {}
      ),
    }
    const fitResult = scoreJob({ job: listing, profile: profileData, resumeSkills })
    await prisma.jobFitScore.upsert({
      where: { jobId: job.id },
      create: {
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
      update: {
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

    await prisma.application.upsert({
      where: { jobId: job.id },
      create: { jobId: job.id, status: 'saved' },
      update: {},
    })
  }

  await prisma.jobSearch.update({
    where: { id },
    data: { lastRunAt: new Date(), resultCount: created.length },
  })

    return NextResponse.json({ ok: true, total: created.length, newJobs: newCount, jobIds: created })
  } catch (e) {
    return NextResponse.json({ error: String(e), total: 0, newJobs: 0, jobIds: [] }, { status: 500 })
  }
}
