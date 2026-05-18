import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET() {
  const apps = await prisma.application.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      job: { select: { id: true, title: true, company: true, employmentType: true, fitScore: true } },
      resume: { select: { id: true, name: true } },
      events: { orderBy: { createdAt: 'desc' }, take: 3 },
    },
  })
  return NextResponse.json(apps)
}
