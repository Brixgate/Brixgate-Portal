'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect } from 'react'
import { Loading01Icon, AlertCircleIcon, VideoReplayIcon, PencilEdit01Icon, Cancel01Icon, Add01Icon, Delete01Icon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'


// ── Tab: Schedule ─────────────────────────────────────────────────────────────
export interface CohortSchedule {
  id: number
  title: string
  session_type?: string
  start_datetime?: string
  end_datetime?: string
  timezone?: string
  meeting_link?: string
  meeting_provider?: string
  host_user_id?: number
  visibility_status?: string
  status?: string
  recording_url?: string
  recording_status?: string
  attendance_enabled?: boolean
  description?: string
}

export const SESSION_TYPES  = ['LIVE_CLASS', 'WORKSHOP', 'LECTURE', 'Q_AND_A', 'OFFICE_HOURS']
export const SCHED_STATUSES = ['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']
export const VISIBILITY     = ['PUBLISHED', 'HIDDEN']

export function schedStatusStyle(s: string) {
  switch (s?.toUpperCase()) {
    case 'SCHEDULED': return 'bg-[#eff6ff] text-[#1d4ed8]'
    case 'LIVE':      return 'bg-status-success-bg text-[#15803d]'
    case 'COMPLETED': return 'bg-[#f3f4f6] text-[#4b5563]'
    case 'CANCELLED': return 'bg-[#fef2f2] text-[#b91c1c]'
    default:          return 'bg-[#f3f4f6] text-[#4b5563]'
  }
}

export function formatScheduleDateTime(iso?: string, tz?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: tz === 'WAT' || tz === 'Africa/Lagos' ? 'Africa/Lagos' : 'UTC',
    }) + (tz ? ` (${tz})` : ' UTC')
  } catch { return iso }
}

export interface CohortModule { id: number; title?: string; program_module_id?: number }
export interface CohortLesson { id: number; title?: string; order_index?: number }

// WAT = UTC+1. Convert a UTC ISO string to "YYYY-MM-DDTHH:mm" in WAT for datetime-local inputs.
export function utcToWatInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

// Treat a datetime-local string ("YYYY-MM-DDTHH:mm") as WAT, convert to UTC ISO for the API.
export function watInputToUtcISO(local: string): string {
  return new Date(new Date(local + ':00.000Z').getTime() - 60 * 60 * 1000).toISOString()
}

export function ScheduleModal({ cohortId, schedule, onClose, onSaved }: {
  cohortId: string
  schedule: CohortSchedule | null
  onClose: () => void
  onSaved: () => void
}) {
  const [title,       setTitle]       = useState(schedule?.title ?? '')
  const [desc,        setDesc]        = useState(schedule?.description ?? '')
  const [sessType,    setSessType]    = useState(schedule?.session_type ?? 'LIVE_CLASS')
  const [startDt,     setStartDt]     = useState(schedule?.start_datetime ? utcToWatInput(schedule.start_datetime) : '')
  const [endDt,       setEndDt]       = useState(schedule?.end_datetime   ? utcToWatInput(schedule.end_datetime)   : '')
  const [endDtTouched, setEndDtTouched] = useState(!!(schedule?.end_datetime))
  const [timezone,    setTimezone]    = useState(schedule?.timezone ?? 'WAT')
  const [meetLink,    setMeetLink]    = useState(schedule?.meeting_link ?? '')
  const [meetProv,    setMeetProv]    = useState(schedule?.meeting_provider ?? '')
  const [visibility,  setVisibility]  = useState(schedule?.visibility_status ?? 'PUBLISHED')
  const [status,      setStatus]      = useState(schedule?.status ?? 'SCHEDULED')
  const [attendance,  setAttendance]  = useState(schedule?.attendance_enabled ?? false)

  // Module → Lesson selector (optional)
  const [modules,       setModules]       = useState<CohortModule[]>([])
  const [selectedMod,   setSelectedMod]   = useState<number | ''>('')
  const [lessons,       setLessons]       = useState<CohortLesson[]>([])
  const [selectedLesson,setSelectedLesson] = useState<number | ''>('')
  const [loadingMods,   setLoadingMods]   = useState(false)
  const [loadingLessons,setLoadingLessons] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error,  setError]  = useState('')

  // Fetch modules on mount
  useEffect(() => {
    setLoadingMods(true)
    apiClient.get(`/cohorts/${cohortId}/modules`)
      .then(res => {
        const raw = unwrap<{ modules?: CohortModule[] } | CohortModule[]>(res.data)
        const list = Array.isArray(raw) ? raw : (raw as Record<string, unknown>)?.modules as CohortModule[] ?? []
        setModules(list)
      })
      .catch(() => {})
      .finally(() => setLoadingMods(false))
  }, [cohortId])

  // Fetch lessons when a module is selected
  useEffect(() => {
    if (!selectedMod) { setLessons([]); setSelectedLesson(''); return }
    setLoadingLessons(true); setSelectedLesson('')
    apiClient.get(`/cohorts/${cohortId}/program-modules/${selectedMod}/lessons`)
      .then(res => {
        const raw = unwrap<{ lessons?: CohortLesson[] } | CohortLesson[]>(res.data)
        const list = Array.isArray(raw) ? raw : (raw as Record<string, unknown>)?.lessons as CohortLesson[] ?? []
        setLessons(list)
      })
      .catch(() => setLessons([]))
      .finally(() => setLoadingLessons(false))
  }, [selectedMod, cohortId])

  // Auto-set end time to 1 hour after start when start changes and end hasn't been manually set
  function handleStartChange(val: string) {
    setStartDt(val)
    if (!endDtTouched && val) {
      const d = new Date(val)
      d.setHours(d.getHours() + 1)
      const pad = (n: number) => String(n).padStart(2, '0')
      const auto = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
      setEndDt(auto)
    }
  }

  async function save() {
    if (!title.trim())   { setError('Title is required.'); return }
    if (!startDt)        { setError('Start date/time is required.'); return }
    if (!endDt)          { setError('End date/time is required.'); return }
    if (new Date(startDt) >= new Date(endDt)) {
      setError('End time must be after start time. Sessions must have a duration of at least 1 minute.')
      return
    }
    setSaving(true); setError('')
    // datetime-local values are sliced UTC ISO strings from the API (no tz suffix).
    // Appending 'Z' sends them back as UTC directly, avoiding browser-local-time conversion.
    const payload: Record<string, unknown> = {
      title:              title.trim(),
      description:        desc.trim() || undefined,
      session_type:       sessType,
      start_datetime:     startDt ? watInputToUtcISO(startDt) : undefined,
      end_datetime:       endDt   ? watInputToUtcISO(endDt)   : undefined,
      timezone,
      meeting_link:       meetLink.trim() || undefined,
      meeting_provider:   meetProv.trim() || undefined,
      visibility_status:  visibility,
      status,
      attendance_enabled: attendance,
    }
    try {
      let scheduleId: number
      if (schedule) {
        await apiClient.patch(`/admin/cohort-schedules/${schedule.id}`, payload)
        scheduleId = schedule.id
      } else {
        const res = await apiClient.post(`/admin/cohorts/${cohortId}/schedules`, payload)
        const created = unwrap<Record<string, unknown>>(res.data)
        scheduleId = (created?.id as number)
          ?? (created?.schedule as { id?: number })?.id
          ?? 0
      }
      // Attach lesson if selected (optional)
      if (selectedLesson && scheduleId) {
        await apiClient.post(`/admin/cohort-schedules/${scheduleId}/lessons`, {
          cohort_lesson_id: selectedLesson,
        }).catch(() => {/* lesson attachment is best-effort */})
      }
      onSaved()

      // Fire SCHEDULE notifications to all cohort members (best-effort, non-blocking)
      if (!schedule) {
        apiClient.get(`/admin/cohorts/${cohortId}/members?size=200`)
          .then(res => {
            const raw = unwrap<Record<string, unknown>>(res.data)
            const members: { userId?: number; user_id?: number; id?: number }[] =
              Array.isArray(raw) ? raw
              : Array.isArray(raw?.members) ? raw.members as []
              : Array.isArray(raw?.data)    ? raw.data as []
              : []
            members.forEach(m => {
              const uid = m.userId ?? m.user_id ?? m.id
              if (!uid) return
              apiClient.post('/admin/notifications', {
                user_id:        uid,
                title:          `New Session: ${title.trim()}`,
                message:        `A new session has been scheduled. Check your calendar for details.`,
                type:           'SCHEDULE',
                reference_type: 'COHORT_SCHEDULE',
                reference_id:   scheduleId,
              }).catch(() => {})
            })
          })
          .catch(() => {})
      }
    } catch (e) { setError(getApiError(e)) } finally { setSaving(false) }
  }

  const fieldClass = 'w-full h-9 px-3 border border-border-def rounded-6 text-[13px] font-body focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white'
  const labelClass = 'text-[11px] font-semibold text-[#374151] font-display block mb-1'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-lg w-full max-w-[560px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-text-pri font-display">{schedule ? 'Edit Session' : 'New Session'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {/* Title */}
          <div>
            <label className={labelClass}>Session title <span className="text-[#d51520]">*</span></label>
            <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Introduction to Prompt Engineering"
              className={fieldClass} />
          </div>

          {/* Type + Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Session type</label>
              <select value={sessType} onChange={e => setSessType(e.target.value)} className={fieldClass}>
                {SESSION_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select value={status} onChange={e => setStatus(e.target.value)} className={fieldClass}>
                {SCHED_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Start + End datetime */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Start date & time <span className="text-[#d51520]">*</span></label>
              <input type="datetime-local" value={startDt} onChange={e => handleStartChange(e.target.value)} className={fieldClass} />
            </div>
            <div>
              <label className={labelClass}>End date & time <span className="text-[#d51520]">*</span></label>
              <input type="datetime-local" value={endDt}
                onChange={e => { setEndDt(e.target.value); setEndDtTouched(true) }}
                className={fieldClass} />
              {!endDtTouched && startDt && (
                <p className="text-[11px] text-text-mute font-body mt-0.5">Auto-set to 1 hr after start</p>
              )}
            </div>
          </div>

          {/* Timezone + Visibility */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Timezone</label>
              <input value={timezone} onChange={e => setTimezone(e.target.value)} placeholder="WAT" className={fieldClass} />
            </div>
            <div>
              <label className={labelClass}>Visibility</label>
              <select value={visibility} onChange={e => setVisibility(e.target.value)} className={fieldClass}>
                {VISIBILITY.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          </div>

          {/* Meeting link + provider */}
          <div>
            <label className={labelClass}>Meeting link</label>
            <input value={meetLink} onChange={e => setMeetLink(e.target.value)} placeholder="https://zoom.us/j/..."
              className={fieldClass} />
          </div>
          <div>
            <label className={labelClass}>Meeting provider</label>
            <input value={meetProv} onChange={e => setMeetProv(e.target.value)} placeholder="Zoom / Google Meet / Teams"
              className={fieldClass} />
          </div>

          {/* Module → Lesson (optional) */}
          <div className="border border-[#f3f4f6] rounded-8 p-3 bg-[#fafafa] flex flex-col gap-3">
            <p className="text-[11px] font-semibold text-text-sec font-display uppercase tracking-wide">
              Attach lesson (optional)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Module</label>
                <select
                  value={selectedMod}
                  onChange={e => setSelectedMod(e.target.value ? Number(e.target.value) : '')}
                  className={fieldClass}
                  disabled={loadingMods}
                >
                  <option value="">{loadingMods ? 'Loading…' : '— Select module —'}</option>
                  {modules.map(m => (
                    <option key={m.id} value={m.id}>{m.title ?? `Module ${m.id}`}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Lesson</label>
                <select
                  value={selectedLesson}
                  onChange={e => setSelectedLesson(e.target.value ? Number(e.target.value) : '')}
                  className={fieldClass}
                  disabled={!selectedMod || loadingLessons}
                >
                  <option value="">
                    {!selectedMod ? '— Pick a module first —' : loadingLessons ? 'Loading…' : '— Select lesson —'}
                  </option>
                  {lessons.map(l => (
                    <option key={l.id} value={l.id}>{l.title ?? `Lesson ${l.id}`}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className={labelClass}>Description (optional)</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} placeholder="What will be covered in this session?"
              className="w-full border border-border-def rounded-6 px-3 py-2 text-[13px] font-body resize-none focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>

          {/* Attendance toggle */}
          <label className="flex items-center gap-2.5 cursor-pointer">
            <div onClick={() => setAttendance(v => !v)}
              className={`w-9 h-5 rounded-full transition-colors shrink-0 ${attendance ? 'bg-[#d51520]' : 'bg-border-def'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${attendance ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[13px] text-[#374151] font-body">Enable attendance tracking</span>
          </label>

          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>

        <div className="px-6 py-4 border-t border-[#f3f4f6] flex justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {schedule ? 'Save changes' : 'Create session'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Attendance types ──────────────────────────────────────────────────────────
export interface AttendanceEvent {
  id: number
  status: 'OPEN' | 'CLOSED' | 'CANCELLED'
  check_in_code?: string; checkInCode?: string
  closes_at?: string; closesAt?: string
  late_after_minutes?: number; lateAfterMinutes?: number
  counts_toward_score?: boolean; countsTowardScore?: boolean
}

export interface AttendanceEntry {
  id: number
  user_id?: number; userId?: number
  name?: string; email?: string
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | 'NOT_MARKED'
  source?: string
  checked_in_at?: string; checkedInAt?: string
}

// ── Open attendance config modal ──────────────────────────────────────────────
export function OpenAttendanceModal({
  onClose, onSubmit, loading, error, scheduleBounds,
}: {
  onClose: () => void
  onSubmit: (body: Record<string, unknown>) => Promise<void>
  loading: boolean
  error: string | null
  scheduleBounds?: { start: string; end: string }
}) {
  const minClose = scheduleBounds?.start ? utcToWatInput(scheduleBounds.start) : undefined
  const maxClose = scheduleBounds?.end   ? utcToWatInput(scheduleBounds.end)   : undefined
  // Default to session start + 15 min (or now + 15 min if no bounds)
  const defaultClose = minClose
    ? utcToWatInput(new Date(new Date(scheduleBounds!.start).getTime() + 15 * 60 * 1000).toISOString())
    : utcToWatInput(new Date(Date.now() + 15 * 60 * 1000).toISOString())
  const [closesAt,   setClosesAt]   = useState(defaultClose)
  const [lateAfter,  setLateAfter]  = useState('5')
  const [countScore, setCountScore] = useState(true)

  function submit() {
    onSubmit({
      closes_at: watInputToUtcISO(closesAt),
      late_after_minutes: parseInt(lateAfter) || 5,
      counts_toward_score: countScore,
    })
  }

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-12 shadow-lg w-full max-w-[380px] p-6">
        <h4 className="text-[15px] font-bold text-text-pri font-display mb-1">Open Attendance</h4>
        <p className="text-[12px] text-text-sec font-body mb-5">A unique check-in code will be generated for students to enter.</p>
        {error && (
          <div className="mb-4 px-3 py-2 bg-[#fef2f2] border border-brix-red-border rounded-6 text-[12px] text-[#b91c1c] font-body">{error}</div>
        )}
        <div className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#374151] font-body mb-1">
              Auto-close at (WAT){minClose && maxClose && <span className="text-text-mute ml-1">· within session window</span>}
            </label>
            <input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)}
              min={minClose} max={maxClose}
              className="w-full h-9 px-3 text-[13px] font-body border border-border-def rounded-6 focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#374151] font-body mb-1">Mark late after (minutes)</label>
            <input type="number" min="1" value={lateAfter} onChange={e => setLateAfter(e.target.value)}
              className="w-full h-9 px-3 text-[13px] font-body border border-border-def rounded-6 focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white" />
          </div>
          <button onClick={() => setCountScore(v => !v)}
            className="flex items-center gap-3 w-full text-left">
            <div className={`w-9 h-5 rounded-full transition-colors shrink-0 ${countScore ? 'bg-[#d51520]' : 'bg-border-def'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${countScore ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[12px] text-[#374151] font-body">Count toward graduation score</span>
          </button>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} disabled={loading}
            className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover disabled:opacity-50">
            Cancel
          </button>
          <button onClick={submit} disabled={loading}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50 transition-colors">
            {loading && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Open Attendance
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Attendance section (inside schedule detail panel) ─────────────────────────
export function AttendanceSection({ scheduleId, scheduleBounds }: { scheduleId: number; scheduleBounds?: { start: string; end: string } }) {
  const [event,        setEvent]        = useState<AttendanceEvent | null>(null)
  const [entries,      setEntries]      = useState<AttendanceEntry[]>([])
  const [loading,      setLoading]      = useState(true)
  const [showModal,    setShowModal]    = useState(false)
  const [codeCopied,   setCodeCopied]   = useState(false)
  const [actionError,  setActionError]  = useState<string | null>(null)
  const [acting,       setActing]       = useState(false)
  const [overriding,   setOverriding]   = useState<number | null>(null)

  function load() {
    setLoading(true)
    apiClient.get(`/cohort-schedules/${scheduleId}/attendance`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const ev: AttendanceEvent | null =
          raw?.attendance_event ?? raw?.attendanceEvent ?? raw?.event ??
          (raw?.status && typeof raw.status === 'string' ? raw : null)
        setEvent(ev ?? null)
        const ents: AttendanceEntry[] = Array.isArray(raw?.entries) ? raw.entries
          : Array.isArray(raw?.attendance_entries) ? raw.attendance_entries : []
        setEntries(ents)
      })
      .catch(() => { setEvent(null); setEntries([]) })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [scheduleId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function openAttendance(body: Record<string, unknown>) {
    setActing(true); setActionError(null)
    try {
      const res = await apiClient.post(`/cohort-schedules/${scheduleId}/attendance/open`, body)
      const raw = res.data?.data ?? res.data
      const ev: AttendanceEvent = raw?.attendance_event ?? raw?.attendanceEvent ?? raw?.event ?? raw
      setEvent(ev)
      setEntries([])
    } catch (e) {
      setActionError(getApiError(e))
    } finally { setActing(false); setShowModal(false) }
  }

  async function changeStatus(newStatus: 'CLOSED' | 'CANCELLED') {
    if (!event) return
    setActing(true); setActionError(null)
    try {
      // MD specifies separate POST endpoints for close and cancel
      const action = newStatus === 'CLOSED' ? 'close' : 'cancel'
      await apiClient.post(`/cohort-schedules/${scheduleId}/attendance/${action}`)
      setEvent(prev => prev ? { ...prev, status: newStatus } : prev)
      if (newStatus === 'CLOSED') load()
    } catch (e) { setActionError(getApiError(e)) }
    finally { setActing(false) }
  }

  async function overrideEntry(entry: AttendanceEntry, newStatus: string) {
    const uid = entry.user_id ?? entry.userId
    if (!uid) return
    setOverriding(uid)
    try {
      await apiClient.put(
        `/cohort-schedules/${scheduleId}/attendance/${uid}`,
        { status: newStatus }
      )
      setEntries(prev => prev.map(e =>
        (e.user_id ?? e.userId) === uid ? { ...e, status: newStatus as AttendanceEntry['status'] } : e
      ))
    } catch { /* silent */ } finally { setOverriding(null) }
  }

  function copyCode() {
    const code = event?.check_in_code ?? event?.checkInCode
    if (!code) return
    navigator.clipboard.writeText(code).then(() => {
      setCodeCopied(true); setTimeout(() => setCodeCopied(false), 2000)
    })
  }

  const entryStyle = (s: string) => {
    switch (s) {
      case 'PRESENT':    return 'bg-status-success-bg text-[#15803d]'
      case 'LATE':       return 'bg-status-warning-bg text-icon-gold'
      case 'ABSENT':     return 'bg-[#fef2f2] text-[#b91c1c]'
      case 'EXCUSED':    return 'bg-[#eff6ff] text-[#1d4ed8]'
      default:           return 'bg-[#f3f4f6] text-text-sec'
    }
  }

  if (loading) return (
    <div className="flex items-center gap-2 py-1 text-text-mute">
      <Loading01Icon size={13} className="animate-spin" strokeWidth={1.5} />
      <span className="text-[12px] font-body">Loading…</span>
    </div>
  )

  const code = event?.check_in_code ?? event?.checkInCode

  return (
    <div className="space-y-3">
      {actionError && (
        <div className="px-3 py-2 bg-[#fef2f2] border border-brix-red-border rounded-6 text-[12px] text-[#b91c1c] font-body">{actionError}</div>
      )}

      {!event && (
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 h-8 px-3 bg-[#d51520] hover:bg-brix-red-hover text-white text-[12px] font-semibold font-display rounded-6 transition-colors">
          Open Attendance
        </button>
      )}

      {event && (
        <>
          {/* Status + actions */}
          <div className="flex items-center justify-between">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-display ${
              event.status === 'OPEN' ? 'bg-status-success-bg text-[#15803d]' :
              event.status === 'CANCELLED' ? 'bg-[#fef2f2] text-[#b91c1c]' :
              'bg-[#f3f4f6] text-text-sec'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${event.status === 'OPEN' ? 'bg-[#15803d]' : event.status === 'CANCELLED' ? 'bg-[#b91c1c]' : 'bg-text-sec'}`} />
              {event.status}
            </span>
            {event.status === 'OPEN' && (
              <div className="flex gap-1.5">
                <button onClick={() => changeStatus('CLOSED')} disabled={acting}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-border-def text-[#374151] rounded-6 hover:bg-bg-hover disabled:opacity-50 transition-colors">
                  Close
                </button>
                <button onClick={() => changeStatus('CANCELLED')} disabled={acting}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-brix-red-border text-[#b91c1c] rounded-6 hover:bg-[#fef2f2] disabled:opacity-50 transition-colors">
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* One-time code */}
          {event.status === 'OPEN' && code && (
            <div className="bg-[#fef9f0] border border-[#fed7aa] rounded-8 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#9a3412] font-display mb-1.5">Check-in Code — show once only</p>
              <div className="flex items-center gap-2">
                <span className="text-[24px] font-bold text-[#1c1917] font-display tracking-[0.12em] flex-1">{code}</span>
                <button onClick={copyCode}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-[#fed7aa] text-[#9a3412] rounded-6 hover:bg-[#fed7aa]/30 transition-colors">
                  {codeCopied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              {(event.closes_at ?? event.closesAt) && (
                <p className="text-[11px] text-text-mute font-body mt-1.5">
                  Auto-closes: {formatScheduleDateTime(event.closes_at ?? event.closesAt)}
                </p>
              )}
            </div>
          )}

          {/* Roster */}
          {entries.length > 0 ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-text-sec font-display mb-2">
                Roster ({entries.length})
              </p>
              <div className="rounded-6 border border-[#f3f4f6] overflow-hidden max-h-[240px] overflow-y-auto">
                {entries.map((entry, i) => {
                  const uid = entry.user_id ?? entry.userId
                  return (
                    <div key={entry.id ?? i}
                      className={`flex items-center justify-between px-3 py-2 ${i < entries.length - 1 ? 'border-b border-bg-canvas' : ''} hover:bg-[#fafafa]`}>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-semibold text-text-pri font-display truncate">{entry.name ?? `User #${uid}`}</p>
                        {entry.email && <p className="text-[10px] text-text-mute font-body truncate">{entry.email}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {overriding === uid ? (
                          <Loading01Icon size={12} className="animate-spin text-text-mute" strokeWidth={1.5} />
                        ) : (
                          <div className="relative">
                            <select value={entry.status}
                              onChange={e => overrideEntry(entry, e.target.value)}
                              className={`text-[10px] font-semibold font-display py-0.5 pl-2 pr-6 rounded-full border-0 appearance-none cursor-pointer focus:outline-hidden focus:ring-1 focus:ring-[#d51520]/30 ${entryStyle(entry.status)}`}>
                              {['PRESENT', 'LATE', 'ABSENT', 'EXCUSED', 'NOT_MARKED'].map(st => (
                                <option key={st} value={st}>{st.replace('_', ' ')}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <p className="text-[12px] text-text-mute font-body">
              {event.status === 'OPEN' ? 'No students have checked in yet.' : 'No attendance records.'}
            </p>
          )}
        </>
      )}

      {showModal && (
        <OpenAttendanceModal
          onClose={() => setShowModal(false)}
          onSubmit={openAttendance}
          loading={acting}
          error={actionError}
          scheduleBounds={scheduleBounds}
        />
      )}
    </div>
  )
}

export function ScheduleTab({ cohortId }: { cohortId: string }) {
  const [schedules,       setSchedules]       = useState<CohortSchedule[]>([])
  const [loading,         setLoading]         = useState(true)
  const [showModal,       setShowModal]       = useState(false)
  const [editing,         setEditing]         = useState<CohortSchedule | null>(null)
  const [deleteId,        setDeleteId]        = useState<number | null>(null)
  const [deleting,        setDeleting]        = useState(false)
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null)
  const [statusError,     setStatusError]     = useState<string | null>(null)
  const [viewingSchedule, setViewingSchedule] = useState<CohortSchedule | null>(null)

  function load() {
    setLoading(true)
    apiClient.get(`/admin/cohort-schedules?cohortId=${cohortId}&size=100`)
      .then(res => {
        const raw = unwrap<{ schedules?: CohortSchedule[] }>(res.data)
        const list = Array.isArray(raw?.schedules) ? raw.schedules
          : Array.isArray(raw) ? raw as unknown as CohortSchedule[]
          : []
        setSchedules([...list].sort((a, b) =>
          new Date(a.start_datetime ?? 0).getTime() - new Date(b.start_datetime ?? 0).getTime()
        ))
      })
      .catch(() => setSchedules([]))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [cohortId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function doDelete() {
    if (!deleteId) return
    setDeleting(true)
    try {
      await apiClient.delete(`/admin/cohort-schedules/${deleteId}`)
      setDeleteId(null)
      load()
    } catch { /* ignore */ } finally { setDeleting(false) }
  }

  async function updateStatus(id: number, newStatus: string) {
    setUpdatingStatusId(id); setStatusError(null)
    try {
      await apiClient.patch(`/admin/cohort-schedules/${id}`, { status: newStatus })
      setSchedules(prev => prev.map(s => s.id === id ? { ...s, status: newStatus } : s))
    } catch (e) {
      setStatusError(getApiError(e))
      setTimeout(() => setStatusError(null), 6000)
    } finally { setUpdatingStatusId(null) }
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-[16px] font-bold text-text-pri font-display">Schedule</h3>
          <p className="text-[12px] text-[#4b5563] font-body mt-0.5">All sessions for this cohort — past and upcoming.</p>
        </div>
        <button onClick={() => { setEditing(null); setShowModal(true) }}
          className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 transition-colors">
          <Add01Icon size={14} strokeWidth={2} color="white" />
          Add session
        </button>
      </div>

      {/* Status-change error banner */}
      {statusError && (
        <div className="mb-4 flex items-start gap-2.5 px-4 py-3 bg-[#fef2f2] border border-brix-red-border rounded-8">
          <AlertCircleIcon size={15} color="#d51520" strokeWidth={1.5} className="shrink-0 mt-0.5" />
          <p className="text-[13px] text-[#b91c1c] font-body leading-snug">{statusError}</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-16 gap-2 text-[#4b5563]">
          <Loading01Icon size={16} className="animate-spin" strokeWidth={1.5} />
          <span className="text-[13px] font-body">Loading schedule…</span>
        </div>
      )}

      {/* Empty */}
      {!loading && schedules.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-12 h-12 rounded-12 bg-[#f3f4f6] flex items-center justify-center mb-3">
            <VideoReplayIcon size={22} color="#9ca3af" strokeWidth={1.5} />
          </div>
          <p className="text-[14px] font-bold text-[#374151] font-display">No sessions yet</p>
          <p className="text-[13px] text-[#4b5563] font-body mt-1 max-w-[280px]">Add your first session to give students a schedule.</p>
          <button onClick={() => { setEditing(null); setShowModal(true) }}
            className="mt-4 flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8">
            <Add01Icon size={14} strokeWidth={2} color="white" />
            Add session
          </button>
        </div>
      )}

      {/* Schedule table */}
      {!loading && schedules.length > 0 && (
        <div className="overflow-x-auto rounded-10 border border-[#f3f4f6]">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-bg-hover border-b border-[#f3f4f6]">
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">#</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Session</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Type</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Start</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">End</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Status</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Meeting link</th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display">Attendance</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {schedules.map((s, i) => (
                <tr key={s.id}
                  className="border-b border-bg-canvas last:border-0 hover:bg-[#fafafa] cursor-pointer"
                  onClick={() => setViewingSchedule(s)}
                >
                  <td className="px-4 py-3.5 text-[12px] text-text-mute font-body">{i + 1}</td>
                  <td className="px-4 py-3.5 max-w-[220px]">
                    <p className="text-[13px] font-semibold text-text-pri font-display truncate">{s.title}</p>
                    {s.description && <p className="text-[11px] text-[#4b5563] font-body truncate mt-0.5">{s.description}</p>}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="text-[11px] font-medium text-[#4b5563] font-body bg-[#f3f4f6] px-2 py-0.5 rounded-full">
                      {(s.session_type ?? '').replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-[12px] text-[#374151] font-body whitespace-nowrap">{formatScheduleDateTime(s.start_datetime, s.timezone)}</td>
                  <td className="px-4 py-3.5 text-[12px] text-[#374151] font-body whitespace-nowrap">{formatScheduleDateTime(s.end_datetime, s.timezone)}</td>
                  <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                    <div className="relative inline-flex items-center">
                      <select
                        value={s.status ?? 'SCHEDULED'}
                        onChange={e => updateStatus(s.id, e.target.value)}
                        disabled={updatingStatusId === s.id}
                        className={`appearance-none text-[11px] font-semibold font-display pl-2.5 py-0.5 pr-7 rounded-full border-0 cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#d51520]/30 disabled:opacity-60 ${schedStatusStyle(s.status ?? '')}`}
                      >
                        {SCHED_STATUSES.map(st => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      {updatingStatusId === s.id
                        ? <Loading01Icon size={10} className="animate-spin absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        : <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[8px] pointer-events-none opacity-60">▾</span>
                      }
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    {s.meeting_link
                      ? <a href={s.meeting_link} target="_blank" rel="noopener noreferrer"
                          className="text-[12px] text-[#d51520] font-body hover:underline truncate block max-w-[160px]">
                          {s.meeting_provider || 'Join link'}
                        </a>
                      : <span className="text-[12px] text-text-mute font-body">—</span>
                    }
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`text-[11px] font-semibold font-display px-2 py-0.5 rounded-full ${s.attendance_enabled ? 'bg-status-success-bg text-[#15803d]' : 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                      {s.attendance_enabled ? 'On' : 'Off'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5 justify-end">
                      <button onClick={() => { setEditing(s); setShowModal(true) }}
                        className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6]">
                        <PencilEdit01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                      </button>
                      <button onClick={() => setDeleteId(s.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#fef2f2]">
                        <Delete01Icon size={13} color="#d51520" strokeWidth={1.5} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail panel */}
      {viewingSchedule && !showModal && (
        <>
          <div className="fixed inset-0 z-40 bg-black/20" onClick={() => setViewingSchedule(null)} />
          <div className="fixed right-0 top-0 h-screen w-[400px] z-50 bg-white shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#f3f4f6] shrink-0">
              <div>
                <h2 className="text-[16px] font-bold text-text-pri font-display">Session Details</h2>
                <p className="text-[12px] text-[#4b5563] font-body mt-0.5">#{viewingSchedule.id}</p>
              </div>
              <button onClick={() => setViewingSchedule(null)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#f3f4f6] transition-colors">
                <Cancel01Icon size={16} color="#4b5563" strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Status */}
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-[#4b5563] font-body">Status</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-display ${schedStatusStyle(viewingSchedule.status ?? '')}`}>
                  {viewingSchedule.status ?? '—'}
                </span>
              </div>
              <div className="h-px bg-[#f3f4f6]" />
              {/* Title & description */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4b5563] font-display mb-2">Session</p>
                <p className="text-[15px] font-bold text-text-pri font-display">{viewingSchedule.title}</p>
                {viewingSchedule.description && (
                  <p className="text-[13px] text-[#4b5563] font-body mt-1 leading-relaxed">{viewingSchedule.description}</p>
                )}
              </div>
              <div className="h-px bg-[#f3f4f6]" />
              {/* Time */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4b5563] font-display mb-2">Time</p>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Start</span>
                    <span className="text-[12px] font-medium text-text-pri font-body text-right">{formatScheduleDateTime(viewingSchedule.start_datetime, viewingSchedule.timezone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">End</span>
                    <span className="text-[12px] font-medium text-text-pri font-body text-right">{formatScheduleDateTime(viewingSchedule.end_datetime, viewingSchedule.timezone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Timezone</span>
                    <span className="text-[12px] font-medium text-text-pri font-body">{viewingSchedule.timezone ?? '—'}</span>
                  </div>
                </div>
              </div>
              <div className="h-px bg-[#f3f4f6]" />
              {/* Details */}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4b5563] font-display mb-2">Details</p>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Type</span>
                    <span className="text-[12px] font-medium text-text-pri font-body">{(viewingSchedule.session_type ?? '—').replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Visibility</span>
                    <span className="text-[12px] font-medium text-text-pri font-body">{viewingSchedule.visibility_status ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Attendance</span>
                    <span className={`text-[11px] font-semibold font-display px-2 py-0.5 rounded-full ${viewingSchedule.attendance_enabled ? 'bg-status-success-bg text-[#15803d]' : 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                      {viewingSchedule.attendance_enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  {viewingSchedule.meeting_link && (
                    <div className="flex justify-between items-center">
                      <span className="text-[12px] text-[#4b5563] font-body">Meeting link</span>
                      <a href={viewingSchedule.meeting_link} target="_blank" rel="noopener noreferrer"
                        className="text-[12px] text-[#d51520] font-body hover:underline max-w-[200px] truncate">
                        {viewingSchedule.meeting_provider || 'Join'}
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Attendance management — only when attendance is enabled */}
              {viewingSchedule.attendance_enabled && (
                <>
                  <div className="h-px bg-[#f3f4f6]" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-[#4b5563] font-display mb-3">Attendance</p>
                    <AttendanceSection
                      scheduleId={viewingSchedule.id}
                      scheduleBounds={viewingSchedule.start_datetime && viewingSchedule.end_datetime ? {
                        start: viewingSchedule.start_datetime,
                        end:   viewingSchedule.end_datetime,
                      } : undefined}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="px-6 py-4 border-t border-[#f3f4f6] flex gap-2">
              <button
                onClick={() => { setEditing(viewingSchedule); setViewingSchedule(null); setShowModal(true) }}
                className="flex-1 flex items-center justify-center gap-2 h-9 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 transition-colors"
              >
                <PencilEdit01Icon size={13} strokeWidth={1.5} />
                Edit session
              </button>
              <button
                onClick={() => { setDeleteId(viewingSchedule.id); setViewingSchedule(null) }}
                className="h-9 w-9 flex items-center justify-center border border-brix-red-border rounded-8 hover:bg-[#fef2f2] transition-colors"
              >
                <Delete01Icon size={14} color="#d51520" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Create / edit modal */}
      {showModal && (
        <ScheduleModal
          cohortId={cohortId}
          schedule={editing}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); load() }}
        />
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-12 shadow-lg w-full max-w-[360px] p-6">
            <h4 className="text-[15px] font-bold text-text-pri font-display mb-2">Delete session?</h4>
            <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently remove the session from the schedule.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteId(null)} className="h-9 px-4 border border-border-def text-[#374151] text-[13px] font-semibold font-display rounded-8 hover:bg-bg-hover">Cancel</button>
              <button onClick={doDelete} disabled={deleting}
                className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-brix-red-hover text-white text-[13px] font-semibold font-display rounded-8 disabled:opacity-50">
                {deleting && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
