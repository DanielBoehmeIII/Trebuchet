import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const jobId = searchParams.get('jobId')
  const contacts = await prisma.outreachContact.findMany({
    where: jobId ? { jobId } : undefined,
    orderBy: { createdAt: 'desc' },
    include: { job: { select: { title: true, company: true } } },
  })
  return NextResponse.json(contacts)
}

export async function POST(req: Request) {
  const body = await req.json()
  const contact = await prisma.outreachContact.create({
    data: {
      jobId: body.jobId ?? null,
      name: body.name ?? '',
      role: body.role ?? '',
      company: body.company ?? '',
      sourceUrl: body.sourceUrl ?? null,
      email: body.email ?? null,
      linkedinUrl: body.linkedinUrl ?? null,
      confidence: body.confidence ?? 50,
      notes: body.notes ?? '',
      outreachDraft: body.outreachDraft ?? '',
    },
  })
  return NextResponse.json(contact)
}
