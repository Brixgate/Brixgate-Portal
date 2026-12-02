import { ArrowClockwise } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface SectionCardProps {
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  footer?: React.ReactNode
  className?: string
  children: React.ReactNode
}

/** Card with the design system header: title, optional description and one action. */
export function SectionCard({ title, description, action, footer, className, children }: SectionCardProps) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-lg border border-border bg-surface shadow-card', className)}>
      <header className="flex min-h-[52px] items-center justify-between gap-4 border-b border-border-subtle px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="type-section-title text-ink">{title}</h2>
          {description && <p className="text-[13px] leading-[18px] text-ink-tertiary">{description}</p>}
        </div>
        {action}
      </header>
      <div className="min-w-0 flex-1">{children}</div>
      {footer && (
        <footer className="flex items-center justify-between border-t border-border px-5 py-3 text-[13px] text-ink-tertiary">{footer}</footer>
      )}
    </section>
  )
}

export function SectionLoading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-4 p-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="grid flex-1 gap-1.5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div>
        </div>
      ))}
    </div>
  )
}

export function SectionError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-2 p-5 text-sm text-ink-secondary">
      <p>We couldn’t load {what}.</p>
      <Button size="sm" onClick={onRetry}><ArrowClockwise size={16} aria-hidden />Try again</Button>
    </div>
  )
}

export function SectionEmpty({ children }: { children: React.ReactNode }) {
  return <p className="p-5 text-sm text-ink-secondary">{children}</p>
}
