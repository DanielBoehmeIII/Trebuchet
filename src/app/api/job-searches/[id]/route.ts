import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const search = await prisma.jobSearch.findUnique({
    where: { id },
    include: {
      jobs: {
        include: { fitScore: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  })
  if (!search) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...search,
    keywords: safeJson<string[]>(search.keywords, []),
    excludeKeywords: safeJson<string[]>(search.excludeKeywords, []),
    targetCompanies: safeJson<string[]>(search.targetCompanies, []),
    sourceSites: safeJson<string[]>(search.sourceSites, []),
  })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const search = await prisma.jobSearch.update({
    where: { id },
    data: {
      name: body.name,
      query: body.query,
      location: body.location,
      remotePreference: body.remotePreference,
      jobType: body.jobType,
      internshipOnly: body.internshipOnly,
      keywords: body.keywords ? JSON.stringify(body.keywords) : undefined,
      excludeKeywords: body.excludeKeywords ? JSON.stringify(body.excludeKeywords) : undefined,
      targetCompanies: body.targetCompanies ? JSON.stringify(body.targetCompanies) : undefined,
      sourceSites: body.sourceSites ? JSON.stringify(body.sourceSites) : undefined,
      status: body.status,
    },
  })
  return NextResponse.json({
    ...search,
    keywords: safeJson(search.keywords, []),
    excludeKeywords: safeJson(search.excludeKeywords, []),
    targetCompanies: safeJson(search.targetCompanies, []),
    sourceSites: safeJson(search.sourceSites, []),
  })
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.jobSearch.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
