'use client'

import Link from 'next/link'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { SectionCard, SectionEmpty, SectionLoading } from '@/components/shared/SectionCard'
import { Button } from '@/components/ui/button'
import { sessionWhen } from '@/components/admin/cohort/schedule/SessionRow'
import { isOverdue, isPaid, outstanding, totalsByCurrency, type StudentPayment } from '@/lib/admin/cohort-payments'
import { roleLabel, type PersonRow } from '@/lib/admin/cohort-people'
import { sessionTypeLabel, type CohortSchedule } from '@/lib/admin/cohort-schedule'
import { dateWAT, moneyMix } from '@/lib/format'
import { Icons } from '@/lib/icons'

const linkCls = 'text-[13px] font-medium text-ink underline-offset-4 hover:underline'
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function NextSessionCard({ session, host, loading, scheduleHref }: { session: CohortSchedule | null; host: string | null; loading: boolean; scheduleHref: string }) {
  async function copy(link: string) {
    try { await navigator.clipboard.writeText(link); toast.success('Meeting link copied') } catch { toast.error('Couldn’t copy the link. Select it in the schedule instead.') }
  }
  const [day, time] = session ? sessionWhen(session) : ['', '']
  return (
    <SectionCard title="Next session" action={<Link href={scheduleHref} className={linkCls}>Full schedule</Link>}>
      {loading ? <SectionLoading rows={1} /> : !session ? (
        <SectionEmpty>No upcoming sessions. Add one from the schedule.</SectionEmpty>
      ) : (
        <div className="grid gap-4 p-5">
          <div className="flex gap-4">
            <span className="grid h-14 w-12 shrink-0 place-content-center rounded-md border border-border text-center">
              <span className="text-xs text-ink-tertiary">{day.split(' ')[2]}</span>
              <span className="font-display text-lg font-semibold tabular-nums text-ink">{day.split(' ')[1]}</span>
            </span>
            <div className="min-w-0">
              <p className="font-medium text-ink">{session.title || 'Untitled session'}</p>
              <p className="text-[13px] text-ink-tertiary">{day}, {time} · {sessionTypeLabel(session.session_type)}</p>
              {host && <p className="mt-2 flex items-center gap-2 text-[13px] text-ink-secondary"><PersonAvatar name={host} size="sm" />{host}</p>}
            </div>
          </div>
          {session.meeting_link && (
            <Button size="sm" className="justify-self-start" onClick={() => copy(session.meeting_link!)}><Icons.copy size={16} aria-hidden />Copy meeting link</Button>
          )}
        </div>
      )}
    </SectionCard>
  )
}

export function StaffCard({ staff, loading, peopleHref }: { staff: PersonRow[]; loading: boolean; peopleHref: string }) {
  return (
    <SectionCard title="Instructors and admins" action={<Link href={peopleHref} className={linkCls}>Add</Link>}>
      {loading ? <SectionLoading rows={2} /> : !staff.length ? (
        <SectionEmpty>No instructor yet. Add one from People so sessions have a host.</SectionEmpty>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {staff.map((p) => (
            <li key={p.key} className="flex items-center gap-3 px-5 py-3">
              <PersonAvatar name={p.name} toneKey={p.email} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">{p.name}</span>
                <span className="block text-[13px] text-ink-tertiary">{roleLabel(p.role)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

export function PaymentsCard({ rows, loading, paymentsHref }: { rows: StudentPayment[]; loading: boolean; paymentsHref: string }) {
  const billed = rows.filter((s) => (s.ought_to_pay ?? 0) > 0)
  const overdue = rows.filter(isOverdue)
  const now = new Date().toISOString()
  const upcoming = rows.filter((s) => outstanding(s) > 0 && s.next_due_date && s.next_due_date >= now)
  const next = upcoming.map((s) => s.next_due_date!).sort()[0]
  const nextRows = next ? upcoming.filter((s) => s.next_due_date!.slice(0, 10) === next.slice(0, 10)) : []
  const facts: [string, string, boolean?][] = [
    ['Paid in full', plural(rows.filter(isPaid).length, 'student')],
    ['Overdue', plural(overdue.length, 'student'), overdue.length > 0],
    ['Next due', next ? `${dateWAT(next, { year: false })} · ${moneyMix(totalsByCurrency(nextRows, outstanding))}` : 'Nothing scheduled'],
  ]
  return (
    <SectionCard title="Payments" action={<Link href={paymentsHref} className={linkCls}>All payments</Link>}>
      {loading ? <SectionLoading rows={2} /> : !billed.length ? (
        <SectionEmpty>No payment plans in this cohort yet.</SectionEmpty>
      ) : (
        <div className="grid gap-4 p-5">
          <p>
            <span className="font-display text-2xl font-semibold tabular-nums text-ink">{moneyMix(totalsByCurrency(billed, (s) => s.amount_paid ?? 0))}</span>
            <span className="block text-[13px] text-ink-tertiary">of {moneyMix(totalsByCurrency(billed, (s) => s.ought_to_pay ?? 0))} expected</span>
          </p>
          <dl className="grid gap-2 text-[13px]">
            {facts.map(([k, v, red]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-ink-tertiary">{k}</dt>
                <dd className={red ? 'font-medium text-danger-text' : 'text-ink'}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </SectionCard>
  )
}
