'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { StatusBadge } from '@/components/status-badge'
import { ScoreDisplay } from '@/components/score-display'
import { formatDate, safeJson } from '@/lib/utils'
import {
  ArrowLeft, Zap, AlertTriangle, CheckCircle, Linkedin, Link2,
  FileText, MessageSquare, BookOpen, Users, ChevronDown, ChevronUp, Copy, ExternalLink
} from 'lucide-react'

const STATUSES = ['saved', 'drafting', 'applied', 'messaged', 'followed_up', 'interview', 'rejected', 'offer']

interface Doc { id: string; type: string; content: string; unsupportedClaims: string[]; confidence: number }
interface Contact { id: string; role?: string | null; name?: string | null; company: string; channel: string; confidence: number; rationale: string }
interface Event { id: string; type: string; payload: unknown; createdAt: string }
interface Job {
  id: string; title: string; company: string; location?: string | null
  employmentType?: string | null; compensation?: string | null; deadline?: string | null
  url?: string | null
  description: string; requirements: string[]; keywords: string[]; createdAt: string
  fitScore?: {
    totalScore: number; profileFit: number; skillCoverage: number; urgency: number; effort: number; payoff: number; explanation: string
    matchedSkills: string[]; missingSkills: string[]; suggestedAngle: string
  } | null
  generatedDocs: Doc[]
  contactSuggestions: Contact[]
  application?: { id: string; status: string; notes: string; events: Event[] } | null
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
      className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
    >
      <Copy className="h-3.5 w-3.5" />
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

function DocPanel({ doc, editable = true }: { doc: Doc; editable?: boolean }) {
  const [content, setContent] = useState(doc.content)
  const [expanded, setExpanded] = useState(true)

  const icons: Record<string, React.ReactNode> = {
    cover_letter: <FileText className="h-4 w-4" />,
    message: <MessageSquare className="h-4 w-4" />,
    resume_notes: <BookOpen className="h-4 w-4" />,
  }
  const labels: Record<string, string> = {
    cover_letter: 'Cover Letter',
    message: 'Short Message',
    resume_notes: 'Resume Notes',
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">{icons[doc.type]}</span>
            <CardTitle>{labels[doc.type] ?? doc.type}</CardTitle>
            <Badge variant="outline" className="ml-1">{doc.confidence}% confidence</Badge>
          </div>
          <div className="flex items-center gap-2">
            <CopyButton text={content} />
            <button onClick={() => setExpanded(e => !e)} className="text-zinc-500 hover:text-zinc-300">
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {doc.unsupportedClaims.length > 0 && (
          <div className="flex items-start gap-2 mt-2 p-2.5 bg-yellow-950/40 border border-yellow-800/40 rounded text-xs text-yellow-300">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <div>
              <span className="font-medium">Review before sending:</span>
              <ul className="mt-1 space-y-0.5 text-yellow-400/80">
                {doc.unsupportedClaims.map((c, i) => <li key={i}>• {c}</li>)}
              </ul>
            </div>
          </div>
        )}
      </CardHeader>
      {expanded && (
        <CardContent>
          {editable ? (
            <Textarea
              className="font-mono text-xs leading-relaxed min-h-[200px]"
              value={content}
              onChange={e => setContent(e.target.value)}
            />
          ) : (
            <pre className="text-xs text-zinc-300 whitespace-pre-wrap font-mono leading-relaxed">{content}</pre>
          )}
          {doc.unsupportedClaims.length === 0 && (
            <div className="flex items-center gap-1.5 mt-2 text-xs text-green-500">
              <CheckCircle className="h-3.5 w-3.5" />No unsupported claims detected
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

export default function JobDetailPage() {
  const { id } = useParams() as { id: string }
  const [job, setJob] = useState<Job | null>(null)
  const [generating, setGenerating] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [showDesc, setShowDesc] = useState(false)
  const [notes, setNotes] = useState('')
  const [notesLoading, setNotesLoading] = useState(false)

  const load = () =>
    fetch(`/api/jobs/${id}`).then(r => r.json()).then(j => {
      setJob(j)
      setNotes(j.application?.notes ?? '')
    })

  useEffect(() => { load() }, [id])

  const generate = async () => {
    setGenerating(true)
    await fetch(`/api/jobs/${id}/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    await load()
    setGenerating(false)
  }

  const setStatus = async (status: string) => {
    if (!job?.application) return
    setStatusUpdating(true)
    await fetch(`/api/applications/${job.application.id}/status`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
    })
    await load()
    setStatusUpdating(false)
  }

  const saveNotes = async () => {
    if (!job?.application) return
    setNotesLoading(true)
    await fetch(`/api/applications/${job.application.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }),
    })
    setNotesLoading(false)
  }

  if (!job) return <div className="p-6 text-zinc-500">Loading…</div>

  const coverLetter = job.generatedDocs.find(d => d.type === 'cover_letter')
  const message = job.generatedDocs.find(d => d.type === 'message')
  const notes2 = job.generatedDocs.find(d => d.type === 'resume_notes')
  const appStatus = job.application?.status ?? 'saved'

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-start gap-3 mb-6">
        <Link href="/jobs"><Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button></Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-zinc-100">{job.title}</h1>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-zinc-400 text-sm">{job.company}</span>
                {job.location && <Badge variant="outline">{job.location}</Badge>}
                {job.employmentType && <Badge variant="blue">{job.employmentType}</Badge>}
                {job.compensation && <Badge variant="green">{job.compensation}</Badge>}
                {job.deadline && <Badge variant="yellow">Due: {job.deadline}</Badge>}
              </div>
              <p className="text-xs text-zinc-600 mt-1">Saved {formatDate(job.createdAt)}</p>
            </div>
            <div className="shrink-0">
              <StatusBadge status={appStatus} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_280px] gap-6">
        {/* Main column */}
        <div className="space-y-5 min-w-0">

          {/* Application Packet CTA */}
          <Card className="border-green-800/50 bg-green-950/20">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm text-green-300">Application Packet</p>
                  <p className="text-xs text-zinc-400 mt-0.5">Tailor your resume &amp; cover letter for this job, then export PDFs.</p>
                </div>
                <Link href={`/jobs/${id}/application-packet`}>
                  <Button size="sm" className="bg-green-700 hover:bg-green-600">Open Packet →</Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Action Kit */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Application Kit</CardTitle>
                <Button onClick={generate} loading={generating} variant={job.generatedDocs.length ? 'secondary' : 'default'}>
                  <Zap className="h-4 w-4" />
                  {job.generatedDocs.length ? 'Regenerate' : 'Generate Kit'}
                </Button>
              </div>
            </CardHeader>
            {job.generatedDocs.length === 0 && (
              <CardContent>
                <p className="text-sm text-zinc-500 text-center py-4">
                  Click <strong>Generate Kit</strong> to create your tailored cover letter, short message, and resume notes.
                </p>
              </CardContent>
            )}
          </Card>

          {coverLetter && <DocPanel doc={coverLetter} />}
          {message && <DocPanel doc={message} />}
          {notes2 && <DocPanel doc={notes2} editable={false} />}

          {/* Contact Suggestions */}
          {job.contactSuggestions.length > 0 && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-4 w-4" />Contact Suggestions</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-zinc-500">Search these roles on LinkedIn to find decision makers. Human review required before outreach.</p>
                {job.contactSuggestions.map(c => (
                  <div key={c.id} className="p-3 bg-zinc-800/50 rounded border border-zinc-700/50">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <Linkedin className="h-4 w-4 text-blue-400" />
                        <span className="text-sm font-medium text-zinc-200">{c.role ?? 'Hiring Contact'}</span>
                        {c.name && <span className="text-xs text-zinc-400">({c.name})</span>}
                      </div>
                      <Badge variant="outline">{c.confidence}%</Badge>
                    </div>
                    <p className="text-xs text-zinc-500">{c.rationale}</p>
                    <a
                      href={`https://www.linkedin.com/search/results/people/?company=${encodeURIComponent(c.company)}&keywords=${encodeURIComponent(c.role ?? '')}`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs text-blue-400 hover:underline mt-1.5"
                    >
                      <ExternalLink className="h-3 w-3" />Search on LinkedIn
                    </a>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Application Notes */}
          <Card>
            <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Personal notes, recruiter name, interview slot…" />
              <Button size="sm" variant="secondary" onClick={saveNotes} loading={notesLoading}>Save notes</Button>
            </CardContent>
          </Card>

          {/* Event Log */}
          {(job.application?.events?.length ?? 0) > 0 && (
            <Card>
              <CardHeader><CardTitle>Event Log</CardTitle></CardHeader>
              <CardContent className="space-y-1.5">
                {job.application!.events.map(e => (
                  <div key={e.id} className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">{e.type.replace(/_/g, ' ')}</span>
                    <span className="text-zinc-600">{formatDate(e.createdAt)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          {/* Score */}
          {job.fitScore && (
            <Card>
              <CardHeader><CardTitle>Fit Score</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <ScoreDisplay score={job.fitScore} />
                {job.fitScore.suggestedAngle && (
                  <p className="text-xs text-zinc-400 bg-zinc-800 rounded p-2">{job.fitScore.suggestedAngle}</p>
                )}
                {job.fitScore.matchedSkills.length > 0 && (
                  <div>
                    <p className="text-xs text-zinc-500 mb-1">Matched skills</p>
                    <div className="flex flex-wrap gap-1">{job.fitScore.matchedSkills.slice(0, 8).map(s => <Badge key={s} variant="outline">{s}</Badge>)}</div>
                  </div>
                )}
                {job.fitScore.missingSkills.length > 0 && (
                  <div>
                    <p className="text-xs text-zinc-500 mb-1">Missing skills</p>
                    <div className="flex flex-wrap gap-1">{job.fitScore.missingSkills.slice(0, 6).map(s => <Badge key={s} variant="secondary">{s}</Badge>)}</div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Status Controls */}
          <Card>
            <CardHeader><CardTitle>Application Status</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {STATUSES.map(s => (
                  <button
                    key={s}
                    disabled={statusUpdating}
                    onClick={() => setStatus(s)}
                    className={`px-2 py-1.5 text-xs rounded border transition-colors ${
                      appStatus === s
                        ? 'bg-green-700 border-green-600 text-white font-medium'
                        : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-500'
                    }`}
                  >
                    {s.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
              {appStatus === 'applied' && (
                <p className="text-xs text-yellow-400 flex items-center gap-1.5 mt-2 p-2 bg-yellow-950/30 rounded">
                  <AlertTriangle className="h-3.5 w-3.5" />Never auto-submitted — review before sending
                </p>
              )}
            </CardContent>
          </Card>

          {/* Requirements */}
          {job.requirements.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Requirements</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-1.5">
                  {job.requirements.map((r, i) => (
                    <li key={i} className="text-xs text-zinc-400 flex gap-2">
                      <span className="text-zinc-600 shrink-0">•</span>{r}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Keywords */}
          {job.keywords.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Keywords</CardTitle></CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1.5">
                  {job.keywords.map(k => <Badge key={k} variant="outline">{k}</Badge>)}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Original description */}
          <Card>
            <CardHeader>
              <button className="flex items-center justify-between w-full" onClick={() => setShowDesc(d => !d)}>
                <CardTitle>Original Description</CardTitle>
                {showDesc ? <ChevronUp className="h-4 w-4 text-zinc-500" /> : <ChevronDown className="h-4 w-4 text-zinc-500" />}
              </button>
            </CardHeader>
            {showDesc && (
              <CardContent>
                <pre className="text-xs text-zinc-500 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">{job.description}</pre>
              </CardContent>
            )}
          </Card>

          {job.url && (
            <a href={job.url} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" className="w-full"><Link2 className="h-4 w-4" />View Original Posting</Button>
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
