'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select } from '@/components/ui/select'
import { Plus, X, Save, Trash2, Lightbulb } from 'lucide-react'

interface Evidence {
  id: string; type: string; title: string; description: string; skills: string[]
  proofUrl?: string | null; strengthScore: number; createdAt: string
}

const TYPES = ['project', 'course', 'job', 'achievement', 'portfolio', 'github', 'other']
const TYPE_COLORS: Record<string, 'blue' | 'green' | 'purple' | 'yellow' | 'teal' | 'red' | 'default'> = {
  project: 'blue', course: 'green', job: 'purple', achievement: 'yellow', portfolio: 'teal', github: 'teal', other: 'default',
}

const emptyForm = () => ({ type: 'project', title: '', description: '', skills: [] as string[], proofUrl: '', strengthScore: 7 })

export default function EvidencePage() {
  const [items, setItems] = useState<Evidence[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm())
  const [newSkill, setNewSkill] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = () => fetch('/api/evidence').then(r => r.json()).then(setItems)
  useEffect(() => { load() }, [])

  const startEdit = (e: Evidence) => {
    setEditing(e.id)
    setForm({ type: e.type, title: e.title, description: e.description, skills: e.skills, proofUrl: e.proofUrl ?? '', strengthScore: e.strengthScore })
    setShowNew(false)
  }

  const save = async () => {
    setSaving(true)
    const payload = { ...form, proofUrl: form.proofUrl || null }
    if (editing) {
      await fetch(`/api/evidence/${editing}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      setEditing(null)
    } else {
      await fetch('/api/evidence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      setShowNew(false)
    }
    setForm(emptyForm())
    setSaving(false)
    load()
  }

  const del = async (id: string) => {
    if (!confirm('Delete this evidence item?')) return
    await fetch(`/api/evidence/${id}`, { method: 'DELETE' })
    load()
  }

  const addSkill = () => {
    const s = newSkill.trim()
    if (s && !form.skills.includes(s)) setForm(f => ({ ...f, skills: [...f.skills, s] }))
    setNewSkill('')
  }

  const FormPanel = () => (
    <Card className="border-green-900/50">
      <CardHeader><CardTitle>{editing ? 'Edit Evidence' : 'Add Evidence'}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Type</Label>
            <Select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
              {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>
          <div>
            <Label>Strength (1–10)</Label>
            <Input type="number" min={1} max={10} value={form.strengthScore} onChange={e => setForm(f => ({ ...f, strengthScore: Number(e.target.value) }))} />
          </div>
        </div>
        <div>
          <Label>Title</Label>
          <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Built real-time chat app with WebSockets" />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea rows={3} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What you built/did, the impact, and technologies used…" />
        </div>
        <div>
          <Label>Proof URL (optional)</Label>
          <Input value={form.proofUrl} onChange={e => setForm(f => ({ ...f, proofUrl: e.target.value }))} placeholder="https://github.com/..." />
        </div>
        <div>
          <Label>Skills demonstrated</Label>
          <div className="flex gap-2 mb-2">
            <Input value={newSkill} onChange={e => setNewSkill(e.target.value)} onKeyDown={e => e.key === 'Enter' && addSkill()} placeholder="e.g. React, Node.js" />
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
        <Button onClick={save} loading={saving}><Save className="h-4 w-4" />Save</Button>
        <Button variant="ghost" onClick={() => { setEditing(null); setShowNew(false); setForm(emptyForm()) }}>Cancel</Button>
      </CardFooter>
    </Card>
  )

  const grouped = TYPES.reduce((acc, t) => {
    acc[t] = items.filter(i => i.type === t)
    return acc
  }, {} as Record<string, Evidence[]>)

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Evidence Library</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Projects, courses, jobs, and achievements — fuel for tailored cover letters</p>
        </div>
        {!showNew && !editing && (
          <Button onClick={() => setShowNew(true)}><Plus className="h-4 w-4" />Add Evidence</Button>
        )}
      </div>

      {(showNew || editing) && <div className="mb-5"><FormPanel /></div>}

      {items.length === 0 && !showNew ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Lightbulb className="h-10 w-10 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-500 mb-4">No evidence yet. Add projects, courses, and achievements.</p>
            <p className="text-zinc-600 text-sm mb-4">This library is used to generate grounded cover letters — only real evidence is used.</p>
            <Button onClick={() => setShowNew(true)}><Plus className="h-4 w-4" />Add first item</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {TYPES.filter(t => grouped[t]?.length > 0).map(type => (
            <div key={type}>
              <h2 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">{type}</h2>
              <div className="space-y-2">
                {grouped[type].map(item => (
                  <Card key={item.id} className={editing === item.id ? 'opacity-40' : ''}>
                    <CardContent className="py-3 flex gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-zinc-100 text-sm">{item.title}</span>
                          <Badge variant={TYPE_COLORS[item.type] ?? 'default'}>{item.type}</Badge>
                          <span className="text-xs text-zinc-600">★{item.strengthScore}</span>
                        </div>
                        {item.description && <p className="text-xs text-zinc-400 line-clamp-2">{item.description}</p>}
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {item.skills.map(s => <Badge key={s} variant="outline">{s}</Badge>)}
                        </div>
                        {item.proofUrl && (
                          <a href={item.proofUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-green-400 hover:underline mt-1 block truncate">{item.proofUrl}</a>
                        )}
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <Button variant="outline" size="sm" onClick={() => startEdit(item)}>Edit</Button>
                        <Button variant="destructive" size="icon" onClick={() => del(item.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
