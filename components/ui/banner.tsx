import { CheckCircle, Info, WarningCircle } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

const TONES = {
  danger: { box: 'border-brand-border bg-brand-tint', icon: 'text-danger', Icon: WarningCircle },
  success: { box: 'border-border bg-success-tint', icon: 'text-success', Icon: CheckCircle },
  info: { box: 'border-border bg-surface', icon: 'text-ink-tertiary', Icon: Info },
} as const

interface BannerProps {
  tone: keyof typeof TONES
  className?: string
  children: React.ReactNode
}

export function Banner({ tone, className, children }: BannerProps) {
  const { box, icon, Icon } = TONES[tone]
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-lg border px-3 py-2.5 text-[13px] leading-[18px] text-ink', box, className)}
    >
      <Icon size={18} className={cn('shrink-0', icon)} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
