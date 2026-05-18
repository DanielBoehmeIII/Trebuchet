import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contacts = await prisma.contactSuggestion.findMany({
    where: { jobId: id },
    orderBy: { confidence: 'desc' },
  })
  return NextResponse.json(contacts)
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const contact = await prisma.contactSuggestion.create({
    data: {
      jobId: id,
      name: body.name ?? null,
      role: body.role ?? null,
      company: body.company ?? '',
      sourceUrl: body.sourceUrl ?? null,
      channel: body.channel ?? 'linkedin',
      confidence: body.confidence ?? 50,
      rationale: body.rationale ?? '',
    },
  })
  return NextResponse.json(contact, { status: 201 })
}
