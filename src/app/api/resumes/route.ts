import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

function parseResume(r: { skills: string; evidenceIds: string; [key: string]: unknown }) {
  return {
    ...r,
    skills: safeJson<string[]>(r.skills, []),
    evidenceIds: safeJson<string[]>(r.evidenceIds, []),
  }
}

export async function GET() {
  const resumes = await prisma.resumeVariant.findMany({ orderBy: { createdAt: 'desc' } })
  return NextResponse.json(resumes.map(parseResume))
}

export async function POST(req: Request) {
  const body = await req.json()
  const resume = await prisma.resumeVariant.create({
    data: {
      name: body.name ?? 'My Resume',
      targetCluster: body.targetCluster ?? 'general',
      rawText: body.rawText ?? '',
      skills: JSON.stringify(body.skills ?? []),
      evidenceIds: JSON.stringify(body.evidenceIds ?? []),
      version: 1,
    },
  })
  return NextResponse.json(parseResume(resume), { status: 201 })
}
