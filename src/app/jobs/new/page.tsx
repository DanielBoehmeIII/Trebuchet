'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Zap } from 'lucide-react'
import Link from 'next/link'

export default function NewJobPage() {
  const router = useRouter()
  const [mode, setMode] = useState<'paste' | 'url'>('paste')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!description.trim() && !url.trim()) {
      setError('Paste a job description or provide a URL.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: description.trim(), url: url.trim() || undefined }),
      })
      if (!res.ok) throw new Error('Failed to save job')
      const job = await res.json()
      router.push(`/jobs/${job.id}`)
    } catch (e) {
      setError(String(e))
      setSaving(false)
    }
  }

  const importUrl = async () => {
    if (!url.trim()) { setError('Enter a URL to import.'); return }
    setImporting(true)
    setError('')
    try {
      const res = await fetch('/api/jobs/import-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Import failed')
      router.push(`/jobs/${data.jobId}`)
    } catch (e) {
      setError(String(e))
      setImporting(false)
    }
  }

  const EXAMPLE = `Software Engineering Intern
Acme Corp · New York, NY · Internship · $25/hr

About Acme Corp
We build developer tools used by millions of engineers worldwide.

Requirements
- Currently enrolled in a CS or related degree program
- Experience with React or similar frontend frameworks
- Proficiency in Python or JavaScript/TypeScript
- Familiarity with REST APIs and Git

Nice to Have
- Experience with AWS or cloud platforms
- Open source contributions

Responsibilities
- Build and ship features in our web app
- Write clean, tested code
- Collaborate with a small team

Apply by: June 15, 2025`

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/jobs"><Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button></Link>
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Add Job</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Paste a job description to get your fit score and application kit</p>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        <Button size="sm" variant={mode === 'paste' ? 'default' : 'outline'} onClick={() => setMode('paste')}>Paste Description</Button>
        <Button size="sm" variant={mode === 'url' ? 'default' : 'outline'} onClick={() => setMode('url')}>Import from URL</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{mode === 'url' ? 'Import Job from URL' : 'Paste Job Description'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {mode === 'url' ? (
            <>
              <div>
                <Label>Job Posting URL</Label>
                <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://jobs.lever.co/company/..." className="mt-1" />
                <p className="text-xs text-zinc-500 mt-1">Trebuchet will fetch and parse the page. Works on public job boards — no logins.</p>
              </div>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <div className="flex items-center gap-3 pt-1">
                <Button onClick={importUrl} disabled={importing} size="lg">
                  {importing ? 'Importing…' : 'Import & Score'}
                </Button>
                <Link href="/jobs"><Button variant="ghost">Cancel</Button></Link>
              </div>
            </>
          ) : (
            <>
              <div>
                <Label>Job URL (optional, for reference)</Label>
                <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://jobs.company.com/..." />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label>Job Description *</Label>
                  <button
                    type="button"
                    className="text-xs text-zinc-500 hover:text-zinc-300"
                    onClick={() => setDescription(EXAMPLE)}
                  >
                    Load example
                  </button>
                </div>
                <Textarea
                  rows={16}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Paste the full job description here — title, company, requirements, responsibilities, compensation…"
                  className="font-mono text-xs"
                />
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}

              <div className="flex items-center gap-3 pt-1">
                <Button onClick={submit} loading={saving} size="lg">
                  <Zap className="h-4 w-4" />Save &amp; Score
                </Button>
                <Link href="/jobs"><Button variant="ghost">Cancel</Button></Link>
              </div>
            </>
          )}

          <div className="border-t border-zinc-800 pt-4 space-y-1.5">
            <p className="text-xs text-zinc-500 font-medium">What happens next:</p>
            <ul className="text-xs text-zinc-600 space-y-1">
              <li>→ Job is parsed: company, title, location, requirements, keywords extracted</li>
              <li>→ Fit score calculated against your profile and resume skills</li>
              <li>→ Best resume variant selected automatically</li>
              <li>→ You can generate cover letter + message on the job detail page</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 flex flex-wrap gap-2">
        {['React', 'Python', 'Internship', 'Remote', 'TypeScript', 'Machine Learning'].map(k => (
          <Badge key={k} variant="outline" className="cursor-pointer hover:border-zinc-500" onClick={() => setDescription(d => d + (d ? '\n' : '') + k)}>
            + {k}
          </Badge>
        ))}
      </div>
    </div>
  )
}
