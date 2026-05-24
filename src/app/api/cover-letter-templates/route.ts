import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { COVER_TEMPLATE_SLOTS } from '@/lib/cover-letter-templates'
import { DOCUMENT_TYPE_COVER_LETTER, DOCUMENT_TYPE_RESUME, isCoverLetterDocumentType, isResumeDocumentType } from '@/lib/document-types'

function serialize(t: { slotsJson: string; groundedClaimsJson: string; [key: string]: unknown }) {
  return {
    ...t,
    slotsJson: safeJson<string[]>(t.slotsJson, []),
    groundedClaimsJson: safeJson<string[]>(t.groundedClaimsJson, []),
  }
}

export async function GET() {
  const templates = await prisma.coverLetterTemplate.findMany({
    orderBy: { createdAt: 'desc' },
    include: { document: { select: { id: true, label: true } } },
  })
  return NextResponse.json(templates.map(serialize))
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const documentId = body.resumeDocumentId as string | undefined
  const coverLetterDocumentId = body.coverLetterDocumentId as string | undefined
  const roleCategory = String(body.roleCategory ?? 'uploaded cover letter style').trim() || 'uploaded cover letter style'

  const resume = documentId
    ? await prisma.document.findUnique({ where: { id: documentId } })
    : await prisma.document.findFirst({ where: { type: DOCUMENT_TYPE_RESUME, isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: DOCUMENT_TYPE_RESUME } })

  if (!resume) return NextResponse.json({ error: 'Upload a resume before generating templates.' }, { status: 400 })
  if (!isResumeDocumentType(resume.type)) return NextResponse.json({ error: 'Selected resume document is not a resume.' }, { status: 400 })

  const cover = coverLetterDocumentId
    ? await prisma.document.findUnique({ where: { id: coverLetterDocumentId } })
    : await prisma.document.findFirst({ where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] }, isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: { in: [DOCUMENT_TYPE_COVER_LETTER, 'cover_letter'] } } })

  if (!cover) return NextResponse.json({ error: 'Upload a cover letter before generating a style template.' }, { status: 400 })
  if (!isCoverLetterDocumentType(cover.type)) return NextResponse.json({ error: 'Selected style source is not a cover letter.' }, { status: 400 })
  if (!cover.rawText.trim()) return NextResponse.json({ error: 'Selected cover letter has no extracted text.' }, { status: 400 })

  const resumeClaims = await prisma.resumeEvidence.findMany({
    where: { documentId: resume.id },
    orderBy: { confidence: 'desc' },
    take: 12,
  })
  const parsed = safeJson<{ skills?: string[]; projects?: Array<{ name?: string; description?: string }> }>(resume.parsedJson, {})
  const groundedClaims = Array.from(new Set([
    ...resumeClaims.map(c => c.claimText),
    ...(parsed.skills ?? []).slice(0, 8),
    ...(parsed.projects ?? []).flatMap(p => [p.name, p.description]).filter((v): v is string => Boolean(v)).slice(0, 6),
  ])).slice(0, 14)

  await prisma.coverLetterTemplate.deleteMany({
    where: {
      documentId: cover.id,
      templateType: roleCategory,
    },
  })

  const template = await prisma.coverLetterTemplate.create({
    data: {
      documentId: cover.id,
      name: `${cover.label} style source`,
      templateType: roleCategory,
      body: cover.rawText,
      slotsJson: JSON.stringify(COVER_TEMPLATE_SLOTS),
      groundedClaimsJson: JSON.stringify(groundedClaims),
    },
  })

  return NextResponse.json({
    resumeId: resume.id,
    coverLetterDocumentId: cover.id,
    templates: [serialize(template)],
  }, { status: 201 })
}
