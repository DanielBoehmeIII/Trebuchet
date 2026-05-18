import { cn } from '@/lib/utils'
import { type LabelHTMLAttributes } from 'react'

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-xs font-medium text-zinc-400 mb-1', className)}
      {...props}
    />
  )
}
