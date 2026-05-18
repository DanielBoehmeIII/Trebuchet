import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createReadStream, existsSync } from 'fs'
import { basename } from 'path'
import { Readable } from 'stream'

export const runtime = 'nodejs'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const packet = await prisma.applicationPacket.findUnique({
    where: { id },
    include: { tailoredResumeVersion: true, job: true },
  })
  if (!packet) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  if (!packet.tailoredResumeVersion?.pdfPath) {
    return NextResponse.json({ error: 'Resume PDF not yet generated — run export first' }, { status: 404 })
  }

  const pdfPath = packet.tailoredResumeVersion.pdfPath
  if (!existsSync(pdfPath)) {
    return NextResponse.json({ error: 'PDF file missing from disk — re-export to regenerate' }, { status: 404 })
  }

  const filename = `resume_${packet.job.company}_${packet.job.title}.pdf`
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')

  const nodeStream = createReadStream(pdfPath)
  const webStream = Readable.toWeb(nodeStream) as ReadableStream

  return new NextResponse(webStream, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
