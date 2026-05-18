import { cn } from '@/lib/utils'
import { type SelectHTMLAttributes, forwardRef, type HTMLAttributes, type OptionHTMLAttributes } from 'react'

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  onValueChange?: (value: string) => void
  onChange?: SelectHTMLAttributes<HTMLSelectElement>['onChange']
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, onValueChange, onChange, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full bg-zinc-800 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100',
        'focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        className
      )}
      onChange={(event) => {
        onChange?.(event)
        onValueChange?.(event.target.value)
      }}
      {...props}
    >
      {children}
    </select>
  )
)
Select.displayName = 'Select'

export function SelectTrigger({ children, className }: HTMLAttributes<HTMLDivElement>) {
  return <>{children ?? <span className={className} />}</>
}

export function SelectValue() {
  return null
}

export function SelectContent({ children }: HTMLAttributes<HTMLDivElement>) {
  return <>{children}</>
}

interface SelectItemProps extends OptionHTMLAttributes<HTMLOptionElement> {
  value: string
}

export function SelectItem({ children, value, ...props }: SelectItemProps) {
  return <option value={value} {...props}>{children}</option>
}
