import { NextResponse } from 'next/server'
import { getProvider } from '@/lib/ai'

export const runtime = 'nodejs'

export async function GET() {
  const provider = getProvider()
  return NextResponse.json({
    provider: provider.name(),
    model: provider.modelName(),
    available: provider.isAvailable(),
    label: `${provider.name()} · ${provider.modelName()}`,
  })
}
