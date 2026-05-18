import { cn } from '@/lib/utils'
import { type HTMLAttributes } from 'react'

type BadgeVariant = 'default' | 'secondary' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'teal' | 'outline'

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-zinc-700 text-zinc-300',
  secondary: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  green: 'bg-green-900/60 text-green-300 border-green-800/50',
  yellow: 'bg-yellow-900/60 text-yellow-300 border-yellow-800/50',
  red: 'bg-red-900/60 text-red-300 border-red-800/50',
  blue: 'bg-blue-900/60 text-blue-300 border-blue-800/50',
  purple: 'bg-purple-900/60 text-purple-300 border-purple-800/50',
  teal: 'bg-teal-900/60 text-teal-300 border-teal-800/50',
  outline: 'bg-transparent text-zinc-400 border-zinc-600',
}

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded border',
        variantClasses[variant],
        className
      )}
      {...props}
    />
  )
}
