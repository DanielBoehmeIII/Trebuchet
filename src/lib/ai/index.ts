import type { AIProvider } from './types'
import { MockProvider } from './mock'
import { OpenAIProvider, AnthropicProvider } from './real'

let _provider: AIProvider | null = null

export function getProvider(): AIProvider {
  if (_provider) return _provider

  const pref = process.env.AI_PROVIDER ?? 'mock'

  if (pref === 'openai' && process.env.OPENAI_API_KEY) {
    _provider = new OpenAIProvider(process.env.OPENAI_API_KEY)
    return _provider
  }
  if (pref === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    _provider = new AnthropicProvider(process.env.ANTHROPIC_API_KEY)
    return _provider
  }

  _provider = new MockProvider()
  return _provider
}

export type { AIProvider, GenerateRequest, GenerateResponse, GenerationData } from './types'
