import Link from 'next/link'
import { HourglassMedium, ListChecks, Tray, Wallet, type Icon } from '@phosphor-icons/react'
import { Skeleton } from '@/components/ui/skeleton'
import { TONE_CLASSES, type Tone } from '@/lib/tone'
import { cn } from '@/lib/utils'

export interface SummaryItem {
  label: string
  value: string
  detail: string
  href: string
  icon: Icon
  tone: Tone | 'neutral'
  loading: boolean
  error?: boolean
}

export function SummaryCards({ items }: { items: SummaryItem[] }) {
  return (
    <section
      aria-label="At a glance"
      className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border-subtle shadow-card sm:grid-cols-2 xl:grid-cols-4"
    >
      {items.map((item) => (
        <Link key={item.label} href={item.href} className="group grid min-w-0 gap-1 bg-surface px-5 py-4 hover:bg-surface-subtle">
          <span className="flex items-center gap-2.5 text-[13px] leading-[18px] font-medium text-ink-secondary">
            <span className={cn('grid size-8 shrink-0 place-items-center rounded-md', TONE_CLASSES[item.tone])}>
              <item.icon
                size={18}
                aria-hidden
                className="transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:-translate-y-px group-hover:scale-105 motion-reduce:transition-none"
              />
            </span>
            {item.label}
          </span>
          {item.loading ? (
            <Skeleton className="mt-1 h-8 w-28" />
          ) : (
            <span className="type-metric truncate text-ink">{item.error ? '—' : item.value}</span>
          )}
          {item.loading ? <Skeleton className="h-3 w-36" /> : (
            <span className="truncate text-xs text-ink-tertiary">{item.error ? 'Couldn’t load this figure' : item.detail}</span>
          )}
        </Link>
      ))}
    </section>
  )
}

export const SUMMARY_ICONS = { collected: Wallet, outstanding: HourglassMedium, enrolments: ListChecks, applications: Tray }
