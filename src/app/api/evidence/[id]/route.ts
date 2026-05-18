import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

function parseEvidence(e: { skills: string; [key: string]: unknown }) {
  return { ...e, skills: safeJson<string[]>(e.skills, []) }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const item = await prisma.evidenceItem.update({
    where: { id },
    data: {
      type: body.type,
      title: body.title,
      description: body.description,
      skills: JSON.stringify(body.skills ?? []),
      proofUrl: body.proofUrl ?? null,
      strengthScore: body.strengthScore ?? 5,
    },
  })
  return NextResponse.json(parseEvidence(item))
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.evidenceItem.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
