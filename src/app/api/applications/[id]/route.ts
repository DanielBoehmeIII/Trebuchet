import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const app = await prisma.application.findUnique({
    where: { id },
    include: {
      job: true,
      resume: true,
      events: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!app) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...app,
    events: app.events.map(e => ({ ...e, payload: safeJson(e.payload, {}) })),
  })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const app = await prisma.application.update({
    where: { id },
    data: {
      notes: body.notes,
      followUpAt: body.followUpAt ? new Date(body.followUpAt) : undefined,
    },
  })
  return NextResponse.json(app)
}
