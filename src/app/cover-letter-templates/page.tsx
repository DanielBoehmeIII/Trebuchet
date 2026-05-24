'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDate, truncate } from '@/lib/utils'
import { DOCUMENT_TYPE_COVER_LETTER, DOCUMENT_TYPE_RESUME } from '@/lib/document-types'

interface Template {
  id: string
  name: string
  templateType: string
  body: string
  slotsJson: string[]
  groundedClaimsJson: string[]
  document?: { id: string; label: string } | null
}

interface DocumentOption {
  id: string
  type: string
  label: string
  filename: string
  rawText: string
  isDefault: boolean
  createdAt: string
  claimsCount?: number
  versionsCount?: number
}

interface ProviderStatus {
  provider: string
  model: string
  available: boolean
}

const ROLE_CATEGORIES = ['general application', 'software engineering', 'AI engineering', 'full-stack', 'data/API', 'internship']

export default function CoverLetterTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [resumes, setResumes] = useState<DocumentOption[]>([])
  const [coverLetters, setCoverLetters] = useState<DocumentOption[]>([])
  const [selected, setSelected] = useState<Template | null>(null)
  const [selectedResumeId, setSelectedResumeId] = useState('')
  const [selectedCoverId, setSelectedCoverId] = useState('')
  const [roleCategory, setRoleCategory] = useState(ROLE_CATEGORIES[0])
  const [provider, setProvider] = useState<ProviderStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    const [templatesRes, resumesRes, coversRes, providerRes] = await Promise.all([
      fetch('/api/cover-letter-templates'),
      fetch(`/api/documents?type=${DOCUMENT_TYPE_RESUME}`),
      fetch(`/api/documents?type=${DOCUMENT_TYPE_COVER_LETTER}`),
      fetch('/api/ai/status'),
    ])
    const [templatesData, resumesData, coversData, providerData] = await Promise.all([
      templatesRes.json().catch(() => []),
      resumesRes.json().catch(() => []),
      coversRes.json().catch(() => []),
      providerRes.json().catch(() => null),
    ])
    const templateList = Array.isArray(templatesData) ? templatesData : []
    const resumeList = Array.isArray(resumesData) ? resumesData : []
    const coverList = Array.isArray(coversData) ? coversData : []
    setTemplates(templateList)
    setResumes(resumeList)
    setCoverLetters(coverList)
    setProvider(providerData)
    setSelected(current => templateList.find((t: Template) => t.id === current?.id) ?? templateList[0] ?? null)
    setSelectedResumeId(current => current || resumeList.find((d: DocumentOption) => d.isDefault)?.id || resumeList[0]?.id || '')
    setSelectedCoverId(current => current || coverList.find((d: DocumentOption) => d.isDefault)?.id || coverList[0]?.id || '')
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function setDefaultCover(docId: string) {
    await fetch(`/api/documents/${docId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    })
    await load()
  }

  async function generate() {
    setGenerating(true)
    setError('')
    const res = await fetch('/api/cover-letter-templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeDocumentId: selectedResumeId,
        coverLetterDocumentId: selectedCoverId,
        roleCategory,
      }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Template generation failed.')
    }
    await load()
    setGenerating(false)
  }

  const selectedResume = resumes.find(d => d.id === selectedResumeId)
  const selectedCover = coverLetters.find(d => d.id === selectedCoverId)

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold">Cover Letter Templates</h1>
          <p className="text-sm text-zinc-400 mt-1">Use uploaded cover letters as the voice and structure source for tailored drafts.</p>
        </div>
        <Button onClick={generate} disabled={generating || !selectedResumeId || !selectedCoverId}>
          {generating ? 'Generating...' : 'Generate from Resume + Uploaded Cover Letter'}
        </Button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-950/30 border border-red-700 text-sm text-red-300">
          {error}
        </div>
      )}

      <Card className="border-zinc-700 mb-6">
        <CardHeader><CardTitle className="text-base">Generation Inputs</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Resume evidence</Label>
            <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">Select resume</SelectItem>
                {resumes.map(doc => <SelectItem key={doc.id} value={doc.id}>{doc.label}{doc.isDefault ? ' (default)' : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Cover letter style source</Label>
            <Select value={selectedCoverId} onValueChange={setSelectedCoverId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">Select cover letter</SelectItem>
                {coverLetters.map(doc => <SelectItem key={doc.id} value={doc.id}>{doc.label}{doc.isDefault ? ' (default)' : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Role category</Label>
            <Select value={roleCategory} onValueChange={setRoleCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLE_CATEGORIES.map(category => <SelectItem key={category} value={category}>{category}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-xs text-zinc-400">
            <div>AI provider: <span className="text-zinc-200">{provider ? provider.provider : 'loading'}</span></div>
            <div>Model: <span className="text-zinc-200">{provider ? provider.model : 'loading'}</span></div>
            <div>Selected resume: <span className="text-zinc-200">{selectedResume?.label ?? 'none'}</span></div>
            <div>Style source: <span className="text-zinc-200">{selectedCover?.label ?? 'none'}</span></div>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-3">Uploaded Cover Letter Templates</h2>
        {loading ? (
          <p className="text-sm text-zinc-500">Loading...</p>
        ) : coverLetters.length === 0 ? (
          <Card className="border-zinc-700">
            <CardContent className="py-8 text-center text-zinc-500">
              Upload a cover letter in Documents to use it as a style source.
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {coverLetters.map(doc => (
              <button
                key={doc.id}
                onClick={() => setSelectedCoverId(doc.id)}
                className={`text-left p-4 rounded-md border transition-colors ${selectedCoverId === doc.id ? 'border-green-500 bg-zinc-800' : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{doc.label}</div>
                    <div className="text-xs text-zinc-500 mt-1">{formatDate(doc.createdAt)} · {doc.filename || 'pasted text'}</div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {doc.isDefault && <Badge className="text-xs bg-green-700">Default</Badge>}
                    <Badge variant={doc.rawText.trim() ? 'secondary' : 'outline'} className="text-xs">
                      {doc.rawText.trim() ? 'Text extracted' : 'No text'}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs text-zinc-400 mt-3 whitespace-pre-wrap">{truncate(doc.rawText || 'No extracted text available.', 360)}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
                  <span>{doc.claimsCount ?? 0} claims · {doc.versionsCount ?? 0} versions</span>
                  {!doc.isDefault && (
                    <span
                      className="text-green-400"
                      onClick={(event) => {
                        event.stopPropagation()
                        setDefaultCover(doc.id)
                      }}
                    >
                      Set default
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {templates.length > 0 && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            {templates.map(t => (
              <button
                key={t.id}
                onClick={() => setSelected(t)}
                className={`w-full text-left p-3 rounded-md border ${selected?.id === t.id ? 'border-green-500 bg-zinc-800' : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'}`}
              >
                <div className="font-medium text-sm">{t.name}</div>
                <div className="text-xs text-zinc-500 mt-1">{t.document?.label ?? 'Uploaded cover letter'} · {t.templateType}</div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selected && (
              <Card className="border-zinc-700">
                <CardHeader><CardTitle className="text-base">{selected.name}</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="text-sm font-medium mb-2">Tailoring Slots</div>
                    <div className="flex flex-wrap gap-2">
                      {selected.slotsJson.map(slot => <Badge key={slot} variant="outline">{slot}</Badge>)}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-medium mb-2">Resume Claims Available</div>
                    <div className="flex flex-wrap gap-2">
                      {selected.groundedClaimsJson.slice(0, 10).map(claim => <Badge key={claim} variant="secondary">{claim}</Badge>)}
                    </div>
                  </div>
                  <Textarea value={selected.body} readOnly rows={18} className="font-mono text-xs" />
                  <p className="text-xs text-yellow-400">This uploaded letter is a style source. Tailored cover letters still use selected resume evidence and job details as the claim source.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
