import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      claims: { orderBy: { confidence: 'desc' } },
      versions: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({
    ...doc,
    parsedJson: safeJson(doc.parsedJson, {}),
    claims: doc.claims.map(c => ({ ...c, normalizedKeywords: safeJson<string[]>(c.normalizedKeywords, []) })),
    versions: doc.versions.map(v => ({ ...v, contentJson: safeJson(v.contentJson, {}), diffJson: safeJson<unknown[]>(v.diffJson, []) })),
  })
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  if (body.isDefault === true) {
    const current = await prisma.document.findUnique({ where: { id } })
    if (current) {
      await prisma.document.updateMany({
        where: { type: current.type, id: { not: id } },
        data: { isDefault: false },
      })
    }
  }
  const doc = await prisma.document.update({
    where: { id },
    data: {
      label: body.label,
      rawText: body.rawText,
      isDefault: body.isDefault,
      parsedJson: body.parsedJson ? JSON.stringify(body.parsedJson) : undefined,
    },
  })
  return NextResponse.json({ ...doc, parsedJson: safeJson(doc.parsedJson, {}) })
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await prisma.document.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
