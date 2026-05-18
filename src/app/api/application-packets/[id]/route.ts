import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const packet = await prisma.applicationPacket.findUnique({
    where: { id },
    include: { job: true, resumeDocument: true, coverDocument: true, tailoredResumeVersion: true, tailoredCoverVersion: true },
  })
  if (!packet) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...packet,
    gapAnalysisJson: safeJson(packet.gapAnalysisJson, []),
    sourceEvidenceJson: safeJson(packet.sourceEvidenceJson, []),
    tailoringDiffJson: safeJson(packet.tailoringDiffJson, []),
  })
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  const packet = await prisma.applicationPacket.update({
    where: { id },
    data: {
      emailNote: body.emailNote,
      outreachMessage: body.outreachMessage,
      status: body.status,
    },
  })
  return NextResponse.json(packet)
}
