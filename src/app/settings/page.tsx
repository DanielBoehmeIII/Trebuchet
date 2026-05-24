'use client'
import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Settings, Shield, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react'

interface AIConfig {
  provider: string
  model: string | null
  available: boolean
  ollamaBaseUrl: string | null
  ollamaModel: string | null
  hasOpenAIKey: boolean
  hasAnthropicKey: boolean
}

export default function SettingsPage() {
  const [openaiKey, setOpenaiKey] = useState('')
  const [anthropicKey, setAnthropicKey] = useState('')
  const [config, setConfig] = useState<AIConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/ai/config')
      .then(res => {
        if (!res.ok) throw new Error(`Failed to load AI config (${res.status})`)
        return res.json()
      })
      .then((data: AIConfig) => {
        setConfig(data)
        setLoading(false)
      })
      .catch(err => {
        setError(err.message)
        setLoading(false)
      })
  }, [])

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-100">Settings</h1>
        <p className="text-sm text-zinc-500 mt-0.5">Configure AI provider and extension options</p>
      </div>

      <div className="space-y-5">
        {/* AI Provider */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Settings className="h-4 w-4" />AI Provider</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading && (
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading AI configuration...
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-950/30 border border-red-800/40 rounded text-sm text-red-300">
                Failed to load AI configuration: {error}
              </div>
            )}

            {!loading && !error && config?.provider === 'mock' && (
              <div className="p-3 bg-green-950/30 border border-green-800/40 rounded text-sm text-green-300">
                <strong>Mock mode is active.</strong> The app generates template-based cover letters and messages using your evidence data — no API key required.
                Add a real API key below to get AI-powered personalization.
              </div>
            )}

            {!loading && !error && config?.provider === 'ollama' && (
              <div className="p-3 bg-blue-950/30 border border-blue-800/40 rounded text-sm text-blue-300">
                <strong>Ollama mode is active.</strong>
                <div className="mt-2 space-y-1">
                  <div>Base URL: <code className="text-blue-400">{config.ollamaBaseUrl || 'http://localhost:11434'}</code></div>
                  <div>Model: <code className="text-blue-400">{config.model}</code></div>
                  <div className="mt-2">Test endpoint: <code className="text-blue-400">/api/ai/test</code></div>
                </div>
              </div>
            )}

            {!loading && !error && config?.provider === 'openai' && (
              <div className="p-3 bg-blue-950/30 border border-blue-800/40 rounded text-sm text-blue-300">
                <strong>OpenAI mode is active.</strong>
                <div className="mt-2 space-y-1">
                  <div>Model: <code className="text-blue-400">{config.model}</code></div>
                  <div>API key: {config.hasOpenAIKey ? <span className="text-green-400">Configured</span> : <span className="text-yellow-400">Not configured</span>}</div>
                </div>
              </div>
            )}

            {!loading && !error && config?.provider === 'anthropic' && (
              <div className="p-3 bg-blue-950/30 border border-blue-800/40 rounded text-sm text-blue-300">
                <strong>Anthropic mode is active.</strong>
                <div className="mt-2 space-y-1">
                  <div>Model: <code className="text-blue-400">{config.model}</code></div>
                  <div>API key: {config.hasAnthropicKey ? <span className="text-green-400">Configured</span> : <span className="text-yellow-400">Not configured</span>}</div>
                </div>
              </div>
            )}

            {!loading && !error && config?.provider === 'openai' && !config.hasOpenAIKey && (
              <div>
                <Label>OpenAI API Key</Label>
                <Input type="password" value={openaiKey} onChange={e => setOpenaiKey(e.target.value)} placeholder="sk-..." />
                <p className="text-xs text-zinc-500 mt-1">Add to .env file: OPENAI_API_KEY=sk-... and set AI_PROVIDER=openai</p>
              </div>
            )}

            {!loading && !error && config?.provider === 'anthropic' && !config.hasAnthropicKey && (
              <div>
                <Label>Anthropic API Key</Label>
                <Input type="password" value={anthropicKey} onChange={e => setAnthropicKey(e.target.value)} placeholder="sk-ant-..." />
                <p className="text-xs text-zinc-500 mt-1">Add to .env file: ANTHROPIC_API_KEY=sk-ant-... and set AI_PROVIDER=anthropic</p>
              </div>
            )}

            <div className="text-xs text-zinc-600">
              <p className="mb-1">To change AI provider, edit <code className="text-zinc-400">.env</code> and restart the server:</p>
              <pre className="bg-zinc-800 rounded p-2 text-zinc-300">{`AI_PROVIDER=ollama\nOLLAMA_BASE_URL=http://localhost:11434\nOLLAMA_MODEL=<your-ollama-model>`}</pre>
            </div>
          </CardContent>
        </Card>

        {/* Chrome Extension */}
        <Card>
          <CardHeader><CardTitle>Chrome Extension</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-zinc-300">Extension status</p>
                <p className="text-xs text-zinc-500">Load from <code>extension/</code> folder in Chrome</p>
              </div>
              <Badge variant="yellow">Needs loading</Badge>
            </div>
            <div className="text-xs text-zinc-500 space-y-1.5">
              <p className="font-medium text-zinc-400">How to install:</p>
              <ol className="space-y-1 list-decimal list-inside text-zinc-600">
                <li>Open Chrome → go to <code>chrome://extensions</code></li>
                <li>Enable &quot;Developer mode&quot; (top right)</li>
                <li>Click &quot;Load unpacked&quot;</li>
                <li>Select the <code>extension/</code> folder in this repo</li>
                <li>Pin the Trebuchet extension to your toolbar</li>
              </ol>
            </div>
            <div className="p-2.5 bg-zinc-800/50 rounded text-xs text-zinc-400">
              Extension will connect to <code>http://localhost:3000</code> by default.<br />
              Change in extension options if running on a different port.
            </div>
          </CardContent>
        </Card>

        {/* Safety */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Shield className="h-4 w-4 text-green-400" />Safety & Legal</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs text-zinc-500">
            <div className="flex gap-2 p-2.5 bg-zinc-800/50 rounded">
              <Shield className="h-4 w-4 text-green-400 shrink-0 mt-0.5" />
              <div>Trebuchet <strong className="text-zinc-300">never auto-submits</strong> job applications. Final submission always requires your review and action.</div>
            </div>
            <div className="flex gap-2 p-2.5 bg-zinc-800/50 rounded">
              <Shield className="h-4 w-4 text-green-400 shrink-0 mt-0.5" />
              <div>All generated text is <strong className="text-zinc-300">grounded in your evidence</strong>. Unsupported claims are flagged for review.</div>
            </div>
            <div className="flex gap-2 p-2.5 bg-zinc-800/50 rounded">
              <AlertTriangle className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
              <div>Do not scrape job boards behind authentication. Only use publicly visible job descriptions.</div>
            </div>
            <div className="flex gap-2 p-2.5 bg-zinc-800/50 rounded">
              <AlertTriangle className="h-4 w-4 text-yellow-400 shrink-0 mt-0.5" />
              <div>Contact suggestions are search guidance only. Review all outreach before sending.</div>
            </div>
          </CardContent>
        </Card>

        {/* Database */}
        <Card>
          <CardHeader><CardTitle>Data Storage</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs text-zinc-500">
            <p>All data is stored locally in <code className="text-zinc-400">prisma/dev.db</code> (SQLite). Nothing is sent to external servers unless you configure a real AI provider.</p>
            <p>To reset all data: <code className="text-zinc-400">rm prisma/dev.db && npm run db:push</code></p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => window.open('http://localhost:5555', '_blank')}>
                <ExternalLink className="h-3.5 w-3.5" />Open Prisma Studio
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
