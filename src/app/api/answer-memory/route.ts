import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const qType = searchParams.get('questionType')
  const answers = await prisma.answerMemory.findMany({
    where: qType ? { questionType: qType } : undefined,
    orderBy: { usedCount: 'desc' },
    take: 20,
  })
  return NextResponse.json(answers)
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const answer = await prisma.answerMemory.create({
    data: {
      questionType: String(body.questionType ?? 'general'),
      questionText: String(body.questionText ?? '').slice(0, 500),
      answer: String(body.answer ?? '').slice(0, 2000),
      wordCount: Number(body.wordCount) || 0,
      jobId: body.jobId ?? null,
      notes: String(body.notes ?? ''),
    },
  })
  return NextResponse.json(answer, { status: 201 })
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}))
  const { id, ...updates } = body
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })
  const answer = await prisma.answerMemory.update({
    where: { id },
    data: {
      answer: updates.answer ? String(updates.answer).slice(0, 2000) : undefined,
      notes: updates.notes !== undefined ? String(updates.notes) : undefined,
      usedCount: updates.incrementUsed ? { increment: 1 } : undefined,
    },
  })
  return NextResponse.json(answer)
}
