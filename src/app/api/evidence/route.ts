import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

function parseEvidence(e: { skills: string; [key: string]: unknown }) {
  return { ...e, skills: safeJson<string[]>(e.skills, []) }
}

export async function GET() {
  const items = await prisma.evidenceItem.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json(items.map(parseEvidence))
}

export async function POST(req: Request) {
  const body = await req.json()
  const item = await prisma.evidenceItem.create({
    data: {
      type: body.type ?? 'project',
      title: body.title ?? '',
      description: body.description ?? '',
      skills: JSON.stringify(body.skills ?? []),
      proofUrl: body.proofUrl ?? null,
      strengthScore: body.strengthScore ?? 5,
    },
  })
  return NextResponse.json(parseEvidence(item), { status: 201 })
}
