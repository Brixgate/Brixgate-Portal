'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect } from 'react'
import { Loading01Icon, CheckmarkCircle01Icon, AlertCircleIcon, Cancel01Icon, Certificate01Icon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { Member, Enrollment, AdminCertificate, getInitials } from './shared'


// ── Certificate-related shared types ─────────────────────────────────────────
export interface AdminCertificateDef {
  id: number
  title?: string; status?: string
  template_url?: string; templateUrl?: string
  cohort_id?: number; cohortId?: number
  program_id?: number; programId?: number
  certificate_type_id?: number; certificateTypeId?: number
  metadata?: { signatories?: string[] }
}
export interface CertTypeItem {
  id: number
  name?: string; title?: string
  description?: string; status?: string
  template_url?: string; templateUrl?: string
}
export interface SimpleStudent { userId: number; name: string; email: string }

// ── Tab: Certificates ─────────────────────────────────────────────────────────
export function CertificatesTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
  const [certTypes, setCertTypes]               = useState<CertTypeItem[]>([])
  const [certDefs, setCertDefs]                 = useState<AdminCertificateDef[]>([])
  const [members, setMembers]                   = useState<SimpleStudent[]>([])
  const [issuedUserIds, setIssuedUserIds]       = useState<Set<number>>(new Set())
  const [selectedTypeId, setSelectedTypeId]     = useState<number | null>(null)
  const [certTemplateUrl, setCertTemplateUrl]   = useState('')
  const [selectedStudents, setSelectedStudents] = useState<Set<number>>(new Set())
  const [loadingInit, setLoadingInit]           = useState(true)
  const [loadingIssued, setLoadingIssued]       = useState(false)
  const [issuing, setIssuing]                   = useState(false)
  const [error, setError]                       = useState('')
  const [successCount, setSuccessCount]         = useState<number | null>(null)

  const certDef = certDefs.find(d =>
    (d.certificate_type_id ?? d.certificateTypeId) === selectedTypeId
  ) ?? null

  const issuedMembers   = members.filter(m => issuedUserIds.has(m.userId))
  const unissuedMembers = members.filter(m => !issuedUserIds.has(m.userId))
  const allUnissuedSelected = unissuedMembers.length > 0 && unissuedMembers.every(m => selectedStudents.has(m.userId))

  // Load cert types + cert defs + members on mount
  useEffect(() => {
    async function init() {
      setLoadingInit(true)
      try {
        const [typesRes, membRes, enrollRes] = await Promise.allSettled([
          apiClient.get('/admin/certificate-types?size=100'),
          apiClient.get(`/admin/cohorts/${cohortId}/members?size=100`),
          apiClient.get(`/admin/cohort-enrollments?cohort_id=${cohortId}&size=100`),
        ])

        if (typesRes.status === 'fulfilled') {
          const raw = typesRes.value.data?.data ?? typesRes.value.data
          const inner = raw?.data ?? raw
          const list: CertTypeItem[] = Array.isArray(inner)                         ? inner
            : Array.isArray(inner?.certificate_types) ? inner.certificate_types
            : Array.isArray(inner?.content)           ? inner.content
            : []
          setCertTypes(list)
          if (list.length > 0) {
            setSelectedTypeId(list[0].id)
            setCertTemplateUrl(list[0].template_url ?? list[0].templateUrl ?? '')
          }
        }

        // Skip fetching cert defs — GET /admin/certificates is not supported;
        // a def is created on-demand at issue time if one doesn't exist yet.

        // Merge members + enrollments into a unified student list (deduplicated by email)
        const seen = new Set<string>()
        const students: SimpleStudent[] = []
        const addStudent = (uid: number | undefined, u: { name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email?: string } | undefined) => {
          if (!uid || !u?.email || seen.has(u.email)) return
          seen.add(u.email)
          const fn = u.firstName ?? u.first_name ?? ''
          const ln = u.lastName  ?? u.last_name  ?? ''
          const fullNameStr = `${fn} ${ln}`.trim()
          const name = (u.name ?? fullNameStr) || u.email
          students.push({ userId: uid, name, email: u.email })
        }
        if (membRes.status === 'fulfilled') {
          const d = unwrap<{ members?: Member[] }>(membRes.value.data)
          ;(Array.isArray(d?.members) ? d.members : []).forEach(m => addStudent(m.user?.id, m.user))
        }
        if (enrollRes.status === 'fulfilled') {
          const d = unwrap<{ enrollments?: Enrollment[] }>(enrollRes.value.data)
          ;(Array.isArray(d?.enrollments) ? d.enrollments : []).forEach(e => addStudent(e.user?.id, e.user))
        }
        setMembers(students)
      } finally { setLoadingInit(false) }
    }
    init()
  }, [cohortId, programId])

  // Load issued certs when the selected cert def changes
  useEffect(() => {
    if (!certDef) { setIssuedUserIds(new Set()); return }
    setLoadingIssued(true)
    setSelectedStudents(new Set())
    apiClient.get(`/admin/user-certificates?cohort_id=${cohortId}&certificate_type_id=${certDef.certificate_type_id ?? certDef.certificateTypeId ?? ''}&size=200`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const inner = raw?.data ?? raw
        const list: AdminCertificate[] = Array.isArray(inner)              ? inner
          : Array.isArray(inner?.certificates)                             ? inner.certificates
          : Array.isArray(inner?.userCertificates)                         ? inner.userCertificates
          : Array.isArray(inner?.content)                                  ? inner.content
          : []
        setIssuedUserIds(new Set(list.map(c => c.user?.id ?? c.user_id ?? 0).filter(Boolean)))
      })
      .catch(() => setIssuedUserIds(new Set()))
      .finally(() => setLoadingIssued(false))
  }, [cohortId, certDef])

  async function handleIssue() {
    if (!selectedTypeId || selectedStudents.size === 0) return
    setIssuing(true); setError('')
    try {
      let defId = certDef?.id
      if (!defId) {
        const typeName = certTypes.find(t => t.id === selectedTypeId)?.name
          ?? certTypes.find(t => t.id === selectedTypeId)?.title
          ?? 'Certificate'
        const resolvedTemplateUrl = certTemplateUrl.trim()
          || (typeof window !== 'undefined' ? `${window.location.origin}/certificate-template.html` : '/certificate-template.html')
        const createRes = await apiClient.post('/admin/certificates', {
          certificate_type_id: selectedTypeId, cohort_id: Number(cohortId),
          title: typeName,
          template_url: resolvedTemplateUrl,
          ...(programId ? { program_id: programId } : {}), status: 'ACTIVE',
        })
        const outer  = createRes.data?.data ?? createRes.data
        const created = outer?.certificate ?? outer
        defId = created?.id
        if (created) setCertDefs(prev => [...prev, created as AdminCertificateDef])
      }
      if (!defId) throw new Error('Could not get certificate definition')
      // Strip anyone who already has this certificate (client-side guard against duplicates)
      const targetIds = Array.from(selectedStudents).filter(id => !issuedUserIds.has(id))
      if (targetIds.length === 0) { setError('All selected students already have this certificate.'); return }
      await apiClient.post('/admin/user-certificates/issue', {
        certificate_id: defId, cohort_id: Number(cohortId), user_ids: targetIds,
      })
      setIssuedUserIds(prev => { const s = new Set(prev); targetIds.forEach(id => s.add(id)); return s })
      setSelectedStudents(new Set())
      setSuccessCount(targetIds.length)
    } catch (e) { setError(getApiError(e)) } finally { setIssuing(false) }
  }

  function toggleStudent(uid: number) {
    setSelectedStudents(prev => { const n = new Set(prev); if (n.has(uid)) { n.delete(uid) } else { n.add(uid) }; return n })
  }
  function toggleAll() {
    setSelectedStudents(allUnissuedSelected ? new Set() : new Set(unissuedMembers.map(m => m.userId)))
  }

  const selectedTypeName = certTypes.find(t => t.id === selectedTypeId)?.name
    ?? certTypes.find(t => t.id === selectedTypeId)?.title
    ?? 'Certificate'

  if (loadingInit) return (
    <div className="p-8 flex flex-col gap-4">
      {[120, 200, 160].map((w, i) => <div key={i} className="h-8 bg-[#f3f4f6] rounded-8 animate-pulse" style={{ width: w }} />)}
    </div>
  )

  if (certTypes.length === 0) return (
    <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
      <div className="w-16 h-16 rounded-12 bg-bg-hover flex items-center justify-center mb-4">
        <Certificate01Icon size={28} color="#d1d5db" strokeWidth={1.5} />
      </div>
      <p className="text-[15px] font-bold text-text-pri font-display mb-2">No certificate types found</p>
      <p className="text-[13px] text-[#4b5563] font-body max-w-[320px]">
        Create certificate types first in <span className="font-semibold text-text-pri">Certificates → Certificate Types</span> in the sidebar.
      </p>
    </div>
  )

  return (
    <div className="p-8 flex flex-col gap-6 max-w-[760px]">
      {/* Type selector */}
      <div className="flex items-center gap-3">
        <label className="text-[12px] font-semibold text-[#374151] font-display shrink-0">Certificate type</label>
        <select value={selectedTypeId ?? ''} onChange={e => {
          const id = Number(e.target.value)
          setSelectedTypeId(id); setSuccessCount(null); setError('')
          const t = certTypes.find(c => c.id === id)
          setCertTemplateUrl(t?.template_url ?? t?.templateUrl ?? '')
        }}
          className="h-9 px-3 border border-border-def rounded-8 text-[13px] font-body outline-hidden focus:border-[#d51520] bg-white">
          {certTypes.map(t => <option key={t.id} value={t.id}>{t.name ?? t.title ?? `Type #${t.id}`}</option>)}
        </select>
        <span className="text-[12px] text-text-mute font-body">{issuedMembers.length} of {members.length} issued</span>
      </div>

      {/* Template URL — required by backend; auto-filled from cert type, editable */}
      <div className="flex flex-col gap-1">
        <label className="text-[12px] font-semibold text-[#374151] font-display">
          Certificate template URL
          <span className="text-text-mute font-normal ml-1">(auto-filled from type — paste a custom link to override)</span>
        </label>
        <input
          value={certTemplateUrl}
          onChange={e => setCertTemplateUrl(e.target.value)}
          placeholder="Defaults to the portal's built-in template if left empty"
          className="h-9 px-3 border border-border-def rounded-8 text-[13px] font-body outline-hidden focus:border-[#d51520] bg-white w-full"
        />
      </div>

      {successCount !== null && (
        <div className="flex items-center gap-2 px-4 py-3 bg-status-success-bg border border-[#a7f3d0] rounded-8">
          <CheckmarkCircle01Icon size={16} color="#16a34a" strokeWidth={1.5} />
          <p className="text-[13px] font-semibold text-[#027a48] font-display">{successCount} certificate{successCount !== 1 ? 's' : ''} issued successfully</p>
          <button onClick={() => setSuccessCount(null)} className="ml-auto text-[#027a48] hover:text-[#015c37]"><Cancel01Icon size={14} strokeWidth={2} /></button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-[#fef2f2] border border-[#fecdca] rounded-8">
          <AlertCircleIcon size={14} color="#d51520" strokeWidth={1.5} />
          <p className="text-[13px] text-[#d51520] font-body">{error}</p>
        </div>
      )}

      {/* Already issued */}
      {issuedMembers.length > 0 && (
        <div className="bg-white rounded-10 border border-[#eaecf0] shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-[#f3f4f6] bg-bg-hover">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-text-sec font-display">
              Issued — {issuedMembers.length} student{issuedMembers.length !== 1 ? 's' : ''}
            </p>
          </div>
          {loadingIssued
            ? Array.from({ length: 3 }).map((_, i) => <div key={i} className="px-5 py-3 border-b border-[#f3f4f6]"><div className="h-4 w-48 bg-[#f3f4f6] rounded animate-pulse" /></div>)
            : issuedMembers.map(m => (
              <div key={m.userId} className="flex items-center gap-3 px-5 py-3 border-b border-[#f3f4f6] last:border-0 bg-[#fafafa]">
                <div className="w-8 h-8 rounded-full bg-status-success-bg flex items-center justify-center shrink-0">
                  <span className="text-[11px] font-bold text-[#027a48] font-display">{getInitials(m.name)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-text-pri font-display truncate">{m.name}</p>
                  <p className="text-[11px] text-[#4b5563] font-body">{m.email}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Certificate01Icon size={12} color="#16a34a" strokeWidth={1.5} />
                  <span className="text-[10px] font-semibold text-[#027a48] font-display">Issued</span>
                </div>
              </div>
            ))
          }
        </div>
      )}

      {/* Not yet issued */}
      <div className="bg-white rounded-10 border border-[#eaecf0] shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-[#f3f4f6] bg-bg-hover flex items-center justify-between">
          <button onClick={toggleAll} disabled={unissuedMembers.length === 0}
            className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-text-sec font-display hover:text-[#d51520] transition-colors disabled:opacity-40">
            <div className={`w-4 h-4 rounded-4 border-2 flex items-center justify-center transition-all ${allUnissuedSelected ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white'}`}>
              {allUnissuedSelected && <svg width="8" height="6" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </div>
            Not issued — {unissuedMembers.length} student{unissuedMembers.length !== 1 ? 's' : ''}
          </button>
          {selectedStudents.size > 0 && (
            <span className="text-[11px] font-semibold text-[#d51520] font-display">{selectedStudents.size} selected</span>
          )}
        </div>
        {unissuedMembers.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-[13px] text-text-mute font-body">All students have received this certificate.</p>
          </div>
        ) : unissuedMembers.map(m => (
          <button key={m.userId} onClick={() => toggleStudent(m.userId)}
            className={`w-full flex items-center gap-3 px-5 py-3.5 border-b border-[#f3f4f6] last:border-0 text-left transition-colors ${selectedStudents.has(m.userId) ? 'bg-[#fef2f2]' : 'hover:bg-[#fafafa]'}`}>
            <div className={`w-5 h-5 rounded-[5px] border-2 flex items-center justify-center shrink-0 transition-all ${selectedStudents.has(m.userId) ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white'}`}>
              {selectedStudents.has(m.userId) && <svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </div>
            <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
              <span className="text-[11px] font-bold text-[#d51520] font-display">{getInitials(m.name)}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-text-pri font-display truncate">{m.name}</p>
              <p className="text-[11px] text-[#4b5563] font-body">{m.email}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Issue footer */}
      {selectedStudents.size > 0 && (
        <div className="sticky bottom-0 bg-white border border-[#eaecf0] rounded-10 shadow-[0px_4px_8px_rgba(16,24,40,0.10)] px-5 py-4 flex items-center justify-between gap-4">
          <p className="text-[13px] font-body text-[#374151]">
            Issue <span className="font-semibold text-text-pri">{selectedTypeName}</span> to <span className="font-semibold text-text-pri">{selectedStudents.size}</span> student{selectedStudents.size !== 1 ? 's' : ''}
          </p>
          <button onClick={handleIssue} disabled={issuing}
            className="flex items-center gap-2 h-10 px-5 bg-[#d51520] text-white rounded-8 text-[13px] font-semibold font-display hover:bg-brix-red-hover disabled:opacity-50 transition-colors">
            {issuing && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Issue {selectedStudents.size} Certificate{selectedStudents.size !== 1 ? 's' : ''}
          </button>
        </div>
      )}
    </div>
  )
}
