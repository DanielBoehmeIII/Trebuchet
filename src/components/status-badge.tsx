import { Badge } from '@/components/ui/badge'
import { statusLabel, statusColor } from '@/lib/utils'

export function StatusBadge({ status }: { status: string }) {
  const colorMap: Record<string, 'default' | 'green' | 'yellow' | 'red' | 'blue' | 'purple' | 'teal'> = {
    saved: 'default',
    drafting: 'blue',
    applied: 'green',
    messaged: 'purple',
    followed_up: 'yellow',
    interview: 'teal',
    rejected: 'red',
    offer: 'green',
  }
  return <Badge variant={colorMap[status] ?? 'default'}>{statusLabel(status)}</Badge>
}
