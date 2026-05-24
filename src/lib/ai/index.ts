import type { AIProvider } from './types'
import { MockProvider } from './mock'
import { OpenAIProvider, AnthropicProvider, OllamaProvider } from './real'

let _provider: AIProvider | null = null

class UnavailableProvider implements AIProvider {
  constructor(
    private provider: string,
    private message: string,
    private model = 'unconfigured'
  ) {}

  isAvailable() { return false }
  name() { return this.provider }
  modelName() { return this.model }

  async generateStructured() {
    return { content: '', provider: this.provider, error: this.message }
  }
}

function mockModeEnabled(providerName: string): boolean {
  return providerName === 'mock'
    || process.env.MOCK_AI === 'true'
    || process.env.AI_MOCK_MODE === 'true'
}

function normalizedProvider(): string {
  return (process.env.AI_PROVIDER ?? process.env.PROVIDER ?? 'mock').trim().toLowerCase()
}

export function getAIProvider(): AIProvider {
  if (_provider) return _provider

  const pref = normalizedProvider()

  if (mockModeEnabled(pref)) {
    _provider = new MockProvider()
    return _provider
  }

  if (pref === 'openai' && process.env.OPENAI_API_KEY) {
    _provider = new OpenAIProvider(process.env.OPENAI_API_KEY)
    return _provider
  }
  if (pref === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    _provider = new AnthropicProvider(process.env.ANTHROPIC_API_KEY)
    return _provider
  }
  if (pref === 'ollama') {
    const model = process.env.OLLAMA_MODEL
    if (!model) {
      _provider = new UnavailableProvider('ollama', 'Ollama is selected, but OLLAMA_MODEL is not set.')
      return _provider
    }
    _provider = new OllamaProvider(
      process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
      model
    )
    return _provider
  }

  if (pref === 'openai') {
    _provider = new UnavailableProvider('openai', 'OpenAI is selected, but OPENAI_API_KEY is not set.', 'gpt-4o-mini')
    return _provider
  }

  if (pref === 'anthropic') {
    _provider = new UnavailableProvider('anthropic', 'Anthropic is selected, but ANTHROPIC_API_KEY is not set.', 'claude-haiku-4-5-20251001')
    return _provider
  }

  _provider = new UnavailableProvider(
    pref || 'unconfigured',
    `Unknown AI_PROVIDER "${pref}". Set AI_PROVIDER to mock, ollama, openai, or anthropic.`
  )
  return _provider
}

export const getProvider = getAIProvider

export type { AIProvider, GenerateRequest, GenerateResponse, GenerationData } from './types'
