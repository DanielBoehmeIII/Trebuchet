import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

function parseResume(r: { skills: string; evidenceIds: string; [key: string]: unknown }) {
  return { ...r, skills: safeJson<string[]>(r.skills, []), evidenceIds: safeJson<string[]>(r.evidenceIds, []) }
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const resume = await prisma.resumeVariant.findUnique({ where: { id } })
  if (!resume) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(parseResume(resume))
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const resume = await prisma.resumeVariant.update({
    where: { id },
    data: {
      name: body.name,
      targetCluster: body.targetCluster,
      rawText: body.rawText,
      skills: JSON.stringify(body.skills ?? []),
      evidenceIds: JSON.stringify(body.evidenceIds ?? []),
    },
  })
  return NextResponse.json(parseResume(resume))
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.resumeVariant.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
