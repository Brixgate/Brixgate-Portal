'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Loading01Icon, AlertCircleIcon, Search01Icon, Cancel01Icon, Building01Icon, UserAdd01Icon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { Member, Enrollment, PersonRow, getInitials, userName, formatDateTime } from './shared'


// ── Add Facilitator Modal ─────────────────────────────────────────────────────
export interface AdminUserRaw    { id?: number; userId?: number; name?: string; full_name?: string; firstName?: string; first_name?: string; lastName?: string; last_name?: string; email?: string; role?: string; expertise_area?: string }
export interface AdminUserResult { id: number; name: string; email: string; role?: string }

export function AddFacilitatorModal({ cohortId, onClose, onAdded }: { cohortId: string; onClose: () => void; onAdded: () => void }) {
  const [query, setQuery]         = useState('')
  const [allExperts, setAllExperts] = useState<AdminUserResult[]>([])
  const [loadingExperts, setLoadingExperts] = useState(true)
  const [selected, setSelected]   = useState<AdminUserResult | null>(null)
  const [role, setRole]           = useState<'INSTRUCTOR' | 'ADMIN'>('INSTRUCTOR')
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')

  useEffect(() => {
    async function loadExperts() {
      try {
        const res = await apiClient.get('/experts?page=1&size=20')
        const raw = res.data
        const inner = raw?.data ?? raw
        const arr: AdminUserRaw[] = Array.isArray(inner)
          ? inner
          : Array.isArray(inner?.content)  ? inner.content
          : Array.isArray(inner?.experts)  ? inner.experts
          : Array.isArray(inner?.data)     ? inner.data
          : []
        const list: AdminUserResult[] = arr
          .map(u => {
            const id = u.id ?? u.userId ?? 0
            const firstName = u.firstName ?? u.first_name ?? ''
            const lastName  = u.lastName  ?? u.last_name  ?? ''
            const fullName  = `${firstName} ${lastName}`.trim()
            const name = (u.name ?? u.full_name ?? fullName) || u.email || ''
            return { id, name, email: u.email ?? '', role: u.role }
          })
          .filter(u => u.id !== 0)
        setAllExperts(list)
      } catch { setAllExperts([]) } finally { setLoadingExperts(false) }
    }
    loadExperts()
  }, [])

  const results = query.trim()
    ? allExperts.filter(u =>
        u.name.toLowerCase().includes(query.toLowerCase()) ||
        u.email.toLowerCase().includes(query.toLowerCase())
      )
    : allExperts

  function onQueryChange(v: string) {
    setQuery(v)
    setSelected(null)
  }

  async function handleAdd() {
    if (!selected) return
    setSaving(true); setError('')
    try {
      await apiClient.post(`/admin/cohorts/${cohortId}/facilitators`, { user_id: selected.id, role })
      onAdded()
      onClose()
    } catch (err) { setError(getApiError(err)) } finally { setSaving(false) }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/30 z-59" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-60 bg-white rounded-12 shadow-[0px_12px_32px_rgba(16,24,40,0.16)] w-[480px] min-h-[520px] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#f3f4f6] flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-text-pri font-display">Add Facilitator</h3>
            <p className="text-[12px] text-[#4b5563] font-body mt-0.5">Assign an instructor or admin to this cohort</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#f3f4f6] transition-colors">
            <Cancel01Icon size={16} color="#4b5563" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 flex flex-col gap-4">
          {/* User search */}
          <div>
            <label className="text-[12px] font-medium text-[#374151] font-body block mb-1.5">Search user</label>
            <div className="relative">
              <Search01Icon className="absolute left-3 top-1/2 -translate-y-1/2" size={14} color="#9ca3af" strokeWidth={1.5} />
              <input
                type="text" value={query} onChange={e => onQueryChange(e.target.value)}
                placeholder="Name or email…"
                className="w-full h-10 pl-9 pr-3.5 border border-border-def rounded-6 text-[13px] font-body text-text-pri placeholder:text-text-mute focus:outline-hidden focus:border-[#d51520] focus:ring-2 focus:ring-[#d51520]/10"
              />
              {loadingExperts && <Loading01Icon size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin" color="#9ca3af" strokeWidth={2} />}

              {/* Results dropdown — absolutely positioned so it overlays content below */}
              {results.length > 0 && !selected && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white border border-border-def rounded-8 shadow-[0px_4px_8px_rgba(16,24,40,0.10)] overflow-hidden"
                  style={{ maxHeight: '320px', overflowY: 'auto' }}>
                  {results.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onMouseDown={e => {
                        e.preventDefault() // prevent input blur before click fires
                        setSelected(u)
                        setQuery(u.name)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-bg-hover transition-colors text-left border-b border-[#f3f4f6] last:border-0"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                        <span className="text-[11px] font-bold text-[#d51520] font-display">{getInitials(u.name)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-text-pri font-body truncate">{u.name}</p>
                        <p className="text-[11px] text-[#4b5563] font-body truncate">{u.email}</p>
                      </div>
                      {u.role && (
                        <span className="text-[10px] font-semibold text-[#4b5563] bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display shrink-0">{u.role}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected user chip */}
            {selected && (
              <div className="mt-2 flex items-center gap-2 px-3 py-2 bg-[#fef2f2] border border-[#fecdca] rounded-8">
                <div className="w-7 h-7 rounded-full bg-[#d51520] flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold text-white font-display">{getInitials(selected.name ?? selected.email)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-text-pri font-body truncate">{selected.name ?? selected.email}</p>
                  <p className="text-[11px] text-[#4b5563] font-body truncate">{selected.email}</p>
                </div>
                <button onClick={() => { setSelected(null); setQuery('') }} className="text-[#d51520] hover:text-brix-red-hover">
                  <Cancel01Icon size={13} strokeWidth={2} />
                </button>
              </div>
            )}
          </div>

          {/* Role picker */}
          <div>
            <label className="text-[12px] font-medium text-[#374151] font-body block mb-1.5">Role</label>
            <div className="flex gap-2">
              {(['INSTRUCTOR', 'ADMIN'] as const).map(r => (
                <button key={r} onClick={() => setRole(r)}
                  className={`flex-1 h-10 rounded-8 text-[13px] font-semibold font-display border transition-colors ${
                    role === r
                      ? 'bg-[#fef2f2] border-[#fecdca] text-[#d51520]'
                      : 'bg-white border-border-def text-[#374151] hover:bg-bg-hover'
                  }`}>
                  {r === 'INSTRUCTOR' ? 'Instructor' : 'Admin'}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body">
              <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} />{error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-5 flex gap-2">
          <button onClick={onClose} className="flex-1 h-10 rounded-8 border border-border-def text-[13px] font-medium text-[#374151] font-body hover:bg-bg-hover transition-colors">
            Cancel
          </button>
          <button onClick={handleAdd} disabled={!selected || saving}
            className="flex-1 h-10 rounded-8 bg-[#d51520] text-[13px] font-semibold text-white font-display hover:bg-brix-red-hover disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Add Facilitator
          </button>
        </div>
      </div>
    </>
  )
}

// ── Tab: People (merged Members + Enrollments) ────────────────────────────────
export function PeopleTab({ cohortId }: { cohortId: string }) {
  const router                            = useRouter()
  const [rows, setRows]                   = useState<PersonRow[]>([])
  const [loading, setLoading]             = useState(true)
  const [selectedPerson, setSelectedPerson] = useState<PersonRow | null>(null)
  const [showAddFacilitator, setShowAddFacilitator] = useState(false)
  const [search, setSearch]               = useState('')

  const loadPeople = useCallback(async () => {
    setLoading(true)
    try {
      const [membRes, enrollRes] = await Promise.allSettled([
        apiClient.get(`/admin/cohorts/${cohortId}/members?size=100`),
        apiClient.get(`/admin/cohort-enrollments?cohort_id=${cohortId}&size=100`),
      ])

        const members: Member[] = membRes.status === 'fulfilled'
          ? (() => { const d = unwrap<{ members?: Member[] }>(membRes.value.data); return Array.isArray(d?.members) ? d.members : [] })()
          : []

        const enrollments: Enrollment[] = enrollRes.status === 'fulfilled'
          ? (() => { const d = unwrap<{ enrollments?: Enrollment[] }>(enrollRes.value.data); return Array.isArray(d?.enrollments) ? d.enrollments : [] })()
          : []

        const roleByEmail: Record<string, string> = {}
        members.forEach(m => {
          if (m.user?.email) roleByEmail[m.user.email] = m.role ?? ''
        })

        const enrollmentRows: PersonRow[] = enrollments.map(e => ({
          key:              `e-${e.id}`,
          name:             userName(e.user),
          email:            e.user?.email ?? '—',
          role:             roleByEmail[e.user?.email ?? ''] ?? '',
          enrollmentType:   (e.enrollmentType ?? e.enrollment_type ?? 'INDIVIDUAL').toUpperCase(),
          seats:            e.seatsPurchased ?? e.seats_purchased ?? '—',
          seatsPurchased:   e.seatsPurchased ?? e.seats_purchased ?? null,
          seatsUsed:        e.seatsUsed ?? e.seats_used ?? null,
          enrollmentStatus: e.status ?? '—',
          completionStatus: (e.completionStatus ?? e.completion_status ?? 'NOT_STARTED').replace(/_/g, ' '),
          joinedAt:         formatDateTime(e.created_at ?? e.createdAt),
          organizationName: e.organizationName ?? e.organization_name ?? '',
          userId:           e.user?.id ?? null,
        }))

        const enrollmentEmails = new Set(enrollments.map(e => e.user?.email ?? ''))
        const memberOnlyRows: PersonRow[] = members
          .filter(m => m.user?.email && !enrollmentEmails.has(m.user.email))
          .map(m => ({
            key:              `m-${m.id}`,
            name:             userName(m.user),
            email:            m.user?.email ?? '—',
            role:             m.role ?? '',
            enrollmentType:   'TEAM MEMBER',
            seats:            '—',
            seatsPurchased:   null,
            seatsUsed:        null,
            enrollmentStatus: m.membershipStatus ?? m.membership_status ?? '—',
            completionStatus: '—',
            joinedAt:         '—',
            organizationName: '',
            userId:           m.user?.id ?? null,
          }))

        setRows([...enrollmentRows, ...memberOnlyRows])
      } catch { setRows([]) } finally { setLoading(false) }
  }, [cohortId])

  useEffect(() => { loadPeople() }, [loadPeople])

  const COMP_STYLE: Record<string, string> = {
    'COMPLETED':    'bg-status-success-bg text-[#027a48]',
    'IN PROGRESS':  'bg-[#eff6ff] text-[#1d4ed8]',
    'NOT STARTED':  'bg-[#f3f4f6] text-[#4b5563]',
  }
  const STATUS_STYLE: Record<string, string> = {
    ENROLLED:   'bg-status-success-bg text-[#027a48]',
    ACTIVE:     'bg-status-success-bg text-[#027a48]',
    PENDING:    'bg-status-warning-bg text-[#b45309]',
    CANCELLED:  'bg-[#fef2f2] text-[#d51520]',
  }
  const ROLE_STYLE: Record<string, string> = {
    STUDENT:     'bg-status-success-bg text-[#027a48]',
    INSTRUCTOR:  'bg-[#eff6ff] text-[#1d4ed8]',
    ADMIN:       'bg-[#fef2f2] text-[#d51520]',
    TEAM_LEAD:   'bg-status-warning-bg text-[#b45309]',
  }

  const isTeam = (type: string) => type === 'TEAM' || type === 'TEAM MEMBER' || type === 'TEAM_MEMBER'

  // Find all teammates of the selected person (same non-empty org name)
  const teammates = selectedPerson?.organizationName
    ? rows.filter(r => r.organizationName === selectedPerson.organizationName)
    : []

  if (loading) return (
    <div className="flex items-center justify-center py-16">
      <Loading01Icon size={20} className="animate-spin text-[#d51520]" strokeWidth={1.5} />
    </div>
  )

  return (
    <>
      {showAddFacilitator && (
        <AddFacilitatorModal
          cohortId={cohortId}
          onClose={() => setShowAddFacilitator(false)}
          onAdded={() => { setShowAddFacilitator(false); loadPeople() }}
        />
      )}
      <div className="px-6 pt-4 pb-3 flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-[320px]">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-mute" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="w-full h-9 pl-8 pr-3 rounded-8 border border-border-def text-[13px] text-text-pri font-body outline-hidden focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <p className="text-[12px] text-text-mute font-body">{rows.length} member{rows.length !== 1 ? 's' : ''}</p>
          <button onClick={() => setShowAddFacilitator(true)}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] text-white rounded-8 text-[12px] font-semibold font-display hover:bg-brix-red-hover transition-colors">
            <UserAdd01Icon size={14} color="white" strokeWidth={1.5} />
            Add Facilitator
          </button>
        </div>
      </div>
      <div className="px-6 pb-4 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-bg-hover border-b border-[#f3f4f6]">
              {['Name', 'Email', 'Role', 'Plan', 'Seats', 'Status', 'Progress', 'Joined'].map(h => (
                <th key={h}
                  className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display ${
                    h === 'Seats' ? 'text-center' : 'text-left'
                  }`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-[13px] text-[#4b5563] font-body">
                  No people in this cohort yet
                </td>
              </tr>
            ) : rows.filter(r => {
              if (!search.trim()) return true
              const q = search.toLowerCase()
              return r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)
            }).map(r => (
              <tr
                key={r.key}
                onClick={() => r.userId ? router.push(`/admin/cohorts/${cohortId}/members/${r.userId}`) : setSelectedPerson(r)}
                className={`border-b border-[#f3f4f6] cursor-pointer transition-colors ${
                  selectedPerson?.key === r.key ? 'bg-[#fef2f2]' : 'hover:bg-[#fafafa]'
                }`}
              >
                <td className="px-4 py-3.5">
                  <p className="text-[13px] font-semibold text-text-pri font-display">{r.name}</p>
                  {r.organizationName && (
                    <p className="text-[11px] text-[#4b5563] font-body mt-0.5 flex items-center gap-1">
                      <Building01Icon size={10} color="#4b5563" strokeWidth={1.5} />
                      {r.organizationName}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-[12px] text-[#4b5563] font-body">{r.email}</p>
                </td>
                <td className="px-4 py-3.5">
                  {r.role
                    ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${ROLE_STYLE[r.role.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#374151]'}`}>
                        {r.role}
                      </span>
                    : <span className="text-[12px] text-[#d1d5db] font-body">—</span>
                  }
                </td>
                <td className="px-4 py-3.5">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${
                    isTeam(r.enrollmentType) ? 'bg-status-warning-bg text-[#b45309]' : 'bg-[#f3f4f6] text-[#4b5563]'
                  }`}>
                    {r.enrollmentType}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-center">
                  <span className="text-[13px] font-semibold text-text-pri font-display">{r.seats}</span>
                </td>
                <td className="px-4 py-3.5">
                  {r.enrollmentStatus !== '—'
                    ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${STATUS_STYLE[r.enrollmentStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                        {r.enrollmentStatus}
                      </span>
                    : <span className="text-[12px] text-[#d1d5db] font-body">—</span>
                  }
                </td>
                <td className="px-4 py-3.5">
                  {r.completionStatus !== '—'
                    ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${COMP_STYLE[r.completionStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                        {r.completionStatus}
                      </span>
                    : <span className="text-[12px] text-[#d1d5db] font-body">—</span>
                  }
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-[12px] text-[#4b5563] font-body whitespace-nowrap">{r.joinedAt}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Backdrop ─────────────────────────────────────────────────────────── */}
      {selectedPerson && (
        <div
          className="fixed inset-0 bg-black/20 z-49"
          onClick={() => setSelectedPerson(null)}
        />
      )}

      {/* ── Detail panel (always in DOM for slide animation) ─────────────────── */}
      <div className={`fixed right-0 top-0 h-screen w-[420px] bg-white z-50 flex flex-col shadow-2xl transition-transform duration-300 ease-in-out ${
        selectedPerson ? 'translate-x-0' : 'translate-x-full'
      }`}>
        {selectedPerson && (
          <>
            {/* Panel header */}
            <div className="px-6 pt-6 pb-5 border-b border-[#f3f4f6] shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4">
                  {/* Avatar */}
                  <div className="w-14 h-14 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                    <span className="text-[18px] font-bold text-[#d51520] font-display">
                      {getInitials(selectedPerson.name)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-text-pri font-display leading-tight">
                      {selectedPerson.name}
                    </h3>
                    <p className="text-[13px] text-[#4b5563] font-body mt-0.5 break-all">
                      {selectedPerson.email}
                    </p>
                    {selectedPerson.role && (
                      <span className={`inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${
                        ROLE_STYLE[selectedPerson.role.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#374151]'
                      }`}>
                        {selectedPerson.role}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedPerson(null)}
                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#f3f4f6] transition-colors shrink-0 mt-0.5"
                >
                  <Cancel01Icon size={16} color="#4b5563" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Panel body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-6">

              {/* Enrollment details */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4b5563] font-display mb-3">
                  Enrollment Details
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                  <div>
                    <p className="text-[11px] text-[#4b5563] font-body mb-0.5">Plan Type</p>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold font-display ${
                      isTeam(selectedPerson.enrollmentType) ? 'bg-status-warning-bg text-[#b45309]' : 'bg-[#f3f4f6] text-[#4b5563]'
                    }`}>
                      {selectedPerson.enrollmentType}
                    </span>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4b5563] font-body mb-0.5">Enrollment Status</p>
                    {selectedPerson.enrollmentStatus !== '—'
                      ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold font-display ${
                          STATUS_STYLE[selectedPerson.enrollmentStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'
                        }`}>
                          {selectedPerson.enrollmentStatus}
                        </span>
                      : <span className="text-[13px] text-[#d1d5db] font-body">—</span>
                    }
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4b5563] font-body mb-0.5">Completion</p>
                    {selectedPerson.completionStatus !== '—'
                      ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold font-display ${
                          COMP_STYLE[selectedPerson.completionStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'
                        }`}>
                          {selectedPerson.completionStatus}
                        </span>
                      : <span className="text-[13px] text-[#d1d5db] font-body">—</span>
                    }
                  </div>
                  <div>
                    <p className="text-[11px] text-[#4b5563] font-body mb-0.5">Date Joined</p>
                    <p className="text-[13px] font-medium text-[#374151] font-body">{selectedPerson.joinedAt}</p>
                  </div>
                  {(selectedPerson.seatsPurchased !== null) && (
                    <div className="col-span-2">
                      <p className="text-[11px] text-[#4b5563] font-body mb-0.5">Seats</p>
                      <p className="text-[13px] font-medium text-[#374151] font-body">
                        {selectedPerson.seatsPurchased} purchased
                        {selectedPerson.seatsUsed !== null && ` · ${selectedPerson.seatsUsed} used`}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Organisation / Team section — only for TEAM leads (not team members) */}
              {selectedPerson.enrollmentType === 'TEAM' && selectedPerson.organizationName && teammates.length > 0 && (
                <div>
                  <div className="h-px bg-[#f3f4f6] -mx-6 mb-5" />
                  <div className="flex items-center gap-2 mb-3">
                    <Building01Icon size={14} color="#4b5563" strokeWidth={1.5} />
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4b5563] font-display">
                      Organisation
                    </p>
                  </div>
                  {/* Org name */}
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-8 bg-status-warning-bg flex items-center justify-center shrink-0">
                      <Building01Icon size={14} color="#b45309" strokeWidth={1.5} />
                    </div>
                    <p className="text-[14px] font-semibold text-text-pri font-display">
                      {selectedPerson.organizationName}
                    </p>
                  </div>

                  {/* Team members list */}
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#4b5563] font-display mb-2">
                    Team Members ({teammates.length})
                  </p>
                  <div className="flex flex-col gap-1">
                    {teammates.map(t => (
                      <div
                        key={t.key}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-8 border transition-colors cursor-pointer ${
                          t.key === selectedPerson.key
                            ? 'border-[#d51520] bg-[#fef2f2]'
                            : 'border-[#f3f4f6] bg-bg-hover hover:bg-[#f3f4f6]'
                        }`}
                        onClick={() => setSelectedPerson(t)}
                      >
                        <div className="w-8 h-8 rounded-full bg-border-def flex items-center justify-center shrink-0">
                          <span className="text-[11px] font-bold text-[#374151] font-display">
                            {getInitials(t.name)}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-[13px] font-semibold font-display truncate ${
                            t.key === selectedPerson.key ? 'text-[#d51520]' : 'text-text-pri'
                          }`}>
                            {t.name}
                            {t.key === selectedPerson.key && (
                              <span className="ml-1.5 text-[9px] font-bold text-[#d51520] font-display uppercase tracking-wide">
                                (you)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#4b5563] font-body truncate">{t.email}</p>
                        </div>
                        <span className={`shrink-0 text-[9px] font-bold font-display px-1.5 py-0.5 rounded-4 uppercase tracking-wide ${
                          isTeam(t.enrollmentType) && t.enrollmentType !== 'TEAM MEMBER' && t.enrollmentType !== 'TEAM_MEMBER'
                            ? 'bg-status-warning-bg text-[#b45309]'
                            : 'bg-[#f3f4f6] text-[#4b5563]'
                        }`}>
                          {t.enrollmentType === 'TEAM' ? 'Lead' : 'Member'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </>
        )}
      </div>
    </>
  )
}
