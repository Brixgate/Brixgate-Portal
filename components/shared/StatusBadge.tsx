import { cn } from '@/lib/utils'

export type StatusTone = 'success' | 'warning' | 'info' | 'danger' | 'neutral'

const TONES: Record<StatusTone, string> = {
  success: 'bg-success-tint text-success',
  warning: 'bg-warning-tint text-warning',
  info: 'bg-info-tint text-info',
  danger: 'bg-brand-tint text-danger-text',
  neutral: 'bg-sunken text-ink-secondary',
}

/** Word + dot, so status never relies on colour alone. */
export function StatusBadge({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-[22px] items-center gap-1.5 rounded-sm px-2 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  )
}
