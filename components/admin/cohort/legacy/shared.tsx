'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.


// ── Types ─────────────────────────────────────────────────────────────────────
export interface Cohort {
  id: number; title: string; status?: string
  start_date?: string; end_date?: string
  startDate?: string; endDate?: string
  max_students?: number
  // Programme linkage — broad naming variants to survive API inconsistencies
  program_id?: number; programId?: number
  programme_id?: number; programmeId?: number
  program?: { id: number; title: string }
  programme?: { id: number; title: string }
}
export interface ProgramModuleLesson   { id: number; title: string; content_type: string; duration?: number }
export interface ProgramModuleResource { id: number; title: string; type: string; link?: string }
export interface ProgramModule {
  id: number; title: string; description?: string; order_index?: number; status?: string
  lessons?: ProgramModuleLesson[]
  resources?: ProgramModuleResource[]
}
export interface CohortModule  { id: number; program_module_id?: number; programModuleId?: number; title?: string; program_id?: number; programId?: number }

export interface Member {
  id: number
  user?: { id?: number; name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email: string }
  role?: string
  membershipStatus?: string; membership_status?: string
}
export interface Enrollment {
  id: number
  user?: { id?: number; name?: string; email: string }
  enrollment_type?: string; enrollmentType?: string
  seats_purchased?: number; seatsPurchased?: number
  seats_used?: number; seatsUsed?: number
  status?: string
  completion_status?: string; completionStatus?: string
  created_at?: string; createdAt?: string
  organization_name?: string; organizationName?: string
}
export interface AdminCertificate {
  id: number
  user_id?: number; userId?: number
  cohort_id?: number; cohortId?: number
  user?: { id?: number; email?: string }
  certificate_number?: string; certificateNumber?: string
}

// Merged row for the People tab
export interface PersonRow {
  key: string
  name: string
  email: string
  role: string
  enrollmentType: string
  seats: number | string        // display value for table cell
  seatsPurchased: number | null // raw for detail panel
  seatsUsed: number | null      // raw for detail panel
  enrollmentStatus: string
  completionStatus: string
  joinedAt: string
  organizationName: string      // '' if not a team enrollment
  userId: number | null         // needed for certificate POST
}

export function getInitials(name: string): string {
  if (!name || name === '—') return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

export function userName(u?: { name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email: string }) {
  if (!u) return '—'
  if (u.name) return u.name
  const f = u.firstName ?? u.first_name ?? ''
  const l = u.lastName  ?? u.last_name  ?? ''
  return `${f} ${l}`.trim() || u.email
}

export function formatDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ── Resource type badge ───────────────────────────────────────────────────────
export function ResourceTypeChip({ type }: { type: string }) {
  const colors: Record<string, string> = {
    PDF: '#d51520', VIDEO: '#7c3aed', ARTICLE: '#0369a1',
    IMAGE: '#0d9488', PRESENTATION: '#d97706', LECTURE: '#374151',
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-4 text-[9px] font-bold font-display uppercase"
      style={{ background: (colors[type] ?? '#374151') + '18', color: colors[type] ?? '#374151' }}>
      {type}
    </span>
  )
}

// ── Tab: Curriculum ───────────────────────────────────────────────────────────
