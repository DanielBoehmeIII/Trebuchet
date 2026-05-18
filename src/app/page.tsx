'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/status-badge'
import { scoreColor, truncate, formatDate } from '@/lib/utils'
import { Briefcase, Send, Plus, ArrowRight, Zap, Search } from 'lucide-react'

interface Job {
  id: string
  title: string
  company: string
  employmentType?: string
  createdAt: string
  fitScore?: { totalScore: number }
  application?: { status: string }
}

interface Application {
  id: string
  status: string
  updatedAt: string
  job: { id: string; title: string; company: string }
}
interface JobSearch { id: string; status: string; name: string }

export default function Dashboard() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [apps, setApps] = useState<Application[]>([])
  const [searches, setSearches] = useState<JobSearch[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/jobs').then(r => r.json()),
      fetch('/api/applications').then(r => r.json()),
      fetch('/api/job-searches').then(r => r.json()),
    ]).then(([j, a, s]) => {
      setJobs(Array.isArray(j) ? j : [])
      setApps(Array.isArray(a) ? a : [])
      setSearches(Array.isArray(s) ? s : [])
    }).finally(() => setLoading(false))
  }, [])

  const totalJobs = jobs.length
  const readyToApply = apps.filter(a => a.status === 'drafting').length
  const applied = apps.filter(a => ['applied', 'messaged', 'interview', 'offer'].includes(a.status)).length
  const activeSearches = searches.filter(s => s.status === 'active').length
  const newlyDiscovered = jobs.filter(j => Date.now() - new Date(j.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000).length

  const topJobs = [...jobs]
    .filter(j => j.application?.status === 'saved' || j.application?.status === 'drafting')
    .sort((a, b) => (b.fitScore?.totalScore ?? 0) - (a.fitScore?.totalScore ?? 0))
    .slice(0, 5)

  const recentApps = [...apps]
    .filter(a => a.status !== 'saved')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6)

  const stats = [
    { label: 'Active Searches', value: activeSearches, icon: Search, color: 'text-blue-400' },
    { label: 'New Jobs', value: newlyDiscovered, icon: Briefcase, color: 'text-blue-400' },
    { label: 'Ready to Apply', value: readyToApply, icon: Zap, color: 'text-yellow-400' },
    { label: 'Applied', value: applied, icon: Send, color: 'text-green-400' },
  ]

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Dashboard</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Your job application copilot</p>
        </div>
        <Link href="/jobs/new">
          <Button size="md"><Plus className="h-4 w-4" />Add Job</Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardContent className="py-4 flex items-center gap-3">
              <Icon className={`h-6 w-6 ${color}`} />
              <div>
                <div className="text-2xl font-bold text-zinc-100">{loading ? '—' : value}</div>
                <div className="text-xs text-zinc-500">{label}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6 border-zinc-700">
        <CardHeader><CardTitle>Today's Sprint</CardTitle></CardHeader>
        <CardContent className="grid md:grid-cols-4 gap-3">
          <Link href="/searches"><Button variant="outline" className="w-full">1. Run Searches</Button></Link>
          <Link href="/jobs"><Button variant="outline" className="w-full">2. Review Top Jobs</Button></Link>
          <Link href="/jobs"><Button variant="outline" className="w-full">3. Generate Apply Packs</Button></Link>
          <Link href="/applications"><Button variant="outline" className="w-full">4. Mark Applied</Button></Link>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Top Jobs */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Top Matches</CardTitle>
            <Link href="/jobs" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1">
              All jobs <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="px-5 py-8 text-center text-zinc-600 text-sm">Loading…</div>
            ) : topJobs.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-zinc-500 text-sm mb-3">No jobs yet.</p>
                <Link href="/jobs/new">
                  <Button size="sm"><Plus className="h-3 w-3" />Add your first job</Button>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-800">
                {topJobs.map(j => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-zinc-800/40 transition-colors">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-100 truncate">{j.title}</div>
                        <div className="text-xs text-zinc-500">{j.company}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        {j.employmentType && <Badge variant="outline">{j.employmentType}</Badge>}
                        {j.fitScore && (
                          <span className={`text-sm font-bold tabular-nums ${scoreColor(j.fitScore.totalScore)}`}>
                            {j.fitScore.totalScore}
                          </span>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent Applications */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Activity</CardTitle>
            <Link href="/applications" className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1">
              All apps <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="px-5 py-8 text-center text-zinc-600 text-sm">Loading…</div>
            ) : recentApps.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-zinc-500 text-sm mb-3">No applications yet.</p>
                <p className="text-zinc-600 text-xs">Add a job and generate your application kit.</p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-800">
                {recentApps.map(a => (
                  <li key={a.id}>
                    <Link href={`/jobs/${a.job.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-zinc-800/40 transition-colors">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-100 truncate">{truncate(a.job.title, 32)}</div>
                        <div className="text-xs text-zinc-500">{a.job.company} · {formatDate(a.updatedAt)}</div>
                      </div>
                      <div className="shrink-0 ml-3">
                        <StatusBadge status={a.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick start tips */}
      {totalJobs === 0 && !loading && (
        <Card className="mt-6 border-green-900/50 bg-green-950/20">
          <CardContent className="py-5">
            <h3 className="font-semibold text-zinc-100 mb-3">Get started in 5 minutes</h3>
            <ol className="space-y-2 text-sm text-zinc-400">
              <li className="flex gap-2"><span className="text-green-400 font-bold">1.</span><span>Set up your <Link href="/profile" className="text-green-400 hover:underline">profile</Link> (name, email, target roles)</span></li>
              <li className="flex gap-2"><span className="text-green-400 font-bold">2.</span><span>Add a <Link href="/resumes" className="text-green-400 hover:underline">resume variant</Link> with your skills</span></li>
              <li className="flex gap-2"><span className="text-green-400 font-bold">3.</span><span><Link href="/jobs/new" className="text-green-400 hover:underline">Paste a job description</Link> to get your fit score and application kit</span></li>
              <li className="flex gap-2"><span className="text-green-400 font-bold">4.</span><span>Review, edit, and track your <Link href="/applications" className="text-green-400 hover:underline">applications</Link></span></li>
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
