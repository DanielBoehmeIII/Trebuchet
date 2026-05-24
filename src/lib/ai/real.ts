import type { AIProvider, GenerateRequest, GenerateResponse } from './types'

export class OpenAIProvider implements AIProvider {
  private apiKey: string
  private model = 'gpt-4o-mini'

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  isAvailable() { return !!this.apiKey }
  name() { return 'openai' }
  modelName() { return this.model }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userInput },
        ],
        temperature: 0.3,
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
  private model = 'claude-haiku-4-5-20251001'

  constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  isAvailable() { return !!this.apiKey }
  name() { return 'anthropic' }
  modelName() { return this.model }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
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

export class OllamaProvider implements AIProvider {
  private baseUrl: string
  private model: string

  constructor(baseUrl = 'http://localhost:11434', model = '') {
    this.baseUrl = baseUrl.replace(/\/$/, '')
    this.model = model
  }

  isAvailable() { return Boolean(this.baseUrl && this.model) }
  name() { return 'ollama' }
  modelName() { return this.model }

  async generateStructured(req: GenerateRequest): Promise<GenerateResponse> {
    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          messages: [
            { role: 'system', content: req.systemPrompt },
            { role: 'user', content: req.userInput },
          ],
          options: { temperature: 0.3 },
        }),
      })
      if (!res.ok) {
        const err = await res.text()
        return { content: '', provider: 'ollama', error: this.formatOllamaHttpError(res.status, err) }
      }
      const json: unknown = await res.json()
      const content = this.extractChatContent(json)
      if (!content) {
        return {
          content: '',
          provider: 'ollama',
          error: 'Ollama returned an invalid response shape. Expected message.content from /api/chat.',
        }
      }
      return { content, provider: 'ollama' }
    } catch (e) {
      return { content: '', provider: 'ollama', error: this.formatOllamaFetchError(e) }
    }
  }

  private extractChatContent(json: unknown): string {
    if (!json || typeof json !== 'object') return ''
    const message = (json as { message?: unknown }).message
    if (!message || typeof message !== 'object') return ''
    const content = (message as { content?: unknown }).content
    return typeof content === 'string' ? content : ''
  }

  private formatOllamaHttpError(status: number, body: string): string {
    const details = body.trim()
    if (status === 404 || /model.*not.*found|pull/i.test(details)) {
      return `Ollama model "${this.model}" is not available. Run "ollama pull ${this.model}" and try again.${details ? ` Details: ${details}` : ''}`
    }
    return `Ollama request failed with HTTP ${status}.${details ? ` Details: ${details}` : ''}`
  }

  private formatOllamaFetchError(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    if (/fetch failed|ECONNREFUSED|connect|Failed to fetch/i.test(message)) {
      return `Ollama is not running or is unreachable at ${this.baseUrl}. Start it with "ollama serve" and try again.`
    }
    return `Ollama request failed: ${message}`
  }
}
