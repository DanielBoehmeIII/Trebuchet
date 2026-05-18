'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { X, Plus, Save } from 'lucide-react'

interface Profile {
  name: string; email: string; phone: string; location: string
  linkedin: string; github: string; portfolio: string; summary: string
  targetRoles: string[]; preferredJobTypes: string[]; constraints: Record<string, unknown>
}

const JOB_TYPES = ['internship', 'part-time', 'full-time', 'remote', 'hybrid', 'contract']

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile>({
    name: '', email: '', phone: '', location: '', linkedin: '', github: '',
    portfolio: '', summary: '', targetRoles: [], preferredJobTypes: [], constraints: {},
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [newRole, setNewRole] = useState('')

  useEffect(() => {
    fetch('/api/profile').then(r => r.json()).then(setProfile)
  }, [])

  const save = async () => {
    setSaving(true)
    await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const addRole = () => {
    const r = newRole.trim()
    if (r && !profile.targetRoles.includes(r)) {
      setProfile(p => ({ ...p, targetRoles: [...p.targetRoles, r] }))
    }
    setNewRole('')
  }

  const removeRole = (r: string) => setProfile(p => ({ ...p, targetRoles: p.targetRoles.filter(x => x !== r) }))

  const toggleJobType = (t: string) => {
    setProfile(p => ({
      ...p,
      preferredJobTypes: p.preferredJobTypes.includes(t)
        ? p.preferredJobTypes.filter(x => x !== t)
        : [...p.preferredJobTypes, t],
    }))
  }

  const toggleConstraint = (key: string) => {
    setProfile(p => ({ ...p, constraints: { ...p.constraints, [key]: !p.constraints[key] } }))
  }

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-zinc-100">Profile</h1>
        <Button onClick={save} loading={saving} size="md">
          <Save className="h-4 w-4" />{saved ? 'Saved!' : 'Save'}
        </Button>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader><CardTitle>Basic Info</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Full Name</Label><Input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Jane Smith" /></div>
              <div><Label>Email</Label><Input type="email" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} placeholder="jane@example.com" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Phone</Label><Input value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="+1 555 000 0000" /></div>
              <div><Label>Location</Label><Input value={profile.location} onChange={e => setProfile(p => ({ ...p, location: e.target.value }))} placeholder="New York, NY" /></div>
            </div>
            <div>
              <Label>Summary (optional)</Label>
              <Textarea rows={3} value={profile.summary} onChange={e => setProfile(p => ({ ...p, summary: e.target.value }))} placeholder="One-paragraph bio for cover letters…" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Links</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div><Label>LinkedIn URL</Label><Input value={profile.linkedin} onChange={e => setProfile(p => ({ ...p, linkedin: e.target.value }))} placeholder="https://linkedin.com/in/yourname" /></div>
            <div><Label>GitHub URL</Label><Input value={profile.github} onChange={e => setProfile(p => ({ ...p, github: e.target.value }))} placeholder="https://github.com/yourname" /></div>
            <div><Label>Portfolio / Website</Label><Input value={profile.portfolio} onChange={e => setProfile(p => ({ ...p, portfolio: e.target.value }))} placeholder="https://yourname.dev" /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Target Roles</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input value={newRole} onChange={e => setNewRole(e.target.value)} onKeyDown={e => e.key === 'Enter' && addRole()} placeholder="e.g. Software Engineer Intern" />
              <Button onClick={addRole} variant="secondary" size="md"><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {profile.targetRoles.map(r => (
                <Badge key={r} variant="green" className="flex items-center gap-1 cursor-pointer pr-1" onClick={() => removeRole(r)}>
                  {r}<X className="h-3 w-3" />
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Job Type Preferences</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {JOB_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => toggleJobType(t)}
                  className={`px-3 py-1.5 text-sm rounded border transition-colors ${
                    profile.preferredJobTypes.includes(t)
                      ? 'bg-green-700 border-green-600 text-white'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-500'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Constraints</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {[
              { key: 'allowUnpaid', label: 'Allow unpaid positions' },
              { key: 'remoteOnly', label: 'Remote only (no on-site)' },
              { key: 'summerOnly', label: 'Summer only (May–Aug)' },
            ].map(({ key, label }) => (
              <label key={key} className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!profile.constraints[key]}
                  onChange={() => toggleConstraint(key)}
                  className="w-4 h-4 accent-green-500"
                />
                <span className="text-sm text-zinc-300">{label}</span>
              </label>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
