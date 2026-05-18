import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

const VALID_STATUSES = ['saved', 'drafting', 'applied', 'messaged', 'followed_up', 'interview', 'rejected', 'offer']

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { status } = await req.json()

  if (!VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  }

  const now = new Date()
  const updateData: Record<string, unknown> = { status }
  if (status === 'applied') updateData.appliedAt = now
  if (status === 'messaged') updateData.messagedAt = now

  const app = await prisma.application.update({
    where: { id },
    data: updateData,
  })

  await prisma.applicationEvent.create({
    data: {
      applicationId: id,
      type: 'status_changed',
      payload: JSON.stringify({ from: undefined, to: status, at: now.toISOString() }),
    },
  })

  return NextResponse.json(app)
}
