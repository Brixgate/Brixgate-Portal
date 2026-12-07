'use client'

import { StatusBadge } from '@/components/shared/StatusBadge'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { sessionStatus, sessionTypeLabel, type CohortSchedule } from '@/lib/admin/cohort-schedule'
import { Icons } from '@/lib/icons'

const TZ = 'Africa/Lagos'
const day = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })

/** "Mon 2 Nov" and "7:00 PM – 9:00 PM WAT". */
export function sessionWhen(s: CohortSchedule): [string, string] {
  if (!s.start_datetime) return ['No date', '']
  const start = new Date(s.start_datetime)
  const end = s.end_datetime ? new Date(s.end_datetime) : null
  return [day.format(start).replace(',', ''), `${time.format(start)}${end ? ` – ${time.format(end)}` : ''} WAT`]
}

export interface SessionActions {
  onEdit: (s: CohortSchedule) => void
  onAttendance: (s: CohortSchedule) => void
  onStatus: (s: CohortSchedule, status: string) => void
  onDelete: (s: CohortSchedule) => void
}

const STATUS_ACTIONS: [string, string][] = [
  ['LIVE', 'Mark as live'], ['COMPLETED', 'Mark as completed'], ['SCHEDULED', 'Mark as scheduled'], ['CANCELLED', 'Cancel session'],
]

export function SessionRow({ s, host, busy, actions }: { s: CohortSchedule; host: string | null; busy: boolean; actions: SessionActions }) {
  const [statusText, statusTone] = sessionStatus(s.status)
  const [d, t] = sessionWhen(s)
  const current = (s.status ?? 'SCHEDULED').toUpperCase()
  const link = s.recording_url || s.meeting_link
  return (
    <tr className="h-12 border-b border-border-subtle last:border-b-0 hover:bg-surface-subtle">
      <td className="px-4 py-2">
        <span className="block truncate font-medium text-ink">{s.title || 'Untitled session'}</span>
        <span className="block text-xs text-ink-tertiary">
          {sessionTypeLabel(s.session_type)}
          {s.visibility_status?.toUpperCase() === 'HIDDEN' && ' · Hidden from students'}
        </span>
      </td>
      <td className="px-4 py-2 whitespace-nowrap">
        <span className="block text-ink">{d}</span>
        <span className="block text-xs text-ink-tertiary tabular-nums">{t}</span>
      </td>
      <td className="px-4 py-2 text-ink-secondary">{host ?? '—'}</td>
      <td className="px-4 py-2"><StatusBadge tone={statusTone}>{statusText}</StatusBadge></td>
      <td className="px-4 py-2">
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-ink-secondary hover:text-ink hover:underline">
            {s.recording_url ? <Icons.recording size={16} aria-hidden /> : <Icons.link size={16} aria-hidden />}
            {s.recording_url ? 'Recording' : 'Meeting link'}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : <span className="text-ink-tertiary">—</span>}
      </td>
      <td className="px-2 py-2 text-right">
        <DropdownMenu>
          <DropdownMenuTrigger aria-label={`Actions for ${s.title || 'session'}`} disabled={busy}
            className="grid size-8 place-items-center rounded-md text-ink-tertiary hover:bg-sunken hover:text-ink disabled:opacity-50">
            <Icons.more size={18} aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => actions.onEdit(s)}>Edit session</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onAttendance(s)}><Icons.enrolments aria-hidden />Attendance</DropdownMenuItem>
            <DropdownMenuSeparator />
            {STATUS_ACTIONS.filter(([v]) => v !== current).map(([v, label]) => (
              <DropdownMenuItem key={v} onSelect={() => actions.onStatus(s, v)}>{label}</DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={() => actions.onDelete(s)}><Icons.delete aria-hidden />Delete session</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  )
}
