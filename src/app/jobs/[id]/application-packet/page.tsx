'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DOCUMENT_TYPE_COVER_LETTER, DOCUMENT_TYPE_RESUME } from '@/lib/document-types'

interface DiffEntry {
  action: string
  section: string
  what: string
  reason: string
}

interface GapItem {
  requirement: string
  status: 'covered' | 'partial' | 'missing'
  matchedClaims: string[]
}

interface DocumentVersion {
  id: string
  renderedText: string
  diffJson: DiffEntry[]
  pdfPath?: string | null
}

interface Packet {
  id: string
  status: string
  emailNote: string
  outreachMessage: string
  gapAnalysisJson: GapItem[]
  tailoringDiffJson: DiffEntry[]
  sourceEvidenceJson: string[]
  tailoredResumeAngle: string
  topBulletsJson: string[]
  applicationChecklistJson: string[]
  missingInfoJson: string[]
  confidenceScore: number
  reviewWarning: string
  tailoredResumeVersion: DocumentVersion | null
  tailoredCoverVersion: DocumentVersion | null
  resumeDocument?: { id: string; label: string } | null
  coverDocument?: { id: string; label: string } | null
  job?: { title?: string; company?: string; location?: string | null } | null
}

interface GenerateResult {
  packetId: string
  tailoredResume: { text: string; diff: DiffEntry[] }
  tailoredCover: { text: string; diff: DiffEntry[] }
  emailNote: string
  outreachMessage: string
  gapAnalysis: GapItem[]
  resumeUsed: { id: string; label: string } | null
  coverUsed: { id: string; label: string } | null
}

interface DocumentOption {
  id: string
  type: string
  label: string
  rawText: string
  isDefault: boolean
  createdAt: string
}

interface ProviderStatus {
  provider: string
  model: string
  available: boolean
}

interface ProjectRanking {
  evidenceId: string
  title: string
  type: string
  score: number
  matchReason: string
  skills: string[]
  proofUrl?: string | null
}

interface ContactSearchQuery {
  contactType: string
  query: string
  source: 'linkedin' | 'google'
  priority: number
  rationale: string
  label: string
  confidenceNote: string
  emailDraft?: { subject: string; body: string; wordCount: number }
}

interface EmailVariant {
  contactType: string
  subject: string
  body: string
  wordCount: number
}

type TabKey = 'pack' | 'projects' | 'resume' | 'cover' | 'contacts' | 'emails' | 'email' | 'outreach' | 'gap' | 'diff'

const GAP_COLORS: Record<string, string> = {
  covered: 'bg-green-900/40 border-green-700 text-green-300',
  partial: 'bg-yellow-900/40 border-yellow-700 text-yellow-300',
  missing: 'bg-red-900/40 border-red-700 text-red-300',
}

const DIFF_COLORS: Record<string, string> = {
  reordered: 'text-blue-400',
  emphasized: 'text-green-400',
  trimmed: 'text-red-400',
  rephrased: 'text-yellow-400',
  added: 'text-purple-400',
}

const EMAIL_TYPE_LABELS: Record<string, string> = {
  hiring_manager: 'Hiring Manager',
  engineering_manager: 'Eng Manager',
  recruiter: 'Recruiter',
  pm: 'PM',
  swe_peer: 'SWE Peer',
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? '✓ Copied' : label}
    </Button>
  )
}

function ScoreBar({ score, max = 20 }: { score: number; max?: number }) {
  const pct = Math.min(100, Math.round((score / max) * 100))
  const color = pct >= 60 ? 'bg-green-500' : pct >= 35 ? 'bg-yellow-500' : 'bg-zinc-600'
  return (
    <div className="flex items-center gap-2 mt-1">
      <div className="flex-1 h-1.5 bg-zinc-700 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-zinc-500 w-6 text-right">{score}</span>
    </div>
  )
}

export default function ApplicationPacketPage() {
  const { id: jobId } = useParams<{ id: string }>()
  const [packet, setPacket] = useState<Packet | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [tab, setTab] = useState<TabKey>('pack')
  const [editEmail, setEditEmail] = useState('')
  const [editOutreach, setEditOutreach] = useState('')
  const [saving, setSaving] = useState(false)
  const [exportDone, setExportDone] = useState(false)
  const [error, setError] = useState('')
  const [resumes, setResumes] = useState<DocumentOption[]>([])
  const [coverLetters, setCoverLetters] = useState<DocumentOption[]>([])
  const [selectedResumeId, setSelectedResumeId] = useState('')
  const [selectedCoverId, setSelectedCoverId] = useState('')
  const [provider, setProvider] = useState<ProviderStatus | null>(null)
  // New state for ranking, contacts, emails
  const [rankedProjects, setRankedProjects] = useState<ProjectRanking[]>([])
  const [unrankedProjects, setUnrankedProjects] = useState<string[]>([])
  const [contactQueries, setContactQueries] = useState<ContactSearchQuery[]>([])
  const [emailVariants, setEmailVariants] = useState<EmailVariant[]>([])
  const [activeEmailType, setActiveEmailType] = useState('hiring_manager')
  const [contactWarning, setContactWarning] = useState('')
  // Regenerate with instruction
  const [instruction, setInstruction] = useState('')
  const [showInstruction, setShowInstruction] = useState(false)
  // Generation stepper
  const [stepIndex, setStepIndex] = useState(0)
  const stepTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  // Interactive checklist
  const [checkedItems, setCheckedItems] = useState<Set<number>>(new Set())
  const [markingReady, setMarkingReady] = useState(false)

  const load = async () => {
    setLoading(true)
    const [res, resumesRes, coversRes, providerRes, rankingRes, contactRes] = await Promise.all([
      fetch(`/api/jobs/${jobId}/application-packet`),
      fetch(`/api/documents?type=${DOCUMENT_TYPE_RESUME}`),
      fetch(`/api/documents?type=${DOCUMENT_TYPE_COVER_LETTER}`),
      fetch('/api/ai/status'),
      fetch(`/api/jobs/${jobId}/evidence-ranking`),
      fetch(`/api/jobs/${jobId}/contact-search-plan`),
    ])
    const [resumeList, coverList, providerData, rankingData, contactData] = await Promise.all([
      resumesRes.json().catch(() => []),
      coversRes.json().catch(() => []),
      providerRes.json().catch(() => null),
      rankingRes.json().catch(() => ({})),
      contactRes.json().catch(() => ({})),
    ])
    const safeResumes = Array.isArray(resumeList) ? resumeList : []
    const safeCovers = Array.isArray(coverList) ? coverList : []
    setResumes(safeResumes)
    setCoverLetters(safeCovers)
    setProvider(providerData)
    if (rankingData.ranked) {
      setRankedProjects(rankingData.ranked)
      setUnrankedProjects(rankingData.unranked ?? [])
    }
    if (contactData.searchQueries) {
      setContactQueries(contactData.searchQueries)
      setEmailVariants(contactData.emailVariants ?? [])
      setContactWarning(contactData.warning ?? '')
    }
    if (res.ok) {
      const data: Packet = await res.json()
      setPacket(data)
      setEditEmail(data.emailNote)
      setEditOutreach(data.outreachMessage)
      setSelectedResumeId(current => data.resumeDocument?.id || current || safeResumes.find((d: DocumentOption) => d.isDefault)?.id || safeResumes[0]?.id || '')
      setSelectedCoverId(current => data.coverDocument?.id || current || safeCovers.find((d: DocumentOption) => d.isDefault)?.id || safeCovers[0]?.id || '')
      setError('')
    } else if (res.status === 404) {
      setPacket(null)
      setSelectedResumeId(current => current || safeResumes.find((d: DocumentOption) => d.isDefault)?.id || safeResumes[0]?.id || '')
      setSelectedCoverId(current => current || safeCovers.find((d: DocumentOption) => d.isDefault)?.id || safeCovers[0]?.id || '')
      setError('')
    } else {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Could not load application packet.')
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [jobId])

  const GENERATION_STEPS = [
    'Loading documents & ranking evidence…',
    'Tailoring resume to job keywords…',
    'Generating cover letter with voice matching…',
    'Drafting outreach emails…',
    'Validating & finalizing…',
  ]

  useEffect(() => {
    if (generating) {
      setStepIndex(0)
      stepTimerRef.current = setInterval(() => {
        setStepIndex(i => Math.min(i + 1, GENERATION_STEPS.length - 1))
      }, 2500)
    } else {
      if (stepTimerRef.current) clearInterval(stepTimerRef.current)
      setStepIndex(0)
    }
    return () => { if (stepTimerRef.current) clearInterval(stepTimerRef.current) }
  }, [generating])

  const handleGenerate = async () => {
    setGenerating(true)
    setCheckedItems(new Set())
    const res = await fetch(`/api/jobs/${jobId}/application-packet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeDocumentId: selectedResumeId || undefined,
        coverLetterDocumentId: selectedCoverId || undefined,
        instruction: instruction.trim() || undefined,
      }),
    })
    if (res.ok) {
      const data: GenerateResult = await res.json()
      setEditEmail(data.emailNote)
      setEditOutreach(data.outreachMessage)
      setError('')
      setInstruction('')
      setShowInstruction(false)
      await load()
    } else {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Packet generation failed.')
    }
    setGenerating(false)
  }

  const handleMarkReady = async () => {
    if (!packet) return
    setMarkingReady(true)
    await fetch(`/api/application-packets/${packet.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'reviewed' }),
    })
    await load()
    setMarkingReady(false)
  }

  const handleSaveNotes = async () => {
    if (!packet) return
    setSaving(true)
    await fetch(`/api/application-packets/${packet.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailNote: editEmail, outreachMessage: editOutreach }),
    })
    setSaving(false)
  }

  const handleExport = async () => {
    if (!packet) return
    setExporting(true)
    setExportDone(false)
    const res = await fetch(`/api/application-packets/${packet.id}/export-pdf`, { method: 'POST' })
    setExportDone(res.ok)
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'PDF export failed.')
    }
    setExporting(false)
    await load()
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'pack', label: 'Apply Pack' },
    { key: 'projects', label: `Projects${rankedProjects.length ? ` (${rankedProjects.length})` : ''}` },
    { key: 'resume', label: 'Resume' },
    { key: 'cover', label: 'Cover Letter' },
    { key: 'contacts', label: `Contacts${contactQueries.length ? ` (${contactQueries.length})` : ''}` },
    { key: 'emails', label: `Emails${emailVariants.length ? ` (${emailVariants.length})` : ''}` },
    { key: 'email', label: 'Email Note' },
    { key: 'outreach', label: 'Outreach DM' },
    { key: 'gap', label: 'Gap Analysis' },
    { key: 'diff', label: 'Diff' },
  ]

  if (loading) return <div className="p-6 text-zinc-500">Loading…</div>

  const jobTitle = packet?.job?.title ?? 'Saved job'
  const jobCompany = packet?.job?.company ?? 'Unknown company'
  const jobLocation = packet?.job?.location ?? ''
  const selectedResume = resumes.find(d => d.id === selectedResumeId)
  const selectedCover = coverLetters.find(d => d.id === selectedCoverId)
  const activeEmail = emailVariants.find(v => v.contactType === activeEmailType) ?? emailVariants[0] ?? null

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-2">
        <Link href={`/jobs/${jobId}`} className="text-zinc-400 hover:text-white text-sm">← Back to Job</Link>
      </div>

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Application Packet</h1>
          {packet && (
            <p className="text-zinc-400 text-sm mt-1">
              {jobTitle} @ {jobCompany}
              {jobLocation && <span className="ml-2 text-zinc-500">· {jobLocation}</span>}
            </p>
          )}
        </div>

        <div className="flex gap-2 items-center">
          {packet && (
            <Badge variant={packet.status === 'exported' ? 'default' : 'secondary'} className="text-xs">
              {packet.status}
            </Badge>
          )}
          <Button onClick={handleGenerate} disabled={generating} variant="outline">
            {generating ? 'Generating…' : packet ? 'Re-generate' : 'Generate Packet'}
          </Button>
          {packet && (
            <Button onClick={handleExport} disabled={exporting}>
              {exporting ? 'Exporting…' : 'Export PDFs'}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-950/30 border border-red-700 text-sm text-red-300">
          {error}
        </div>
      )}

      <Card className="border-zinc-700 mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Packet Inputs</CardTitle>
            <button
              onClick={() => setShowInstruction(v => !v)}
              className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              {showInstruction ? '− Hide' : '+ Regeneration instruction'}
            </button>
          </div>
        </CardHeader>
        <CardContent className="grid md:grid-cols-4 gap-4">
          <div className="space-y-2">
            <Label>Resume document</Label>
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
                <SelectItem value="">No uploaded style source</SelectItem>
                {coverLetters.map(doc => <SelectItem key={doc.id} value={doc.id}>{doc.label}{doc.isDefault ? ' (default)' : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-xs text-zinc-400">
            <div>AI provider: <span className="text-zinc-200">{provider ? provider.provider : 'loading'}</span></div>
            <div>Model: <span className="text-zinc-200">{provider ? provider.model : 'loading'}</span></div>
            <div>Available: <span className="text-zinc-200">{provider ? String(provider.available) : 'loading'}</span></div>
          </div>
          <div className="rounded-md border border-zinc-700 bg-zinc-900 p-3 text-xs text-zinc-400">
            <div>Selected resume: <span className="text-zinc-200">{selectedResume?.label ?? packet?.resumeDocument?.label ?? 'none'}</span></div>
            <div>Style source: <span className="text-zinc-200">{selectedCover?.label ?? packet?.coverDocument?.label ?? 'none'}</span></div>
            <div>Job: <span className="text-zinc-200">{jobTitle} @ {jobCompany}</span></div>
          </div>
        </CardContent>
        {showInstruction && (
          <div className="px-6 pb-5 space-y-2">
            <Label className="text-xs text-zinc-400">Regeneration instruction <span className="text-zinc-600">(optional — e.g. &quot;make the cover letter warmer&quot;, &quot;emphasize backend systems&quot;)</span></Label>
            <Textarea
              rows={2}
              placeholder="e.g. Make the cover letter warmer and more direct. Emphasize Python and distributed systems."
              value={instruction}
              onChange={e => setInstruction(e.target.value)}
              className="text-sm resize-none"
            />
            <p className="text-xs text-zinc-600">Instruction is applied on top of grounding rules — facts cannot be invented regardless of instruction.</p>
          </div>
        )}
      </Card>

      {exportDone && packet && (
        <div className="mb-4 p-3 rounded-lg bg-green-900/30 border border-green-700 text-sm flex items-center gap-4">
          <span className="text-green-300">PDFs generated.</span>
          {packet.tailoredResumeVersion?.pdfPath && (
            <a href={`/api/application-packets/${packet.id}/download/resume`} className="text-blue-400 underline">
              Download Resume PDF
            </a>
          )}
          {packet.tailoredCoverVersion?.pdfPath && (
            <a href={`/api/application-packets/${packet.id}/download/cover-letter`} className="text-blue-400 underline">
              Download Cover Letter PDF
            </a>
          )}
        </div>
      )}

      {generating && (
        <Card className="border-zinc-700 mb-6">
          <CardContent className="pt-6 pb-5">
            <div className="space-y-3">
              {GENERATION_STEPS.map((step, i) => {
                const done = i < stepIndex
                const active = i === stepIndex
                return (
                  <div key={i} className={`flex items-center gap-3 transition-all ${done ? 'opacity-40' : active ? 'opacity-100' : 'opacity-25'}`}>
                    <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold ${done ? 'bg-green-700 text-green-100' : active ? 'bg-zinc-700 border-2 border-zinc-400' : 'bg-zinc-800 border border-zinc-700'}`}>
                      {done ? '✓' : active ? <span className="inline-block w-2 h-2 rounded-full bg-zinc-400 animate-pulse" /> : null}
                    </div>
                    <span className={`text-sm ${active ? 'text-zinc-100 font-medium' : 'text-zinc-500'}`}>{step}</span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {!packet && !generating ? (
        <div className="text-center py-20 text-zinc-500">
          <p className="text-lg mb-3">No packet generated yet.</p>
          <p className="text-sm mb-6">Upload at least one resume in Documents, then generate the packet. Add a cover letter too if you want Trebuchet to preserve your voice.</p>
          <div className="flex gap-3 justify-center">
            <Link href="/documents"><Button variant="outline">Go to Documents</Button></Link>
            <Button onClick={handleGenerate}>Generate Packet</Button>
          </div>
        </div>
      ) : (
        <>
          {/* Tab nav */}
          <div className="flex flex-wrap gap-1 mb-4 border-b border-zinc-700 pb-1">
            {tabs.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 text-sm rounded-t transition-colors ${tab === t.key ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                {t.label}
                {t.key === 'gap' && packet && packet.gapAnalysisJson?.filter(g => g.status === 'missing').length > 0 && (
                  <span className="ml-1.5 text-xs text-red-400">
                    {packet.gapAnalysisJson.filter(g => g.status === 'missing').length} gaps
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Apply Pack tab */}
          {tab === 'pack' && packet && (
            <Card className="border-zinc-700">
              <CardHeader><CardTitle className="text-base">Review-First Apply Pack</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                <div className="rounded-md border border-yellow-700 bg-yellow-950/30 p-3 text-sm text-yellow-300">
                  {packet.reviewWarning || 'Review every generated draft before sending. Trebuchet never auto-submits applications.'}
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium mb-2">Tailored Resume Angle</p>
                    <p className="text-sm text-zinc-300 bg-zinc-800 rounded p-3">{packet.tailoredResumeAngle || 'Generate the packet to compute an angle.'}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-2">Confidence</p>
                    <div className="text-3xl font-bold text-green-400">{packet.confidenceScore}%</div>
                    <p className="text-xs text-zinc-500 mt-1">Draft confidence, not permission to submit.</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">Top 5 Bullets to Emphasize</p>
                  <ul className="space-y-2 text-sm text-zinc-300">
                    {packet.topBulletsJson.map((b, i) => <li key={i} className="bg-zinc-800 rounded p-2">{b}</li>)}
                  </ul>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm font-medium mb-2">Pre-submit Checklist</p>
                    <ul className="space-y-2 text-sm">
                      {packet.applicationChecklistJson.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <button
                            onClick={() => setCheckedItems(prev => {
                              const next = new Set(prev)
                              next.has(i) ? next.delete(i) : next.add(i)
                              return next
                            })}
                            className={`mt-0.5 w-4 h-4 rounded flex-shrink-0 border transition-colors ${checkedItems.has(i) ? 'bg-green-600 border-green-600' : 'border-zinc-600 hover:border-zinc-400'}`}
                          >
                            {checkedItems.has(i) && <svg viewBox="0 0 10 10" className="w-full h-full text-white" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 5l2.5 2.5L8 3" /></svg>}
                          </button>
                          <span className={checkedItems.has(i) ? 'text-zinc-500 line-through' : 'text-zinc-300'}>{item}</span>
                        </li>
                      ))}
                    </ul>
                    {packet.applicationChecklistJson.length > 0 && (
                      <div className="mt-4">
                        {checkedItems.size === packet.applicationChecklistJson.length ? (
                          <Button
                            size="sm"
                            onClick={handleMarkReady}
                            disabled={markingReady || packet.status === 'reviewed'}
                            className="bg-green-700 hover:bg-green-600 text-white"
                          >
                            {markingReady ? 'Saving…' : packet.status === 'reviewed' ? '✓ Marked as ready' : 'Mark as ready to submit'}
                          </Button>
                        ) : (
                          <p className="text-xs text-zinc-600">Check all items to mark as ready ({checkedItems.size}/{packet.applicationChecklistJson.length})</p>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-2">Missing Info</p>
                    {packet.missingInfoJson.length ? (
                      <ul className="space-y-1 text-sm text-zinc-300">
                        {packet.missingInfoJson.map((item, i) => <li key={i} className="flex items-start gap-1.5"><span className="text-yellow-500 mt-0.5">!</span>{item}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-zinc-500">No obvious missing info detected.</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Projects tab */}
          {tab === 'projects' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Project Relevance Ranking</CardTitle>
                  <span className="text-xs text-zinc-500">{rankedProjects.length} ranked · {unrankedProjects.length} unranked</span>
                </div>
              </CardHeader>
              <CardContent>
                {rankedProjects.length === 0 ? (
                  <p className="text-zinc-500 text-sm">No evidence items found. Add projects in the Evidence section.</p>
                ) : (
                  <div className="space-y-3">
                    {rankedProjects.map((p, i) => (
                      <div key={p.evidenceId} className="rounded-lg border border-zinc-700 bg-zinc-900 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-zinc-500 text-sm font-mono w-5 flex-shrink-0">#{i + 1}</span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-zinc-100 truncate">{p.title}</p>
                              <p className="text-xs text-zinc-500 capitalize">{p.type}</p>
                            </div>
                          </div>
                          <div className="flex-shrink-0 text-right">
                            <div className="text-xs text-zinc-400">score</div>
                            <div className="text-lg font-bold text-green-400">{p.score}</div>
                          </div>
                        </div>
                        <ScoreBar score={p.score} max={20} />
                        <p className="text-xs text-zinc-400 mt-3 leading-relaxed">{p.matchReason}</p>
                        {p.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {p.skills.slice(0, 6).map(s => (
                              <span key={s} className="text-xs bg-zinc-800 border border-zinc-700 rounded px-1.5 py-0.5 text-zinc-300">{s}</span>
                            ))}
                          </div>
                        )}
                        {p.proofUrl && (
                          <a href={p.proofUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline mt-2 block">
                            View proof →
                          </a>
                        )}
                      </div>
                    ))}
                    {unrankedProjects.length > 0 && (
                      <div className="pt-2">
                        <p className="text-xs text-zinc-600 mb-2">Not matched to this job:</p>
                        <div className="flex flex-wrap gap-1">
                          {unrankedProjects.map(title => (
                            <span key={title} className="text-xs bg-zinc-900 border border-zinc-800 rounded px-2 py-0.5 text-zinc-600">{title}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Resume tab */}
          {tab === 'resume' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Tailored Resume</CardTitle>
                  {packet?.tailoredResumeVersion?.pdfPath && (
                    <a href={`/api/application-packets/${packet.id}/download/resume`}>
                      <Button size="sm" variant="outline">Download PDF</Button>
                    </a>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {packet?.tailoredResumeVersion ? (
                  <pre className="text-sm text-zinc-300 bg-zinc-800 rounded p-4 overflow-auto max-h-[600px] whitespace-pre-wrap font-mono">
                    {packet.tailoredResumeVersion.renderedText}
                  </pre>
                ) : (
                  <p className="text-zinc-500 text-sm">No tailored resume — upload a resume in Documents first, then re-generate.</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Cover Letter tab */}
          {tab === 'cover' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Tailored Cover Letter</CardTitle>
                  {packet?.tailoredCoverVersion?.pdfPath && (
                    <a href={`/api/application-packets/${packet.id}/download/cover-letter`}>
                      <Button size="sm" variant="outline">Download PDF</Button>
                    </a>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {packet && !packet.coverDocument && (
                  <div className="mb-3 rounded-md border border-yellow-700 bg-yellow-950/30 p-3 text-sm text-yellow-300">
                    No uploaded cover letter was used as a voice reference. Upload one in Documents and re-generate for closer style preservation.
                  </div>
                )}
                {packet?.tailoredCoverVersion ? (
                  <pre className="text-sm text-zinc-300 bg-zinc-800 rounded p-4 overflow-auto max-h-[600px] whitespace-pre-wrap font-mono">
                    {packet.tailoredCoverVersion.renderedText}
                  </pre>
                ) : (
                  <p className="text-zinc-500 text-sm">No cover letter — upload a cover letter in Documents or re-generate (a draft will be created from evidence).</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Contacts tab */}
          {tab === 'contacts' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Contact Search Plan</CardTitle>
                  <span className="text-xs text-zinc-500">{contactQueries.length} search queries</span>
                </div>
              </CardHeader>
              <CardContent>
                {contactWarning && (
                  <div className="mb-4 p-3 rounded-md border border-yellow-700 bg-yellow-950/30 text-sm text-yellow-300">
                    {contactWarning}
                  </div>
                )}
                {contactQueries.length === 0 ? (
                  <p className="text-zinc-500 text-sm">No contact search plan. Generate a packet for this job first.</p>
                ) : (
                  <div className="space-y-3">
                    {contactQueries.map((q, i) => (
                      <div key={i} className="rounded-lg border border-zinc-700 bg-zinc-900 p-4">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div>
                            <span className="text-sm font-semibold text-zinc-100">{q.label}</span>
                            <span className={`ml-2 text-xs px-1.5 py-0.5 rounded ${q.source === 'linkedin' ? 'bg-blue-900/50 text-blue-300' : 'bg-zinc-800 text-zinc-400'}`}>
                              {q.source === 'linkedin' ? 'LinkedIn' : 'Google'}
                            </span>
                            <span className="ml-2 text-xs text-zinc-600">priority {q.priority}</span>
                          </div>
                          <CopyButton text={q.query} label="Copy search" />
                        </div>
                        <p className="text-xs text-zinc-400 font-mono bg-zinc-950 rounded px-2 py-1.5 border border-zinc-800 break-all">
                          {q.query}
                        </p>
                        {q.rationale && (
                          <p className="text-xs text-zinc-500 mt-2">{q.rationale}</p>
                        )}
                        {q.confidenceNote && (
                          <p className="text-xs text-zinc-600 mt-1 italic">{q.confidenceNote}</p>
                        )}
                        {q.emailDraft && (
                          <div className="mt-3 pt-3 border-t border-zinc-800">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs text-zinc-500 font-medium">Outreach email draft</span>
                              <CopyButton text={`Subject: ${q.emailDraft.subject}\n\n${q.emailDraft.body}`} label="Copy email" />
                            </div>
                            <p className="text-xs text-zinc-400 mb-1"><span className="text-zinc-600">Subject:</span> {q.emailDraft.subject}</p>
                            <p className="text-xs text-zinc-500 line-clamp-3 leading-relaxed">{q.emailDraft.body.slice(0, 200)}{q.emailDraft.body.length > 200 ? '…' : ''}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Emails tab */}
          {tab === 'emails' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Outreach Email Variants</CardTitle>
                  <span className="text-xs text-zinc-500">5 contact types · review before sending</span>
                </div>
              </CardHeader>
              <CardContent>
                {emailVariants.length === 0 ? (
                  <p className="text-zinc-500 text-sm">No email variants. Generate a packet for this job first.</p>
                ) : (
                  <>
                    {/* Email type tabs */}
                    <div className="flex flex-wrap gap-1 mb-4 border-b border-zinc-800 pb-2">
                      {emailVariants.map(v => (
                        <button
                          key={v.contactType}
                          onClick={() => setActiveEmailType(v.contactType)}
                          className={`px-3 py-1 text-xs rounded transition-colors ${activeEmailType === v.contactType ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
                        >
                          {EMAIL_TYPE_LABELS[v.contactType] ?? v.contactType}
                        </button>
                      ))}
                    </div>
                    {activeEmail && (
                      <div className="space-y-4">
                        <div className="rounded-md border border-zinc-700 bg-zinc-900 p-3">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-zinc-500 font-medium">Subject line</span>
                            <CopyButton text={activeEmail.subject} label="Copy subject" />
                          </div>
                          <p className="text-sm text-zinc-200 font-medium">{activeEmail.subject}</p>
                        </div>
                        <div className="rounded-md border border-zinc-700 bg-zinc-900 p-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-zinc-500 font-medium">Body · {activeEmail.wordCount} words</span>
                            <CopyButton text={activeEmail.body} label="Copy body" />
                          </div>
                          <pre className="text-sm text-zinc-300 whitespace-pre-wrap leading-relaxed font-sans">{activeEmail.body}</pre>
                        </div>
                        <div className="flex justify-end">
                          <CopyButton text={`Subject: ${activeEmail.subject}\n\n${activeEmail.body}`} label="Copy full email" />
                        </div>
                        <div className="rounded-md border border-yellow-900 bg-yellow-950/20 p-3 text-xs text-yellow-400">
                          Draft only. Review before sending. Trebuchet never sends emails automatically.
                        </div>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* Email Note tab */}
          {tab === 'email' && (
            <Card className="border-zinc-700">
              <CardHeader><CardTitle className="text-base">Email Note</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-zinc-500">Review and edit before copying. Never sent automatically.</p>
                <Textarea
                  rows={12}
                  value={editEmail}
                  onChange={e => setEditEmail(e.target.value)}
                  className="font-mono text-sm"
                />
                <div className="flex gap-2">
                  <Button onClick={handleSaveNotes} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                  <Button variant="outline" onClick={() => navigator.clipboard.writeText(editEmail)}>Copy</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Outreach tab */}
          {tab === 'outreach' && (
            <Card className="border-zinc-700">
              <CardHeader><CardTitle className="text-base">LinkedIn / Outreach DM</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-zinc-500">Draft only. Review before sending. Never sent automatically.</p>
                <Textarea
                  rows={10}
                  value={editOutreach}
                  onChange={e => setEditOutreach(e.target.value)}
                  className="font-mono text-sm"
                />
                <div className="flex gap-2">
                  <Button onClick={handleSaveNotes} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                  <Button variant="outline" onClick={() => navigator.clipboard.writeText(editOutreach)}>Copy</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Gap Analysis tab */}
          {tab === 'gap' && (
            <Card className="border-zinc-700">
              <CardHeader><CardTitle className="text-base">Gap Analysis</CardTitle></CardHeader>
              <CardContent>
                {!packet?.gapAnalysisJson?.length ? (
                  <p className="text-zinc-500 text-sm">No gap analysis data. Re-generate the packet.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-3 text-xs text-zinc-400 mb-3">
                      <span className="text-green-400">● Covered: {packet.gapAnalysisJson.filter(g => g.status === 'covered').length}</span>
                      <span className="text-yellow-400">● Partial: {packet.gapAnalysisJson.filter(g => g.status === 'partial').length}</span>
                      <span className="text-red-400">● Missing: {packet.gapAnalysisJson.filter(g => g.status === 'missing').length}</span>
                    </div>
                    {packet.gapAnalysisJson.map((gap, i) => (
                      <div key={i} className={`p-3 rounded border text-sm ${GAP_COLORS[gap.status] ?? ''}`}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium">{gap.requirement}</p>
                          <Badge variant="outline" className="text-xs capitalize flex-shrink-0">{gap.status}</Badge>
                        </div>
                        {gap.matchedClaims?.length > 0 && (
                          <p className="text-xs mt-1 opacity-80">Matched: {gap.matchedClaims.join(', ')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Diff tab */}
          {tab === 'diff' && (
            <Card className="border-zinc-700">
              <CardHeader><CardTitle className="text-base">Tailoring Changes</CardTitle></CardHeader>
              <CardContent>
                {!packet?.tailoringDiffJson?.length ? (
                  <p className="text-zinc-500 text-sm">No diff data. Re-generate the packet.</p>
                ) : (
                  <div className="space-y-2">
                    {packet.tailoringDiffJson.map((entry, i) => (
                      <div key={i} className="p-3 rounded bg-zinc-800 border border-zinc-700 text-sm">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`font-mono text-xs font-bold ${DIFF_COLORS[entry.action] ?? 'text-zinc-400'}`}>
                            {entry.action.toUpperCase()}
                          </span>
                          <span className="text-zinc-400 text-xs">{entry.section}</span>
                        </div>
                        <p className="text-zinc-200">{entry.what}</p>
                        {entry.reason && <p className="text-zinc-500 text-xs mt-1">{entry.reason}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Separator className="bg-zinc-700 my-6" />

          {/* Source evidence */}
          {packet && (packet.sourceEvidenceJson?.length ?? 0) > 0 && (
            <div>
              <p className="text-xs text-zinc-500 mb-2">Source evidence used:</p>
              <div className="flex flex-wrap gap-1">
                {packet.sourceEvidenceJson.map((e, i) => (
                  <Badge key={i} variant="outline" className="text-xs">{e}</Badge>
                ))}
              </div>
            </div>
          )}

          {/* Download bar */}
          {(packet?.tailoredResumeVersion?.pdfPath || packet?.tailoredCoverVersion?.pdfPath) && (
            <div className="mt-4 p-3 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center gap-4 text-sm">
              <span className="text-zinc-300 font-medium">PDFs ready:</span>
              {packet.tailoredResumeVersion?.pdfPath && (
                <a href={`/api/application-packets/${packet.id}/download/resume`} className="text-blue-400 underline">
                  Resume PDF
                </a>
              )}
              {packet.tailoredCoverVersion?.pdfPath && (
                <a href={`/api/application-packets/${packet.id}/download/cover-letter`} className="text-blue-400 underline">
                  Cover Letter PDF
                </a>
              )}
              <span className="ml-auto text-xs text-zinc-500">Human review required before submitting</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
