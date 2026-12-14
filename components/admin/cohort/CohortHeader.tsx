'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { DotsThree } from '@phosphor-icons/react'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { cohortStatus, cohortTiming } from '@/lib/admin/cohorts'
import { dateWAT } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { useCohort } from './CohortContext'

const TABS = [
  { seg: '', label: 'Overview' },
  { seg: 'people', label: 'People' },
  { seg: 'schedule', label: 'Schedule' },
  { seg: 'payments', label: 'Payments' },
  { seg: 'curriculum', label: 'Curriculum' },
] as const

const MORE = [
  { seg: 'reviews', label: 'Reviews' },
  { seg: 'certificates', label: 'Certificates' },
] as const

export function CohortHeader() {
  const { cohortId, cohort, loading, programId, editing } = useCohort()
  const pathname = usePathname() ?? ''
  const search = useSearchParams()
  // Only programId travels between tabs; each tab's own filters stay on that tab.
  const keep = search?.get('programId')
  const qs = keep ? `?programId=${keep}` : ''
  const base = `/admin/cohorts/${cohortId}`
  const href = (seg: string) => `${base}${seg ? `/${seg}` : ''}${qs}`
  const current = pathname.replace(`${base}/`, '').split('/')[0]
  const enrolHref = `${base}/payments${qs ? `${qs}&` : '?'}enrol=1`

  const start = cohort?.start_date ?? cohort?.startDate
  const end = cohort?.end_date ?? cohort?.endDate
  const timing = start && end ? cohortTiming({ ...cohort!, start_date: start, end_date: end, program_id: programId ?? 0, status: cohort?.status ?? '' }) : null
  const [statusLabel, statusTone] = cohortStatus(cohort?.status ?? '')
  const programme = cohort?.program?.title ?? cohort?.programme?.title
  const meta = [
    start && end ? `${dateWAT(start, { year: false })} – ${dateWAT(end)}` : null,
    cohort?.total_students != null ? `${cohort.total_students} student${cohort.total_students === 1 ? '' : 's'}` : null,
    timing?.phase === 'during' ? `Week ${timing.week} of ${timing.weeks}` : timing?.phase === 'before' ? 'Not started' : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="grid gap-5 border-b border-border bg-surface px-8 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {loading ? <Skeleton className="h-9 w-80" /> : (
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="type-page-title truncate">{programme ? `${programme} · ` : ''}{cohort?.title ?? 'Cohort'}</h1>
              {cohort?.status && <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>}
            </div>
          )}
          {loading ? <Skeleton className="mt-2 h-4 w-64" /> : meta && <p className="mt-1.5 text-sm text-ink-secondary">{meta}</p>}
        </div>
        {!editing && <div className="flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" className="size-9" aria-label="More cohort actions"><DotsThree size={18} aria-hidden /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {MORE.map((m) => (
                <DropdownMenuItem key={m.seg} asChild><Link href={href(m.seg)}>{m.label}</Link></DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild danger><Link href={href('close')}>Close cohort</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button asChild variant="primary"><Link href={enrolHref}><Icons.add size={16} aria-hidden />Add student</Link></Button>
        </div>}
      </div>
      <nav aria-label="Cohort sections" className="-mb-px flex gap-6 overflow-x-auto">
        {TABS.map((t) => (
          <Link key={t.seg} href={href(t.seg)} aria-current={current === t.seg ? 'page' : undefined}
            className={cn('relative shrink-0 pb-3 text-sm font-medium text-ink-tertiary hover:text-ink',
              current === t.seg && 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-t-sm after:bg-ink')}>
            {t.label}
          </Link>
        ))}
        {MORE.concat([{ seg: 'close', label: 'Close cohort' }] as never).map((m: { seg: string; label: string }) =>
          current === m.seg ? (
            <span key={m.seg} aria-current="page" className="relative shrink-0 pb-3 text-sm font-medium text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-t-sm after:bg-ink">{m.label}</span>
          ) : null
        )}
      </nav>
    </div>
  )
}
