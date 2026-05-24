'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { StatusBadge } from '@/components/status-badge'
import { scoreColor, formatDate } from '@/lib/utils'
import { Plus, Search, Briefcase, ArrowRight } from 'lucide-react'

interface Job {
  id: string; title: string; company: string; location?: string | null
  employmentType?: string | null; compensation?: string | null; createdAt: string
  fitScore?: { totalScore: number } | null
  application?: { status: string } | null
}

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/jobs').then(r => r.json()).then(j => { setJobs(Array.isArray(j) ? j : []); setLoading(false) })
  }, [])

  const filtered = jobs.filter(j => {
    const q = search.toLowerCase().trim()
    if (!q) return true
    return [j.title, j.company, j.location ?? ''].some(value => value.toLowerCase().includes(q))
  })

  const sorted = [...filtered].sort((a, b) => (b.fitScore?.totalScore ?? 0) - (a.fitScore?.totalScore ?? 0))

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Jobs</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{jobs.length} saved · sorted by fit score</p>
        </div>
        <Link href="/jobs/new"><Button><Plus className="h-4 w-4" />Add Job</Button></Link>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
        <Input className="pl-9" placeholder="Search by title, company, or location..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="text-center py-10 text-zinc-500">Loading…</div>
      ) : sorted.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Briefcase className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 mb-4">{search ? 'No jobs match your search.' : 'No jobs yet.'}</p>
            {!search && (
              <Link href="/jobs/new"><Button><Plus className="h-4 w-4" />Add your first job</Button></Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {sorted.map(j => (
            <Link key={j.id} href={`/jobs/${j.id}`}>
              <Card className="hover:border-zinc-600 transition-colors cursor-pointer">
                <CardContent className="py-3.5 flex items-center gap-4">
                  {/* Score */}
                  <div className="w-10 text-center shrink-0">
                    {j.fitScore ? (
                      <span className={`text-lg font-bold ${scoreColor(j.fitScore.totalScore)}`}>{j.fitScore.totalScore}</span>
                    ) : (
                      <span className="text-zinc-700 text-sm">—</span>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-zinc-100 text-sm truncate">{j.title}</span>
                      {j.employmentType && <Badge variant="outline" className="shrink-0">{j.employmentType}</Badge>}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      {j.company}{j.location ? ` · ${j.location}` : ''}{j.compensation ? ` · ${j.compensation}` : ''} · {formatDate(j.createdAt)}
                    </div>
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-2 shrink-0">
                    {j.application && <StatusBadge status={j.application.status} />}
                    <ArrowRight className="h-4 w-4 text-zinc-600" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
