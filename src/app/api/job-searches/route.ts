import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET() {
  const searches = await prisma.jobSearch.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { jobs: true } } },
  })
  return NextResponse.json(
    searches.map(s => ({
      ...s,
      keywords: safeJson<string[]>(s.keywords, []),
      excludeKeywords: safeJson<string[]>(s.excludeKeywords, []),
      targetCompanies: safeJson<string[]>(s.targetCompanies, []),
      sourceSites: safeJson<string[]>(s.sourceSites, []),
      jobCount: s._count.jobs,
    }))
  )
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const search = await prisma.jobSearch.create({
      data: {
        name: String(body.name || 'Untitled Search').trim(),
        query: String(body.query || '').trim(),
        location: String(body.location || '').trim(),
        remotePreference: body.remotePreference || 'any',
        jobType: body.jobType || 'internship',
        internshipOnly: Boolean(body.internshipOnly),
        keywords: JSON.stringify(body.keywords ?? []),
        excludeKeywords: JSON.stringify(body.excludeKeywords ?? []),
        targetCompanies: JSON.stringify(body.targetCompanies ?? []),
        sourceSites: JSON.stringify(body.sourceSites ?? []),
        status: body.status || 'active',
      },
    })
    return NextResponse.json({
      ...search,
      keywords: safeJson(search.keywords, []),
      excludeKeywords: safeJson(search.excludeKeywords, []),
      targetCompanies: safeJson(search.targetCompanies, []),
      sourceSites: safeJson(search.sourceSites, []),
    })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
