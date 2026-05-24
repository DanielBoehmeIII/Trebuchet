import { NextResponse } from 'next/server'
import { getProvider } from '@/lib/ai'

export const runtime = 'nodejs'

export async function GET() {
  const provider = getProvider()
  const result = await provider.generateStructured({
    task: 'healthcheck',
    systemPrompt: 'Reply with one short sentence confirming the model is available.',
    userInput: 'Confirm Trebuchet generation is ready.',
  })

  return NextResponse.json({
    provider: provider.name(),
    model: provider.modelName(),
    available: provider.isAvailable() && !result.error,
    content: result.content,
    error: result.error,
  }, { status: result.error ? 502 : 200 })
}
