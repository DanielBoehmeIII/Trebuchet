'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDate } from '@/lib/utils'

interface JobSearch {
  id: string
  name: string
  query: string
  location: string
  remotePreference: string
  jobType: string
  internshipOnly: boolean
  keywords: string[]
  excludeKeywords: string[]
  targetCompanies: string[]
  sourceSites: string[]
  status: string
  lastRunAt: string | null
  resultCount: number
  jobCount: number
  createdAt: string
}

interface RunResult {
  total: number
  newJobs: number
  jobIds: string[]
  error?: string
}

export default function SearchesPage() {
  const [searches, setSearches] = useState<JobSearch[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [running, setRunning] = useState<string | null>(null)
  const [runResult, setRunResult] = useState<{ id: string; result: RunResult } | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    query: '',
    location: '',
    remotePreference: 'any',
    jobType: 'internship',
    internshipOnly: true,
    keywords: '',
    excludeKeywords: '',
    targetCompanies: '',
    sourceSites: 'mock',
  })

  const load = async () => {
    const res = await fetch('/api/job-searches')
    if (res.ok) {
      setSearches(await res.json())
      setError('')
    } else {
      setError('Could not load searches.')
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const handleCreate = async () => {
    const keywords = form.keywords.split(',').map(k => k.trim()).filter(Boolean)
    const excludeKeywords = form.excludeKeywords.split(',').map(k => k.trim()).filter(Boolean)
    const targetCompanies = form.targetCompanies.split(',').map(k => k.trim()).filter(Boolean)
    const sourceSites = form.sourceSites.split(',').map(k => k.trim()).filter(Boolean)
    const res = await fetch('/api/job-searches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, keywords, excludeKeywords, targetCompanies, sourceSites }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Could not create search.')
      return
    }
    setShowNew(false)
    setForm({ name: '', query: '', location: '', remotePreference: 'any', jobType: 'internship', internshipOnly: true, keywords: '', excludeKeywords: '', targetCompanies: '', sourceSites: 'mock' })
    await load()
  }

  const handleRun = async (id: string) => {
    setRunning(id)
    setRunResult(null)
    const res = await fetch(`/api/job-searches/${id}/run`, { method: 'POST' })
    const data = await res.json().catch(() => ({ error: 'Search failed.' }))
    setRunResult({ id, result: data })
    if (res.ok) await load()
    else setError(data.error ?? 'Search failed.')
    setRunning(null)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this search?')) return
    await fetch(`/api/job-searches/${id}`, { method: 'DELETE' })
    await load()
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Job Searches</h1>
          <p className="text-zinc-400 text-sm mt-1">Save search configs, run them to discover jobs, score them against your profile.</p>
        </div>
        <Button onClick={() => setShowNew(!showNew)}>
          {showNew ? 'Cancel' : '+ New Search'}
        </Button>
      </div>

      {showNew && (
        <Card className="mb-6 border-zinc-700">
          <CardHeader><CardTitle className="text-base">New Search</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Search Name</Label>
                <Input placeholder="e.g. SF SWE Interns" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Query</Label>
                <Input placeholder="e.g. software engineering intern" value={form.query} onChange={e => setForm(p => ({ ...p, query: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Location</Label>
                <Input placeholder="e.g. San Francisco or Remote" value={form.location} onChange={e => setForm(p => ({ ...p, location: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Job Type</Label>
                <Select value={form.jobType} onValueChange={v => setForm(p => ({ ...p, jobType: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="internship">Internship</SelectItem>
                    <SelectItem value="full_time">Full-time</SelectItem>
                    <SelectItem value="part_time">Part-time</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Remote Preference</Label>
                <Select value={form.remotePreference} onValueChange={v => setForm(p => ({ ...p, remotePreference: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any</SelectItem>
                    <SelectItem value="remote">Remote</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                    <SelectItem value="onsite">Onsite</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Keywords (comma-separated)</Label>
              <Input placeholder="TypeScript, React, Python, Node.js" value={form.keywords} onChange={e => setForm(p => ({ ...p, keywords: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Exclude Keywords</Label>
                <Input placeholder="senior, unpaid" value={form.excludeKeywords} onChange={e => setForm(p => ({ ...p, excludeKeywords: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Target Companies</Label>
                <Input placeholder="Spotify, Hugging Face" value={form.targetCompanies} onChange={e => setForm(p => ({ ...p, targetCompanies: e.target.value }))} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <input type="checkbox" checked={form.internshipOnly} onChange={e => setForm(p => ({ ...p, internshipOnly: e.target.checked }))} />
              Internship only
            </label>
            <Button onClick={handleCreate} disabled={!form.name || !form.query}>Create Search</Button>
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="mb-4 rounded-md border border-red-700 bg-red-950/30 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-zinc-500 text-sm">Loading…</p>
      ) : searches.length === 0 ? (
        <div className="text-center py-16 text-zinc-500">
          <p className="text-lg mb-2">No searches yet</p>
          <p className="text-sm">Create a search to discover matching jobs from mock listings.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {searches.map(s => (
            <Card key={s.id} className="border-zinc-700">
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-medium">{s.name}</h3>
                      <Badge variant="outline" className="text-xs">{s.jobType}</Badge>
                      <Badge variant="outline" className="text-xs">{s.remotePreference}</Badge>
                      <Badge variant={s.status === 'active' ? 'default' : 'secondary'} className="text-xs">{s.status}</Badge>
                    </div>
                    <p className="text-sm text-zinc-400">"{s.query}"  {s.location && `· ${s.location}`}</p>
                    {s.keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {s.keywords.map(k => (
                          <Badge key={k} variant="outline" className="text-xs">{k}</Badge>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-4 mt-2 text-xs text-zinc-500">
                      <span>{s.jobCount} jobs found</span>
                      {s.lastRunAt && <span>Last run {formatDate(s.lastRunAt)}</span>}
                      <span>Created {formatDate(s.createdAt)}</span>
                    </div>

                    {runResult?.id === s.id && (
                      <div className={`mt-2 p-2 rounded bg-zinc-800 text-xs ${runResult.result.error ? 'text-red-400' : 'text-green-400'}`}>
                        {runResult.result.error ? runResult.result.error : `Run complete: ${runResult.result.newJobs} new jobs added (${runResult.result.total} total matches)`}
                        {runResult.result.newJobs > 0 && (
                          <Link href="/jobs" className="ml-2 underline text-blue-400">View jobs →</Link>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      onClick={() => handleRun(s.id)}
                      disabled={running === s.id}
                    >
                      {running === s.id ? 'Running…' : 'Run Search'}
                    </Button>
                    <Button size="sm" variant="outline" className="text-red-400" onClick={() => handleDelete(s.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
