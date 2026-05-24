import { NextResponse } from 'next/server'
import { getProvider } from '@/lib/ai'

export const runtime = 'nodejs'

export async function GET() {
  const provider = getProvider()

  return NextResponse.json({
    provider: provider.name(),
    model: provider.modelName(),
    available: provider.isAvailable(),
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || null,
    ollamaModel: process.env.OLLAMA_MODEL || null,
    hasOpenAIKey: !!process.env.OPENAI_API_KEY,
    hasAnthropicKey: !!process.env.ANTHROPIC_API_KEY,
  })
}
