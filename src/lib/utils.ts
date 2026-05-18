import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function safeJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    saved: 'Saved',
    drafting: 'Drafting',
    applied: 'Applied',
    messaged: 'Messaged',
    followed_up: 'Followed Up',
    interview: 'Interview',
    rejected: 'Rejected',
    offer: 'Offer',
  }
  return labels[status] ?? status
}

export function statusColor(status: string): string {
  const colors: Record<string, string> = {
    saved: 'bg-zinc-700 text-zinc-300',
    drafting: 'bg-blue-900 text-blue-300',
    applied: 'bg-green-900 text-green-300',
    messaged: 'bg-purple-900 text-purple-300',
    followed_up: 'bg-yellow-900 text-yellow-300',
    interview: 'bg-teal-900 text-teal-300',
    rejected: 'bg-red-900 text-red-300',
    offer: 'bg-emerald-900 text-emerald-300',
  }
  return colors[status] ?? 'bg-zinc-700 text-zinc-300'
}

export function scoreColor(score: number): string {
  if (score >= 75) return 'text-green-400'
  if (score >= 50) return 'text-yellow-400'
  return 'text-red-400'
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function truncate(s: string, n: number): string {
  if (s.length <= n) return s
  return s.slice(0, n) + '…'
}
