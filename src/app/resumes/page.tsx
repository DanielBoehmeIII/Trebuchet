'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select } from '@/components/ui/select'
import { Plus, X, Save, Trash2, FileText } from 'lucide-react'

interface Resume {
  id: string; name: string; targetCluster: string; rawText: string; skills: string[]; version: number; updatedAt: string
}

const CLUSTERS = ['general', 'software', 'ml-ai', 'product', 'design', 'data', 'startup', 'music-tech']

const emptyResume = (): Omit<Resume, 'id' | 'version' | 'updatedAt'> => ({
  name: '', targetCluster: 'general', rawText: '', skills: [],
})

export default function ResumesPage() {
  const [resumes, setResumes] = useState<Resume[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState(emptyResume())
  const [newSkill, setNewSkill] = useState('')
  const [saving, setSaving] = useState(false)
  const [showNew, setShowNew] = useState(false)

  const load = () => fetch('/api/resumes').then(r => r.json()).then(setResumes)
  useEffect(() => { load() }, [])

  const startEdit = (r: Resume) => {
    setEditing(r.id)
    setForm({ name: r.name, targetCluster: r.targetCluster, rawText: r.rawText, skills: r.skills })
    setShowNew(false)
  }

  const saveResume = async () => {
    setSaving(true)
    if (editing) {
      await fetch(`/api/resumes/${editing}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      setEditing(null)
    } else {
      await fetch('/api/resumes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      setShowNew(false)
    }
    setForm(emptyResume())
    setSaving(false)
    load()
  }

  const deleteResume = async (id: string) => {
    if (!confirm('Delete this resume variant?')) return
    await fetch(`/api/resumes/${id}`, { method: 'DELETE' })
    load()
  }

  const addSkill = () => {
    const s = newSkill.trim()
    if (s && !form.skills.includes(s)) setForm(f => ({ ...f, skills: [...f.skills, s] }))
    setNewSkill('')
  }

  const FormPanel = () => (
    <Card className="border-green-900/50">
      <CardHeader><CardTitle>{editing ? 'Edit Resume Variant' : 'New Resume Variant'}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Name</Label>
            <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Software Intern Resume" />
          </div>
          <div>
            <Label>Target Cluster</Label>
            <Select value={form.targetCluster} onChange={e => setForm(f => ({ ...f, targetCluster: e.target.value }))}>
              {CLUSTERS.map(c => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
        </div>
        <div>
          <Label>Resume Text (paste your resume)</Label>
          <Textarea rows={8} value={form.rawText} onChange={e => setForm(f => ({ ...f, rawText: e.target.value }))} placeholder="Paste your resume text here…" />
        </div>
        <div>
          <Label>Skills (for job matching)</Label>
          <div className="flex gap-2 mb-2">
            <Input value={newSkill} onChange={e => setNewSkill(e.target.value)} onKeyDown={e => e.key === 'Enter' && addSkill()} placeholder="e.g. React, Python, TypeScript" />
            <Button onClick={addSkill} variant="secondary" size="md"><Plus className="h-4 w-4" /></Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {form.skills.map(s => (
              <Badge key={s} variant="blue" className="flex items-center gap-1 cursor-pointer pr-1" onClick={() => setForm(f => ({ ...f, skills: f.skills.filter(x => x !== s) }))}>
                {s}<X className="h-3 w-3" />
              </Badge>
            ))}
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button onClick={saveResume} loading={saving}><Save className="h-4 w-4" />Save Variant</Button>
        <Button variant="ghost" onClick={() => { setEditing(null); setShowNew(false); setForm(emptyResume()) }}>Cancel</Button>
      </CardFooter>
    </Card>
  )

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Resume Variants</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Keep multiple tailored versions for different role types</p>
        </div>
        {!showNew && !editing && (
          <Button onClick={() => setShowNew(true)}><Plus className="h-4 w-4" />Add Variant</Button>
        )}
      </div>

      {(showNew || editing) && <div className="mb-5"><FormPanel /></div>}

      {resumes.length === 0 && !showNew ? (
        <Card>
          <CardContent className="py-10 text-center">
            <FileText className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 mb-4">No resume variants yet.</p>
            <Button onClick={() => setShowNew(true)}><Plus className="h-4 w-4" />Add your first resume</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {resumes.map(r => (
            <Card key={r.id} className={editing === r.id ? 'opacity-40' : ''}>
              <CardContent className="py-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-zinc-100">{r.name}</span>
                    <Badge variant="outline">{r.targetCluster}</Badge>
                    <Badge variant="outline">v{r.version}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {r.skills.slice(0, 10).map(s => <Badge key={s} variant="blue">{s}</Badge>)}
                    {r.skills.length > 10 && <Badge variant="outline">+{r.skills.length - 10}</Badge>}
                  </div>
                  {r.rawText && (
                    <p className="text-xs text-zinc-600 mt-2 line-clamp-2">{r.rawText.slice(0, 120)}…</p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button variant="outline" size="sm" onClick={() => startEdit(r)}>Edit</Button>
                  <Button variant="destructive" size="icon" onClick={() => deleteResume(r.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
