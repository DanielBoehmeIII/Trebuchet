import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { parsePdfBuffer, parseDocxBuffer, saveUploadedFile, parseDocumentText } from '@/lib/pdf-parser'
import { extractClaimsFromText } from '@/lib/claim-extractor'
import { buildResumeEvidence } from '@/lib/evidence-graph'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  let rawText = ''
  let filename = ''
  let mimeType = 'text/plain'
  let filePath: string | undefined

  try {
    const contentType = req.headers.get('content-type') ?? ''

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      const file = formData.get('file') as File | null
      const label = (formData.get('label') as string | null) ?? ''
      const type = (formData.get('type') as string | null) ?? 'resume'

      if (!file || file.size === 0) {
        return NextResponse.json({ error: 'No file provided' }, { status: 400 })
      }

      filename = file.name
      mimeType = file.type || 'application/octet-stream'
      const buffer = Buffer.from(await file.arrayBuffer())

      // Extract text based on mime type
      if (mimeType === 'application/pdf' || filename.endsWith('.pdf')) {
        try {
          rawText = await parsePdfBuffer(buffer)
        } catch (e) {
          return NextResponse.json({ error: `PDF parse error: ${e}. Paste text instead.`, fallback: true }, { status: 422 })
        }
      } else if (mimeType.includes('word') || filename.endsWith('.docx')) {
        try {
          rawText = await parseDocxBuffer(buffer)
        } catch {
          return NextResponse.json({ error: 'DOCX parse failed. Paste text instead.', fallback: true }, { status: 422 })
        }
      } else if (mimeType === 'text/plain' || filename.endsWith('.txt')) {
        rawText = buffer.toString('utf-8')
      } else {
        return NextResponse.json({ error: 'Unsupported file type. Upload PDF, DOCX, or TXT.' }, { status: 400 })
      }

      // Save original file
      filePath = await saveUploadedFile(buffer, filename)

      const parsedJson = parseDocumentText(rawText)
      const doc = await createDocument({ type, label: label || filename, filename, mimeType, rawText, parsedJson })
      return NextResponse.json(doc, { status: 201 })
    }

    // JSON body with pasted text
    const body = await req.json()
    rawText = body.rawText ?? body.text ?? ''
    filename = body.filename ?? 'pasted.txt'
    mimeType = 'text/plain'
    const type = body.type ?? 'resume'
    const label = body.label ?? filename

    if (!rawText.trim()) {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 })
    }

    const parsedJson = parseDocumentText(rawText)
    const doc = await createDocument({ type, label, filename, mimeType, rawText, parsedJson })
    return NextResponse.json(doc, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

async function createDocument(data: {
  type: string; label: string; filename: string; mimeType: string
  rawText: string; parsedJson: ReturnType<typeof parseDocumentText>
}) {
  // Unset any existing defaults of this type
  if (data.type === 'resume' || data.type === 'cover_letter') {
    const hasDefault = await prisma.document.findFirst({ where: { type: data.type, isDefault: true } })
    if (!hasDefault) {
      // This will be default
    }
  }

  const totalDocs = await prisma.document.count({ where: { type: data.type } })

  const doc = await prisma.document.create({
    data: {
      type: data.type,
      label: data.label,
      filename: data.filename,
      mimeType: data.mimeType,
      rawText: data.rawText,
      parsedJson: JSON.stringify(data.parsedJson),
      isDefault: totalDocs === 0,
    },
  })

  // Create original version
  const version = await prisma.documentVersion.create({
    data: {
      documentId: doc.id,
      versionType: 'original',
      renderedText: data.rawText,
      contentJson: JSON.stringify(data.parsedJson),
    },
  })

  // Extract and save claims
  const claims = extractClaimsFromText(data.rawText, data.parsedJson)
  if (claims.length > 0) {
    await prisma.claim.createMany({
      data: claims.map(c => ({
        documentId: doc.id,
        text: c.text.slice(0, 500),
        category: c.category,
        confidence: c.confidence,
        normalizedKeywords: JSON.stringify(c.normalizedKeywords),
      })),
    })
  }

  const evidence = buildResumeEvidence(data.parsedJson)
  if (evidence.length > 0) {
    await prisma.resumeEvidence.createMany({
      data: evidence.map(e => ({
        documentId: doc.id,
        claimText: e.claimText.slice(0, 800),
        category: e.category,
        normalizedSkill: e.normalizedSkill,
        sourceLabel: e.sourceLabel,
        sourceSpan: e.sourceSpan.slice(0, 800),
        confidence: e.confidence,
      })),
    })
  }

  return {
    ...doc,
    parsedJson: data.parsedJson,
    claimsExtracted: claims.length,
    resumeEvidenceExtracted: evidence.length,
    originalVersionId: version.id,
  }
}
