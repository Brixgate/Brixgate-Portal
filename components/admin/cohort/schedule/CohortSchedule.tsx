'use client'

import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { TableLoading, TableMessage } from '@/components/shared/ListControls'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Sheet, SheetBody, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { AttendanceSection, ScheduleModal } from '@/components/admin/cohort/legacy/ScheduleTab'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { useCohortPeople } from '@/lib/admin/cohort-people'
import {
  groupByWeek, refreshSchedules, useCohortSchedules, useDeleteSession, useSetSessionStatus, type CohortSchedule,
} from '@/lib/admin/cohort-schedule'
import { getApiError } from '@/lib/api-client'
import { Icons } from '@/lib/icons'
import { SessionRow, sessionWhen } from './SessionRow'

const COLS = 6
const HEADERS = ['Session', 'When (WAT)', 'Host', 'Status', 'Link', '']
const range = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })

export function CohortSchedule({ cohortId }: { cohortId: string }) {
  const qc = useQueryClient()
  const { cohort } = useCohort()
  const query = useCohortSchedules(cohortId)
  const people = useCohortPeople(cohortId)
  const setStatus = useSetSessionStatus(cohortId)
  const del = useDeleteSession(cohortId)
  const [editing, setEditing] = useState<CohortSchedule | 'new' | null>(null)
  const [attendance, setAttendance] = useState<CohortSchedule | null>(null)
  const [deleting, setDeleting] = useState<CohortSchedule | null>(null)

  const sessions = useMemo(() => query.data ?? [], [query.data])
  const hosts = useMemo(() => new Map((people.data?.rows ?? []).filter((r) => r.userId).map((r) => [r.userId as number, r.name])), [people.data])
  const groups = useMemo(() => groupByWeek(sessions, cohort?.start_date), [sessions, cohort?.start_date])
  const live = sessions.filter((s) => s.status?.toUpperCase() !== 'CANCELLED')
  const done = live.filter((s) => s.status?.toUpperCase() === 'COMPLETED').length
  const next = live.find((s) => s.status?.toUpperCase() !== 'COMPLETED' && new Date(s.end_datetime ?? s.start_datetime ?? 0).getTime() >= Date.now())

  function changeStatus(s: CohortSchedule, status: string) {
    setStatus.mutate({ id: s.id, status }, {
      onSuccess: () => toast.success(`“${s.title}” updated`),
      onError: (e) => toast.error('Couldn’t change the session status', { description: getApiError(e) }),
    })
  }
  function confirmDelete() {
    if (!deleting) return
    del.mutate(deleting.id, {
      onSuccess: () => { toast.success(`“${deleting.title}” deleted`); setDeleting(null) },
      onError: (e) => toast.error('Couldn’t delete the session', { description: getApiError(e) }),
    })
  }

  return (
    <div className="grid content-start gap-4 px-8 py-6">
      <section className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-lg border border-border bg-surface px-5 py-4 shadow-card">
        <div>
          <p className="text-xs text-ink-tertiary">Sessions done</p>
          <p className="font-display text-lg font-semibold tabular-nums text-ink">{query.isPending ? '…' : `${done} of ${live.length}`}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-ink-tertiary">Next session</p>
          <p className="truncate text-[14px] text-ink">
            {query.isPending ? '…' : next ? <>{next.title} <span className="text-ink-secondary">· {sessionWhen(next).join(', ')}</span></> : 'None scheduled'}
          </p>
        </div>
        <Button className="ml-auto" onClick={() => setEditing('new')}><Icons.add size={16} aria-hidden />Add session</Button>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="border-b border-border-subtle bg-surface-subtle text-xs text-ink-tertiary">
              <tr>{HEADERS.map((h, i) => <th key={i} className="px-4 py-2.5 font-medium">{h || <span className="sr-only">Actions</span>}</th>)}</tr>
            </thead>
            {query.isPending ? <TableLoading cols={COLS} /> : query.isError ? (
              <TableMessage cols={COLS} onRetry={() => query.refetch()}>We couldn’t load this cohort’s schedule.</TableMessage>
            ) : !sessions.length ? (
              <TableMessage cols={COLS}>No sessions yet. Add the first one so students can see when to join.</TableMessage>
            ) : groups.map((g) => (
              <tbody key={g.key}>
                <tr className="border-b border-border-subtle bg-surface-subtle">
                  <th colSpan={COLS} scope="rowgroup" className="px-4 py-2 text-xs font-medium text-ink-secondary">
                    {g.title} <span className="font-normal text-ink-tertiary">· {range.format(g.range[0])} – {range.format(g.range[1])}</span>
                  </th>
                </tr>
                {g.sessions.map((s) => (
                  <SessionRow key={s.id} s={s} host={s.host_user_id ? hosts.get(s.host_user_id) ?? null : null}
                    busy={setStatus.isPending && setStatus.variables?.id === s.id}
                    actions={{ onEdit: setEditing, onAttendance: setAttendance, onStatus: changeStatus, onDelete: setDeleting }} />
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </section>

      {editing && (
        <ScheduleModal cohortId={cohortId} schedule={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refreshSchedules(qc, cohortId); toast.success('Session saved') }} />
      )}

      <Sheet open={!!attendance} onOpenChange={(o) => !o && setAttendance(null)}>
        <SheetContent label="Attendance" className="max-w-[560px]">
          <SheetHeader>
            <p className="font-display text-lg font-semibold text-ink">Attendance</p>
            <p className="text-[13px] text-ink-secondary">{attendance?.title}{attendance && ` · ${sessionWhen(attendance).join(', ')}`}</p>
          </SheetHeader>
          <SheetBody>
            {attendance && (
              <AttendanceSection scheduleId={attendance.id}
                scheduleBounds={attendance.start_datetime && attendance.end_datetime ? { start: attendance.start_datetime, end: attendance.end_datetime } : undefined} />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>

      <ConfirmDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this session?"
        description={<>“{deleting?.title}” will be removed from the schedule for everyone in this cohort. This can’t be undone.</>}
        confirmLabel="Delete session" busy={del.isPending} onConfirm={confirmDelete} />
    </div>
  )
}
