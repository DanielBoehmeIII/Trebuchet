import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { generateResumePDF, generateCoverLetterPDF } from '@/lib/pdf-generator'
import type { ParsedDocument } from '@/lib/pdf-parser'

export const runtime = 'nodejs'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const packet = await prisma.applicationPacket.findUnique({
    where: { id },
    include: {
      job: true,
      resumeDocument: true,
      tailoredResumeVersion: true,
      tailoredCoverVersion: true,
    },
  })
  if (!packet) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const results: { resume?: string; coverLetter?: string } = {}

  // Generate resume PDF
  if (packet.tailoredResumeVersion && packet.resumeDocument) {
    const parsedJson = safeJson<ParsedDocument['parsedJson']>(
      (packet.tailoredResumeVersion.contentJson || packet.resumeDocument.parsedJson),
      { education: [], skills: [], experience: [], projects: [], awards: [] }
    )
    try {
      const { path } = await generateResumePDF(
        packet.tailoredResumeVersion.renderedText,
        parsedJson,
        packet.job.title,
        packet.job.company
      )
      await prisma.documentVersion.update({ where: { id: packet.tailoredResumeVersion.id }, data: { pdfPath: path } })
      results.resume = path
    } catch (e) {
      console.error('Resume PDF error:', e)
    }
  }

  // Generate cover letter PDF
  if (packet.tailoredCoverVersion) {
    try {
      const profile = await prisma.userProfile.findFirst()
      const { path } = await generateCoverLetterPDF(
        packet.tailoredCoverVersion.renderedText,
        profile?.name || 'Applicant'
      )
      await prisma.documentVersion.update({ where: { id: packet.tailoredCoverVersion.id }, data: { pdfPath: path } })
      results.coverLetter = path
    } catch (e) {
      console.error('Cover letter PDF error:', e)
    }
  }

  // Mark packet as exported
  await prisma.applicationPacket.update({ where: { id }, data: { status: 'exported' } })

  return NextResponse.json({ ok: true, ...results })
}
