import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { safeJson } from '@/lib/utils'

export async function GET() {
  let profile = await prisma.userProfile.findFirst()
  if (!profile) {
    profile = await prisma.userProfile.create({
      data: {
        name: '',
        email: '',
        location: '',
        targetRoles: '[]',
        preferredJobTypes: '[]',
        constraints: '{}',
      },
    })
  }
  return NextResponse.json({
    ...profile,
    targetRoles: safeJson<string[]>(profile.targetRoles, []),
    preferredJobTypes: safeJson<string[]>(profile.preferredJobTypes, []),
    constraints: safeJson<Record<string, unknown>>(profile.constraints, {}),
  })
}

export async function PUT(req: Request) {
  const body = await req.json()
  let profile = await prisma.userProfile.findFirst()
  const data = {
    name: body.name ?? '',
    email: body.email ?? '',
    phone: body.phone ?? '',
    location: body.location ?? '',
    linkedin: body.linkedin ?? '',
    github: body.github ?? '',
    portfolio: body.portfolio ?? '',
    summary: body.summary ?? '',
    targetRoles: JSON.stringify(body.targetRoles ?? []),
    preferredJobTypes: JSON.stringify(body.preferredJobTypes ?? []),
    constraints: JSON.stringify(body.constraints ?? {}),
  }
  if (profile) {
    profile = await prisma.userProfile.update({ where: { id: profile.id }, data })
  } else {
    profile = await prisma.userProfile.create({ data })
  }
  return NextResponse.json({
    ...profile,
    targetRoles: safeJson<string[]>(profile.targetRoles, []),
    preferredJobTypes: safeJson<string[]>(profile.preferredJobTypes, []),
    constraints: safeJson<Record<string, unknown>>(profile.constraints, {}),
  })
}
