'use client'

import { useState, useEffect } from 'react'
import TopNav from '@/components/layout/TopNav'
import { getProgramImage } from '@/lib/program-images'
import Link from 'next/link'
import {
  BookOpen01Icon,
  UserGroupIcon,
  UserGroup02Icon,
  ArrowRight01Icon,
  Loading01Icon,
} from 'hugeicons-react'
import EmptyState from '@/components/shared/EmptyState'
import { apiClient, unwrap } from '@/lib/api-client'
import { stripHtml } from '@/lib/utils'
import TeamFeature from '@/components/teams/TeamFeature'
import axios from 'axios'
import { useAuth } from '@/lib/auth-context'
import { courseStatus } from '@/lib/course-status'
import { BRIXGATE_PROGRAMMES, BRIXGATE_WEBSITE, enrollUrl, type BrixgateProgramme } from '@/lib/registered-programmes'

// ── API shape (matches /users/me/programs Swagger spec) ──────────────────────
interface ApiCohortSummary {
  // camelCase (Swagger) — also read snake_case fallbacks at runtime
  cohortId?: number
  cohortTitle?: string
  role?: string
  membershipStatus?: string
}

interface ApiProgram {
  id: number
  title: string
  subtitle?: string
  description?: string
  slug?: string
  level?: string
  category?: string
  format?: string
  autoPercentCompletion?: number
  modulesCount?: number
  lessonsCount?: number
  enrolledStudentsCount?: number
  myCohorts?: ApiCohortSummary[]
}

// ── Defensive field readers (handles camelCase + snake_case from API) ─────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readCohortId(c: any): number   { return c?.cohortId   ?? c?.cohort_id   ?? 0  }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readCohortTitle(c: any): string { return c?.cohortTitle ?? c?.cohort_title ?? '' }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readMyCohorts(p: any): ApiCohortSummary[] { return p?.myCohorts ?? p?.my_cohorts ?? [] }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function readEnrollment(c: any) {
  const e = c?.cohortEnrollment ?? c?.cohort_enrollment ?? null
  if (!e) return null
  return {
    id:               e.id as number,
    enrollmentType:   (e.enrollmentType ?? e.enrollment_type ?? 'INDIVIDUAL') as string,
    completionStatus: (e.completionStatus ?? e.completion_status ?? 'NOT_STARTED') as string,
    seatsPurchased:   (e.seatsPurchased  ?? e.seats_purchased  ?? 1)  as number,
    seatsUsed:        (e.seatsUsed       ?? e.seats_used        ?? 1)  as number,
    buyerIsParticipant: (e.buyerIsParticipant ?? e.buyer_is_participant ?? true) as boolean,
  }
}

interface ApiProgramsResponse {
  programs: ApiProgram[]
  pagination?: {
    page: number
    size: number
    totalElements: number
    totalPages: number
  }
}

// ── Normalised row ────────────────────────────────────────────────────────────
interface ProgramRow {
  programId: number
  cohortId: number
  title: string
  subtitle: string
  level: string
  format: string
  progress: number
  cohortName: string
  cohortLabel: string
  enrolled: number
  completionStatus: string       // From cohort_enrollment: NOT_STARTED, IN_PROGRESS, COMPLETED
  membershipStatus: string      // Student's enrollment membership status
  role: string
  modulesCount: number
  lessonsCount: number
  // enrollment plan
  enrollmentId: number | null
  enrollmentType: string        // 'INDIVIDUAL' | 'TEAM'
  seatsPurchased: number
  seatsUsed: number
  isTeamLead: boolean           // has cohort_enrollment payload = is the buyer
  buyerIsParticipant: boolean
  startDate?: string
  isPastCohort: boolean         // an older cohort of a programme the student is also in again
}

// One card per cohort: a student who re-enrols in a programme has a cohort for
// each intake, and each card opens its own cohort's course and resources.
function normaliseAll(raw: ApiProgram): ProgramRow[] {
  const cohorts = readMyCohorts(raw)
  return cohorts.length ? cohorts.map(c => normalise(raw, c)) : [normalise(raw, null)]
}

function normalise(raw: ApiProgram, cohort: ApiCohortSummary | null): ProgramRow {
  const title      = raw.title ?? 'Untitled Programme'
  const cohortName = readCohortTitle(cohort)
  const cohortLabel = cohortName
    .replace(`${title} — `, '')
    .replace(`${title} - `, '')
    || cohortName
  const enrollment = readEnrollment(cohort)

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = cohort as any
  const completionStatus = enrollment?.completionStatus ?? 'NOT_STARTED'

  return {
    programId: raw.id,
    cohortId:  readCohortId(cohort),
    title,
    subtitle: raw.subtitle ?? raw.description ?? '',
    level:    raw.level ?? 'INTERMEDIATE',
    format:   raw.format ?? '',
    progress: raw.autoPercentCompletion ?? 0,
    cohortName,
    cohortLabel,
    enrolled:         raw.enrolledStudentsCount ?? 0,
    completionStatus,
    membershipStatus: c?.membershipStatus ?? c?.membership_status ?? '',
    role:             c?.role ?? '',
    modulesCount:     raw.modulesCount ?? 0,
    lessonsCount:     raw.lessonsCount ?? 0,
    enrollmentId:        enrollment?.id ?? null,
    enrollmentType:      enrollment?.enrollmentType ?? 'INDIVIDUAL',
    seatsPurchased:      enrollment?.seatsPurchased ?? 1,
    seatsUsed:           enrollment?.seatsUsed ?? 1,
    isTeamLead:          enrollment !== null && enrollment.enrollmentType === 'TEAM',
    buyerIsParticipant:  enrollment?.buyerIsParticipant ?? true,
    isPastCohort:        false,
  }
}

// Newest cohort first within each programme (by start date); older cohorts of the
// same programme are marked as past so the student opens the current one.
function orderCohorts(rows: ProgramRow[]): ProgramRow[] {
  const time = (r: ProgramRow) => (r.startDate ? new Date(r.startDate).getTime() : 0)
  const newest = new Map<number, number>()
  for (const r of rows) newest.set(r.programId, Math.max(newest.get(r.programId) ?? -1, time(r)))
  const counts = new Map<number, number>()
  for (const r of rows) counts.set(r.programId, (counts.get(r.programId) ?? 0) + 1)
  return rows
    .map(r => ({ ...r, isPastCohort: (counts.get(r.programId) ?? 0) > 1 && time(r) < (newest.get(r.programId) ?? 0) }))
    .sort((a, b) => Number(a.isPastCohort) - Number(b.isPastCohort) || time(b) - time(a))
}

// ── Status / role badge helpers ───────────────────────────────────────────────
function completionStatusStyle(status: string): string {
  switch (status.toUpperCase()) {
    case 'IN_PROGRESS': return 'bg-[#EFF8FF] text-[#175CD3] border border-[#B2DDFF]'
    case 'COMPLETED':   return 'bg-[#ECFDF3] text-[#027A48] border border-[#A6F4C5]'
    case 'NOT_STARTED': return 'bg-[#FFFAEB] text-[#B54708] border border-[#FEDF89]'
    case 'ENDED':       return 'bg-[#F2F4F7] text-[#344054] border border-[#EAECF0]'
    default:            return 'bg-[#F2F4F7] text-[#344054] border border-[#EAECF0]'
  }
}

function completionStatusLabel(status: string): string {
  const map: Record<string, string> = {
    NOT_STARTED: 'Not Started',
    IN_PROGRESS: 'In Progress',
    COMPLETED:   'Completed',
    ENDED:       'Ended',
  }
  return map[status.toUpperCase()] ?? status
}

function roleLabel(role: string): string | null {
  const map: Record<string, string> = {
    TEAM_LEAD: 'Team Lead', INSTRUCTOR: 'Instructor', ADMIN: 'Admin',
  }
  return map[role.toUpperCase()] ?? null
}

function levelLabel(level: string): string {
  const map: Record<string, string> = {
    BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced',
  }
  return map[level.toUpperCase()] ?? level
}

function formatDisplay(format: string): string {
  const map: Record<string, string> = {
    BOOTCAMP: 'Bootcamp', WORKSHOP: 'Workshop', COURSE: 'Course',
  }
  return map[format.toUpperCase()] ?? ''
}

// ── Browse view for registered (non-enrolled) users ───────────────────────────
function ProgrammeCard({ prog }: { prog: BrixgateProgramme }) {
  return (
    <div className="bg-white rounded-[10px] shadow-[0px_1px_3px_rgba(16,24,40,0.06)] overflow-hidden flex flex-col hover:shadow-[0px_4px_12px_rgba(16,24,40,0.10)] transition-shadow">
      <div
        className="h-[120px] bg-[#1a1d2e] bg-cover bg-center relative flex-shrink-0"
        style={{ backgroundImage: `url(${prog.image})` }}
      >
        <div className="absolute inset-0 bg-black/40" />
        <div className="absolute top-3 left-3">
          <span className="bg-[#d51520] text-white text-[9px] font-semibold px-2 py-0.5 rounded-full font-display uppercase tracking-wide">
            {prog.category === 'foundations' ? 'Foundations' : 'Professional'}
          </span>
        </div>
      </div>
      <div className="flex flex-col flex-1 p-4">
        <p className="text-[14px] font-semibold text-[#111827] font-display leading-snug mb-1">
          {prog.title}
        </p>
        <p className="text-[12px] text-[#4b5563] font-body leading-[1.5] line-clamp-2 mb-4 flex-1">
          {prog.subtitle}
        </p>
        <a
          href={enrollUrl(prog)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 bg-[#d51520] text-white text-[12px] font-medium font-display px-4 py-2 rounded-[8px] hover:bg-[#b81119] transition-colors"
        >
          Enrol Now
          <ArrowRight01Icon size={12} color="white" strokeWidth={2} />
        </a>
      </div>
    </div>
  )
}

function BrowseProgrammesView() {
  const professionals = BRIXGATE_PROGRAMMES.filter(p => p.category === 'professionals')
  const foundations   = BRIXGATE_PROGRAMMES.filter(p => p.category === 'foundations')

  return (
    <>
      {/* AI for Professionals */}
      <section className="mb-10">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[16px] font-semibold text-[#111827] font-display">AI for Professionals</h2>
          <a
            href={`${BRIXGATE_WEBSITE}/professionals`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13px] font-medium text-[#d51520] font-display hover:underline"
          >
            View on website
          </a>
        </div>
        <p className="text-[13px] text-[#4b5563] font-body mb-5">
          Industry-focused programmes for working professionals.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {professionals.map(p => <ProgrammeCard key={p.slug} prog={p} />)}
        </div>
      </section>

      {/* AI Foundations */}
      <section>
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-[16px] font-semibold text-[#111827] font-display">AI Foundations</h2>
          <a
            href={`${BRIXGATE_WEBSITE}/foundations`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[13px] font-medium text-[#d51520] font-display hover:underline"
          >
            View on website
          </a>
        </div>
        <p className="text-[13px] text-[#4b5563] font-body mb-5">
          Beginner-friendly tracks — no prior experience required.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {foundations.map(p => <ProgrammeCard key={p.slug} prog={p} />)}
        </div>
      </section>
    </>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function ProgramsPage() {
  const { user } = useAuth()
  const isRegistered = user?.role?.toUpperCase() === 'PROSPECT'

  const [programs, setPrograms]   = useState<ProgramRow[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [teamProgram, setTeamProgram] = useState<ProgramRow | null>(null)

  useEffect(() => {
    if (isRegistered) { setLoading(false); return }

    async function load() {
      try {
        const res = await apiClient.get('/users/me/programs')
        const data = unwrap<ApiProgramsResponse>(res.data)
        const list = Array.isArray(data?.programs) ? data.programs : []
        const rows = list.flatMap(normaliseAll)
        setPrograms(rows)

        // Work the status out from each cohort's dates (public GET /programs/{id}/cohorts),
        // so it moves to "In Progress" on the start date without waiting for the backend.
        const programIds = Array.from(new Set(rows.filter(r => r.cohortId).map(r => r.programId)))
        const results = await Promise.allSettled(
          programIds.map(id => apiClient.get(`/programs/${id}/cohorts`))
        )
        const dates = new Map<number, { start?: string; end?: string }>()
        results.forEach(r => {
          if (r.status !== 'fulfilled') return
          const d = unwrap<{ cohorts?: { id: number; start_date?: string; end_date?: string }[] }>(r.value.data)
          for (const c of d?.cohorts ?? []) dates.set(c.id, { start: c.start_date, end: c.end_date })
        })
        if (dates.size) {
          setPrograms(orderCohorts(rows.map(r => {
            const d = dates.get(r.cohortId)
            return d ? { ...r, startDate: d.start, completionStatus: courseStatus(r.completionStatus, d.start, d.end) } : r
          })))
        }
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          setPrograms([])
        } else {
          setError('Unable to load programmes. Please try again.')
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [isRegistered])

  if (isRegistered) {
    return (
      <>
        <TopNav title="Programmes" />
        <div className="px-4 md:px-8 pb-10">
          <div className="pt-7 pb-6">
            <h1 className="text-[24px] font-bold text-[#111827] font-display leading-tight">
              Programmes
            </h1>
            <p className="text-[14px] text-[#4b5563] font-body mt-1">
              Choose a programme and enrol to start your learning journey.
            </p>
          </div>
          <BrowseProgrammesView />
        </div>
      </>
    )
  }

  return (
    <>
      <TopNav title="My Programs" />

      <div className="px-4 md:px-8 pb-10">
        {/* Page header */}
        <div className="pt-7 pb-6">
          <h1 className="text-[24px] font-bold text-[#111827] font-display leading-tight">
            My Programs
          </h1>
          <p className="text-[14px] text-[#4b5563] font-body mt-1">
            Track your progress across all enrolled programmes.
          </p>
        </div>

        {/* Enrolled Programs */}
        <section>
          <p className="text-[13px] font-semibold text-[#374151] font-display uppercase tracking-widest mb-4">
            Enrolled ({loading ? '—' : programs.length})
          </p>

          {/* Loading */}
          {loading && (
            <div className="flex items-center justify-center py-16 gap-2 text-[#4b5563]">
              <Loading01Icon size={18} className="animate-spin" strokeWidth={1.5} />
              <span className="text-[13px] font-body">Loading your programmes…</span>
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div className="bg-white rounded-[10px] shadow-[0px_1px_3px_rgba(16,24,40,0.06)] p-8 text-center">
              <p className="text-[14px] text-[#d51520] font-body">{error}</p>
              <button
                onClick={() => { setError(null); setLoading(true) }}
                className="mt-4 text-[13px] text-[#d51520] font-medium hover:underline"
              >
                Try again
              </button>
            </div>
          )}

          {/* Empty */}
          {!loading && !error && programs.length === 0 && (
            <div className="bg-white rounded-[10px] shadow-[0px_1px_3px_rgba(16,24,40,0.06)]">
              <EmptyState
                icon={BookOpen01Icon}
                title="No programmes yet"
                description="You haven't enrolled in any programme yet."
              />
            </div>
          )}

          {/* Grid */}
          {!loading && !error && programs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-[900px]">
              {programs.map((p) => (
                <div
                  key={`${p.programId}-${p.cohortId}`}
                  className="bg-white rounded-[10px] shadow-[0px_1px_3px_rgba(16,24,40,0.06)] overflow-hidden flex flex-col hover:shadow-[0px_4px_12px_rgba(16,24,40,0.10)] transition-shadow"
                >
                  {/* Thumbnail */}
                  <div
                    className="h-[148px] bg-[#1a1d2e] bg-cover bg-center relative flex-shrink-0"
                    style={{ backgroundImage: `url(${getProgramImage(p.title)})` }}
                  >
                    <div className="absolute inset-0 bg-black/40" />
                    {/* Level + format badges */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="bg-[#d51520] text-white text-[9px] font-semibold px-2 py-0.5 rounded-full font-display">
                        {levelLabel(p.level)}
                      </span>
                      {formatDisplay(p.format) && (
                        <span className="bg-white/20 backdrop-blur-sm text-white text-[9px] font-semibold px-2 py-0.5 rounded-full font-display">
                          {formatDisplay(p.format)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card body */}
                  <div className="flex flex-col flex-1 p-5">

                    {/* Title + completion status badge */}
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-[15px] font-semibold text-[#111827] font-display leading-snug flex-1">
                        {p.title}
                      </p>
                      <span className={`text-[10px] font-semibold font-display px-2 py-0.5 rounded-full flex-shrink-0 mt-0.5 ${completionStatusStyle(p.completionStatus)}`}>
                        {completionStatusLabel(p.completionStatus)}
                      </span>
                    </div>

                    {/* Subtitle / description */}
                    {p.subtitle && (
                      <p className="text-[12px] text-[#4b5563] font-body leading-[1.5] mb-2 line-clamp-2">
                        {stripHtml(p.subtitle)}
                      </p>
                    )}

                    {/* Cohort name + role badge + team pill (clickable) */}
                    <div className="flex items-center gap-2 mb-4 flex-wrap">
                      <p className="text-[11px] text-[#4b5563] font-body truncate">
                        {p.cohortLabel || p.cohortName || '—'}
                      </p>
                      {p.isPastCohort && (
                        <span className="text-[10px] font-semibold font-display text-[#344054] bg-[#F2F4F7] border border-[#EAECF0] px-2 py-0.5 rounded-full flex-shrink-0">
                          Past cohort
                        </span>
                      )}
                      {roleLabel(p.role) && (
                        <span className="text-[10px] font-semibold font-display text-[#1a1d2e] bg-[#eaebf0] px-2 py-0.5 rounded-full flex-shrink-0">
                          {roleLabel(p.role)}
                        </span>
                      )}
                      {p.enrollmentType === 'TEAM' && (
                        <button
                          onClick={() => setTeamProgram(p)}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold font-display text-[#b45309] bg-[#fffbeb] border border-[#fde68a] px-2 py-0.5 rounded-full flex-shrink-0 hover:bg-[#fef9c3] transition-colors"
                        >
                          <UserGroup02Icon size={10} color="#b45309" strokeWidth={2} />
                          Team {p.seatsUsed}/{p.seatsPurchased}
                        </button>
                      )}
                    </div>

                    {/* Meta row */}
                    <div className="flex items-center gap-3 flex-wrap mb-4">
                      {(p.modulesCount > 0 || p.lessonsCount > 0) && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[#4b5563] font-body">
                          <BookOpen01Icon size={12} color="#4b5563" strokeWidth={1.5} />
                          <span>
                            {p.modulesCount > 0 && `${p.modulesCount} module${p.modulesCount !== 1 ? 's' : ''}`}
                            {p.modulesCount > 0 && p.lessonsCount > 0 && ' · '}
                            {p.lessonsCount > 0 && `${p.lessonsCount} lesson${p.lessonsCount !== 1 ? 's' : ''}`}
                          </span>
                        </div>
                      )}
                      {p.enrolled > 0 && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[#4b5563] font-body">
                          <UserGroupIcon size={12} color="#4b5563" strokeWidth={1.5} />
                          <span>{p.enrolled} enrolled</span>
                        </div>
                      )}
                    </div>

                    {/* Progress bar — hidden until tracking is implemented */}

                    {/* CTAs */}
                    <div className="flex gap-2 mt-auto">
                      <Link
                        href={`/student/courses/${p.cohortId}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#d51520] text-white text-[12px] font-medium font-display px-4 py-2.5 rounded-[8px] hover:bg-[#b81119] transition-colors"
                      >
                        View Course
                        <ArrowRight01Icon size={13} color="white" strokeWidth={2} />
                      </Link>
                      <Link
                        href={`/student/resources?cohort=${p.cohortId}`}
                        className="flex-1 inline-flex items-center justify-center border border-[#e5e7eb] text-[#374151] text-[12px] font-medium font-display px-4 py-2.5 rounded-[8px] hover:bg-[#f9fafb] transition-colors"
                      >
                        Resources
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {teamProgram && (
        <TeamFeature onClose={() => setTeamProgram(null)} />
      )}
    </>
  )
}
