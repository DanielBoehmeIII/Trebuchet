'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard, User, FileText, Lightbulb, Briefcase,
  CheckSquare, Settings, Target, Search, FolderOpen, Users, Mail
} from 'lucide-react'

const links = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/searches', label: 'Searches', icon: Search },
  { href: '/applications', label: 'Applications', icon: CheckSquare },
  { href: '/documents', label: 'Documents', icon: FolderOpen },
  { href: '/cover-letter-templates', label: 'Templates', icon: Mail },
  { href: '/contacts', label: 'Contacts', icon: Users },
  { href: '/evidence', label: 'Evidence', icon: Lightbulb },
  { href: '/profile', label: 'Profile', icon: User },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function Nav() {
  const pathname = usePathname()
  const [aiLabel, setAiLabel] = useState('mock · mock')

  useEffect(() => {
    fetch('/api/ai/status')
      .then(res => res.json())
      .then(data => {
        if (data?.provider && data?.model) setAiLabel(`${data.provider} · ${data.model}`)
      })
      .catch(() => {})
  }, [])

  return (
    <aside className="w-56 shrink-0 bg-zinc-950 border-r border-zinc-800 flex flex-col min-h-screen">
      <div className="px-5 py-5 flex items-center gap-2 border-b border-zinc-800">
        <Target className="text-green-400 h-5 w-5" />
        <span className="font-bold text-zinc-100 tracking-tight">Trebuchet</span>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {links.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors',
                active
                  ? 'bg-green-950 text-green-300 font-medium'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="px-5 py-4 border-t border-zinc-800 text-xs text-zinc-600">
        v0.1.0 · {aiLabel}
      </div>
    </aside>
  )
}
