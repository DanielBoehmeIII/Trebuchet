import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { renderCoverLetterTemplate } from '@/lib/cover-letter-templates'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const jobId = body.jobId as string | undefined
  if (!jobId) return NextResponse.json({ error: 'jobId is required' }, { status: 400 })

  const template = await prisma.coverLetterTemplate.findUnique({ where: { id } })
  if (!template) return NextResponse.json({ error: 'Template not found' }, { status: 404 })

  const job = await prisma.jobPosting.findUnique({ where: { id: jobId } })
  if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  const resume = template.documentId
    ? await prisma.document.findUnique({ where: { id: template.documentId } })
    : await prisma.document.findFirst({ where: { type: 'resume', isDefault: true } })
  const parsed = safeJson<{ skills?: string[] }>(resume?.parsedJson, {})
  const resumeEvidence = await prisma.resumeEvidence.findMany({
    where: resume ? { documentId: resume.id } : undefined,
  })

  const result = renderCoverLetterTemplate({
    template,
    job: {
      title: job.title,
      company: job.company,
      keywords: safeJson<string[]>(job.keywords, []),
      requirements: safeJson<string[]>(job.requirements, []),
      description: job.description,
    },
    resumeSkills: parsed.skills ?? [],
    evidence: resumeEvidence.map(e => ({
      claimText: e.claimText,
      category: e.category,
      normalizedSkill: e.normalizedSkill,
      sourceLabel: e.sourceLabel,
      sourceSpan: e.sourceSpan,
    })),
  })

  return NextResponse.json(result)
}
