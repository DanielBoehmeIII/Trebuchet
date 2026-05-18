import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { buildMessage } from '@/lib/ai/mock'
import type { GenerationData } from '@/lib/ai/types'

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const contact = await prisma.outreachContact.findUnique({
    where: { id },
    include: { job: true },
  })
  if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const profile = await prisma.userProfile.findFirst()
  const evidence = await prisma.evidenceItem.findMany({ take: 5 })
  const resumeDoc = await prisma.document.findFirst({ where: { type: 'resume', isDefault: true } })
    ?? await prisma.document.findFirst({ where: { type: 'resume' } })

  const resumeSkills = resumeDoc
    ? (safeJson<{ skills?: string[] }>(resumeDoc.parsedJson, {}).skills ?? [])
    : []

  const job = contact.job
  const genData: GenerationData = {
    job: {
      title: job?.title ?? '',
      company: contact.company || job?.company || '',
      location: job?.location ?? '',
      keywords: safeJson<string[]>(job?.keywords ?? '[]', []),
      requirements: safeJson<string[]>(job?.requirements ?? '[]', []),
      description: job?.description ?? '',
      compensation: job?.compensation ?? null,
    },
    profile: {
      name: profile?.name ?? '',
      email: profile?.email ?? '',
      location: profile?.location ?? '',
      targetRoles: safeJson<string[]>(profile?.targetRoles ?? '[]', []),
      preferredJobTypes: safeJson<string[]>(profile?.preferredJobTypes ?? '[]', []),
      linkedin: profile?.linkedin ?? '',
      github: profile?.github ?? '',
    },
    resume: {
      name: resumeDoc?.label ?? 'Resume',
      rawText: resumeDoc?.rawText ?? '',
      skills: resumeSkills,
      targetCluster: 'general',
    },
    evidence: evidence.map(e => ({
      type: e.type,
      title: e.title,
      description: e.description,
      skills: safeJson<string[]>(e.skills, []),
      proofUrl: e.proofUrl,
    })),
  }

  const draft = buildMessage(genData)

  const updated = await prisma.outreachContact.update({
    where: { id },
    data: { outreachDraft: draft },
  })

  return NextResponse.json({ outreachDraft: draft, contact: updated })
}
