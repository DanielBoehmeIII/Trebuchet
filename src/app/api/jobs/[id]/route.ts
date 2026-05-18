import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

function parseJob(j: { requirements: string; keywords: string; [key: string]: unknown }) {
  return { ...j, requirements: safeJson<string[]>(j.requirements, []), keywords: safeJson<string[]>(j.keywords, []) }
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const job = await prisma.jobPosting.findUnique({
    where: { id },
    include: {
      fitScore: true,
      generatedDocs: { orderBy: { createdAt: 'desc' } },
      contactSuggestions: true,
      application: { include: { events: { orderBy: { createdAt: 'desc' } } } },
    },
  })
  if (!job) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...parseJob(job),
    fitScore: job.fitScore ? {
      ...job.fitScore,
      matchedSkills: safeJson<string[]>(job.fitScore.matchedSkills, []),
      missingSkills: safeJson<string[]>(job.fitScore.missingSkills, []),
    } : null,
    generatedDocs: job.generatedDocs.map(d => ({
      ...d,
      sourceEvidenceIds: safeJson<string[]>(d.sourceEvidenceIds, []),
      unsupportedClaims: safeJson<string[]>(d.unsupportedClaims, []),
    })),
    contactSuggestions: job.contactSuggestions,
    application: job.application ? {
      ...job.application,
      events: job.application.events.map(e => ({ ...e, payload: safeJson(e.payload, {}) })),
    } : null,
  })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const job = await prisma.jobPosting.update({
    where: { id },
    data: {
      company: body.company,
      title: body.title,
      location: body.location,
      employmentType: body.employmentType,
      compensation: body.compensation,
      deadline: body.deadline,
      requirements: body.requirements ? JSON.stringify(body.requirements) : undefined,
      keywords: body.keywords ? JSON.stringify(body.keywords) : undefined,
      jobStatus: body.jobStatus,
    },
  })
  return NextResponse.json(parseJob(job))
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.jobPosting.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
