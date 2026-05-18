'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'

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
  job: { title: string; company: string; location?: string }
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

type TabKey = 'pack' | 'resume' | 'cover' | 'email' | 'outreach' | 'gap' | 'diff'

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

  const load = async () => {
    setLoading(true)
    const res = await fetch(`/api/jobs/${jobId}/application-packet`)
    if (res.ok) {
      const data: Packet = await res.json()
      setPacket(data)
      setEditEmail(data.emailNote)
      setEditOutreach(data.outreachMessage)
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [jobId])

  const handleGenerate = async () => {
    setGenerating(true)
    const res = await fetch(`/api/jobs/${jobId}/application-packet`, { method: 'POST' })
    if (res.ok) {
      const data: GenerateResult = await res.json()
      setEditEmail(data.emailNote)
      setEditOutreach(data.outreachMessage)
      await load()
    }
    setGenerating(false)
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
    await fetch(`/api/application-packets/${packet.id}/export-pdf`, { method: 'POST' })
    setExportDone(true)
    setExporting(false)
    await load()
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'pack', label: 'Apply Pack' },
    { key: 'resume', label: 'Resume' },
    { key: 'cover', label: 'Cover Letter' },
    { key: 'email', label: 'Email Note' },
    { key: 'outreach', label: 'Outreach DM' },
    { key: 'gap', label: 'Gap Analysis' },
    { key: 'diff', label: 'Diff' },
  ]

  if (loading) return <div className="p-6 text-zinc-500">Loading…</div>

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
              {packet.job.title} @ {packet.job.company}
              {packet.job.location && <span className="ml-2 text-zinc-500">· {packet.job.location}</span>}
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

      {!packet && !generating ? (
        <div className="text-center py-20 text-zinc-500">
          <p className="text-lg mb-3">No packet generated yet.</p>
          <p className="text-sm mb-6">Upload at least one resume in Documents, then generate the packet.</p>
          <div className="flex gap-3 justify-center">
            <Link href="/documents"><Button variant="outline">Go to Documents</Button></Link>
            <Button onClick={handleGenerate}>Generate Packet</Button>
          </div>
        </div>
      ) : packet ? (
        <>
          {/* Tab nav */}
          <div className="flex gap-1 mb-4 border-b border-zinc-700 pb-1">
            {tabs.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-3 py-1.5 text-sm rounded-t transition-colors ${tab === t.key ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                {t.label}
                {t.key === 'gap' && packet.gapAnalysisJson?.length > 0 && (
                  <span className="ml-1.5 text-xs text-red-400">
                    {packet.gapAnalysisJson.filter(g => g.status === 'missing').length > 0
                      ? `${packet.gapAnalysisJson.filter(g => g.status === 'missing').length} gaps`
                      : ''}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Resume tab */}
          {tab === 'pack' && (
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
                    <p className="text-sm font-medium mb-2">Application Checklist</p>
                    <ul className="space-y-1 text-sm text-zinc-300">
                      {packet.applicationChecklistJson.map((item, i) => <li key={i}>□ {item}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-medium mb-2">Missing Info</p>
                    {packet.missingInfoJson.length ? (
                      <ul className="space-y-1 text-sm text-zinc-300">
                        {packet.missingInfoJson.map((item, i) => <li key={i}>□ {item}</li>)}
                      </ul>
                    ) : (
                      <p className="text-sm text-zinc-500">No obvious missing info detected.</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'resume' && (
            <Card className="border-zinc-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Tailored Resume</CardTitle>
                  {packet.tailoredResumeVersion?.pdfPath && (
                    <a href={`/api/application-packets/${packet.id}/download/resume`}>
                      <Button size="sm" variant="outline">Download PDF</Button>
                    </a>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {packet.tailoredResumeVersion ? (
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
                  {packet.tailoredCoverVersion?.pdfPath && (
                    <a href={`/api/application-packets/${packet.id}/download/cover-letter`}>
                      <Button size="sm" variant="outline">Download PDF</Button>
                    </a>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {packet.tailoredCoverVersion ? (
                  <pre className="text-sm text-zinc-300 bg-zinc-800 rounded p-4 overflow-auto max-h-[600px] whitespace-pre-wrap font-mono">
                    {packet.tailoredCoverVersion.renderedText}
                  </pre>
                ) : (
                  <p className="text-zinc-500 text-sm">No cover letter — upload a cover letter in Documents or re-generate (a draft will be created from evidence).</p>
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
                {!packet.gapAnalysisJson?.length ? (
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
                {!packet.tailoringDiffJson?.length ? (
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
          {packet.sourceEvidenceJson?.length > 0 && (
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
          {(packet.tailoredResumeVersion?.pdfPath || packet.tailoredCoverVersion?.pdfPath) && (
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
      ) : null}
    </div>
  )
}
