import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'
import { documentTypeFilter } from '@/lib/document-types'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type')

  const docs = await prisma.document.findMany({
    where: documentTypeFilter(type),
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    include: {
      _count: { select: { claims: true, versions: true } },
    },
  })
  return NextResponse.json(docs.map(d => ({
    ...d,
    parsedJson: safeJson(d.parsedJson, {}),
    claimsCount: d._count.claims,
    versionsCount: d._count.versions,
  })))
}
