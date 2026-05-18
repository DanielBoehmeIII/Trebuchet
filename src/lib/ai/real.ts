import type { AIProvider, GenerateRequest, GenerateResponse } from './types'

export class OpenAIProvider implements AIProvider {
  private apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  isAvailable() { return !!this.apiKey }
  name() { return 'openai' }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userInput },
        ],
        temperature: 0.7,
        max_tokens: 1200,
      }),
    })
    if (!res.ok) {
      const err = await res.text()
      return { content: '', provider: 'openai', error: err }
    }
    const json = await res.json()
    const content = json.choices?.[0]?.message?.content ?? ''
    return { content, provider: 'openai' }
  }
}

export class AnthropicProvider implements AIProvider {
  private apiKey: string

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  isAvailable() { return !!this.apiKey }
  name() { return 'anthropic' }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1200,
        system: req.systemPrompt,
        messages: [{ role: 'user', content: req.userInput }],
      }),
    })
    if (!res.ok) {
      const err = await res.text()
      return { content: '', provider: 'anthropic', error: err }
    }
    const json = await res.json()
    const content = json.content?.[0]?.text ?? ''
    return { content, provider: 'anthropic' }
  }
}
