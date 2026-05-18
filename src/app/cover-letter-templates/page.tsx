'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'

interface Template {
  id: string
  name: string
  templateType: string
  body: string
  slotsJson: string[]
  groundedClaimsJson: string[]
  document?: { label: string } | null
}

export default function CoverLetterTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [selected, setSelected] = useState<Template | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)

  async function load() {
    setLoading(true)
    const res = await fetch('/api/cover-letter-templates')
    const data = await res.json()
    setTemplates(Array.isArray(data) ? data : [])
    setSelected((Array.isArray(data) ? data : [])[0] ?? null)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function generate() {
    setGenerating(true)
    await fetch('/api/cover-letter-templates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    await load()
    setGenerating(false)
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Cover Letter Templates</h1>
          <p className="text-sm text-zinc-400 mt-1">Reusable, resume-grounded templates with explicit slots for job-specific edits.</p>
        </div>
        <Button onClick={generate} disabled={generating}>{generating ? 'Generating...' : 'Generate from Default Resume'}</Button>
      </div>

      {loading ? (
        <p className="text-sm text-zinc-500">Loading...</p>
      ) : templates.length === 0 ? (
        <Card className="border-zinc-700">
          <CardContent className="py-10 text-center text-zinc-500">
            Upload a resume in Documents, then generate templates.
          </CardContent>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            {templates.map(t => (
              <button
                key={t.id}
                onClick={() => setSelected(t)}
                className={`w-full text-left p-3 rounded-md border ${selected?.id === t.id ? 'border-green-500 bg-zinc-800' : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'}`}
              >
                <div className="font-medium text-sm">{t.name}</div>
                <div className="text-xs text-zinc-500 mt-1">{t.document?.label ?? 'Resume'} · {t.templateType}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selected && (
              <Card className="border-zinc-700">
                <CardHeader>
                  <CardTitle className="text-base">{selected.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="text-sm font-medium mb-2">Slots</div>
                    <div className="flex flex-wrap gap-2">
                      {selected.slotsJson.map(slot => <Badge key={slot} variant="outline">{slot}</Badge>)}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium mb-2">Grounded Claims</div>
                    <div className="flex flex-wrap gap-2">
                      {selected.groundedClaimsJson.slice(0, 10).map(claim => <Badge key={claim} variant="secondary">{claim}</Badge>)}
                    </div>
                  </div>
                  <Textarea value={selected.body} readOnly rows={18} className="font-mono text-xs" />
                  <p className="text-xs text-yellow-400">Review before sending. Templates are grounded in uploaded resume evidence and should not be treated as auto-submit content.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
