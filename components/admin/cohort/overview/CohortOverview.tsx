'use client'

import { useSearchParams } from 'next/navigation'
import { SectionCard } from '@/components/shared/SectionCard'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { useCohortPayments } from '@/lib/admin/cohort-payments'
import { isFacilitator, useCohortPeople } from '@/lib/admin/cohort-people'
import { useCohortSchedules } from '@/lib/admin/cohort-schedule'
import { usePrograms } from '@/lib/admin/overview'
import { dateWAT } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { AttentionCard } from './AttentionCard'
import { CohortTimeline } from './CohortTimeline'
import { NextSessionCard, PaymentsCard, StaffCard } from './OverviewCards'

const sentence = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '')

/** "05 Aug 2026 - 13 Aug 2026" (as the programme page saves it) → "Wed 5 Aug – Thu 13 Aug 2026". */
function admission(raw?: string) {
  if (!raw) return null
  const [a, b] = raw.split(' - ').map((x) => new Date(`${x} 12:00 UTC`))
  if (!a || !b || isNaN(a.getTime()) || isNaN(b.getTime())) return raw
  return `${dateWAT(a.toISOString(), { year: false })} – ${dateWAT(b.toISOString())}`
}

/** Same requests the People, Schedule and Payments tabs already make; nothing new is called. */
export function CohortOverview() {
  const { cohortId, cohort, loading, programId } = useCohort()
  const search = useSearchParams()
  const keep = search?.get('programId') ?? (programId ? String(programId) : '')
  const href = (seg: string, query?: string) => {
    const q = [keep && `programId=${keep}`, query].filter(Boolean).join('&')
    return `/admin/cohorts/${cohortId}/${seg}${q ? `?${q}` : ''}`
  }

  const programs = usePrograms()
  const pay = useCohortPayments(cohortId)
  const sched = useCohortSchedules(cohortId)
  const people = useCohortPeople(cohortId)
  const payments = pay.data ?? []
  const sessions = sched.data ?? []
  const rows = people.data?.rows ?? []
  const staff = rows.filter(isFacilitator)

  const now = Date.now()
  const next = sessions.find((s) => s.start_datetime && new Date(s.end_datetime ?? s.start_datetime).getTime() >= now && !['CANCELLED', 'COMPLETED'].includes((s.status ?? '').toUpperCase())) ?? null
  const hostName = next?.host_user_id ? rows.find((r) => r.userId === next.host_user_id)?.name ?? null : null
  const failed = [pay.isError && 'payments', sched.isError && 'the schedule', people.isError && 'people'].filter(Boolean) as string[]

  const start = cohort?.start_date ?? cohort?.startDate
  const end = cohort?.end_date ?? cohort?.endDate
  const details: [string, string | null | undefined][] = [
    ['Programme', cohort?.program?.title ?? cohort?.programme?.title ?? programs.data?.find((p) => p.id === programId)?.title],
    ['Dates', start && end ? `${dateWAT(start, { year: false })} – ${dateWAT(end)}` : null],
    ['Duration', cohort?.duration],
    ['Admission', admission(cohort?.admission_period)],
    ['Format', sentence(cohort?.learning_format)],
    ['Frequency', sentence(cohort?.frequency)],
    ['Seats', cohort?.max_students ? `${cohort.total_students ?? 0} of ${cohort.max_students} taken` : null],
  ]

  return (
    <div className="grid gap-6 p-8">
      {failed.length > 0 && (
        <Banner tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            We couldn’t load {failed.join(' and ')}, so some of this page is missing.
            <Button size="sm" onClick={() => { pay.refetch(); sched.refetch(); people.refetch() }}><Icons.refresh size={16} aria-hidden />Try again</Button>
          </span>
        </Banner>
      )}
      {loading ? <Skeleton className="h-32 w-full rounded-lg" /> : start && end ? <CohortTimeline start={start} end={end} payments={payments} /> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid content-start gap-6">
          <AttentionCard payments={payments} sessions={sessions} people={rows} loading={pay.isLoading || sched.isLoading || people.isLoading} href={href} />
          <NextSessionCard session={next} host={hostName} loading={sched.isLoading} scheduleHref={href('schedule')} />
          <StaffCard staff={staff} loading={people.isLoading} peopleHref={href('people')} />
        </div>
        <div className="grid content-start gap-6">
          <PaymentsCard rows={payments} loading={pay.isLoading} paymentsHref={href('payments')} />
          <SectionCard title="Details">
            {loading ? <div className="p-5"><Skeleton className="h-40 w-full" /></div> : (
              <dl className="grid gap-3 p-5 text-[13px]">
                {details.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-ink-tertiary">{k}</dt>
                    <dd className="text-right text-ink">{v || '—'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
