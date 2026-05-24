'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { formatDate, truncate } from '@/lib/utils'
import { DOCUMENT_TYPE_COVER_LETTER, DOCUMENT_TYPE_RESUME, isCoverLetterDocumentType, isResumeDocumentType } from '@/lib/document-types'

interface Document {
  id: string
  type: string
  label: string
  filename: string
  mimeType: string
  rawText: string
  parsedJson: Record<string, unknown>
  isDefault: boolean
  createdAt: string
  _count?: { claims: number; versions: number }
}

type UploadMode = 'file' | 'paste'

export default function DocumentsPage() {
  const [docs, setDocs] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Document | null>(null)
  const [showUpload, setShowUpload] = useState(false)
  const [uploadMode, setUploadMode] = useState<UploadMode>('file')
  const [uploadType, setUploadType] = useState(DOCUMENT_TYPE_RESUME)
  const [uploadLabel, setUploadLabel] = useState('')
  const [pasteText, setPasteText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadMessage, setUploadMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [parsing, setParsing] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [typeFilter, setTypeFilter] = useState('all')

  const load = async () => {
    setLoading(true)
    const url = typeFilter !== 'all' ? `/api/documents?type=${typeFilter}` : '/api/documents'
    const res = await fetch(url)
    const data = await res.json()
    setDocs(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [typeFilter])

  const handleFileUpload = async () => {
    const file = fileRef.current?.files?.[0]
    if (!file) {
      setUploadMessage({ type: 'error', text: 'Choose a PDF, DOCX, or TXT file first.' })
      return
    }
    setUploading(true)
    setUploadMessage(null)
    const form = new FormData()
    form.append('file', file)
    form.append('type', uploadType)
    form.append('label', uploadLabel || file.name)
    const res = await fetch('/api/documents/upload', { method: 'POST', body: form })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      await load()
      setUploadLabel('')
      if (fileRef.current) fileRef.current.value = ''
      setUploadMessage({ type: 'success', text: `${data.label ?? file.name} uploaded as ${isCoverLetterDocumentType(uploadType) ? 'Cover Letter' : 'Resume'}.` })
      if (isCoverLetterDocumentType(uploadType)) setTypeFilter(DOCUMENT_TYPE_COVER_LETTER)
    } else {
      setUploadMessage({ type: 'error', text: data.error ?? 'Upload failed.' })
    }
    setUploading(false)
  }

  const handlePasteUpload = async () => {
    if (!pasteText.trim()) return
    setUploading(true)
    setUploadMessage(null)
    const res = await fetch('/api/documents/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: pasteText, type: uploadType, label: uploadLabel || `${uploadType} (pasted)` }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      await load()
      setPasteText('')
      setUploadLabel('')
      setUploadMessage({ type: 'success', text: `${data.label ?? 'Document'} saved as ${isCoverLetterDocumentType(uploadType) ? 'Cover Letter' : 'Resume'}.` })
      if (isCoverLetterDocumentType(uploadType)) setTypeFilter(DOCUMENT_TYPE_COVER_LETTER)
    } else {
      setUploadMessage({ type: 'error', text: data.error ?? 'Save failed.' })
    }
    setUploading(false)
  }

  const handleParse = async (docId: string) => {
    setParsing(docId)
    await fetch(`/api/documents/${docId}/parse`, { method: 'POST' })
    const res = await fetch(`/api/documents/${docId}`)
    const data = await res.json()
    setSelected(data)
    await load()
    setParsing(null)
  }

  const handleSetDefault = async (docId: string) => {
    await fetch(`/api/documents/${docId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    })
    await load()
  }

  const handleDelete = async (docId: string) => {
    if (!confirm('Delete this document?')) return
    await fetch(`/api/documents/${docId}`, { method: 'DELETE' })
    if (selected?.id === docId) setSelected(null)
    await load()
  }

  const parsedResumes = docs.filter(d => isResumeDocumentType(d.type))
  const parsedCovers = docs.filter(d => isCoverLetterDocumentType(d.type))
  const others = docs.filter(d => !isResumeDocumentType(d.type) && !isCoverLetterDocumentType(d.type))

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Documents</h1>
          <p className="text-zinc-400 text-sm mt-1">Upload resumes and cover letters. Trebuchet tailors them per job.</p>
        </div>
        <Button onClick={() => setShowUpload(!showUpload)}>
          {showUpload ? 'Cancel' : '+ Upload Document'}
        </Button>
      </div>

      {showUpload && (
        <Card className="mb-6 border-zinc-700">
          <CardHeader><CardTitle className="text-base">Upload Document</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3">
              <div className="flex-1 space-y-2">
                <Label>Document Type</Label>
                <Select value={uploadType} onValueChange={setUploadType}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={DOCUMENT_TYPE_RESUME}>Resume</SelectItem>
                    <SelectItem value={DOCUMENT_TYPE_COVER_LETTER}>Cover Letter</SelectItem>
                    <SelectItem value="project_note">Project Note</SelectItem>
                    <SelectItem value="evidence_note">Evidence Note</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-2">
                <Label>Label (optional)</Label>
                <Input placeholder="e.g. SWE Intern Resume" value={uploadLabel} onChange={e => setUploadLabel(e.target.value)} />
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant={uploadMode === 'file' ? 'default' : 'outline'} size="sm" onClick={() => setUploadMode('file')}>Upload File</Button>
              <Button variant={uploadMode === 'paste' ? 'default' : 'outline'} size="sm" onClick={() => setUploadMode('paste')}>Paste Text</Button>
            </div>

            {uploadMode === 'file' ? (
              <div className="space-y-3">
                <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" className="text-sm text-zinc-300" />
                <p className="text-xs text-zinc-500">Supported: PDF, DOCX, TXT</p>
                <Button onClick={handleFileUpload} disabled={uploading}>{uploading ? 'Uploading…' : 'Upload'}</Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Textarea
                  placeholder="Paste your resume or cover letter text here…"
                  rows={10}
                  value={pasteText}
                  onChange={e => setPasteText(e.target.value)}
                  className="font-mono text-xs"
                />
                <Button onClick={handlePasteUpload} disabled={uploading || !pasteText.trim()}>
                  {uploading ? 'Saving…' : 'Save Document'}
                </Button>
              </div>
            )}
            {uploadMessage && (
              <div className={`rounded-md border p-3 text-sm ${uploadMessage.type === 'success' ? 'border-green-700 bg-green-950/30 text-green-300' : 'border-red-700 bg-red-950/30 text-red-300'}`}>
                {uploadMessage.text}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2 mb-4">
        {['all', DOCUMENT_TYPE_RESUME, DOCUMENT_TYPE_COVER_LETTER].map(f => (
          <Button key={f} size="sm" variant={typeFilter === f ? 'default' : 'outline'} onClick={() => setTypeFilter(f)}>
            {f === 'all' ? 'All' : isResumeDocumentType(f) ? 'Resumes' : 'Cover Letters'}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-zinc-500 text-sm">Loading…</p>
      ) : docs.length === 0 ? (
        <div className="text-center py-16 text-zinc-500">
          <p className="text-lg mb-2">No documents yet</p>
          <p className="text-sm">Upload a resume or cover letter to get started.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-3">
            {docs.map(doc => (
              <div
                key={doc.id}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${selected?.id === doc.id ? 'border-blue-500 bg-zinc-800' : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'}`}
                onClick={async () => {
                  const res = await fetch(`/api/documents/${doc.id}`)
                  setSelected(await res.json())
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{doc.label}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">{formatDate(doc.createdAt)}</p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <Badge variant={isResumeDocumentType(doc.type) ? 'default' : 'secondary'} className="text-xs">
                      {isCoverLetterDocumentType(doc.type) ? 'CL' : doc.type.slice(0, 3).toUpperCase()}
                    </Badge>
                    {doc.isDefault && <Badge className="text-xs bg-green-700">Default</Badge>}
                  </div>
                </div>
                <div className="flex gap-2 mt-2 text-xs text-zinc-500">
                  <span>{doc._count?.claims ?? 0} claims</span>
                  <span>·</span>
                  <span>{doc._count?.versions ?? 0} versions</span>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selected ? (
              <Card className="border-zinc-700">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-base">{selected.label}</CardTitle>
                      <p className="text-xs text-zinc-500 mt-1">{selected.filename || 'pasted text'} · {selected.mimeType}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleParse(selected.id)} disabled={parsing === selected.id}>
                        {parsing === selected.id ? 'Parsing…' : 'Re-parse'}
                      </Button>
                      {!selected.isDefault && (
                        <Button size="sm" variant="outline" onClick={() => handleSetDefault(selected.id)}>Set Default</Button>
                      )}
                      <Button size="sm" variant="outline" className="text-red-400 hover:text-red-300" onClick={() => handleDelete(selected.id)}>Delete</Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {selected.parsedJson && typeof selected.parsedJson === 'object' && Object.keys(selected.parsedJson).length > 0 && (
                    <>
                      <div>
                        <p className="text-sm font-medium mb-2">Parsed Sections</p>
                        <div className="space-y-2 text-sm">
                          {(selected.parsedJson as { name?: string }).name && (
                            <p><span className="text-zinc-400">Name:</span> {(selected.parsedJson as { name?: string }).name}</p>
                          )}
                          {(selected.parsedJson as { skills?: string[] }).skills?.length ? (
                            <div>
                              <span className="text-zinc-400">Skills:</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {((selected.parsedJson as { skills?: string[] }).skills ?? []).map((s: string) => (
                                  <Badge key={s} variant="outline" className="text-xs">{s}</Badge>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {(selected.parsedJson as { education?: unknown[] }).education?.length ? (
                            <p><span className="text-zinc-400">Education:</span> {(selected.parsedJson as { education?: unknown[] }).education?.length} entry/entries</p>
                          ) : null}
                          {(selected.parsedJson as { experience?: unknown[] }).experience?.length ? (
                            <p><span className="text-zinc-400">Experience:</span> {(selected.parsedJson as { experience?: unknown[] }).experience?.length} role(s)</p>
                          ) : null}
                          {(selected.parsedJson as { projects?: unknown[] }).projects?.length ? (
                            <p><span className="text-zinc-400">Projects:</span> {(selected.parsedJson as { projects?: unknown[] }).projects?.length} project(s)</p>
                          ) : null}
                        </div>
                      </div>
                      <Separator className="bg-zinc-700" />
                    </>
                  )}

                  <div>
                    <p className="text-sm font-medium mb-2">Raw Text Preview</p>
                    <pre className="text-xs text-zinc-400 bg-zinc-800 rounded p-3 overflow-auto max-h-64 whitespace-pre-wrap">
                      {truncate(selected.rawText, 1500)}
                    </pre>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="flex items-center justify-center h-48 text-zinc-500 text-sm border border-zinc-700 rounded-lg">
                Select a document to preview
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
