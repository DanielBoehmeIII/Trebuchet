import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contact = await prisma.outreachContact.findUnique({
    where: { id },
    include: { job: { select: { title: true, company: true } } },
  })
  if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(contact)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const contact = await prisma.outreachContact.update({
    where: { id },
    data: {
      name: body.name,
      role: body.role,
      company: body.company,
      sourceUrl: body.sourceUrl,
      email: body.email,
      linkedinUrl: body.linkedinUrl,
      confidence: body.confidence,
      notes: body.notes,
      outreachDraft: body.outreachDraft,
      outreachSent: body.outreachSent,
    },
  })
  return NextResponse.json(contact)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.outreachContact.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
