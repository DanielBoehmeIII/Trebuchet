import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parseDocumentText } from '@/lib/pdf-parser'
import { extractClaimsFromText } from '@/lib/claim-extractor'
import { buildResumeEvidence } from '@/lib/evidence-graph'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const doc = await prisma.document.findUnique({ where: { id } })
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const parsedJson = parseDocumentText(doc.rawText)
  const claims = extractClaimsFromText(doc.rawText, parsedJson)
  const evidence = buildResumeEvidence(parsedJson)

  // Update document with fresh parse
  await prisma.document.update({
    where: { id },
    data: { parsedJson: JSON.stringify(parsedJson) },
  })

  // Replace claims
  await prisma.claim.deleteMany({ where: { documentId: id } })
  if (claims.length > 0) {
    await prisma.claim.createMany({
      data: claims.map(c => ({
        documentId: id,
        text: c.text.slice(0, 500),
        category: c.category,
        confidence: c.confidence,
        normalizedKeywords: JSON.stringify(c.normalizedKeywords),
      })),
    })
  }

  await prisma.resumeEvidence.deleteMany({ where: { documentId: id } })
  if (evidence.length > 0) {
    await prisma.resumeEvidence.createMany({
      data: evidence.map(e => ({
        documentId: id,
        claimText: e.claimText.slice(0, 800),
        category: e.category,
        normalizedSkill: e.normalizedSkill,
        sourceLabel: e.sourceLabel,
        sourceSpan: e.sourceSpan.slice(0, 800),
        confidence: e.confidence,
      })),
    })
  }

  return NextResponse.json({ parsedJson, claimsExtracted: claims.length, resumeEvidenceExtracted: evidence.length })
}
