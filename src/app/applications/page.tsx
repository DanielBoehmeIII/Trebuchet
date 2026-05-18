'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatusBadge } from '@/components/status-badge'
import { scoreColor, formatDate } from '@/lib/utils'
import { CheckSquare, ArrowRight } from 'lucide-react'

interface App {
  id: string; status: string; updatedAt: string; appliedAt?: string | null; messagedAt?: string | null
  job: { id: string; title: string; company: string; employmentType?: string | null; fitScore?: { totalScore: number } | null }
  resume?: { name: string } | null
  events: Array<{ id: string; type: string; createdAt: string }>
}

const PIPELINE = [
  { status: 'saved', label: 'Saved' },
  { status: 'drafting', label: 'Drafting' },
  { status: 'applied', label: 'Applied' },
  { status: 'messaged', label: 'Messaged' },
  { status: 'followed_up', label: 'Followed Up' },
  { status: 'interview', label: 'Interview' },
  { status: 'rejected', label: 'Rejected' },
  { status: 'offer', label: 'Offer' },
]

export default function ApplicationsPage() {
  const [apps, setApps] = useState<App[]>([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/applications').then(r => r.json()).then(a => { setApps(Array.isArray(a) ? a : []); setLoading(false) })
  }, [])

  const filtered = filter === 'all' ? apps : apps.filter(a => a.status === filter)
  const sorted = [...filtered].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())

  const counts = PIPELINE.reduce((acc, { status }) => {
    acc[status] = apps.filter(a => a.status === status).length
    return acc
  }, {} as Record<string, number>)

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-100">Applications</h1>
        <p className="text-sm text-zinc-500 mt-0.5">{apps.length} total · track every application from saved to offer</p>
      </div>

      {/* Pipeline overview */}
      <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 mb-6">
        {PIPELINE.map(({ status, label }) => (
          <button
            key={status}
            onClick={() => setFilter(filter === status ? 'all' : status)}
            className={`text-center p-2 rounded border text-xs transition-colors ${
              filter === status ? 'bg-green-900/40 border-green-700 text-green-300' : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-600'
            }`}
          >
            <div className="text-lg font-bold text-zinc-200">{counts[status] ?? 0}</div>
            <div>{label}</div>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-10 text-zinc-500">Loading…</div>
      ) : sorted.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckSquare className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 mb-2">{filter === 'all' ? 'No applications yet.' : `No applications with status "${filter}".`}</p>
            <p className="text-zinc-600 text-sm">Applications are created automatically when you save a job.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {sorted.map(a => (
            <Link key={a.id} href={`/jobs/${a.job.id}`}>
              <Card className="hover:border-zinc-600 transition-colors cursor-pointer">
                <CardContent className="py-3.5 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-zinc-100 text-sm truncate">{a.job.title}</span>
                      {a.job.employmentType && <Badge variant="outline" className="shrink-0">{a.job.employmentType}</Badge>}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {a.job.company} · Updated {formatDate(a.updatedAt)}
                      {a.appliedAt && ` · Applied ${formatDate(a.appliedAt)}`}
                      {a.resume && ` · ${a.resume.name}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {a.job.fitScore && (
                      <span className={`text-sm font-bold tabular-nums ${scoreColor(a.job.fitScore.totalScore)}`}>
                        {a.job.fitScore.totalScore}
                      </span>
                    )}
                    <StatusBadge status={a.status} />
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
