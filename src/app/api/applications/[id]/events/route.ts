import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const events = await prisma.applicationEvent.findMany({
    where: { applicationId: id },
    orderBy: { createdAt: 'desc' },
  })
  return NextResponse.json(events.map(e => ({ ...e, payload: safeJson(e.payload, {}) })))
}
