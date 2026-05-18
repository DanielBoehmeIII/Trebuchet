'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { formatDate } from '@/lib/utils'

interface Contact {
  id: string
  jobId: string | null
  name: string
  role: string
  company: string
  sourceUrl: string | null
  email: string | null
  linkedinUrl: string | null
  confidence: number
  notes: string
  outreachDraft: string
  outreachSent: boolean
  createdAt: string
  job?: { title: string; company: string } | null
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Contact | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ name: '', role: '', company: '', linkedinUrl: '', email: '', notes: '' })

  const load = async () => {
    const res = await fetch('/api/contacts')
    setContacts(await res.json())
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const handleCreate = async () => {
    await fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    setShowNew(false)
    setForm({ name: '', role: '', company: '', linkedinUrl: '', email: '', notes: '' })
    await load()
  }

  const handleGenerateDraft = async (contact: Contact) => {
    setGenerating(true)
    const res = await fetch(`/api/contacts/${contact.id}/outreach`, { method: 'POST' })
    const data = await res.json()
    setSelected({ ...contact, outreachDraft: data.outreachDraft })
    await load()
    setGenerating(false)
  }

  const handleSave = async () => {
    if (!selected) return
    setSaving(true)
    await fetch(`/api/contacts/${selected.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...selected }),
    })
    await load()
    setSaving(false)
  }

  const handleMarkSent = async (contact: Contact) => {
    await fetch(`/api/contacts/${contact.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...contact, outreachSent: true }),
    })
    await load()
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this contact?')) return
    await fetch(`/api/contacts/${id}`, { method: 'DELETE' })
    if (selected?.id === id) setSelected(null)
    await load()
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Outreach Contacts</h1>
          <p className="text-zinc-400 text-sm mt-1">Track hiring managers and recruiters. Drafts are never sent automatically.</p>
        </div>
        <Button onClick={() => setShowNew(!showNew)}>
          {showNew ? 'Cancel' : '+ Add Contact'}
        </Button>
      </div>

      {showNew && (
        <Card className="mb-6 border-zinc-700">
          <CardContent className="pt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Name</Label>
                <Input placeholder="Jane Smith" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Role / Title</Label>
                <Input placeholder="Engineering Manager" value={form.role} onChange={e => setForm(p => ({ ...p, role: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Company</Label>
                <Input placeholder="Acme Corp" value={form.company} onChange={e => setForm(p => ({ ...p, company: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>LinkedIn URL (optional)</Label>
                <Input placeholder="https://linkedin.com/in/..." value={form.linkedinUrl} onChange={e => setForm(p => ({ ...p, linkedinUrl: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Email (optional)</Label>
                <Input placeholder="jane@acme.com" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea placeholder="How you found them, context…" rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} />
            </div>
            <Button onClick={handleCreate} disabled={!form.name}>Add Contact</Button>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <p className="text-zinc-500 text-sm">Loading…</p>
      ) : contacts.length === 0 ? (
        <div className="text-center py-16 text-zinc-500">
          <p className="text-lg mb-2">No contacts yet</p>
          <p className="text-sm">Add hiring managers or recruiters to track outreach.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-2">
            {contacts.map(c => (
              <div
                key={c.id}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${selected?.id === c.id ? 'border-blue-500 bg-zinc-800' : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'}`}
                onClick={() => setSelected(c)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-sm">{c.name || '(unnamed)'}</p>
                    <p className="text-xs text-zinc-500">{c.role}{c.company ? ` · ${c.company}` : ''}</p>
                  </div>
                  <div className="flex gap-1">
                    {c.outreachSent && <Badge className="text-xs bg-green-700">Sent</Badge>}
                    {c.outreachDraft && !c.outreachSent && <Badge variant="secondary" className="text-xs">Drafted</Badge>}
                  </div>
                </div>
                {c.job && <p className="text-xs text-zinc-600 mt-1">{c.job.title} @ {c.job.company}</p>}
                <p className="text-xs text-zinc-600 mt-0.5">{formatDate(c.createdAt)}</p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2">
            {selected ? (
              <Card className="border-zinc-700">
                <CardContent className="pt-4 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-medium">{selected.name}</h3>
                      <p className="text-sm text-zinc-400">{selected.role} · {selected.company}</p>
                    </div>
                    <Button size="sm" variant="outline" className="text-red-400" onClick={() => handleDelete(selected.id)}>Delete</Button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {selected.email && (
                      <div>
                        <p className="text-zinc-500 text-xs">Email</p>
                        <p>{selected.email}</p>
                      </div>
                    )}
                    {selected.linkedinUrl && (
                      <div>
                        <p className="text-zinc-500 text-xs">LinkedIn</p>
                        <a href={selected.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs underline truncate block">
                          {selected.linkedinUrl}
                        </a>
                      </div>
                    )}
                    {selected.sourceUrl && (
                      <div>
                        <p className="text-zinc-500 text-xs">Source</p>
                        <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs underline truncate block">
                          {selected.sourceUrl}
                        </a>
                      </div>
                    )}
                  </div>

                  {selected.notes && (
                    <div>
                      <p className="text-xs text-zinc-500 mb-1">Notes</p>
                      <p className="text-sm text-zinc-300">{selected.notes}</p>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-medium">Outreach Draft</p>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleGenerateDraft(selected)} disabled={generating}>
                          {generating ? 'Generating…' : selected.outreachDraft ? 'Regenerate' : 'Generate Draft'}
                        </Button>
                        {selected.outreachDraft && !selected.outreachSent && (
                          <Button size="sm" variant="outline" className="text-green-400" onClick={() => handleMarkSent(selected)}>
                            Mark Sent
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-500 mb-2">Review carefully before sending. Never sent automatically.</p>
                    <Textarea
                      rows={8}
                      value={selected.outreachDraft}
                      onChange={e => setSelected(s => s ? { ...s, outreachDraft: e.target.value } : s)}
                      className="font-mono text-xs"
                      placeholder="Generate a draft or write your own…"
                    />
                    {selected.outreachDraft && (
                      <div className="flex gap-2 mt-2">
                        <Button size="sm" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                        <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(selected.outreachDraft)}>Copy</Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="flex items-center justify-center h-48 text-zinc-500 text-sm border border-zinc-700 rounded-lg">
                Select a contact to view details
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
