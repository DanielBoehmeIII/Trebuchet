import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { generateCoverLetterTemplatesFromResume, COVER_TEMPLATE_SLOTS } from '@/lib/cover-letter-templates'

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
  const documentId = body.documentId as string | undefined
  const resume = documentId
    ? await prisma.document.findUnique({ where: { id: documentId } })
    : await prisma.document.findFirst({ where: { type: 'resume', isDefault: true } }) ??
      await prisma.document.findFirst({ where: { type: 'resume' } })

  if (!resume) return NextResponse.json({ error: 'Upload a resume before generating templates.' }, { status: 400 })

  const parsed = safeJson<Parameters<typeof generateCoverLetterTemplatesFromResume>[0]>(resume.parsedJson, {
    education: [], skills: [], experience: [], projects: [], awards: [],
  })
  const generated = generateCoverLetterTemplatesFromResume(parsed)

  await prisma.coverLetterTemplate.deleteMany({ where: { documentId: resume.id } })
  const created = []
  for (const template of generated) {
    created.push(await prisma.coverLetterTemplate.create({
      data: {
        documentId: resume.id,
        name: template.name,
        templateType: template.templateType,
        body: template.body,
        slotsJson: JSON.stringify(COVER_TEMPLATE_SLOTS),
        groundedClaimsJson: JSON.stringify(template.groundedClaims),
      },
    }))
  }

  return NextResponse.json({ resumeId: resume.id, templates: created.map(serialize) }, { status: 201 })
}
