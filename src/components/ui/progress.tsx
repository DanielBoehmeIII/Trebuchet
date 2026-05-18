import { cn } from '@/lib/utils'

interface ProgressProps {
  value: number
  className?: string
  color?: string
}

export function Progress({ value, className, color }: ProgressProps) {
  const barColor = color ?? (value >= 75 ? 'bg-green-500' : value >= 50 ? 'bg-yellow-500' : 'bg-red-500')
  return (
    <div className={cn('w-full bg-zinc-700 rounded-full h-1.5 overflow-hidden', className)}>
      <div
        className={cn('h-full rounded-full transition-all', barColor)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}
