'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft01Icon, Loading01Icon, UserGroup02Icon,
  StarIcon, BookOpen01Icon, CheckmarkCircle01Icon,
  AlertCircleIcon, DatabaseIcon, Search01Icon,
  ArrowDown01Icon, ArrowRight01Icon, VideoReplayIcon, File01Icon,
  PencilEdit01Icon, Cancel01Icon, Building01Icon, UserAdd01Icon,
  Certificate01Icon, Payment01Icon, Invoice01Icon,
  MessageQuestionIcon, Add01Icon, Delete01Icon,
  BarChartIcon, Mortarboard01Icon, UserBlock01Icon, RefreshIcon, Time01Icon,
} from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { useSidebar } from '@/lib/sidebar-context'

// ── Types ─────────────────────────────────────────────────────────────────────
interface Cohort {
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
interface ProgramModuleLesson   { id: number; title: string; content_type: string; duration?: number }
interface ProgramModuleResource { id: number; title: string; type: string; link?: string }
interface ProgramModule {
  id: number; title: string; description?: string; order_index?: number; status?: string
  lessons?: ProgramModuleLesson[]
  resources?: ProgramModuleResource[]
}
interface CohortModule  { id: number; program_module_id?: number; programModuleId?: number; title?: string; program_id?: number; programId?: number }

interface Member {
  id: number
  user?: { id?: number; name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email: string }
  role?: string
  membershipStatus?: string; membership_status?: string
}
interface Enrollment {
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
interface AdminCertificate {
  id: number
  user_id?: number; userId?: number
  cohort_id?: number; cohortId?: number
  user?: { id?: number; email?: string }
  certificate_number?: string; certificateNumber?: string
}

// Merged row for the People tab
interface PersonRow {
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

function getInitials(name: string): string {
  if (!name || name === '—') return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return (parts[0][0] ?? '?').toUpperCase()
  return ((parts[0][0] ?? '') + (parts[parts.length - 1][0] ?? '')).toUpperCase()
}

function userName(u?: { name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email: string }) {
  if (!u) return '—'
  if (u.name) return u.name
  const f = u.firstName ?? u.first_name ?? ''
  const l = u.lastName  ?? u.last_name  ?? ''
  return `${f} ${l}`.trim() || u.email
}

function formatDate(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatDateTime(d?: string) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ── Resource type badge ───────────────────────────────────────────────────────
function ResourceTypeChip({ type }: { type: string }) {
  const colors: Record<string, string> = {
    PDF: '#d51520', VIDEO: '#7c3aed', ARTICLE: '#0369a1',
    IMAGE: '#0d9488', PRESENTATION: '#d97706', LECTURE: '#374151',
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-[4px] text-[9px] font-bold font-display uppercase"
      style={{ background: (colors[type] ?? '#374151') + '18', color: colors[type] ?? '#374151' }}>
      {type}
    </span>
  )
}

// ── Tab: Curriculum ───────────────────────────────────────────────────────────
function CurriculumTab({ cohortId, programId, parentLoading, onProgramIdResolved }: { cohortId: string; programId: number | null; parentLoading?: boolean; onProgramIdResolved?: (id: number) => void }) {
  const [allModules, setAllModules]               = useState<ProgramModule[]>([])
  const [cohortModuleIds, setCohortModuleIds]     = useState<Set<number>>(new Set())
  const [selectedModuleIds, setSelectedModuleIds] = useState<Set<number>>(new Set())
  const [selectedLessonIds, setSelectedLessonIds] = useState<Set<number>>(new Set())
  const [lessonsCache, setLessonsCache]           = useState<Record<number, ProgramModuleLesson[]>>({})
  const [expandedModuleId, setExpandedModuleId]   = useState<number | null>(null)
  const [readExpandedId, setReadExpandedId]       = useState<number | null>(null)
  const [loadingModuleId, setLoadingModuleId]     = useState<number | null>(null)
  const [loading, setLoading]                     = useState(true)
  const [entering, setEntering]                   = useState(false)
  const [saving, setSaving]                       = useState(false)
  const [error, setError]                         = useState('')
  const [success, setSuccess]                     = useState(false)
  const [mode, setMode]                           = useState<'read' | 'edit'>('read')
  // Holds the resolved program ID — may differ from prop if recovered from modules response
  const [effectiveProgramId, setEffectiveProgramId] = useState<number | null>(programId)
  // Ref so load() can read the latest resolved ID without adding it to deps (avoids infinite loop)
  const effectiveProgramIdRef = useRef<number | null>(programId)
  useEffect(() => { effectiveProgramIdRef.current = effectiveProgramId }, [effectiveProgramId])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      let resolvedProgramId = programId ?? effectiveProgramIdRef.current

      // Step 1: Try the admin cohort detail endpoint first — it may embed assigned modules
      // in its response (the student endpoint is enrollment-gated and returns nothing for admins)
      let foundModulesFromAdmin = false
      const adminCohortRes = await apiClient.get(`/admin/cohorts/${cohortId}`).catch(() => null)
      if (adminCohortRes) {
        const adRaw = unwrap<Record<string, unknown>>(adminCohortRes.data)
        // Handle both { id, program_id, ... } and { cohort: { id, program_id, ... } } shapes
        const ad = (adRaw?.cohort && typeof adRaw.cohort === 'object'
          ? adRaw.cohort
          : adRaw) as Record<string, unknown>
        const rawMods =
          (ad?.modules as CohortModule[] | undefined) ??
          (ad?.cohort_modules as CohortModule[] | undefined) ??
          ((adRaw?.content as Record<string, unknown>)?.modules as CohortModule[] | undefined) ??
          []
        if (Array.isArray(rawMods) && rawMods.length > 0) {
          foundModulesFromAdmin = true
          setCohortModuleIds(new Set(rawMods.map((m: CohortModule) => m.program_module_id ?? m.programModuleId ?? 0).filter(Boolean)))
          if (!resolvedProgramId) {
            const fromMod = rawMods[0].program_id ?? rawMods[0].programId ?? null
            if (fromMod) { resolvedProgramId = fromMod; setEffectiveProgramId(fromMod); onProgramIdResolved?.(fromMod) }
          }
        }
        // Extract programId from the cohort record itself (present even when no modules are embedded)
        if (!resolvedProgramId) {
          const pid =
            (ad?.program_id as number | undefined) ??
            (ad?.programId as number | undefined) ??
            (ad?.programme_id as number | undefined) ??
            (ad?.programmeId as number | undefined) ??
            ((ad?.program as Record<string, unknown>)?.id as number | undefined) ??
            ((ad?.programme as Record<string, unknown>)?.id as number | undefined) ??
            null
          if (pid) { resolvedProgramId = pid; setEffectiveProgramId(pid); onProgramIdResolved?.(pid) }
        }
      }

      // Step 1b: Fallback to student endpoint
      // NOTE: GET /admin/cohorts/{id}/content/selection returns 500 (POST-only — no GET).
      // Backend needs to either add a GET endpoint or embed modules in the cohort detail response.
      if (!foundModulesFromAdmin) {
        const cohortModRes = await apiClient.get(`/cohorts/${cohortId}/modules`).catch(() => null)
        if (cohortModRes) {
          const d = unwrap<{ modules?: CohortModule[] } | CohortModule[]>(cohortModRes.data)
          const mods: CohortModule[] = Array.isArray(d) ? d : ((d as { modules?: CohortModule[] })?.modules ?? [])
          if (mods.length > 0) {
            foundModulesFromAdmin = true
            setCohortModuleIds(new Set(mods.map(m => m.program_module_id ?? m.programModuleId ?? 0).filter(Boolean)))
            if (!resolvedProgramId) {
              const fromMod = mods[0].program_id ?? mods[0].programId ?? null
              if (fromMod) { resolvedProgramId = fromMod; setEffectiveProgramId(fromMod); onProgramIdResolved?.(fromMod) }
            }
          }
        }
      }


      // Step 2: If programId still unknown, search all programmes to find which one owns this cohort
      if (!resolvedProgramId) {
        const progsRes = await apiClient.get('/admin/programs?size=100').catch(() => null)
        if (progsRes) {
          const pd = unwrap<{ programs?: { id: number }[] } | { id: number }[]>(progsRes.data)
          const progs: { id: number }[] = Array.isArray(pd) ? pd : (pd as { programs?: { id: number }[] })?.programs ?? []
          for (const prog of progs) {
            try {
              const cRes = await apiClient.get(`/admin/programs/${prog.id}/cohorts?size=100`)
              const cd = unwrap<{ cohorts?: { id: number }[]; content?: { id: number }[] } | { id: number }[]>(cRes.data)
              const cohorts: { id: number }[] = Array.isArray(cd) ? cd : (cd as { cohorts?: { id: number }[]; content?: { id: number }[] })?.cohorts ?? (cd as { cohorts?: { id: number }[]; content?: { id: number }[] })?.content ?? []
              if (cohorts.some(c => c.id === Number(cohortId))) {
                resolvedProgramId = prog.id
                setEffectiveProgramId(prog.id)
                onProgramIdResolved?.(prog.id)
                break
              }
            } catch { /* ignore */ }
          }
        }
      }

      // Step 3: Load programme modules (the pool to pick from in edit mode)
      if (resolvedProgramId) {
        const progModRes = await apiClient.get(`/admin/programs/${resolvedProgramId}/modules?size=200`).catch(() => null)
        if (progModRes) {
          const d = unwrap<{ modules?: ProgramModule[]; content?: ProgramModule[] } | ProgramModule[]>(progModRes.data)
          const mods: ProgramModule[] = Array.isArray(d)
            ? d
            : ((d as { modules?: ProgramModule[]; content?: ProgramModule[] })?.modules
               ?? (d as { modules?: ProgramModule[]; content?: ProgramModule[] })?.content
               ?? [])
          setAllModules(mods)
          const seedCache: Record<number, ProgramModuleLesson[]> = {}
          mods.forEach(m => { if (m.lessons?.length) seedCache[m.id] = m.lessons })
          if (Object.keys(seedCache).length > 0) {
            setLessonsCache(prev => ({ ...seedCache, ...prev }))
          }
        }
      }
    } finally { setLoading(false) }
  }, [cohortId, programId, onProgramIdResolved])

  // Don't start loading until the parent page has resolved the cohort (and thus programId)
  useEffect(() => {
    if (parentLoading) return
    load()
  }, [load, parentLoading])

  // ── Helpers ──────────────────────────────────────────────────────────────────
  function getLessons(moduleId: number): ProgramModuleLesson[] {
    return lessonsCache[moduleId] ?? allModules.find(m => m.id === moduleId)?.lessons ?? []
  }

  function getModuleState(moduleId: number): 'full' | 'partial' | 'none' {
    if (!selectedModuleIds.has(moduleId)) return 'none'
    const lessons = getLessons(moduleId)
    if (lessons.length === 0) return 'full'
    const count = lessons.filter(l => selectedLessonIds.has(l.id)).length
    if (count === lessons.length) return 'full'
    return 'partial'
  }

  async function fetchLessons(module: ProgramModule): Promise<ProgramModuleLesson[]> {
    const cached = getLessons(module.id)
    if (cached.length > 0) return cached
    if (!effectiveProgramId) return []
    setLoadingModuleId(module.id)
    try {
      const res = await apiClient.get(`/admin/programs/${effectiveProgramId}/modules/${module.id}/lessons?size=200`)
      const d = unwrap<{ lessons?: ProgramModuleLesson[]; content?: ProgramModuleLesson[] } | ProgramModuleLesson[]>(res.data)
      const lessons: ProgramModuleLesson[] = Array.isArray(d)
        ? d
        : ((d as { lessons?: ProgramModuleLesson[]; content?: ProgramModuleLesson[] })?.lessons
           ?? (d as { lessons?: ProgramModuleLesson[]; content?: ProgramModuleLesson[] })?.content
           ?? [])
      setLessonsCache(prev => ({ ...prev, [module.id]: lessons }))
      return lessons
    } catch { return [] } finally { setLoadingModuleId(null) }
  }

  async function toggleExpand(module: ProgramModule) {
    if (expandedModuleId === module.id) { setExpandedModuleId(null); return }
    setExpandedModuleId(module.id)
    await fetchLessons(module)
  }

  async function toggleModule(module: ProgramModule) {
    const isCurrentlySelected = selectedModuleIds.has(module.id)
    if (isCurrentlySelected) {
      // Deselect: remove module and all its lessons
      setSelectedModuleIds(prev => { const next = new Set(prev); next.delete(module.id); return next })
      const lessons = getLessons(module.id)
      if (lessons.length > 0) {
        setSelectedLessonIds(prev => { const next = new Set(prev); lessons.forEach(l => next.delete(l.id)); return next })
      }
    } else {
      // Select: add module, then fetch and add all lessons
      setSelectedModuleIds(prev => new Set(Array.from(prev).concat(module.id)))
      const lessons = getLessons(module.id).length > 0 ? getLessons(module.id) : await fetchLessons(module)
      if (lessons.length > 0) {
        setSelectedLessonIds(prev => { const next = new Set(prev); lessons.forEach(l => next.add(l.id)); return next })
      }
    }
  }

  function toggleLesson(lessonId: number, moduleId: number) {
    setSelectedLessonIds(prev => {
      const next = new Set(prev)
      if (next.has(lessonId)) { next.delete(lessonId) } else { next.add(lessonId) }
      return next
    })
    // Ensure parent module is selected when any lesson is ticked
    setSelectedModuleIds(prev => new Set(Array.from(prev).concat(moduleId)))
  }

  async function enterEditMode() {
    setEntering(true)
    try {
      const assignedModules = allModules.filter(m => cohortModuleIds.has(m.id))
      const toFetch = assignedModules.filter(m => getLessons(m.id).length === 0)
      const mergedCache = { ...lessonsCache }

      if (toFetch.length > 0 && effectiveProgramId) {
        const results = await Promise.allSettled(
          toFetch.map(m =>
            apiClient.get(`/admin/programs/${effectiveProgramId}/modules/${m.id}/lessons?status=PUBLISHED`).then(res => {
              const d = unwrap<{ lessons?: ProgramModuleLesson[] } | ProgramModuleLesson[]>(res.data)
              const lessons: ProgramModuleLesson[] = Array.isArray(d) ? d : ((d as { lessons?: ProgramModuleLesson[] })?.lessons ?? [])
              return { moduleId: m.id, lessons }
            })
          )
        )
        results.forEach(r => { if (r.status === 'fulfilled') mergedCache[r.value.moduleId] = r.value.lessons })
        setLessonsCache(mergedCache)
      }

      // Pre-select modules and their lessons from what's already assigned to the cohort
      setSelectedModuleIds(new Set(assignedModules.map(m => m.id)))
      const preSelected = new Set<number>()
      assignedModules.forEach(m => {
        ;(mergedCache[m.id] ?? m.lessons ?? []).forEach(l => preSelected.add(l.id))
      })
      setSelectedLessonIds(preSelected)
    } finally {
      setEntering(false)
      setMode('edit')
    }
  }

  async function saveCurriculum() {
    setSaving(true); setError('')
    try {
      const selectedModules = allModules.filter(m => selectedModuleIds.has(m.id))
      // Build reverse map: lessonId → moduleId — seed from both sources
      const lessonModuleMap = new Map<number, number>()
      allModules.forEach(m => { (m.lessons ?? []).forEach(l => lessonModuleMap.set(l.id, m.id)) })
      Object.entries(lessonsCache).forEach(([moduleId, lessons]) => {
        lessons.forEach(l => lessonModuleMap.set(l.id, parseInt(moduleId)))
      })

      const now = new Date().toISOString()

      const res = await apiClient.post(`/admin/cohorts/${cohortId}/content/selection`, {
        modules: selectedModules.map((m, i) => ({
          program_module_id: m.id,
          order_index:       i + 1,
          release_date:      now,
          visibility_status: 'PUBLISHED',
        })),
        lessons: Array.from(selectedLessonIds)
          .map((lid, i) => {
            const mid = lessonModuleMap.get(lid)
            return mid ? {
              program_lesson_id: lid,
              program_module_id: mid,
              order_index:       i + 1,
              release_date:      now,
              visibility_status: 'PUBLISHED',
            } : null
          })
          .filter((l): l is { program_lesson_id: number; program_module_id: number; order_index: number; release_date: string; visibility_status: string } => l !== null),
        resources: [],
      })

      // Read saved program_module_ids back from the response so admin state
      // reflects exactly what the backend persisted
      const saved = (res.data as { data?: { modules?: { program_module_id?: number }[] } })?.data
      const savedIds = saved?.modules?.map(m => m.program_module_id ?? 0).filter(Boolean) ?? []
      setCohortModuleIds(new Set(savedIds.length > 0 ? savedIds : selectedModules.map(m => m.id)))
      setSelectedModuleIds(new Set())
      setSelectedLessonIds(new Set())
      setSuccess(true)
      setTimeout(() => setSuccess(false), 3000)
      setMode('read')
      setExpandedModuleId(null)
    } catch (err) { setError(getApiError(err)) } finally { setSaving(false) }
  }

  const selectedModuleCount = selectedModuleIds.size

  // ── READ MODE ─────────────────────────────────────────────────────────────────
  if (mode === 'read') {
    const assignedModules = allModules.filter(m => cohortModuleIds.has(m.id))
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <div className="px-6 py-4 border-b border-[#f3f4f6] flex items-center justify-between flex-shrink-0 bg-white">
          <div>
            <p className="text-[13px] font-semibold text-[#111827] font-display">
              {(loading || parentLoading) ? '…' : `${cohortModuleIds.size} module${cohortModuleIds.size !== 1 ? 's' : ''} assigned to this cohort`}
            </p>
            <p className="text-[12px] text-[#4b5563] font-body mt-0.5">Click &ldquo;Edit Curriculum&rdquo; to change assignments</p>
          </div>
          <div className="flex items-center gap-3">
            {success && (
              <p className="flex items-center gap-1.5 text-[12px] text-[#027a48] font-body">
                <CheckmarkCircle01Icon size={12} color="#027a48" strokeWidth={1.5} /> Saved
              </p>
            )}
            <button onClick={enterEditMode} disabled={entering || loading}
              className="flex items-center gap-2 h-9 px-4 border border-[#e5e7eb] rounded-[8px] text-[12px] font-medium text-[#374151] font-display hover:bg-[#f9fafb] transition-colors disabled:opacity-50">
              {entering
                ? <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />
                : <PencilEdit01Icon size={13} color="#374151" strokeWidth={1.5} />}
              Edit Curriculum
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto bg-white">
          {(loading || parentLoading) ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-6 py-4 border-b border-[#f3f4f6]">
                <div className="w-5 h-5 rounded bg-[#e5e7eb] animate-pulse flex-shrink-0" />
                <div className="h-4 bg-[#e5e7eb] rounded animate-pulse flex-1" />
              </div>
            ))
          ) : assignedModules.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <div className="w-14 h-14 rounded-[12px] bg-[#f3f4f6] flex items-center justify-center mb-4">
                <BookOpen01Icon size={28} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#111827] font-display mb-1">No modules assigned</p>
              <p className="text-[13px] text-[#4b5563] font-body max-w-[280px]">
                Click &ldquo;Edit Curriculum&rdquo; to assign modules from the programme pool
              </p>
              <button onClick={enterEditMode} disabled={entering}
                className="mt-5 flex items-center gap-2 h-9 px-4 bg-[#d51520] text-white rounded-[8px] text-[12px] font-semibold font-display hover:bg-[#b81119] transition-colors disabled:opacity-50">
                {entering
                  ? <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />
                  : <PencilEdit01Icon size={13} color="white" strokeWidth={1.5} />}
                Edit Curriculum
              </button>
            </div>
          ) : (
            assignedModules.map((m, idx) => {
              const isOpen    = readExpandedId === m.id
              const lessons   = getLessons(m.id)
              const resources = m.resources ?? []
              return (
                <div key={m.id} className="border-b border-[#f3f4f6] last:border-0">
                  <button onClick={async () => {
                    if (readExpandedId === m.id) { setReadExpandedId(null); return }
                    setReadExpandedId(m.id)
                    await fetchLessons(m)
                  }} className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[#f9fafb] transition-colors text-left">
                    {isOpen
                      ? <ArrowDown01Icon  size={14} color="#4b5563" strokeWidth={2} className="flex-shrink-0" />
                      : <ArrowRight01Icon size={14} color="#4b5563" strokeWidth={2} className="flex-shrink-0" />}
                    <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                      <span className="text-[10px] font-bold text-[#d51520] font-display">{idx + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{m.title}</p>
                      {m.description && <p className="text-[11px] text-[#4b5563] font-body mt-0.5 truncate">{m.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}</p>}
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      {m.status && (
                        <span className={`text-[9px] font-bold font-display px-1.5 py-0.5 rounded-[3px] uppercase tracking-wide ${
                          m.status === 'PUBLISHED' ? 'bg-[#ecfdf3] text-[#027a48]' : 'bg-[#fffbeb] text-[#b45309]'
                        }`}>{m.status}</span>
                      )}
                      <span className="text-[11px] text-[#4b5563] font-body">
                        {loadingModuleId === m.id ? '…' : `${lessons.length}L · ${resources.length}R`}
                      </span>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-4 pt-1 bg-[#fafafa] border-t border-[#f3f4f6]">
                      {loadingModuleId === m.id ? (
                        <div className="pl-9 py-3">
                          <div className="h-3 bg-[#e5e7eb] rounded animate-pulse w-1/3" />
                        </div>
                      ) : (
                        <>
                          {lessons.length > 0 && (
                            <div className="mb-3">
                              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#4b5563] font-display mb-1.5 pl-9">Lessons</p>
                              <div className="flex flex-col gap-0.5 pl-9">
                                {lessons.map(l => (
                                  <div key={l.id} className="flex items-center gap-2 py-1.5">
                                    <VideoReplayIcon size={12} color="#4b5563" strokeWidth={1.5} className="flex-shrink-0" />
                                    <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{l.title}</span>
                                    <span className="text-[10px] text-[#4b5563] font-body flex-shrink-0">{l.content_type}{l.duration ? ` · ${l.duration}min` : ''}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {resources.length > 0 && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#4b5563] font-display mb-1.5 pl-9">Resources</p>
                              <div className="flex flex-col gap-0.5 pl-9">
                                {resources.map(r => (
                                  <div key={r.id} className="flex items-center gap-2 py-1.5">
                                    <File01Icon size={12} color="#4b5563" strokeWidth={1.5} className="flex-shrink-0" />
                                    <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{r.title}</span>
                                    <ResourceTypeChip type={r.type} />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {lessons.length === 0 && resources.length === 0 && (
                            <p className="text-[12px] text-[#4b5563] font-body pl-9 py-1">No lessons or resources added yet</p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    )
  }

  // ── EDIT MODE — single dual panel ─────────────────────────────────────────────
  return (
    <div className="flex h-full overflow-hidden">
      {/* Left panel: programme pool */}
      <div className="w-[320px] flex-shrink-0 border-r border-[#f3f4f6] flex flex-col">
        <div className="px-5 py-4 border-b border-[#f3f4f6] bg-white flex-shrink-0">
          <div className="flex items-center gap-2">
            <DatabaseIcon size={14} color="#4b5563" strokeWidth={1.5} />
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4b5563] font-display">Programme Pool</p>
          </div>
          <p className="text-[12px] text-[#4b5563] font-body mt-0.5">
            {effectiveProgramId
              ? `${allModules.length} module${allModules.length !== 1 ? 's' : ''} available — tick to include`
              : 'No programme linked to this cohort'}
          </p>
        </div>
        <div className="flex-1 overflow-y-auto bg-[#fafafa]">
          {(loading || parentLoading) ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3 px-5 py-3.5 border-b border-[#f3f4f6] bg-white">
                <div className="w-5 h-5 rounded bg-[#e5e7eb] animate-pulse flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="h-3.5 bg-[#e5e7eb] rounded animate-pulse w-3/4 mb-1.5" />
                  <div className="h-3 bg-[#e5e7eb] rounded animate-pulse w-1/2" />
                </div>
              </div>
            ))
          ) : !effectiveProgramId ? (
            <div className="text-center py-12 px-4">
              <p className="text-[13px] text-[#4b5563] font-body">Link a programme to this cohort to see the module pool</p>
            </div>
          ) : allModules.length === 0 ? (
            <div className="text-center py-12 px-4">
              <p className="text-[13px] text-[#4b5563] font-body">No modules in programme</p>
            </div>
          ) : (
            allModules.map(m => {
              const state      = getModuleState(m.id)
              const isExpanded = expandedModuleId === m.id
              const isLoading  = loadingModuleId === m.id
              const lessons    = getLessons(m.id)
              return (
                <div key={m.id} className="border-b border-[#f3f4f6] last:border-0 bg-white">
                  <div className={`flex items-center gap-2.5 px-4 py-3 transition-colors ${
                    state !== 'none' ? 'bg-[#fef9f9]' : 'hover:bg-[#f9fafb]'
                  }`}>
                    {/* 3-state checkbox */}
                    <button
                      onClick={() => toggleModule(m)}
                      className={`w-5 h-5 rounded-[5px] border-2 flex-shrink-0 flex items-center justify-center transition-all ${
                        state === 'full'
                          ? 'bg-[#d51520] border-[#d51520]'
                          : state === 'partial'
                          ? 'bg-white border-[#d51520]'
                          : 'border-[#d1d5db] bg-white hover:border-[#9ca3af]'
                      }`}
                    >
                      {state === 'full' && (
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                          <path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                      {state === 'partial' && (
                        <div className="w-2.5 h-[2px] bg-[#d51520] rounded-full" />
                      )}
                    </button>
                    {/* Title — click to toggle */}
                    <button onClick={() => toggleModule(m)} className="flex-1 min-w-0 text-left">
                      <p className={`text-[13px] font-semibold font-display leading-tight truncate ${
                        state !== 'none' ? 'text-[#d51520]' : 'text-[#111827]'
                      }`}>{m.title}</p>
                      {m.description && (
                        <p className="text-[11px] text-[#6b7280] font-body mt-0.5 truncate">{m.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}</p>
                      )}
                    </button>
                    {/* Expand toggle */}
                    <button
                      onClick={() => toggleExpand(m)}
                      className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6] transition-colors flex-shrink-0"
                    >
                      {isLoading
                        ? <Loading01Icon size={13} className="animate-spin" color="#6b7280" strokeWidth={2} />
                        : isExpanded
                        ? <ArrowDown01Icon  size={13} color="#6b7280" strokeWidth={2} />
                        : <ArrowRight01Icon size={13} color="#9ca3af" strokeWidth={2} />
                      }
                    </button>
                  </div>
                  {/* Expanded lessons */}
                  {isExpanded && (
                    <div className="bg-[#f9fafb] border-t border-[#f3f4f6] px-4 py-2">
                      {isLoading ? (
                        <div className="py-3 pl-11">
                          <div className="h-3 bg-[#e5e7eb] rounded animate-pulse w-1/2 mb-2" />
                          <div className="h-3 bg-[#e5e7eb] rounded animate-pulse w-2/3" />
                        </div>
                      ) : lessons.length === 0 ? (
                        <p className="text-[12px] text-[#9ca3af] font-body py-3 pl-11">No lessons in this module</p>
                      ) : (
                        <div className="py-1">
                          {lessons.map(l => {
                            const checked = selectedLessonIds.has(l.id)
                            return (
                              <button key={l.id} onClick={() => toggleLesson(l.id, m.id)}
                                className="w-full flex items-center gap-2.5 py-2 px-1 rounded-[6px] hover:bg-[#f0f0f2] transition-colors text-left group">
                                <div className={`w-4 h-4 rounded-[4px] border-2 flex-shrink-0 flex items-center justify-center transition-all ml-8 ${
                                  checked ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white group-hover:border-[#9ca3af]'
                                }`}>
                                  {checked && (
                                    <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                                      <path d="M1 3l2 2 4-4" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                </div>
                                <VideoReplayIcon size={11} color={checked ? '#d51520' : '#9ca3af'} strokeWidth={1.5} className="flex-shrink-0" />
                                <span className={`flex-1 text-[12px] font-medium font-body truncate min-w-0 ${checked ? 'text-[#d51520]' : 'text-[#374151]'}`}>
                                  {l.title}
                                </span>
                                {l.content_type && (
                                  <span className="text-[10px] text-[#9ca3af] font-body flex-shrink-0">
                                    {l.content_type}{l.duration ? ` · ${l.duration}m` : ''}
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Right panel: cohort curriculum preview */}
      <div className="flex-1 flex flex-col overflow-hidden bg-white">
        <div className="px-6 py-4 border-b border-[#f3f4f6] flex items-center justify-between flex-shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <BookOpen01Icon size={14} color="#d51520" strokeWidth={1.5} />
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#d51520] font-display">Cohort Curriculum</p>
            </div>
            <p className="text-[12px] text-[#6b7280] font-body">
              {selectedModuleCount} module{selectedModuleCount !== 1 ? 's' : ''} · {selectedLessonIds.size} lesson{selectedLessonIds.size !== 1 ? 's' : ''} selected
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {error && (
              <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body max-w-[200px] truncate">
                <AlertCircleIcon size={12} color="#d51520" strokeWidth={1.5} />{error}
              </p>
            )}
            <button onClick={() => { setMode('read'); setExpandedModuleId(null); setSelectedModuleIds(new Set()); setSelectedLessonIds(new Set()); load() }}
              className="h-9 px-4 rounded-[8px] border border-[#e5e7eb] text-[12px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] transition-colors">
              Cancel
            </button>
            <button onClick={saveCurriculum} disabled={saving}
              className="h-9 px-4 rounded-[8px] bg-[#d51520] text-[12px] font-semibold text-white font-display hover:bg-[#b81119] disabled:opacity-50 flex items-center gap-2 transition-colors">
              {saving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
              Save Curriculum
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {selectedModuleCount === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-14 h-14 rounded-[12px] bg-[#f3f4f6] flex items-center justify-center mb-4">
                <BookOpen01Icon size={24} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#111827] font-display mb-1">No modules selected</p>
              <p className="text-[13px] text-[#6b7280] font-body max-w-[280px]">
                Tick modules and lessons from the programme pool on the left
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {allModules.filter(m => getModuleState(m.id) !== 'none').map((m, idx) => {
                const lessons       = getLessons(m.id)
                const selectedForMe = lessons.filter(l => selectedLessonIds.has(l.id))
                const state         = getModuleState(m.id)
                return (
                  <div key={m.id} className={`rounded-[10px] border px-4 py-3.5 transition-colors ${
                    state === 'full' ? 'border-[#fecdca] bg-[#fef2f2]' : 'border-[#e5e7eb] bg-[#f9fafb]'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-[#d51520] flex items-center justify-center flex-shrink-0">
                        <span className="text-[10px] font-bold text-white font-display">{idx + 1}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-[13px] font-semibold font-display truncate ${
                          state === 'full' ? 'text-[#d51520]' : 'text-[#111827]'
                        }`}>{m.title}</p>
                        <p className="text-[11px] text-[#6b7280] font-body mt-0.5">
                          {selectedForMe.length} of {lessons.length} lesson{lessons.length !== 1 ? 's' : ''} included
                        </p>
                      </div>
                      {state === 'partial' && (
                        <span className="text-[9px] font-bold font-display px-1.5 py-0.5 rounded-[4px] uppercase bg-[#fffbeb] text-[#b45309] border border-[#fde68a] flex-shrink-0">
                          Partial
                        </span>
                      )}
                      {state === 'full' && (
                        <CheckmarkCircle01Icon size={14} color="#d51520" strokeWidth={1.5} className="flex-shrink-0" />
                      )}
                    </div>
                    {state === 'partial' && selectedForMe.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-[#e5e7eb] pl-9 flex flex-col gap-1">
                        {selectedForMe.map(l => (
                          <div key={l.id} className="flex items-center gap-2">
                            <VideoReplayIcon size={11} color="#9ca3af" strokeWidth={1.5} className="flex-shrink-0" />
                            <span className="text-[11px] text-[#374151] font-body truncate">{l.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Add Facilitator Modal ─────────────────────────────────────────────────────
interface AdminUserRaw    { id?: number; userId?: number; name?: string; full_name?: string; firstName?: string; first_name?: string; lastName?: string; last_name?: string; email?: string; role?: string; expertise_area?: string }
interface AdminUserResult { id: number; name: string; email: string; role?: string }

function AddFacilitatorModal({ cohortId, onClose, onAdded }: { cohortId: string; onClose: () => void; onAdded: () => void }) {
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
        const res = await apiClient.get('/experts?page=1&size=100')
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
      <div className="fixed inset-0 bg-black/30 z-[59]" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[60] bg-white rounded-[12px] shadow-[0px_12px_32px_rgba(16,24,40,0.16)] w-[480px] min-h-[520px] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#f3f4f6] flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-bold text-[#111827] font-display">Add Facilitator</h3>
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
                className="w-full h-10 pl-9 pr-3.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body text-[#111827] placeholder:text-[#9ca3af] focus:outline-none focus:border-[#d51520] focus:ring-2 focus:ring-[#d51520]/10"
              />
              {loadingExperts && <Loading01Icon size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin" color="#9ca3af" strokeWidth={2} />}

              {/* Results dropdown — absolutely positioned so it overlays content below */}
              {results.length > 0 && !selected && (
                <div className="absolute top-full left-0 right-0 z-20 mt-1 bg-white border border-[#e5e7eb] rounded-[8px] shadow-[0px_4px_8px_rgba(16,24,40,0.10)] overflow-hidden"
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
                      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[#f9fafb] transition-colors text-left border-b border-[#f3f4f6] last:border-0"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                        <span className="text-[11px] font-bold text-[#d51520] font-display">{getInitials(u.name)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-medium text-[#111827] font-body truncate">{u.name}</p>
                        <p className="text-[11px] text-[#4b5563] font-body truncate">{u.email}</p>
                      </div>
                      {u.role && (
                        <span className="text-[10px] font-semibold text-[#4b5563] bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display flex-shrink-0">{u.role}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected user chip */}
            {selected && (
              <div className="mt-2 flex items-center gap-2 px-3 py-2 bg-[#fef2f2] border border-[#fecdca] rounded-[8px]">
                <div className="w-7 h-7 rounded-full bg-[#d51520] flex items-center justify-center flex-shrink-0">
                  <span className="text-[10px] font-bold text-white font-display">{getInitials(selected.name ?? selected.email)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-[#111827] font-body truncate">{selected.name ?? selected.email}</p>
                  <p className="text-[11px] text-[#4b5563] font-body truncate">{selected.email}</p>
                </div>
                <button onClick={() => { setSelected(null); setQuery('') }} className="text-[#d51520] hover:text-[#b81119]">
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
                  className={`flex-1 h-10 rounded-[8px] text-[13px] font-semibold font-display border transition-colors ${
                    role === r
                      ? 'bg-[#fef2f2] border-[#fecdca] text-[#d51520]'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f9fafb]'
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
          <button onClick={onClose} className="flex-1 h-10 rounded-[8px] border border-[#e5e7eb] text-[13px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] transition-colors">
            Cancel
          </button>
          <button onClick={handleAdd} disabled={!selected || saving}
            className="flex-1 h-10 rounded-[8px] bg-[#d51520] text-[13px] font-semibold text-white font-display hover:bg-[#b81119] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Add Facilitator
          </button>
        </div>
      </div>
    </>
  )
}

// ── Certificate-related shared types ─────────────────────────────────────────
interface AdminCertificateDef {
  id: number
  title?: string; status?: string
  template_url?: string; templateUrl?: string
  cohort_id?: number; cohortId?: number
  program_id?: number; programId?: number
  certificate_type_id?: number; certificateTypeId?: number
  metadata?: { signatories?: string[] }
}
interface CertTypeItem {
  id: number
  name?: string; title?: string
  description?: string; status?: string
  template_url?: string; templateUrl?: string
}
interface SimpleStudent { userId: number; name: string; email: string }

// ── Tab: Certificates ─────────────────────────────────────────────────────────
function CertificatesTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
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
      {[120, 200, 160].map((w, i) => <div key={i} className="h-8 bg-[#f3f4f6] rounded-[8px] animate-pulse" style={{ width: w }} />)}
    </div>
  )

  if (certTypes.length === 0) return (
    <div className="flex flex-col items-center justify-center h-full py-24 text-center px-6">
      <div className="w-16 h-16 rounded-[12px] bg-[#f9fafb] flex items-center justify-center mb-4">
        <Certificate01Icon size={28} color="#d1d5db" strokeWidth={1.5} />
      </div>
      <p className="text-[15px] font-bold text-[#111827] font-display mb-2">No certificate types found</p>
      <p className="text-[13px] text-[#4b5563] font-body max-w-[320px]">
        Create certificate types first in <span className="font-semibold text-[#111827]">Certificates → Certificate Types</span> in the sidebar.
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
          className="h-9 px-3 border border-[#e5e7eb] rounded-[8px] text-[13px] font-body outline-none focus:border-[#d51520] bg-white">
          {certTypes.map(t => <option key={t.id} value={t.id}>{t.name ?? t.title ?? `Type #${t.id}`}</option>)}
        </select>
        <span className="text-[12px] text-[#9ca3af] font-body">{issuedMembers.length} of {members.length} issued</span>
      </div>

      {/* Template URL — required by backend; auto-filled from cert type, editable */}
      <div className="flex flex-col gap-1">
        <label className="text-[12px] font-semibold text-[#374151] font-display">
          Certificate template URL
          <span className="text-[#9ca3af] font-normal ml-1">(auto-filled from type — paste a custom link to override)</span>
        </label>
        <input
          value={certTemplateUrl}
          onChange={e => setCertTemplateUrl(e.target.value)}
          placeholder="Defaults to the portal's built-in template if left empty"
          className="h-9 px-3 border border-[#e5e7eb] rounded-[8px] text-[13px] font-body outline-none focus:border-[#d51520] bg-white w-full"
        />
      </div>

      {successCount !== null && (
        <div className="flex items-center gap-2 px-4 py-3 bg-[#ecfdf3] border border-[#a7f3d0] rounded-[8px]">
          <CheckmarkCircle01Icon size={16} color="#16a34a" strokeWidth={1.5} />
          <p className="text-[13px] font-semibold text-[#027a48] font-display">{successCount} certificate{successCount !== 1 ? 's' : ''} issued successfully</p>
          <button onClick={() => setSuccessCount(null)} className="ml-auto text-[#027a48] hover:text-[#015c37]"><Cancel01Icon size={14} strokeWidth={2} /></button>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-[#fef2f2] border border-[#fecdca] rounded-[8px]">
          <AlertCircleIcon size={14} color="#d51520" strokeWidth={1.5} />
          <p className="text-[13px] text-[#d51520] font-body">{error}</p>
        </div>
      )}

      {/* Already issued */}
      {issuedMembers.length > 0 && (
        <div className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)] overflow-hidden">
          <div className="px-5 py-3 border-b border-[#f3f4f6] bg-[#f9fafb]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280] font-display">
              Issued — {issuedMembers.length} student{issuedMembers.length !== 1 ? 's' : ''}
            </p>
          </div>
          {loadingIssued
            ? Array.from({ length: 3 }).map((_, i) => <div key={i} className="px-5 py-3 border-b border-[#f3f4f6]"><div className="h-4 w-48 bg-[#f3f4f6] rounded animate-pulse" /></div>)
            : issuedMembers.map(m => (
              <div key={m.userId} className="flex items-center gap-3 px-5 py-3 border-b border-[#f3f4f6] last:border-0 bg-[#fafafa]">
                <div className="w-8 h-8 rounded-full bg-[#ecfdf3] flex items-center justify-center flex-shrink-0">
                  <span className="text-[11px] font-bold text-[#027a48] font-display">{getInitials(m.name)}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{m.name}</p>
                  <p className="text-[11px] text-[#4b5563] font-body">{m.email}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Certificate01Icon size={12} color="#16a34a" strokeWidth={1.5} />
                  <span className="text-[10px] font-semibold text-[#027a48] font-display">Issued</span>
                </div>
              </div>
            ))
          }
        </div>
      )}

      {/* Not yet issued */}
      <div className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#f3f4f6] bg-[#f9fafb] flex items-center justify-between">
          <button onClick={toggleAll} disabled={unissuedMembers.length === 0}
            className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6b7280] font-display hover:text-[#d51520] transition-colors disabled:opacity-40">
            <div className={`w-4 h-4 rounded-[4px] border-2 flex items-center justify-center transition-all ${allUnissuedSelected ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white'}`}>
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
            <p className="text-[13px] text-[#9ca3af] font-body">All students have received this certificate.</p>
          </div>
        ) : unissuedMembers.map(m => (
          <button key={m.userId} onClick={() => toggleStudent(m.userId)}
            className={`w-full flex items-center gap-3 px-5 py-3.5 border-b border-[#f3f4f6] last:border-0 text-left transition-colors ${selectedStudents.has(m.userId) ? 'bg-[#fef2f2]' : 'hover:bg-[#fafafa]'}`}>
            <div className={`w-5 h-5 rounded-[5px] border-2 flex items-center justify-center flex-shrink-0 transition-all ${selectedStudents.has(m.userId) ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white'}`}>
              {selectedStudents.has(m.userId) && <svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </div>
            <div className="w-8 h-8 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
              <span className="text-[11px] font-bold text-[#d51520] font-display">{getInitials(m.name)}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{m.name}</p>
              <p className="text-[11px] text-[#4b5563] font-body">{m.email}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Issue footer */}
      {selectedStudents.size > 0 && (
        <div className="sticky bottom-0 bg-white border border-[#eaecf0] rounded-[10px] shadow-[0px_4px_8px_rgba(16,24,40,0.10)] px-5 py-4 flex items-center justify-between gap-4">
          <p className="text-[13px] font-body text-[#374151]">
            Issue <span className="font-semibold text-[#111827]">{selectedTypeName}</span> to <span className="font-semibold text-[#111827]">{selectedStudents.size}</span> student{selectedStudents.size !== 1 ? 's' : ''}
          </p>
          <button onClick={handleIssue} disabled={issuing}
            className="flex items-center gap-2 h-10 px-5 bg-[#d51520] text-white rounded-[8px] text-[13px] font-semibold font-display hover:bg-[#b81119] disabled:opacity-50 transition-colors">
            {issuing && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Issue {selectedStudents.size} Certificate{selectedStudents.size !== 1 ? 's' : ''}
          </button>
        </div>
      )}
    </div>
  )
}

// ── Tab: People (merged Members + Enrollments) ────────────────────────────────
function PeopleTab({ cohortId }: { cohortId: string }) {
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
    'COMPLETED':    'bg-[#ecfdf3] text-[#027a48]',
    'IN PROGRESS':  'bg-[#eff6ff] text-[#1d4ed8]',
    'NOT STARTED':  'bg-[#f3f4f6] text-[#4b5563]',
  }
  const STATUS_STYLE: Record<string, string> = {
    ENROLLED:   'bg-[#ecfdf3] text-[#027a48]',
    ACTIVE:     'bg-[#ecfdf3] text-[#027a48]',
    PENDING:    'bg-[#fffbeb] text-[#b45309]',
    CANCELLED:  'bg-[#fef2f2] text-[#d51520]',
  }
  const ROLE_STYLE: Record<string, string> = {
    STUDENT:     'bg-[#ecfdf3] text-[#027a48]',
    INSTRUCTOR:  'bg-[#eff6ff] text-[#1d4ed8]',
    ADMIN:       'bg-[#fef2f2] text-[#d51520]',
    TEAM_LEAD:   'bg-[#fffbeb] text-[#b45309]',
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
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9ca3af]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="w-full h-9 pl-8 pr-3 rounded-[8px] border border-[#e5e7eb] text-[13px] text-[#111827] font-body outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
          />
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <p className="text-[12px] text-[#9ca3af] font-body">{rows.length} member{rows.length !== 1 ? 's' : ''}</p>
          <button onClick={() => setShowAddFacilitator(true)}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] text-white rounded-[8px] text-[12px] font-semibold font-display hover:bg-[#b81119] transition-colors">
            <UserAdd01Icon size={14} color="white" strokeWidth={1.5} />
            Add Facilitator
          </button>
        </div>
      </div>
      <div className="px-6 pb-4 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-[#f9fafb] border-b border-[#f3f4f6]">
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
                  <p className="text-[13px] font-semibold text-[#111827] font-display">{r.name}</p>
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
                    isTeam(r.enrollmentType) ? 'bg-[#fffbeb] text-[#b45309]' : 'bg-[#f3f4f6] text-[#4b5563]'
                  }`}>
                    {r.enrollmentType}
                  </span>
                </td>
                <td className="px-4 py-3.5 text-center">
                  <span className="text-[13px] font-semibold text-[#111827] font-display">{r.seats}</span>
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
          className="fixed inset-0 bg-black/20 z-[49]"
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
            <div className="px-6 pt-6 pb-5 border-b border-[#f3f4f6] flex-shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4">
                  {/* Avatar */}
                  <div className="w-14 h-14 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                    <span className="text-[18px] font-bold text-[#d51520] font-display">
                      {getInitials(selectedPerson.name)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[16px] font-bold text-[#111827] font-display leading-tight">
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
                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[#f3f4f6] transition-colors flex-shrink-0 mt-0.5"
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
                      isTeam(selectedPerson.enrollmentType) ? 'bg-[#fffbeb] text-[#b45309]' : 'bg-[#f3f4f6] text-[#4b5563]'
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
                    <div className="w-8 h-8 rounded-[8px] bg-[#fffbeb] flex items-center justify-center flex-shrink-0">
                      <Building01Icon size={14} color="#b45309" strokeWidth={1.5} />
                    </div>
                    <p className="text-[14px] font-semibold text-[#111827] font-display">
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
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-[8px] border transition-colors cursor-pointer ${
                          t.key === selectedPerson.key
                            ? 'border-[#d51520] bg-[#fef2f2]'
                            : 'border-[#f3f4f6] bg-[#f9fafb] hover:bg-[#f3f4f6]'
                        }`}
                        onClick={() => setSelectedPerson(t)}
                      >
                        <div className="w-8 h-8 rounded-full bg-[#e5e7eb] flex items-center justify-center flex-shrink-0">
                          <span className="text-[11px] font-bold text-[#374151] font-display">
                            {getInitials(t.name)}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-[13px] font-semibold font-display truncate ${
                            t.key === selectedPerson.key ? 'text-[#d51520]' : 'text-[#111827]'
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
                        <span className={`flex-shrink-0 text-[9px] font-bold font-display px-1.5 py-0.5 rounded-[4px] uppercase tracking-wide ${
                          isTeam(t.enrollmentType) && t.enrollmentType !== 'TEAM MEMBER' && t.enrollmentType !== 'TEAM_MEMBER'
                            ? 'bg-[#fffbeb] text-[#b45309]'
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

// ── Tab: Reviews — form builder ────────────────────────────────────────────────
interface AdminReviewForm {
  id: number
  title?: string
  description?: string
  form_stage?: string;   formStage?: string
  review_target?: string; reviewTarget?: string
  status?: string
  is_anonymous?: boolean
  allow_multiple_submissions?: boolean
  available_from?: string; availableFrom?: string
  available_until?: string; availableUntil?: string
  program_id?: number; programId?: number
  cohort_id?: number;  cohortId?: number
  questions?: AdminReviewQuestion[]
  question_count?: number; questionCount?: number
}
interface AdminReviewQuestion {
  id: number
  question_text?: string; questionText?: string
  question_type?: string; questionType?: string
  is_required?: boolean;  isRequired?: boolean
  display_order?: number; displayOrder?: number
  configuration?: { minimum?: number; maximum?: number }
  option_values?: { options?: { value: string; label?: string; numericScore?: number }[] }
  optionValues?:  { options?: { value: string; label?: string; numericScore?: number }[] }
  status?: string
}
interface AnswerEntry {
  answer_value?: unknown
  user_id?: number; userId?: number
  user?: { id?: number; name?: string; first_name?: string; firstName?: string; last_name?: string; lastName?: string; email?: string }
  created_at?: string; createdAt?: string
}
interface QuestionAnalytics {
  answer_count?: number; answerCount?: number
  average_numeric_value?: number; averageNumericValue?: number
  numeric_answer_count?: number
  answers?: AnswerEntry[]
  distribution?: Record<string, number>
}

interface SubmissionEntry {
  id: number
  calculated_rating?: number; calculatedRating?: number
  submitted_at?: string;      submittedAt?: string
  respondent?: { user_id: number; name: string; email: string }
}
interface RespondentAnswer {
  question: {
    id: number
    question_text?: string;  questionText?: string
    question_type?: string;  questionType?: string
    configuration?: { minimum?: number; maximum?: number }
    option_values?: { options?: { value: string; label?: string }[] }
    optionValues?:  { options?: { value: string; label?: string }[] }
  }
  answer_id?: number
  answer_value: unknown
  numeric_value?: number; numericValue?: number
  answered_at?: string;   answeredAt?: string
}
interface RespondentSubmissionData {
  review_form?: { id: number; title?: string }
  respondent?: { user_id: number; name: string; email: string }
  submission_count?: number
  submissions?: Array<{
    id: number
    calculated_rating?: number
    submitted_at?: string
    answers: RespondentAnswer[]
  }>
}
// answer shape returned by the submissions endpoint questions[].answers[]
interface GroupedAnswer {
  answer_id?: number;    answerId?: number
  submission_id?: number
  respondent?: { user_id: number; name: string; email?: string }
  answer_value?: unknown
  numeric_value?: number; numericValue?: number
  submitted_at?: string;  submittedAt?: string
}

const FORM_STAGES = ['START_PROGRAM', 'MID_PROGRAM', 'END_OF_PROGRAM', 'AFTER_SESSION', 'CUSTOM']
const QUESTION_TYPES = ['RATING', 'TEXT', 'TEXTAREA', 'RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT', 'YES_NO', 'YES_NO_MAYBE']

// Question option editor (for choice-type questions)
function OptionEditor({ opts, onChange }: {
  opts: { value: string; label?: string }[]
  onChange: (opts: { value: string; label?: string }[]) => void
}) {
  function addOpt() { onChange([...opts, { value: '', label: '' }]) }
  function removeOpt(i: number) { onChange(opts.filter((_, j) => j !== i)) }
  function updateOpt(i: number, field: 'value' | 'label', v: string) {
    onChange(opts.map((o, j) => j === i ? { ...o, [field]: v } : o))
  }
  return (
    <div className="flex flex-col gap-2 mt-2">
      {opts.map((opt, i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={opt.value} onChange={e => updateOpt(i, 'value', e.target.value)}
            placeholder="Value (e.g. YES)"
            className="flex-1 h-8 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520]" />
          <input value={opt.label ?? ''} onChange={e => updateOpt(i, 'label', e.target.value)}
            placeholder="Label (optional)"
            className="flex-1 h-8 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520]" />
          <button onClick={() => removeOpt(i)}
            className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#fef2f2] flex-shrink-0">
            <Delete01Icon size={13} color="#d51520" strokeWidth={1.5} />
          </button>
        </div>
      ))}
      <button onClick={addOpt}
        className="flex items-center gap-1.5 text-[12px] font-semibold text-[#d51520] font-display hover:underline w-fit mt-1">
        <Add01Icon size={12} strokeWidth={2} />
        Add option
      </button>
    </div>
  )
}

const REVIEW_TARGETS = ['PROGRAM', 'FACILITATOR']

// Question modal (create/edit)
function QuestionModal({ formId, question, defaultReviewTarget, onClose, onSaved }: {
  formId: number
  question: AdminReviewQuestion | null
  defaultReviewTarget?: string
  onClose: () => void
  onSaved: () => void
}) {
  const [text,          setText]          = useState(question?.question_text ?? question?.questionText ?? '')
  const [type,          setType]          = useState(question?.question_type ?? question?.questionType ?? 'RATING')
  const [required,      setRequired]      = useState(question?.is_required  ?? question?.isRequired  ?? true)
  const [order,         setOrder]         = useState(question?.display_order ?? question?.displayOrder ?? 1)
  const [reviewTarget,  setReviewTarget]  = useState(defaultReviewTarget ?? 'PROGRAM')
  const [rMin,          setRMin]          = useState(question?.configuration?.minimum ?? 1)
  const [rMax,          setRMax]          = useState(question?.configuration?.maximum ?? 5)
  const [opts,          setOpts]          = useState<{ value: string; label?: string }[]>(
    (question?.option_values ?? question?.optionValues)?.options ?? []
  )
  const [saving,    setSaving]    = useState(false)
  const [error,     setError]     = useState('')

  const needsOptions = ['RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT'].includes(type)

  async function save() {
    if (!text.trim()) { setError('Question text is required.'); return }
    if (!reviewTarget) { setError('Review target is required.'); return }
    setSaving(true); setError('')
    // Send both camelCase and snake_case so backend accepts either mapping
    const payload: Record<string, unknown> = {
      questionText:  text.trim(),   question_text:  text.trim(),
      questionType:  type,          question_type:  type,
      reviewTarget:  reviewTarget,  review_target:  reviewTarget,
      is_required:   required,
      displayOrder:  order,         display_order:  order,
      status:        'ACTIVE',
    }
    if (type === 'RATING') payload.configuration = { minimum: rMin, maximum: rMax }
    if (needsOptions) {
      const filteredOpts = opts.filter(o => o.value.trim()).map(o => ({ value: o.value.trim(), label: o.label?.trim() || o.value.trim() }))
      if (filteredOpts.length === 0) { setError('Add at least one answer option.'); setSaving(false); return }
      payload.optionValues  = { options: filteredOpts }
      payload.option_values = { options: filteredOpts }
    }

    try {
      if (question) {
        await apiClient.put(`/admin/review-questions/${question.id}`, payload)
      } else {
        await apiClient.post(`/admin/review-forms/${formId}/questions`, payload)
      }
      onSaved()
    } catch (e) { setError(getApiError(e)) } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[520px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-[#111827] font-display">{question ? 'Edit Question' : 'Add Question'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          {/* Question text */}
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Question text <span className="text-[#d51520]">*</span></label>
            <textarea value={text} onChange={e => { setText(e.target.value); setError('') }} rows={3}
              placeholder="e.g. How clear were the facilitator's explanations?"
              className="w-full border border-[#e5e7eb] rounded-[6px] px-3 py-2 text-[13px] font-body resize-none focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          {/* Type + Review Target row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Question type</label>
              <select value={type} onChange={e => setType(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:border-[#d51520] bg-white">
                {QUESTION_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Review target <span className="text-[#d51520]">*</span></label>
              <select value={reviewTarget} onChange={e => setReviewTarget(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:border-[#d51520] bg-white">
                {REVIEW_TARGETS.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
          </div>
          {/* Display order */}
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Display order</label>
            <input type="number" value={order} onChange={e => setOrder(Number(e.target.value))} min={1}
              className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:border-[#d51520]" />
          </div>
          {/* Rating config */}
          {type === 'RATING' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Minimum</label>
                <input type="number" value={rMin} onChange={e => setRMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:border-[#d51520]" />
              </div>
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Maximum</label>
                <input type="number" value={rMax} onChange={e => setRMax(Number(e.target.value))}
                  className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:border-[#d51520]" />
              </div>
            </div>
          )}
          {/* Choice options */}
          {needsOptions && (
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-0.5">Answer options <span className="text-[#d51520]">*</span></label>
              <OptionEditor opts={opts} onChange={setOpts} />
            </div>
          )}
          {/* Required toggle */}
          <label className="flex items-center gap-2.5 cursor-pointer">
            <div onClick={() => setRequired(v => !v)}
              className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${required ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${required ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[13px] text-[#374151] font-body">Required question</span>
          </label>
          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-[#f3f4f6] flex items-center justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {question ? 'Save changes' : 'Add question'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Form modal (create/edit the review form itself)
function FormModal({ cohortId, programId, form, onClose, onSaved }: {
  cohortId: string; programId: number | null
  form: AdminReviewForm | null
  onClose: () => void; onSaved: () => void
}) {
  const [title,   setTitle]   = useState(form?.title ?? '')
  const [desc,    setDesc]    = useState(form?.description ?? '')
  const [stage,   setStage]   = useState(form?.form_stage ?? form?.formStage ?? 'END_OF_PROGRAM')
  const [status,  setStatus]  = useState(form?.status ?? 'ACTIVE')
  const [anon,    setAnon]    = useState(form?.is_anonymous ?? false)
  const [multi,   setMulti]   = useState(form?.allow_multiple_submissions ?? false)
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  const [from,    setFrom]    = useState((form?.available_from ?? form?.availableFrom) ? (form?.available_from ?? form?.availableFrom ?? '').slice(0, 16) : (form ? '' : nowLocal))
  const [until,   setUntil]   = useState((form?.available_until ?? form?.availableUntil ?? '').slice(0, 16))
  const [saving,  setSaving]  = useState(false)
  const [error,   setError]   = useState('')

  async function save() {
    if (!title.trim()) { setError('Title is required.'); return }
    setSaving(true); setError('')
    // Resolve programId — editing form may have it even when parent state is null
    const pid = programId ?? form?.program_id ?? form?.programId ?? null
    if (!pid) { setError('Programme ID could not be resolved. Please try again.'); return }
    const payload: Record<string, unknown> = {
      title: title.trim(), description: desc.trim() || undefined,
      formStage: stage, form_stage: stage, status,
      is_anonymous: anon, isAnonymous: anon,
      allowMultipleSubmissions: multi, allow_multiple_submissions: multi,
      cohortId: Number(cohortId), cohort_id: Number(cohortId),
      programId: pid, program_id: pid,
      ...(from  ? { availableFrom: new Date(from).toISOString(), available_from: new Date(from).toISOString() } : {}),
      ...(until ? { availableUntil: new Date(until).toISOString(), available_until: new Date(until).toISOString() } : {}),
    }
    try {
      if (form) { await apiClient.put(`/admin/review-forms/${form.id}`, payload) }
      else      { await apiClient.post('/admin/review-forms', payload) }
      onSaved()
    } catch (e) { setError(getApiError(e)) } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[480px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-[#111827] font-display">{form ? 'Edit Review Form' : 'Create Review Form'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Title <span className="text-[#d51520]">*</span></label>
            <input value={title} onChange={e => { setTitle(e.target.value); setError('') }}
              placeholder="e.g. End-of-programme review"
              className="w-full h-10 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          <div>
            <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Description</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2}
              placeholder="Brief intro shown to students before they start"
              className="w-full border border-[#e5e7eb] rounded-[6px] px-3 py-2 text-[13px] font-body resize-none focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Form stage</label>
              <select value={stage} onChange={e => setStage(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520] bg-white">
                {FORM_STAGES.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Status</label>
              <select value={status} onChange={e => setStatus(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520] bg-white">
                <option value="ACTIVE">Active</option>
                <option value="DRAFT">Draft</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Available from</label>
              <input type="datetime-local" value={from} onChange={e => setFrom(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520]" />
              <p className="text-[10px] text-[#9ca3af] font-body mt-1">Students only see this form after this date</p>
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Available until</label>
              <input type="datetime-local" value={until} onChange={e => setUntil(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body focus:outline-none focus:border-[#d51520]" />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <div onClick={() => setAnon(v => !v)}
                className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${anon ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${anon ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-[13px] text-[#374151] font-body">Anonymous responses</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <div onClick={() => setMulti(v => !v)}
                className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${multi ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`}>
                <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${multi ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-[13px] text-[#374151] font-body">Allow multiple submissions</span>
            </label>
          </div>
          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-[#f3f4f6] flex items-center justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {form ? 'Save changes' : 'Create form'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Analytics panel for a single question
function QuestionAnalyticsPanel({
  question, cohortId, onClose,
}: { question: AdminReviewQuestion; cohortId: string; onClose: () => void }) {
  const [data,    setData]    = useState<QuestionAnalytics | null>(null)
  const [members, setMembers] = useState<Record<number, string>>({}) // userId → displayName
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchData = apiClient.get(`/admin/review-questions/${question.id}/answers`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        setData(raw?.data ?? raw)
      })
      .catch(() => {})

    const fetchMembers = apiClient.get(`/admin/cohorts/${cohortId}/members?size=200`)
      .then(res => {
        const d = unwrap<{ members?: Member[] }>(res.data)
        const map: Record<number, string> = {}
        ;(Array.isArray(d?.members) ? d.members : []).forEach(m => {
          const uid = m.user?.id
          if (!uid) return
          const fn = (m.user as { firstName?: string; first_name?: string })?.firstName
            ?? (m.user as { firstName?: string; first_name?: string })?.first_name ?? ''
          const ln = (m.user as { lastName?: string; last_name?: string })?.lastName
            ?? (m.user as { lastName?: string; last_name?: string })?.last_name ?? ''
          const fullName = `${fn} ${ln}`.trim()
          const nameFromUser = (m.user as { name?: string })?.name ?? fullName
          const name = nameFromUser || (m.user?.email ?? `User #${uid}`)
          map[uid] = name
        })
        setMembers(map)
      })
      .catch(() => {})

    Promise.allSettled([fetchData, fetchMembers]).finally(() => setLoading(false))
  }, [question.id, cohortId])

  // Render a single answer value in a human-readable way
  function renderValue(val: unknown, qType: string): string {
    if (val === null || val === undefined) return '—'
    if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : '—'
    if (typeof val === 'number') {
      if (qType === 'RATING') return `${val} / ${question.configuration?.maximum ?? 5}`
      return String(val)
    }
    return String(val) || '—'
  }

  function getStudentName(entry: AnswerEntry): string {
    // Try embedded user object first
    if (entry.user) {
      const u = entry.user
      const fn = (u as { firstName?: string; first_name?: string }).firstName
        ?? (u as { firstName?: string; first_name?: string }).first_name ?? ''
      const ln = (u as { lastName?: string; last_name?: string }).lastName
        ?? (u as { lastName?: string; last_name?: string }).last_name ?? ''
      const uFullName = `${fn} ${ln}`.trim()
      const uNameFromObj = (u as { name?: string }).name ?? uFullName
      return uNameFromObj || (u.email ?? 'Anonymous')
    }
    const uid = entry.user_id ?? entry.userId
    if (uid && members[uid]) return members[uid]
    if (uid) return `Student #${uid}`
    return 'Anonymous'
  }

  function getInitialsFromName(name: string): string {
    const parts = name.trim().split(' ').filter(Boolean)
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }

  const qType = (question.question_type ?? question.questionType ?? '').toUpperCase()
  const answers = data?.answers ?? []
  const totalCount = data?.answer_count ?? data?.answerCount ?? answers.length
  const avgScore   = data?.average_numeric_value ?? data?.averageNumericValue

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-[0px_12px_16px_-4px_rgba(16,24,40,0.08)] w-full max-w-[560px] max-h-[88vh] flex flex-col">

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-[#f3f4f6] gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9ca3af] font-display mb-1">
              {qType.replace(/_/g, ' ')} question
            </p>
            <h3 className="text-[14px] font-bold text-[#111827] font-display leading-snug">
              {question.question_text ?? question.questionText ?? 'Question'}
            </h3>
          </div>
          <button onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6] flex-shrink-0 mt-0.5">
            <Cancel01Icon size={15} color="#6b7280" strokeWidth={1.5} />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
          </div>
        ) : !data ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-6">
            <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No responses yet</p>
            <p className="text-[13px] text-[#4b5563] font-body">Students haven&apos;t answered this question.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">

            {/* Aggregate stats */}
            <div className="px-6 py-5 border-b border-[#f3f4f6]">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#f9fafb] rounded-[8px] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7280] font-display mb-1">Total responses</p>
                  <p className="text-[28px] font-bold text-[#111827] font-display leading-none">{totalCount}</p>
                </div>
                {avgScore != null && (
                  <div className="bg-[#f9fafb] rounded-[8px] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7280] font-display mb-1">Average score</p>
                    <p className="text-[28px] font-bold text-[#111827] font-display leading-none">
                      {avgScore.toFixed(1)}
                      <span className="text-[14px] font-medium text-[#9ca3af] ml-1">/ {question.configuration?.maximum ?? 5}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Distribution */}
              {data.distribution && Object.keys(data.distribution).length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7280] font-display mb-3">Distribution</p>
                  {Object.entries(data.distribution).map(([key, count]) => {
                    const total = Object.values(data.distribution!).reduce((a, b) => a + b, 0)
                    const pct = total > 0 ? Math.round((count / total) * 100) : 0
                    return (
                      <div key={key} className="flex items-center gap-3 mb-2">
                        <span className="text-[12px] font-medium text-[#374151] font-body w-28 truncate shrink-0">{key}</span>
                        <div className="flex-1 h-2 bg-[#f3f4f6] rounded-full overflow-hidden">
                          <div className="h-2 bg-[#d51520] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[11px] text-[#9ca3af] font-body w-12 text-right shrink-0">{count} ({pct}%)</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Individual responses */}
            <div className="px-6 pt-4 pb-2">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7280] font-display mb-3">
                Individual responses{answers.length > 0 ? ` — ${answers.length}` : ''}
              </p>
            </div>

            {answers.length === 0 ? (
              <div className="px-6 pb-6">
                <p className="text-[13px] text-[#9ca3af] font-body">No individual response data returned by the API.</p>
              </div>
            ) : (
              <div className="pb-4">
                {answers.map((entry, i) => {
                  const name    = getStudentName(entry)
                  const initials = getInitialsFromName(name)
                  const isAnon  = !entry.user_id && !entry.userId && !entry.user
                  const val     = renderValue(entry.answer_value, qType)
                  const isNumeric = typeof entry.answer_value === 'number'
                  const max = question.configuration?.maximum ?? 5

                  return (
                    <div key={i}
                      className="flex items-start gap-3 px-6 py-3.5 border-b border-[#f9fafb] last:border-0 hover:bg-[#fafafa] transition-colors">
                      {/* Avatar */}
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                        isAnon ? 'bg-[#f3f4f6]' : 'bg-[#fef2f2]'
                      }`}>
                        <span className={`text-[10px] font-bold font-display ${
                          isAnon ? 'text-[#9ca3af]' : 'text-[#d51520]'
                        }`}>
                          {isAnon ? '?' : initials}
                        </span>
                      </div>

                      {/* Name */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-[#111827] font-display leading-tight">{name}</p>
                        {(entry.created_at ?? entry.createdAt) && (
                          <p className="text-[11px] text-[#9ca3af] font-body mt-0.5">
                            {new Date(entry.created_at ?? entry.createdAt ?? '').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        )}
                      </div>

                      {/* Answer */}
                      <div className="flex-shrink-0 text-right max-w-[180px]">
                        {qType === 'RATING' && isNumeric ? (
                          <div className="flex items-center gap-1 justify-end">
                            {Array.from({ length: max }, (_, n) => (
                              <div key={n} className={`w-4 h-4 rounded-[3px] ${
                                n < (entry.answer_value as number)
                                  ? 'bg-[#d51520]'
                                  : 'bg-[#f3f4f6]'
                              }`} />
                            ))}
                            <span className="text-[12px] font-bold text-[#111827] font-display ml-1">
                              {entry.answer_value as number}
                            </span>
                          </div>
                        ) : Array.isArray(entry.answer_value) ? (
                          <div className="flex flex-wrap gap-1 justify-end">
                            {(entry.answer_value as string[]).map((v, vi) => (
                              <span key={vi} className="text-[11px] font-medium text-[#374151] bg-[#f3f4f6] px-2 py-0.5 rounded-[4px] font-body">
                                {v}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[13px] font-medium text-[#111827] font-body text-right leading-snug">{val}</p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

          </div>
        )}
      </div>
    </div>
  )
}

function ReviewsTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
  const [forms,         setForms]         = useState<AdminReviewForm[]>([])
  const [loading,       setLoading]       = useState(true)
  const [selectedForm,  setSelectedForm]  = useState<AdminReviewForm | null>(null)
  const [formQuestions, setFormQuestions] = useState<AdminReviewQuestion[]>([])
  const [loadingQs,     setLoadingQs]     = useState(false)
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingForm,   setEditingForm]   = useState<AdminReviewForm | null>(null)
  const [showQModal,    setShowQModal]    = useState(false)
  const [editingQ,      setEditingQ]      = useState<AdminReviewQuestion | null>(null)
  const [deleteFormId,  setDeleteFormId]  = useState<number | null>(null)
  const [deleting,      setDeleting]      = useState(false)
  const [analyticsQ,    setAnalyticsQ]    = useState<AdminReviewQuestion | null>(null)
  const [deleteQId,     setDeleteQId]     = useState<number | null>(null)
  const [detailTab,     setDetailTab]     = useState<'questions' | 'responses'>('questions')
  // Responses tab state — keyed by question ID
  const [questionAnswers,    setQuestionAnswers]    = useState<Record<number, GroupedAnswer[]>>({})
  const [loadingRes,         setLoadingRes]         = useState(false)
  const [resError,           setResError]           = useState<string | null>(null)
  const [expandedQs,         setExpandedQs]         = useState<Set<number>>(new Set())
  // Two-mode state
  const [responseMode,       setResponseMode]       = useState<'grouped' | 'individual'>('grouped')
  const [submissions,        setSubmissions]        = useState<SubmissionEntry[]>([])
  const [selectedRespondent, setSelectedRespondent] = useState<SubmissionEntry | null>(null)
  const [respondentData,     setRespondentData]     = useState<RespondentSubmissionData | null>(null)
  const [loadingIndividual,  setLoadingIndividual]  = useState(false)

  function loadForms() {
    setLoading(true)
    const params = new URLSearchParams({ cohortId, size: '50' })
    if (programId) params.set('programId', String(programId))
    apiClient.get(`/admin/review-forms?${params}`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const inner = raw?.data ?? raw
        const list: AdminReviewForm[] = Array.isArray(inner)                   ? inner
          : Array.isArray(inner?.review_forms) ? inner.review_forms
          : Array.isArray(inner?.forms)        ? inner.forms
          : Array.isArray(inner?.content)      ? inner.content
          : []
        setForms(list)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadForms() }, [cohortId, programId]) // eslint-disable-line react-hooks/exhaustive-deps

  function loadResponses(questions: AdminReviewQuestion[]) {
    if (!selectedForm) return
    setLoadingRes(true); setResError(null)
    setQuestionAnswers({}); setSubmissions([])
    setSelectedRespondent(null); setRespondentData(null); setResponseMode('grouped')
    apiClient.get(`/admin/review-forms/${selectedForm.id}/submissions?status=SUBMITTED&size=100`)
      .then(res => {
        const raw   = res.data?.data ?? res.data
        const inner = raw?.data ?? raw
        // Respondents list (for individual mode)
        const subs: SubmissionEntry[] = Array.isArray(inner?.submissions) ? inner.submissions : []
        setSubmissions(subs)
        // questions[].answers[] (for grouped mode)
        const apiQs: Array<{ id: number; answers?: GroupedAnswer[] }> =
          Array.isArray(inner?.questions) ? inner.questions : []
        const map: Record<number, GroupedAnswer[]> = {}
        apiQs.forEach(q => { map[q.id] = Array.isArray(q.answers) ? q.answers : [] })
        questions.forEach(q => { if (!(q.id in map)) map[q.id] = [] })
        setQuestionAnswers(map)
        const withAnswers = new Set(
          Object.entries(map).filter(([, v]) => v.length > 0).map(([k]) => Number(k))
        )
        setExpandedQs(withAnswers)
      })
      .catch(err => setResError(getApiError(err)))
      .finally(() => setLoadingRes(false))
  }

  function loadIndividualAnswers(submission: SubmissionEntry) {
    if (!selectedForm || !submission.respondent?.user_id) return
    setSelectedRespondent(submission)
    setLoadingIndividual(true)
    setRespondentData(null)
    apiClient.get(`/admin/review-forms/${selectedForm.id}/users/${submission.respondent.user_id}/submissions?status=SUBMITTED`)
      .then(res => {
        const raw  = res.data?.data ?? res.data
        const data: RespondentSubmissionData = raw?.data ?? raw
        setRespondentData(data)
      })
      .catch(() => setRespondentData(null))
      .finally(() => setLoadingIndividual(false))
  }

  function loadFormDetail(form: AdminReviewForm) {
    setDetailTab('questions'); setExpandedQs(new Set()); setQuestionAnswers({})
    setSelectedForm(form); setLoadingQs(true)
    apiClient.get(`/admin/review-forms/${form.id}`)
      .then(res => {
        const raw = res.data?.data ?? res.data
        const data: AdminReviewForm = raw?.data ?? raw
        const qs: AdminReviewQuestion[] = Array.isArray(data?.questions)
          ? [...data.questions].sort((a, b) => (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0))
          : []
        setFormQuestions(qs)
        const enriched = data ?? form
        setSelectedForm(enriched)
        // sync question count back into the forms list
        setForms(prev => prev.map(f => f.id === form.id
          ? { ...f, question_count: qs.length, questionCount: qs.length }
          : f
        ))
      })
      .catch(() => {})
      .finally(() => setLoadingQs(false))
  }

  async function deleteForm() {
    if (!deleteFormId) return
    setDeleting(true)
    try {
      await apiClient.delete(`/admin/review-forms/${deleteFormId}`)
      setDeleteFormId(null)
      if (selectedForm?.id === deleteFormId) setSelectedForm(null)
      loadForms()
    } catch { } finally { setDeleting(false) }
  }

  async function deleteQuestion() {
    if (!deleteQId) return
    setDeleting(true)
    try {
      await apiClient.delete(`/admin/review-questions/${deleteQId}`)
      setDeleteQId(null)
      if (selectedForm) loadFormDetail(selectedForm)
    } catch { } finally { setDeleting(false) }
  }

  // ── Forms list view ────────────────────────────────────────────────────────
  if (!selectedForm) {
    return (
      <div className="flex flex-col h-full">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <div>
            <p className="text-[14px] font-bold text-[#111827] font-display">Review Forms</p>
            <p className="text-[12px] text-[#4b5563] font-body mt-0.5">{forms.length} form{forms.length !== 1 ? 's' : ''} for this cohort</p>
          </div>
          <button onClick={() => { setEditingForm(null); setShowFormModal(true) }}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] transition-colors">
            <Add01Icon size={14} strokeWidth={2} />
            Create form
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
          </div>
        ) : forms.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6">
            <div className="w-14 h-14 rounded-[12px] bg-[#f9fafb] flex items-center justify-center mb-4">
              <MessageQuestionIcon size={24} color="#d1d5db" strokeWidth={1.5} />
            </div>
            <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No review forms yet</p>
            <p className="text-[13px] text-[#4b5563] font-body max-w-[280px]">
              Create your first review form. Students will answer it as part of the curriculum.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {forms.map(f => {
              const stage = (f.form_stage ?? f.formStage ?? '').replace(/_/g, ' ')
              const qCount = f.question_count ?? f.questionCount ?? f.questions?.length ?? 0
              const isActive = (f.status ?? '').toUpperCase() === 'ACTIVE'
              return (
                <div key={f.id}
                  className="flex items-center gap-4 px-6 py-4 border-b border-[#f3f4f6] hover:bg-[#fafafa] transition-colors cursor-pointer"
                  onClick={() => loadFormDetail(f)}>
                  <div className="w-10 h-10 rounded-[8px] bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                    <MessageQuestionIcon size={18} color="#d51520" strokeWidth={1.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{f.title ?? 'Untitled Form'}</p>
                    <p className="text-[11px] text-[#4b5563] font-body mt-0.5">
                      {stage.toLowerCase() || 'No stage'} · {qCount} question{qCount !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full flex-shrink-0 ${
                    isActive ? 'bg-[#ecfdf3] text-[#027a48]' : 'bg-[#f3f4f6] text-[#6b7280]'
                  }`}>
                    {f.status ?? 'DRAFT'}
                  </span>
                  <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    <button onClick={() => { setEditingForm(f); setShowFormModal(true) }}
                      className="w-8 h-8 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
                      <PencilEdit01Icon size={14} color="#4b5563" strokeWidth={1.5} />
                    </button>
                    <button onClick={() => setDeleteFormId(f.id)}
                      className="w-8 h-8 flex items-center justify-center rounded-[6px] hover:bg-[#fef2f2]">
                      <Delete01Icon size={14} color="#d51520" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Form modal */}
        {showFormModal && (
          <FormModal cohortId={cohortId} programId={programId}
            form={editingForm}
            onClose={() => setShowFormModal(false)}
            onSaved={() => { setShowFormModal(false); loadForms() }}
          />
        )}

        {/* Delete confirm */}
        {deleteFormId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
            <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[360px] p-6">
              <p className="text-[15px] font-bold text-[#111827] font-display mb-2">Delete form?</p>
              <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently delete the form and all its questions.</p>
              <div className="flex items-center justify-end gap-2">
                <button onClick={() => setDeleteFormId(null)} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
                <button onClick={deleteForm} disabled={deleting}
                  className="flex items-center gap-2 h-9 px-5 bg-[#d51520] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50">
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

  // ── Form detail / question builder ─────────────────────────────────────────
  return (
    <div className="flex flex-col h-full">
      {/* Detail header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[#f3f4f6]">
        <button onClick={() => setSelectedForm(null)}
          className="w-8 h-8 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6] flex-shrink-0">
          <ArrowLeft01Icon size={16} color="#4b5563" strokeWidth={1.5} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-[#111827] font-display truncate">{selectedForm.title}</p>
          <p className="text-[11px] text-[#4b5563] font-body mt-0.5">
            {(selectedForm.form_stage ?? selectedForm.formStage ?? '').replace(/_/g, ' ').toLowerCase() || 'No stage'}
            {' · '}{formQuestions.length} question{formQuestions.length !== 1 ? 's' : ''}
          </p>
        </div>
        {detailTab === 'questions' && (
          <button onClick={() => { setEditingQ(null); setShowQModal(true) }}
            className="flex items-center gap-2 h-8 px-3 bg-[#d51520] hover:bg-[#b81119] text-white text-[12px] font-semibold font-display rounded-[7px] transition-colors flex-shrink-0">
            <Add01Icon size={13} strokeWidth={2} />
            Add question
          </button>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-[#f3f4f6] px-6">
        {(['questions', 'responses'] as const).map(tab => (
          <button key={tab}
            onClick={() => {
              setDetailTab(tab)
              if (tab === 'responses') loadResponses(formQuestions)
            }}
            className={`py-2.5 mr-5 text-[13px] font-semibold font-display border-b-2 transition-colors capitalize ${
              detailTab === tab ? 'border-[#d51520] text-[#d51520]' : 'border-transparent text-[#4b5563] hover:text-[#374151]'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      {/* Questions tab */}
      {detailTab === 'questions' && (loadingQs ? (
        <div className="flex items-center justify-center py-16">
          <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
        </div>
      ) : formQuestions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center px-6">
          <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">No questions yet</p>
          <p className="text-[12px] text-[#4b5563] font-body">Click &quot;Add question&quot; to build this review form.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {formQuestions.map((q, i) => {
            const qType = q.question_type ?? q.questionType ?? ''
            const qText = q.question_text ?? q.questionText ?? `Question ${i + 1}`
            return (
              <div key={q.id} className="flex items-start gap-3 px-6 py-4 border-b border-[#f3f4f6] hover:bg-[#fafafa]">
                <div className="w-7 h-7 rounded-[6px] bg-[#f3f4f6] flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-[10px] font-bold text-[#6b7280] font-display">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-[#111827] font-display leading-snug">{qText}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] font-semibold text-[#6b7280] bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display">
                      {qType.replace(/_/g, ' ')}
                    </span>
                    {(q.is_required ?? q.isRequired) && (
                      <span className="text-[10px] font-semibold text-[#d51520] bg-[#fef2f2] px-2 py-0.5 rounded-full font-display">Required</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => setAnalyticsQ(q)}
                    className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]" title="View responses">
                    <BarChartIcon size={13} color="#4b5563" strokeWidth={1.5} />
                  </button>
                  <button onClick={() => { setEditingQ(q); setShowQModal(true) }}
                    className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
                    <PencilEdit01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                  </button>
                  <button onClick={() => setDeleteQId(q.id)}
                    className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#fef2f2]">
                    <Delete01Icon size={13} color="#d51520" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ))}

      {/* Responses tab */}
      {detailTab === 'responses' && (
        <div className="flex-1 overflow-y-auto flex flex-col">
          {loadingRes ? (
            <div className="flex items-center justify-center py-16">
              <Loading01Icon size={20} className="animate-spin" color="#d51520" strokeWidth={1.5} />
            </div>
          ) : resError ? (
            <div className="m-6 flex items-center gap-3 bg-[#fef2f2] border border-[#fecdca] rounded-[10px] p-4">
              <AlertCircleIcon size={16} color="#d51520" strokeWidth={1.5} />
              <p className="text-[13px] text-[#d51520] font-body">{resError}</p>
            </div>
          ) : formQuestions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <div className="w-14 h-14 rounded-[12px] bg-[#f9fafb] flex items-center justify-center mb-4">
                <MessageQuestionIcon size={24} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No questions yet</p>
              <p className="text-[13px] text-[#4b5563] font-body max-w-[260px]">
                Add questions to this form first before viewing responses.
              </p>
            </div>
          ) : (
            <>
              {/* Mode toggle + stats bar */}
              <div className="flex items-center justify-between px-6 py-3 border-b border-[#f3f4f6] bg-white flex-shrink-0">
                <div className="flex items-center gap-1 p-0.5 bg-[#f3f4f6] rounded-[8px]">
                  <button
                    onClick={() => { setResponseMode('grouped'); setSelectedRespondent(null); setRespondentData(null) }}
                    className={`px-3 py-1.5 rounded-[6px] text-[12px] font-semibold font-display transition-all ${
                      responseMode === 'grouped'
                        ? 'bg-white text-[#111827] shadow-[0px_1px_2px_rgba(16,24,40,0.08)]'
                        : 'text-[#6b7280] hover:text-[#374151]'
                    }`}>
                    By Question
                  </button>
                  {!(selectedForm?.is_anonymous) && (
                    <button
                      onClick={() => setResponseMode('individual')}
                      className={`px-3 py-1.5 rounded-[6px] text-[12px] font-semibold font-display transition-all ${
                        responseMode === 'individual'
                          ? 'bg-white text-[#111827] shadow-[0px_1px_2px_rgba(16,24,40,0.08)]'
                          : 'text-[#6b7280] hover:text-[#374151]'
                      }`}>
                      By Student
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] text-[#9ca3af] font-body">
                    {submissions.length} submission{submissions.length !== 1 ? 's' : ''}
                  </span>
                  {selectedForm?.is_anonymous && (
                    <span className="text-[10px] font-semibold text-[#6b7280] bg-[#f3f4f6] px-2 py-0.5 rounded-full font-display">Anonymous</span>
                  )}
                </div>
              </div>

              {/* ── GROUPED MODE ──────────────────────────────────────────── */}
              {responseMode === 'grouped' && (
                <div className="flex-1 overflow-y-auto">
                  {formQuestions.map((q, qi) => {
                    const answers   = questionAnswers[q.id] ?? []
                    const isExpanded = expandedQs.has(q.id)
                    const qType     = (q.question_type ?? q.questionType ?? '').toUpperCase()
                    const isChoice  = ['RADIO', 'SINGLE_SELECT', 'CHECKBOX', 'MULTI_SELECT', 'YES_NO', 'YES_NO_MAYBE'].includes(qType)
                    const isRating  = qType === 'RATING'
                    const isText    = ['TEXT', 'TEXTAREA'].includes(qType)
                    const max       = q.configuration?.maximum ?? 5

                    // Build distribution for chart
                    let distribution: Array<{ label: string; count: number }> = []
                    if (isRating && answers.length > 0) {
                      const counts: Record<number, number> = {}
                      for (let r = 1; r <= max; r++) counts[r] = 0
                      answers.forEach(a => {
                        const v = typeof a.answer_value === 'number' ? a.answer_value
                          : typeof a.numeric_value === 'number' ? a.numeric_value
                          : typeof a.numericValue === 'number'  ? a.numericValue
                          : Number(a.answer_value)
                        if (!isNaN(v) && v >= 1 && v <= max) counts[v] = (counts[v] ?? 0) + 1
                      })
                      distribution = Object.entries(counts).map(([k, c]) => ({ label: `${k} star${Number(k) !== 1 ? 's' : ''}`, count: c }))
                    } else if (isChoice && answers.length > 0) {
                      const counts: Record<string, number> = {}
                      answers.forEach(a => {
                        const val = a.answer_value
                        const vals = Array.isArray(val) ? val : [val]
                        vals.forEach(v => { const s = String(v ?? ''); if (s) counts[s] = (counts[s] ?? 0) + 1 })
                      })
                      distribution = Object.entries(counts).sort((x, y) => y[1] - x[1]).map(([k, c]) => ({ label: k, count: c }))
                    }
                    const distTotal = distribution.reduce((s, d) => s + d.count, 0)

                    // Average for RATING
                    const numericVals = isRating ? answers.map(a => {
                      const v = typeof a.answer_value === 'number' ? a.answer_value
                        : typeof a.numeric_value === 'number' ? a.numeric_value
                        : typeof a.numericValue === 'number'  ? a.numericValue
                        : Number(a.answer_value)
                      return isNaN(v) ? null : v
                    }).filter((v): v is number => v !== null) : []
                    const avg = numericVals.length > 0
                      ? numericVals.reduce((s, v) => s + v, 0) / numericVals.length
                      : null

                    return (
                      <div key={q.id} className="border-b border-[#f3f4f6] last:border-b-0">
                        <button
                          onClick={() => setExpandedQs(prev => {
                            const next = new Set(prev)
                            if (next.has(q.id)) next.delete(q.id); else next.add(q.id)
                            return next
                          })}
                          className="w-full flex items-center gap-3 px-6 py-4 hover:bg-[#fafafa] transition-colors text-left"
                        >
                          <div className="w-6 h-6 rounded-full bg-[#f3f4f6] flex items-center justify-center flex-shrink-0">
                            <span className="text-[10px] font-bold text-[#6b7280] font-display">{qi + 1}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-[#111827] font-display leading-snug">
                              {q.question_text ?? q.questionText ?? `Question ${qi + 1}`}
                            </p>
                            <p className="text-[11px] text-[#6b7280] font-body capitalize">
                              {qType.toLowerCase().replace(/_/g, ' ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {isRating && avg !== null && (
                              <span className="text-[12px] font-bold text-[#d51520] font-display">{avg.toFixed(1)}</span>
                            )}
                            <span className="text-[11px] text-[#9ca3af] font-body">
                              {answers.length} response{answers.length !== 1 ? 's' : ''}
                            </span>
                            {isExpanded
                              ? <ArrowDown01Icon size={14} color="#4b5563" strokeWidth={1.5} />
                              : <ArrowRight01Icon size={14} color="#4b5563" strokeWidth={1.5} />}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-6 pb-5 pt-1 bg-[#fafafa] border-t border-[#f3f4f6]">
                            {answers.length === 0 ? (
                              <p className="text-[12px] text-[#9ca3af] font-body py-3">No responses for this question yet.</p>
                            ) : (isRating || isChoice) ? (
                              <div className="pt-3">
                                {/* Summary row */}
                                <div className="flex items-center gap-4 mb-4">
                                  <div className="bg-white border border-[#eaecf0] rounded-[8px] px-4 py-2.5 text-center">
                                    <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9ca3af] font-display mb-0.5">Responses</p>
                                    <p className="text-[22px] font-bold text-[#111827] font-display leading-none">{answers.length}</p>
                                  </div>
                                  {isRating && avg !== null && (
                                    <div className="bg-white border border-[#eaecf0] rounded-[8px] px-4 py-2.5 text-center">
                                      <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9ca3af] font-display mb-0.5">Avg Score</p>
                                      <p className="text-[22px] font-bold text-[#d51520] font-display leading-none">
                                        {avg.toFixed(1)}
                                        <span className="text-[12px] font-medium text-[#9ca3af] ml-0.5">/{max}</span>
                                      </p>
                                    </div>
                                  )}
                                </div>
                                {/* Distribution bars */}
                                {distribution.length > 0 && (
                                  <div className="flex flex-col gap-2">
                                    {distribution.map(({ label, count }) => {
                                      const pct = distTotal > 0 ? Math.round((count / distTotal) * 100) : 0
                                      return (
                                        <div key={label} className="flex items-center gap-3">
                                          <span className="text-[12px] font-medium text-[#374151] font-body w-24 truncate shrink-0">{label}</span>
                                          <div className="flex-1 h-2 bg-[#e5e7eb] rounded-full overflow-hidden">
                                            <div className="h-2 bg-[#d51520] rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
                                          </div>
                                          <span className="text-[11px] text-[#9ca3af] font-body w-16 text-right shrink-0 tabular-nums">
                                            {count} · {pct}%
                                          </span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                                {/* Individual answers below chart (non-anonymous only) */}
                                {!selectedForm?.is_anonymous && answers.length > 0 && (
                                  <div className="mt-4 pt-3 border-t border-[#f3f4f6]">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#9ca3af] font-display mb-2">Individual answers</p>
                                    <div className="flex flex-col gap-1">
                                      {answers.map((a, ai) => {
                                        const name = a.respondent?.name ?? `Respondent ${ai + 1}`
                                        const rawVal = a.answer_value
                                        const displayVal = Array.isArray(rawVal) ? (rawVal as string[]).join(', ')
                                          : rawVal !== null && rawVal !== undefined ? String(rawVal) : '—'
                                        return (
                                          <div key={ai} className="flex items-center gap-2 py-1.5 border-b border-[#f9fafb] last:border-0">
                                            <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                                              <span className="text-[9px] font-bold text-[#d51520] font-display">
                                                {getInitials(name)}
                                              </span>
                                            </div>
                                            <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{name}</span>
                                            {isRating ? (
                                              <div className="flex items-center gap-0.5 flex-shrink-0">
                                                {Array.from({ length: max }, (_, n) => (
                                                  <div key={n} className={`w-3 h-3 rounded-[2px] ${n < Number(rawVal) ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`} />
                                                ))}
                                                <span className="text-[11px] font-bold text-[#111827] font-display ml-1">{String(rawVal)}</span>
                                              </div>
                                            ) : (
                                              <span className="text-[12px] text-[#111827] font-body flex-shrink-0 max-w-[160px] truncate">{displayVal}</span>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : isText ? (
                              // Text responses — list
                              <div className="flex flex-col gap-2 pt-3">
                                {answers.map((a, ai) => {
                                  const name = a.respondent?.name ?? (selectedForm?.is_anonymous ? 'Anonymous' : `Respondent ${ai + 1}`)
                                  const val  = a.answer_value !== null && a.answer_value !== undefined ? String(a.answer_value) : '—'
                                  return (
                                    <div key={ai} className="bg-white border border-[#eaecf0] rounded-[8px] px-4 py-3">
                                      {!selectedForm?.is_anonymous && (
                                        <p className="text-[10px] font-semibold text-[#9ca3af] font-display mb-1 uppercase tracking-wider">{name}</p>
                                      )}
                                      <p className="text-[13px] text-[#111827] font-body leading-relaxed">{val}</p>
                                    </div>
                                  )
                                })}
                              </div>
                            ) : (
                              // Fallback for other types
                              <div className="flex flex-col gap-2 pt-3">
                                {answers.map((a, ai) => {
                                  const name = a.respondent?.name ?? `Respondent ${ai + 1}`
                                  const rawVal = a.answer_value
                                  const displayVal = Array.isArray(rawVal) ? (rawVal as string[]).join(', ')
                                    : rawVal !== null && rawVal !== undefined ? String(rawVal) : '—'
                                  return (
                                    <div key={ai} className="flex items-center gap-3 py-2 border-b border-[#f9fafb] last:border-0">
                                      <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                                        <span className="text-[9px] font-bold text-[#d51520] font-display">{getInitials(name)}</span>
                                      </div>
                                      <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{name}</span>
                                      <span className="text-[12px] text-[#111827] font-body flex-shrink-0">{displayVal}</span>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* ── INDIVIDUAL MODE ───────────────────────────────────────── */}
              {responseMode === 'individual' && (
                <div className="flex-1 flex overflow-hidden">
                  {/* Left: respondent list */}
                  <div className="w-[220px] flex-shrink-0 border-r border-[#f3f4f6] overflow-y-auto bg-[#fafafa]">
                    {submissions.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                        <p className="text-[12px] text-[#9ca3af] font-body">No submissions yet.</p>
                      </div>
                    ) : submissions.map((sub, si) => {
                      const name   = sub.respondent?.name ?? `Respondent ${si + 1}`
                      const email  = sub.respondent?.email ?? ''
                      const rating = sub.calculated_rating ?? sub.calculatedRating
                      const isActive = selectedRespondent?.id === sub.id
                      return (
                        <button
                          key={sub.id}
                          onClick={() => loadIndividualAnswers(sub)}
                          className={`w-full text-left px-4 py-3 border-b border-[#f3f4f6] last:border-0 transition-colors flex items-start gap-2.5 ${
                            isActive ? 'bg-[#fef2f2] border-l-2 border-l-[#d51520]' : 'hover:bg-white'
                          }`}>
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                            isActive ? 'bg-[#d51520]' : 'bg-[#f3f4f6]'
                          }`}>
                            <span className={`text-[9px] font-bold font-display ${isActive ? 'text-white' : 'text-[#6b7280]'}`}>
                              {getInitials(name)}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-[12px] font-semibold font-display leading-tight truncate ${isActive ? 'text-[#d51520]' : 'text-[#111827]'}`}>
                              {name}
                            </p>
                            {email && <p className="text-[10px] text-[#9ca3af] font-body truncate mt-0.5">{email}</p>}
                            {rating != null && (
                              <p className="text-[10px] text-[#6b7280] font-body mt-0.5">
                                {rating.toFixed(1)} avg
                              </p>
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {/* Right: selected respondent's answers */}
                  <div className="flex-1 overflow-y-auto">
                    {!selectedRespondent ? (
                      <div className="flex flex-col items-center justify-center h-full py-16 text-center px-6">
                        <div className="w-12 h-12 rounded-[10px] bg-[#f3f4f6] flex items-center justify-center mb-3">
                          <UserGroup02Icon size={20} color="#d1d5db" strokeWidth={1.5} />
                        </div>
                        <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">Select a student</p>
                        <p className="text-[12px] text-[#9ca3af] font-body">
                          Click a name on the left to see their answers.
                        </p>
                      </div>
                    ) : loadingIndividual ? (
                      <div className="flex items-center justify-center py-16">
                        <Loading01Icon size={18} className="animate-spin" color="#d51520" strokeWidth={1.5} />
                      </div>
                    ) : !respondentData ? (
                      <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                        <p className="text-[13px] font-semibold text-[#374151] font-display mb-1">No answers found</p>
                        <p className="text-[12px] text-[#9ca3af] font-body">This student&apos;s responses could not be loaded.</p>
                      </div>
                    ) : (() => {
                      const respondent = respondentData.respondent
                      const allAnswers: RespondentAnswer[] = respondentData.submissions?.flatMap(s => s.answers) ?? []
                      const submittedAt = respondentData.submissions?.[0]?.submitted_at
                      return (
                        <div className="p-5">
                          {/* Respondent header */}
                          <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#f3f4f6]">
                            <div className="w-9 h-9 rounded-full bg-[#d51520] flex items-center justify-center flex-shrink-0">
                              <span className="text-[11px] font-bold text-white font-display">{getInitials(respondent?.name ?? '?')}</span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-[14px] font-bold text-[#111827] font-display">{respondent?.name ?? '—'}</p>
                              <p className="text-[11px] text-[#9ca3af] font-body">
                                {respondent?.email ?? ''}
                                {submittedAt ? ` · Submitted ${new Date(submittedAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                              </p>
                            </div>
                            {/* Navigation arrows */}
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {(() => {
                                const idx = submissions.findIndex(s => s.id === selectedRespondent.id)
                                const prev = idx > 0 ? submissions[idx - 1] : null
                                const next = idx < submissions.length - 1 ? submissions[idx + 1] : null
                                return (
                                  <>
                                    <button
                                      disabled={!prev}
                                      onClick={() => prev && loadIndividualAnswers(prev)}
                                      className="w-7 h-7 flex items-center justify-center rounded-[6px] border border-[#e5e7eb] hover:bg-[#f9fafb] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                      <ArrowLeft01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                                    </button>
                                    <button
                                      disabled={!next}
                                      onClick={() => next && loadIndividualAnswers(next)}
                                      className="w-7 h-7 flex items-center justify-center rounded-[6px] border border-[#e5e7eb] hover:bg-[#f9fafb] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                      <ArrowRight01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                                    </button>
                                    <span className="text-[11px] text-[#9ca3af] font-body ml-1">
                                      {submissions.findIndex(s => s.id === selectedRespondent.id) + 1}/{submissions.length}
                                    </span>
                                  </>
                                )
                              })()}
                            </div>
                          </div>
                          {/* Answers */}
                          <div className="flex flex-col gap-3">
                            {allAnswers.map((ra, rai) => {
                              const qText = ra.question.question_text ?? ra.question.questionText ?? `Question ${rai + 1}`
                              const qType = (ra.question.question_type ?? ra.question.questionType ?? '').toUpperCase()
                              const max   = ra.question.configuration?.maximum ?? 5
                              const val   = ra.answer_value
                              const isUnanswered = val === null || val === undefined
                              return (
                                <div key={rai} className={`rounded-[8px] border px-4 py-3.5 ${
                                  isUnanswered ? 'bg-[#fafafa] border-[#f3f4f6]' : 'bg-white border-[#eaecf0]'
                                }`}>
                                  <p className="text-[12px] font-semibold text-[#374151] font-display mb-2 leading-snug">{qText}</p>
                                  {isUnanswered ? (
                                    <p className="text-[12px] text-[#d1d5db] font-body italic">Not answered</p>
                                  ) : qType === 'RATING' ? (
                                    <div className="flex items-center gap-1.5">
                                      {Array.from({ length: max }, (_, n) => (
                                        <div key={n} className={`w-5 h-5 rounded-[4px] ${n < Number(val) ? 'bg-[#d51520]' : 'bg-[#f3f4f6]'}`} />
                                      ))}
                                      <span className="text-[14px] font-bold text-[#111827] font-display ml-1">{String(val)}<span className="text-[11px] text-[#9ca3af] font-normal">/{max}</span></span>
                                    </div>
                                  ) : Array.isArray(val) ? (
                                    <div className="flex flex-wrap gap-1.5">
                                      {(val as string[]).map((v, vi) => (
                                        <span key={vi} className="text-[12px] font-medium text-[#374151] bg-[#f3f4f6] px-2 py-0.5 rounded-[4px] font-body">{v}</span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="text-[13px] text-[#111827] font-body leading-relaxed">{String(val)}</p>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {showQModal && (
        <QuestionModal
          formId={selectedForm.id}
          question={editingQ}
          defaultReviewTarget={selectedForm.reviewTarget ?? selectedForm.review_target ?? 'PROGRAM'}
          onClose={() => setShowQModal(false)}
          onSaved={() => { setShowQModal(false); loadFormDetail(selectedForm) }}
        />
      )}

      {analyticsQ && (
        <QuestionAnalyticsPanel question={analyticsQ} cohortId={cohortId} onClose={() => setAnalyticsQ(null)} />
      )}

      {deleteQId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[360px] p-6">
            <p className="text-[15px] font-bold text-[#111827] font-display mb-2">Delete question?</p>
            <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently remove this question and all its responses.</p>
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => setDeleteQId(null)} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
              <button onClick={deleteQuestion} disabled={deleting}
                className="flex items-center gap-2 h-9 px-5 bg-[#d51520] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50">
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

// ── Tab: Schedule ─────────────────────────────────────────────────────────────
interface CohortSchedule {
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

const SESSION_TYPES  = ['LIVE_CLASS', 'WORKSHOP', 'LECTURE', 'Q_AND_A', 'OFFICE_HOURS']
const SCHED_STATUSES = ['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']
const VISIBILITY     = ['PUBLISHED', 'HIDDEN']

function schedStatusStyle(s: string) {
  switch (s?.toUpperCase()) {
    case 'SCHEDULED': return 'bg-[#eff6ff] text-[#1d4ed8]'
    case 'LIVE':      return 'bg-[#ecfdf3] text-[#15803d]'
    case 'COMPLETED': return 'bg-[#f3f4f6] text-[#4b5563]'
    case 'CANCELLED': return 'bg-[#fef2f2] text-[#b91c1c]'
    default:          return 'bg-[#f3f4f6] text-[#4b5563]'
  }
}

function formatScheduleDateTime(iso?: string, tz?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-NG', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: tz === 'WAT' || tz === 'Africa/Lagos' ? 'Africa/Lagos' : 'UTC',
    }) + (tz ? ` (${tz})` : ' UTC')
  } catch { return iso }
}

interface CohortModule { id: number; title?: string; program_module_id?: number }
interface CohortLesson { id: number; title?: string; order_index?: number }

// WAT = UTC+1. Convert a UTC ISO string to "YYYY-MM-DDTHH:mm" in WAT for datetime-local inputs.
function utcToWatInput(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

// Treat a datetime-local string ("YYYY-MM-DDTHH:mm") as WAT, convert to UTC ISO for the API.
function watInputToUtcISO(local: string): string {
  return new Date(new Date(local + ':00.000Z').getTime() - 60 * 60 * 1000).toISOString()
}

function ScheduleModal({ cohortId, schedule, onClose, onSaved }: {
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

  const fieldClass = 'w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white'
  const labelClass = 'text-[11px] font-semibold text-[#374151] font-display block mb-1'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[560px] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-[#111827] font-display">{schedule ? 'Edit Session' : 'New Session'}</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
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
                <p className="text-[11px] text-[#9ca3af] font-body mt-0.5">Auto-set to 1 hr after start</p>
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
          <div className="border border-[#f3f4f6] rounded-[8px] p-3 bg-[#fafafa] flex flex-col gap-3">
            <p className="text-[11px] font-semibold text-[#6b7280] font-display uppercase tracking-wide">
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
              className="w-full border border-[#e5e7eb] rounded-[6px] px-3 py-2 text-[13px] font-body resize-none focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
          </div>

          {/* Attendance toggle */}
          <label className="flex items-center gap-2.5 cursor-pointer">
            <div onClick={() => setAttendance(v => !v)}
              className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${attendance ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${attendance ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[13px] text-[#374151] font-body">Enable attendance tracking</span>
          </label>

          {error && <p className="text-[12px] text-[#d51520] font-body">{error}</p>}
        </div>

        <div className="px-6 py-4 border-t border-[#f3f4f6] flex justify-end gap-2">
          <button onClick={onClose} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
          <button onClick={save} disabled={saving}
            className="flex items-center gap-2 h-9 px-5 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50 transition-colors">
            {saving && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            {schedule ? 'Save changes' : 'Create session'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Attendance types ──────────────────────────────────────────────────────────
interface AttendanceEvent {
  id: number
  status: 'OPEN' | 'CLOSED' | 'CANCELLED'
  check_in_code?: string; checkInCode?: string
  closes_at?: string; closesAt?: string
  late_after_minutes?: number; lateAfterMinutes?: number
  counts_toward_score?: boolean; countsTowardScore?: boolean
}

interface AttendanceEntry {
  id: number
  user_id?: number; userId?: number
  name?: string; email?: string
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED' | 'NOT_MARKED'
  source?: string
  checked_in_at?: string; checkedInAt?: string
}

// ── Open attendance config modal ──────────────────────────────────────────────
function OpenAttendanceModal({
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
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[380px] p-6">
        <h4 className="text-[15px] font-bold text-[#111827] font-display mb-1">Open Attendance</h4>
        <p className="text-[12px] text-[#6b7280] font-body mb-5">A unique check-in code will be generated for students to enter.</p>
        {error && (
          <div className="mb-4 px-3 py-2 bg-[#fef2f2] border border-[#fecaca] rounded-[6px] text-[12px] text-[#b91c1c] font-body">{error}</div>
        )}
        <div className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#374151] font-body mb-1">
              Auto-close at (WAT){minClose && maxClose && <span className="text-[#9ca3af] ml-1">· within session window</span>}
            </label>
            <input type="datetime-local" value={closesAt} onChange={e => setClosesAt(e.target.value)}
              min={minClose} max={maxClose}
              className="w-full h-9 px-3 text-[13px] font-body border border-[#e5e7eb] rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white" />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#374151] font-body mb-1">Mark late after (minutes)</label>
            <input type="number" min="1" value={lateAfter} onChange={e => setLateAfter(e.target.value)}
              className="w-full h-9 px-3 text-[13px] font-body border border-[#e5e7eb] rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white" />
          </div>
          <button onClick={() => setCountScore(v => !v)}
            className="flex items-center gap-3 w-full text-left">
            <div className={`w-9 h-5 rounded-full transition-colors flex-shrink-0 ${countScore ? 'bg-[#d51520]' : 'bg-[#e5e7eb]'}`}>
              <div className={`w-4 h-4 bg-white rounded-full shadow mt-0.5 transition-transform ${countScore ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-[12px] text-[#374151] font-body">Count toward graduation score</span>
          </button>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} disabled={loading}
            className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb] disabled:opacity-50">
            Cancel
          </button>
          <button onClick={submit} disabled={loading}
            className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50 transition-colors">
            {loading && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
            Open Attendance
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Attendance section (inside schedule detail panel) ─────────────────────────
function AttendanceSection({ scheduleId, scheduleBounds }: { scheduleId: number; scheduleBounds?: { start: string; end: string } }) {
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
      case 'PRESENT':    return 'bg-[#ecfdf3] text-[#15803d]'
      case 'LATE':       return 'bg-[#fffbeb] text-[#d97706]'
      case 'ABSENT':     return 'bg-[#fef2f2] text-[#b91c1c]'
      case 'EXCUSED':    return 'bg-[#eff6ff] text-[#1d4ed8]'
      default:           return 'bg-[#f3f4f6] text-[#6b7280]'
    }
  }

  if (loading) return (
    <div className="flex items-center gap-2 py-1 text-[#9ca3af]">
      <Loading01Icon size={13} className="animate-spin" strokeWidth={1.5} />
      <span className="text-[12px] font-body">Loading…</span>
    </div>
  )

  const code = event?.check_in_code ?? event?.checkInCode

  return (
    <div className="space-y-3">
      {actionError && (
        <div className="px-3 py-2 bg-[#fef2f2] border border-[#fecaca] rounded-[6px] text-[12px] text-[#b91c1c] font-body">{actionError}</div>
      )}

      {!event && (
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 h-8 px-3 bg-[#d51520] hover:bg-[#b81119] text-white text-[12px] font-semibold font-display rounded-[6px] transition-colors">
          Open Attendance
        </button>
      )}

      {event && (
        <>
          {/* Status + actions */}
          <div className="flex items-center justify-between">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-display ${
              event.status === 'OPEN' ? 'bg-[#ecfdf3] text-[#15803d]' :
              event.status === 'CANCELLED' ? 'bg-[#fef2f2] text-[#b91c1c]' :
              'bg-[#f3f4f6] text-[#6b7280]'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${event.status === 'OPEN' ? 'bg-[#15803d]' : event.status === 'CANCELLED' ? 'bg-[#b91c1c]' : 'bg-[#6b7280]'}`} />
              {event.status}
            </span>
            {event.status === 'OPEN' && (
              <div className="flex gap-1.5">
                <button onClick={() => changeStatus('CLOSED')} disabled={acting}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-[#e5e7eb] text-[#374151] rounded-[6px] hover:bg-[#f9fafb] disabled:opacity-50 transition-colors">
                  Close
                </button>
                <button onClick={() => changeStatus('CANCELLED')} disabled={acting}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-[#fecaca] text-[#b91c1c] rounded-[6px] hover:bg-[#fef2f2] disabled:opacity-50 transition-colors">
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* One-time code */}
          {event.status === 'OPEN' && code && (
            <div className="bg-[#fef9f0] border border-[#fed7aa] rounded-[8px] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#9a3412] font-display mb-1.5">Check-in Code — show once only</p>
              <div className="flex items-center gap-2">
                <span className="text-[24px] font-bold text-[#1c1917] font-display tracking-[0.12em] flex-1">{code}</span>
                <button onClick={copyCode}
                  className="h-7 px-2.5 text-[11px] font-semibold font-display border border-[#fed7aa] text-[#9a3412] rounded-[6px] hover:bg-[#fed7aa]/30 transition-colors">
                  {codeCopied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              {(event.closes_at ?? event.closesAt) && (
                <p className="text-[11px] text-[#9ca3af] font-body mt-1.5">
                  Auto-closes: {formatScheduleDateTime(event.closes_at ?? event.closesAt)}
                </p>
              )}
            </div>
          )}

          {/* Roster */}
          {entries.length > 0 ? (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7280] font-display mb-2">
                Roster ({entries.length})
              </p>
              <div className="rounded-[6px] border border-[#f3f4f6] overflow-hidden max-h-[240px] overflow-y-auto">
                {entries.map((entry, i) => {
                  const uid = entry.user_id ?? entry.userId
                  return (
                    <div key={entry.id ?? i}
                      className={`flex items-center justify-between px-3 py-2 ${i < entries.length - 1 ? 'border-b border-[#f7f8fa]' : ''} hover:bg-[#fafafa]`}>
                      <div className="min-w-0 flex-1">
                        <p className="text-[12px] font-semibold text-[#111827] font-display truncate">{entry.name ?? `User #${uid}`}</p>
                        {entry.email && <p className="text-[10px] text-[#9ca3af] font-body truncate">{entry.email}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                        {overriding === uid ? (
                          <Loading01Icon size={12} className="animate-spin text-[#9ca3af]" strokeWidth={1.5} />
                        ) : (
                          <div className="relative">
                            <select value={entry.status}
                              onChange={e => overrideEntry(entry, e.target.value)}
                              className={`text-[10px] font-semibold font-display py-0.5 pl-2 pr-6 rounded-full border-0 appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#d51520]/30 ${entryStyle(entry.status)}`}>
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
            <p className="text-[12px] text-[#9ca3af] font-body">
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

function ScheduleTab({ cohortId }: { cohortId: string }) {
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
          <h3 className="text-[16px] font-bold text-[#111827] font-display">Schedule</h3>
          <p className="text-[12px] text-[#4b5563] font-body mt-0.5">All sessions for this cohort — past and upcoming.</p>
        </div>
        <button onClick={() => { setEditing(null); setShowModal(true) }}
          className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] transition-colors">
          <Add01Icon size={14} strokeWidth={2} color="white" />
          Add session
        </button>
      </div>

      {/* Status-change error banner */}
      {statusError && (
        <div className="mb-4 flex items-start gap-2.5 px-4 py-3 bg-[#fef2f2] border border-[#fecaca] rounded-[8px]">
          <AlertCircleIcon size={15} color="#d51520" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />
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
          <div className="w-12 h-12 rounded-[12px] bg-[#f3f4f6] flex items-center justify-center mb-3">
            <VideoReplayIcon size={22} color="#9ca3af" strokeWidth={1.5} />
          </div>
          <p className="text-[14px] font-bold text-[#374151] font-display">No sessions yet</p>
          <p className="text-[13px] text-[#4b5563] font-body mt-1 max-w-[280px]">Add your first session to give students a schedule.</p>
          <button onClick={() => { setEditing(null); setShowModal(true) }}
            className="mt-4 flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px]">
            <Add01Icon size={14} strokeWidth={2} color="white" />
            Add session
          </button>
        </div>
      )}

      {/* Schedule table */}
      {!loading && schedules.length > 0 && (
        <div className="overflow-x-auto rounded-[10px] border border-[#f3f4f6]">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-[#f9fafb] border-b border-[#f3f4f6]">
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
                  className="border-b border-[#f7f8fa] last:border-0 hover:bg-[#fafafa] cursor-pointer"
                  onClick={() => setViewingSchedule(s)}
                >
                  <td className="px-4 py-3.5 text-[12px] text-[#9ca3af] font-body">{i + 1}</td>
                  <td className="px-4 py-3.5 max-w-[220px]">
                    <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{s.title}</p>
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
                        className={`appearance-none text-[11px] font-semibold font-display pl-2.5 py-0.5 pr-7 rounded-full border-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#d51520]/30 disabled:opacity-60 ${schedStatusStyle(s.status ?? '')}`}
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
                      : <span className="text-[12px] text-[#9ca3af] font-body">—</span>
                    }
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`text-[11px] font-semibold font-display px-2 py-0.5 rounded-full ${s.attendance_enabled ? 'bg-[#ecfdf3] text-[#15803d]' : 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                      {s.attendance_enabled ? 'On' : 'Off'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5 justify-end">
                      <button onClick={() => { setEditing(s); setShowModal(true) }}
                        className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6]">
                        <PencilEdit01Icon size={13} color="#4b5563" strokeWidth={1.5} />
                      </button>
                      <button onClick={() => setDeleteId(s.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-[6px] hover:bg-[#fef2f2]">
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
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#f3f4f6] flex-shrink-0">
              <div>
                <h2 className="text-[16px] font-bold text-[#111827] font-display">Session Details</h2>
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
                <p className="text-[15px] font-bold text-[#111827] font-display">{viewingSchedule.title}</p>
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
                    <span className="text-[12px] font-medium text-[#111827] font-body text-right">{formatScheduleDateTime(viewingSchedule.start_datetime, viewingSchedule.timezone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">End</span>
                    <span className="text-[12px] font-medium text-[#111827] font-body text-right">{formatScheduleDateTime(viewingSchedule.end_datetime, viewingSchedule.timezone)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Timezone</span>
                    <span className="text-[12px] font-medium text-[#111827] font-body">{viewingSchedule.timezone ?? '—'}</span>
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
                    <span className="text-[12px] font-medium text-[#111827] font-body">{(viewingSchedule.session_type ?? '—').replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Visibility</span>
                    <span className="text-[12px] font-medium text-[#111827] font-body">{viewingSchedule.visibility_status ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[12px] text-[#4b5563] font-body">Attendance</span>
                    <span className={`text-[11px] font-semibold font-display px-2 py-0.5 rounded-full ${viewingSchedule.attendance_enabled ? 'bg-[#ecfdf3] text-[#15803d]' : 'bg-[#f3f4f6] text-[#4b5563]'}`}>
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
                className="flex-1 flex items-center justify-center gap-2 h-9 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] transition-colors"
              >
                <PencilEdit01Icon size={13} strokeWidth={1.5} />
                Edit session
              </button>
              <button
                onClick={() => { setDeleteId(viewingSchedule.id); setViewingSchedule(null) }}
                className="h-9 w-9 flex items-center justify-center border border-[#fecaca] rounded-[8px] hover:bg-[#fef2f2] transition-colors"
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
          <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[360px] p-6">
            <h4 className="text-[15px] font-bold text-[#111827] font-display mb-2">Delete session?</h4>
            <p className="text-[13px] text-[#4b5563] font-body mb-5">This will permanently remove the session from the schedule.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteId(null)} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
              <button onClick={doDelete} disabled={deleting}
                className="flex items-center gap-2 h-9 px-4 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-50">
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

// ── Enrollment Finance types ──────────────────────────────────────────────────
interface PricingPlan {
  id: number; title?: string; plan_type?: string; status?: string
  currency?: string
}
interface PricingBreakdown {
  id: number; currency?: string; base_price?: number; final_price?: number
}
interface PaymentOption {
  id: number; title?: string; payment_mode?: string; paymentMode?: string
  installment_count?: number; initial_payment_percent?: number
  number_of_installments?: number
}

// Symbol for a breakdown's own currency (the list mixes NGN, USD and GBP).
const CURRENCY_SYMBOL: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£' }
function priceLabel(currency: string | undefined, amount: number) {
  const code = (currency ?? '').toUpperCase()
  const sym = CURRENCY_SYMBOL[code]
  return sym ? `${sym}${amount.toLocaleString()}` : `${code} ${amount.toLocaleString()}`
}

// Options often share the plan's title, so add the mode and installment count.
function optionLabel(o: PaymentOption) {
  const mode = (o.payment_mode ?? o.paymentMode ?? '').replace(/_/g, ' ').toLowerCase()
  const n = o.number_of_installments ?? o.installment_count
  const parts = [o.title, mode && mode.charAt(0).toUpperCase() + mode.slice(1), n ? `${n} installments` : '']
  return parts.filter(Boolean).join(' · ')
}
interface EnrollmentPlan {
  id: number
  payment_mode?: string
  currency?: string
  original_amount?: number; total_amount?: number
  amount_paid?: number; outstanding_amount?: number
  status?: string; access_status?: string
  next_due_date?: string
  installments?: InstallmentRow[]
  payments?: PaymentRow[]
  price_adjustments?: AdjustmentRow[]
}
interface InstallmentRow {
  id: number; installment_number?: number; amount?: number; due_amount?: number; amount_due?: number
  amount_paid?: number; outstanding?: number; outstanding_amount?: number; status?: string; due_date?: string; grace_due_date?: string
}
interface PaymentRow {
  id: number; amount?: number; amount_paid?: number; currency_paid?: string; method?: string; payment_method?: string
  reference?: string; payment_reference?: string; status?: string; collected_at?: string; payment_date?: string; created_at?: string
  recorded_by_admin_id?: number
}
interface AdjustmentRow {
  id: number; type?: string; amount?: number
  previous_total?: number; revised_total?: number
  reason?: string; created_at?: string
}

interface EnrollUser { id: number; name?: string; email?: string; role?: string }

// The users API has no search parameter and returns at most 100 per page,
// so load every user page by page.
async function fetchAllUsers(): Promise<EnrollUser[]> {
  const all: EnrollUser[] = []
  for (let page = 1; page <= 50; page++) {
    const res = await apiClient.get(`/admin/users?page=${page}&size=100`)
    const d = unwrap<{ users?: EnrollUser[]; pagination?: { has_next?: boolean } }>(res.data)
    all.push(...(Array.isArray(d?.users) ? d.users : []))
    if (!d?.pagination?.has_next) break
  }
  return all
}

const sameEmail = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

// Match every typed word against name + email; names/emails that start with
// the text come first. Show the closest 8.
function matchUsers(users: EnrollUser[], query: string): EnrollUser[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const words = q.split(/\s+/)
  return users
    .filter(u => {
      const hay = `${u.name ?? ''} ${u.email ?? ''}`.toLowerCase()
      return words.every(w => hay.includes(w))
    })
    .sort((a, b) => {
      const score = (u: EnrollUser) =>
        ((u.email ?? '').toLowerCase().startsWith(q) || (u.name ?? '').toLowerCase().startsWith(q)) ? 0 : 1
      return score(a) - score(b)
    })
    .slice(0, 8)
}

// ── Enroll Student Modal ───────────────────────────────────────────────────────
function EnrollStudentModal({
  cohortId, programId, onClose, onSuccess,
}: { cohortId: string; programId: number | null; onClose: () => void; onSuccess: () => void }) {
  // Step: user | plan | submit
  const [step, setStep] = useState<'user' | 'plan' | 'submit'>('user')

  // User selection
  const [userSearch,   setUserSearch]   = useState('')
  const [allUsers,     setAllUsers]     = useState<EnrollUser[]>([])
  const [searchingUser,setSearchingUser] = useState(false)
  const [usersError,   setUsersError]   = useState('')
  const [selectedUser, setSelectedUser] = useState<{ id: number; name?: string; email?: string } | null>(null)
  const [createMode,   setCreateMode]   = useState(false)
  const [newName,      setNewName]      = useState('')
  const [newEmail,     setNewEmail]     = useState('')
  const [creatingUser, setCreatingUser] = useState(false)
  const [createError,  setCreateError]  = useState('')

  // Plan selection
  const [plans,        setPlans]        = useState<PricingPlan[]>([])
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null)
  const [loadingPlans, setLoadingPlans] = useState(false)
  const [plansError,   setPlansError]   = useState('')

  const [breakdowns,       setBreakdowns]       = useState<PricingBreakdown[]>([])
  const [selectedBreakdown,setSelectedBreakdown] = useState<PricingBreakdown | null>(null)
  const [loadingBreakdowns,setLoadingBreakdowns] = useState(false)

  const [options,        setOptions]        = useState<PaymentOption[]>([])
  const [selectedOption, setSelectedOption] = useState<PaymentOption | null | 'FULL'>('FULL')
  const [loadingOptions, setLoadingOptions] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState(false)

  // Load every user once and filter them as the admin types.
  useEffect(() => {
    let cancelled = false
    async function loadAll() {
      setSearchingUser(true); setUsersError('')
      try {
        const all = await fetchAllUsers()
        if (!cancelled) setAllUsers(all)
      } catch (e) {
        if (!cancelled) setUsersError(getApiError(e))
      } finally {
        if (!cancelled) setSearchingUser(false)
      }
    }
    loadAll()
    return () => { cancelled = true }
  }, [])

  const userResults = matchUsers(allUsers, userSearch)

  // Load plans when entering plan step.
  // Pricing plans belong to the programme, not the cohort: the API returns none
  // when cohort_id is added, so filter by programme only. The list comes back
  // under `plans`; only ACTIVE plans can be used for a new enrolment.
  useEffect(() => {
    if (step !== 'plan' || !programId) return
    setLoadingPlans(true); setPlansError('')
    apiClient.get(`/admin/pricing-plans?program_id=${programId}`)
      .then(r => {
        const d = unwrap<{ plans?: PricingPlan[]; pricing_plans?: PricingPlan[] } | PricingPlan[]>(r.data)
        const list = Array.isArray(d) ? d : (d?.plans ?? d?.pricing_plans ?? [])
        setPlans(list.filter(p => !p.status || p.status.toUpperCase() === 'ACTIVE'))
      })
      .catch(e => { setPlans([]); setPlansError(getApiError(e)) })
      .finally(() => setLoadingPlans(false))
  }, [step, programId])

  // Load breakdowns when plan selected
  useEffect(() => {
    if (!selectedPlan) { setBreakdowns([]); setSelectedBreakdown(null); return }
    setLoadingBreakdowns(true)
    apiClient.get(`/admin/pricing-plans/${selectedPlan.id}/breakdowns`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setBreakdowns(Array.isArray(d?.breakdowns) ? d.breakdowns : Array.isArray(d) ? d : []) })
      .catch(() => setBreakdowns([]))
      .finally(() => setLoadingBreakdowns(false))
  }, [selectedPlan])

  // Load payment options when breakdown selected
  useEffect(() => {
    if (!selectedPlan || !selectedBreakdown) { setOptions([]); setSelectedOption('FULL'); return }
    setLoadingOptions(true)
    apiClient.get(`/admin/pricing-plans/${selectedPlan.id}/breakdowns/${selectedBreakdown.id}/payment-options`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setOptions(Array.isArray(d?.payment_options) ? d.payment_options : Array.isArray(d) ? d : []) })
      .catch(() => setOptions([]))
      .finally(() => setLoadingOptions(false))
  }, [selectedPlan, selectedBreakdown])

  function pickUser(u: EnrollUser) {
    setSelectedUser({ id: u.id, name: u.name, email: u.email })
    setCreateMode(false); setNewName(''); setNewEmail(''); setCreateError('')
  }

  async function handleCreateUser() {
    const name = newName.trim()
    const email = newEmail.trim()
    if (!name || !email) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setCreateError('Enter a valid email address.'); return }

    // The account may already exist: select it instead of creating a duplicate.
    const existing = allUsers.find(u => sameEmail(u.email, email))
    if (existing) { pickUser(existing); return }

    setCreatingUser(true); setCreateError('')
    try {
      const res = await apiClient.post('/admin/users', { name, email, role: 'PROSPECT' })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = unwrap<any>(res.data)
      const u = raw?.user ?? raw?.data?.user ?? raw?.data ?? raw
      let created: EnrollUser | undefined = typeof u?.id === 'number' ? { id: u.id, name: u.name ?? name, email: u.email ?? email } : undefined
      // If the reply has no id, find the new account in the user list.
      if (!created) {
        const all = await fetchAllUsers()
        setAllUsers(all)
        created = all.find(x => sameEmail(x.email, email))
      }
      if (!created) { setCreateError('The account was created but could not be loaded. Search for it by email above.'); return }
      setAllUsers(prev => prev.some(x => x.id === created!.id) ? prev : [...prev, created!])
      pickUser(created)
    } catch (e) {
      // e.g. the email is already registered but was not in the loaded list
      const msg = getApiError(e)
      try {
        const all = await fetchAllUsers()
        setAllUsers(all)
        const found = all.find(x => sameEmail(x.email, email))
        if (found) { pickUser(found); return }
      } catch { /* keep the original error below */ }
      const taken = /already (taken|registered)/i.test(msg)
      setCreateError(taken
        ? `${email} is already registered, but that account isn't in the user list. Ask the backend team to check it, or try another email.`
        : (msg || 'Could not create the account. Try again.'))
    } finally { setCreatingUser(false) }
  }

  async function handleSubmit() {
    if (!selectedUser || !selectedPlan || !selectedBreakdown) return
    setSubmitting(true); setSubmitError('')
    try {
      const body: Record<string, unknown> = {
        user_id: selectedUser.id,
        program_id: programId,
        cohort_id: Number(cohortId),
        pricing_plan_id: selectedPlan.id,
        pricing_breakdown_id: selectedBreakdown.id,
      }
      if (selectedOption && selectedOption !== 'FULL' && typeof selectedOption === 'object') {
        body.payment_option_id = (selectedOption as PaymentOption).id
      }
      await apiClient.post('/admin/enrollment-payment-plans/prospect-enrollments', body)
      setSubmitSuccess(true)
      setTimeout(() => { onSuccess(); onClose() }, 1500)
    } catch (e) { setSubmitError(getApiError(e)) }
    finally { setSubmitting(false) }
  }

  const canProceedToStep2 = !!selectedUser && !!programId
  const canSubmit = !!selectedUser && !!selectedPlan && !!selectedBreakdown

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white rounded-[12px] shadow-lg w-full max-w-[480px] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-bold text-[#111827] font-display">Enroll Student</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#4b5563" strokeWidth={1.5} />
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-0 px-6 py-3 border-b border-[#f3f4f6]">
          {(['user', 'plan'] as const).map((s, i) => (
            <div key={s} className="flex items-center gap-0">
              <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold font-display ${step === s || (s === 'user' && step === 'submit') || (s === 'plan' && step === 'submit') ? 'bg-[#fef2f2] text-[#d51520]' : 'text-[#9ca3af]'}`}>
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${step === s ? 'bg-[#d51520] text-white' : 'bg-[#e5e7eb] text-[#6b7280]'}`}>{i + 1}</span>
                {s === 'user' ? 'Student' : 'Pricing'}
              </div>
              {i === 0 && <div className="w-6 h-px bg-[#e5e7eb]" />}
            </div>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {submitSuccess ? (
            <div className="flex flex-col items-center py-8 gap-3">
              <div className="w-12 h-12 rounded-full bg-[#ecfdf3] flex items-center justify-center">
                <CheckmarkCircle01Icon size={24} color="#027a48" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#027a48] font-display">Enrollment application created</p>
              <p className="text-[12px] text-[#4b5563] font-body text-center">The student has been registered. They&apos;ll receive an email to set up their password.</p>
            </div>
          ) : step === 'user' ? (
            <>
              <div>
                <p className="text-[12px] font-semibold text-[#374151] font-display mb-2">Find existing student</p>
                <div className="relative">
                  <input
                    value={userSearch}
                    onChange={e => { setUserSearch(e.target.value); setSelectedUser(null) }}
                    placeholder="Search by name or email…"
                    className="w-full h-9 pl-9 pr-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
                  />
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9ca3af]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
                  </svg>
                  {searchingUser && <Loading01Icon size={13} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[#9ca3af]" strokeWidth={1.5} />}
                </div>
                {usersError && <p className="text-[11px] text-[#d51520] font-body mt-1">Couldn&apos;t load users: {usersError}</p>}
                {!searchingUser && !usersError && userSearch.trim() && userResults.length === 0 && !selectedUser && (
                  <p className="text-[11px] text-[#9ca3af] font-body mt-1">No user matches &ldquo;{userSearch.trim()}&rdquo;. Create a new student account below.</p>
                )}
                {userResults.length > 0 && !selectedUser && (
                  <div className="mt-1 border border-[#e5e7eb] rounded-[8px] overflow-hidden divide-y divide-[#f3f4f6]">
                    {userResults.map(u => (
                      <button key={u.id} onClick={() => { setSelectedUser(u); setUserSearch(u.name ?? u.email ?? '') }} className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-[#fafafa] transition-colors text-left">
                        <div className="w-7 h-7 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                          <span className="text-[10px] font-bold text-[#d51520] font-display">{(u.name ?? u.email ?? '?').slice(0, 2).toUpperCase()}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-[#111827] font-display truncate">{u.name ?? '—'}</p>
                          <p className="text-[11px] text-[#6b7280] font-body truncate">{u.email}</p>
                        </div>
                        <span className="ml-auto text-[10px] text-[#9ca3af] font-body flex-shrink-0">{u.role}</span>
                      </button>
                    ))}
                  </div>
                )}
                {selectedUser && (
                  <div className="mt-2 flex items-center gap-2.5 px-3 py-2 bg-[#f0fdf4] border border-[#bbf7d0] rounded-[8px]">
                    <CheckmarkCircle01Icon size={14} color="#027a48" strokeWidth={1.5} />
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-[#027a48] font-display truncate">{selectedUser.name}</p>
                      <p className="text-[11px] text-[#4b5563] font-body truncate">{selectedUser.email}</p>
                    </div>
                    <button onClick={() => { setSelectedUser(null); setUserSearch('') }} className="ml-auto text-[#9ca3af] hover:text-[#374151]">
                      <Cancel01Icon size={12} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-[#f3f4f6]" />
                <span className="text-[11px] text-[#9ca3af] font-body">or</span>
                <div className="flex-1 h-px bg-[#f3f4f6]" />
              </div>

              <div>
                <button
                  onClick={() => { setCreateMode(v => !v); setCreateError('') }}
                  className="text-[12px] font-semibold text-[#d51520] font-display hover:underline"
                >
                  {createMode ? 'Cancel — find existing instead' : '+ Create new student account'}
                </button>
                {createMode && (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="text-[11px] font-medium text-[#374151] font-body block mb-1">Full Name</label>
                      <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Adunola Okafor"
                        className="w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-[#374151] font-body block mb-1">Email Address</label>
                      <input value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="adunola.okafor@gmail.com" type="email"
                        className="w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]" />
                    </div>
                    <button
                      onClick={handleCreateUser}
                      disabled={creatingUser || !newName.trim() || !newEmail.trim()}
                      className="h-9 px-4 bg-[#111827] text-white text-[12px] font-semibold font-display rounded-[8px] disabled:opacity-50 flex items-center gap-1.5 transition-colors"
                    >
                      {creatingUser && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                      Create &amp; Select
                    </button>
                    {createError && (
                      <p role="alert" className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-[8px] px-3 py-2">
                        <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {createError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!programId && (
                <p className="text-[12px] text-[#d97706] font-body bg-[#fffbeb] border border-[#fde68a] rounded-[8px] px-3 py-2">
                  Programme ID could not be resolved for this cohort. Pricing plans cannot be loaded.
                </p>
              )}
            </>
          ) : (
            // Step 2: Pricing
            <>
              <div className="flex items-center gap-2 px-3 py-2 bg-[#f9fafb] border border-[#e5e7eb] rounded-[8px]">
                <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                  <span className="text-[9px] font-bold text-[#d51520] font-display">{(selectedUser?.name ?? '?').slice(0, 2).toUpperCase()}</span>
                </div>
                <p className="text-[12px] font-medium text-[#374151] font-body truncate">{selectedUser?.name} · {selectedUser?.email}</p>
              </div>

              {/* Pricing plan */}
              <div>
                <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Pricing Plan</label>
                {loadingPlans ? <div className="h-9 bg-[#f3f4f6] rounded-[6px] animate-pulse" /> : (
                  <select
                    value={selectedPlan?.id ?? ''}
                    onChange={e => {
                      const p = plans.find(pl => String(pl.id) === e.target.value) ?? null
                      setSelectedPlan(p); setSelectedBreakdown(null); setSelectedOption('FULL')
                    }}
                    className="w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                  >
                    <option value="">Select a pricing plan…</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.title} ({p.plan_type})</option>)}
                  </select>
                )}
                {!loadingPlans && plansError && <p className="text-[11px] text-[#d51520] font-body mt-1">Couldn&apos;t load pricing plans: {plansError}</p>}
                {!loadingPlans && !plansError && plans.length === 0 && programId && <p className="text-[11px] text-[#9ca3af] font-body mt-1">No active pricing plans for this programme. Add one on the programme&apos;s Pricing tab.</p>}
              </div>

              {/* Currency breakdown */}
              {selectedPlan && (
                <div>
                  <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Currency &amp; Price</label>
                  {loadingBreakdowns ? <div className="h-9 bg-[#f3f4f6] rounded-[6px] animate-pulse" /> : (
                    <select
                      value={selectedBreakdown?.id ?? ''}
                      onChange={e => { setSelectedBreakdown(breakdowns.find(b => String(b.id) === e.target.value) ?? null); setSelectedOption('FULL') }}
                      className="w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                    >
                      <option value="">Select currency…</option>
                      {breakdowns.map(b => <option key={b.id} value={b.id}>{b.currency} — {priceLabel(b.currency, b.final_price ?? b.base_price ?? 0)}</option>)}
                    </select>
                  )}
                </div>
              )}

              {/* Payment option */}
              {selectedBreakdown && (
                <div>
                  <label className="text-[12px] font-semibold text-[#374151] font-display block mb-1.5">Payment Option</label>
                  {loadingOptions ? <div className="h-9 bg-[#f3f4f6] rounded-[6px] animate-pulse" /> : (
                    <select
                      value={selectedOption === 'FULL' ? 'FULL' : typeof selectedOption === 'object' ? String((selectedOption as PaymentOption).id) : ''}
                      onChange={e => {
                        if (e.target.value === 'FULL') { setSelectedOption('FULL'); return }
                        setSelectedOption(options.find(o => String(o.id) === e.target.value) ?? 'FULL')
                      }}
                      className="w-full h-9 px-3 border border-[#e5e7eb] rounded-[6px] text-[13px] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520] bg-white"
                    >
                      <option value="FULL">Full Payment (no installment)</option>
                      {options.map(o => <option key={o.id} value={o.id}>{optionLabel(o)}</option>)}
                    </select>
                  )}
                </div>
              )}

              {submitError && (
                <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-[8px] px-3 py-2">
                  <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {submitError}
                </p>
              )}
            </>
          )}
        </div>

        {!submitSuccess && (
          <div className="px-6 py-4 border-t border-[#f3f4f6] flex justify-between gap-2">
            {step === 'user' ? (
              <>
                <button onClick={onClose} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">Cancel</button>
                <button
                  onClick={() => { if (canProceedToStep2) setStep('plan') }}
                  disabled={!canProceedToStep2}
                  className="h-9 px-5 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-40 transition-colors"
                >
                  Next: Pricing →
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setStep('user')} className="h-9 px-4 border border-[#e5e7eb] text-[#374151] text-[13px] font-semibold font-display rounded-[8px] hover:bg-[#f9fafb]">← Back</button>
                <button
                  onClick={handleSubmit}
                  disabled={!canSubmit || submitting}
                  className="h-9 px-5 bg-[#d51520] hover:bg-[#b81119] text-white text-[13px] font-semibold font-display rounded-[8px] disabled:opacity-40 flex items-center gap-1.5 transition-colors"
                >
                  {submitting && <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />}
                  Create Enrollment
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tab: Payments ─────────────────────────────────────────────────────────────
interface PaymentOverviewStudent {
  user_id?: number; userId?: number
  member_id?: number; memberId?: number
  enrollment_id?: number; enrollmentId?: number
  plan_id?: number; planId?: number; enrollment_payment_plan_id?: number
  name?: string; email?: string
  enrollment_status?: string
  payment_mode?: string; paymentMode?: string
  currency?: string
  ought_to_pay?: number
  amount_paid?: number; amountPaid?: number
  outstanding_amount?: number
  amount_outstanding?: number; amountOutstanding?: number
  status?: string
  plan_status?: string; planStatus?: string
  next_due_date?: string; nextDueDate?: string
  access_grace_extended_until?: string
  grace_end_date?: string; graceEndDate?: string
  access_status?: string
}

interface PaymentTotals {
  students?: number
  expected?: number
  collected?: number
  outstanding?: number
  counts_by_status?: { PENDING?: number; PARTIAL?: number; PAID?: number }
}

interface PaymentOverview {
  cohort_id?: number
  cohort_title?: string
  totals?: PaymentTotals
  students?: PaymentOverviewStudent[]
  // Legacy flat-field fallbacks
  total_enrolled?: number; totalEnrolled?: number
  total_revenue?: number; totalRevenue?: number
  total_outstanding?: number; totalOutstanding?: number
  enrollments?: PaymentOverviewStudent[]
}

/** Now, as a datetime-local value (the record-payment form's default). */
function nowLocal() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

function fmt(n: number, currency = 'NGN') {
  const symbol = currency === 'USD' ? '$' : currency === 'NGN' ? '₦' : `${currency} `
  return `${symbol}${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

const PAY_STATUS: Record<string, string> = {
  PAID:      'bg-[#ecfdf3] text-[#027a48]',
  PARTIAL:   'bg-[#fffbeb] text-[#d97706]',
  PENDING:   'bg-[#f0f9ff] text-[#0369a1]',
  ACTIVE:    'bg-[#ecfdf3] text-[#027a48]',
  COMPLETED: 'bg-[#f3f4f6] text-[#4b5563]',
  SUSPENDED: 'bg-amber-50 text-amber-700',
  DEFAULTED: 'bg-[#fef2f2] text-[#d51520]',
  FAILED:    'bg-[#fef2f2] text-[#d51520]',
}

// ── Payment student sidebar ────────────────────────────────────────────────────
function PaymentStudentSidebar({
  student, cohortId, onClose, onGraceSuccess,
}: { student: PaymentOverviewStudent; cohortId: string; onClose: () => void; onGraceSuccess?: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [userDetail, setUserDetail]   = useState<any>(null)
  const [loadingUser, setLoadingUser] = useState(false)
  const [toggling, setToggling]       = useState(false)
  const [confirm, setConfirm]         = useState(false)
  const [actionError, setActionError] = useState('')

  // Grace extension state
  const [showGrace,    setShowGrace]    = useState(false)
  const [graceDate,    setGraceDate]    = useState('')
  const [graceReason,  setGraceReason]  = useState('')
  const [graceSaving,  setGraceSaving]  = useState(false)
  const [graceError,   setGraceError]   = useState('')
  const [graceSuccess, setGraceSuccess] = useState(false)

  // Plan detail state — resolved from student prop or by user_id lookup
  const [planDetail,     setPlanDetail]     = useState<EnrollmentPlan | null>(null)
  const [loadingPlan,    setLoadingPlan]    = useState(false)
  const [resolvedPlanId, setResolvedPlanId] = useState<number | null>(
    student.plan_id ?? student.planId ?? student.enrollment_payment_plan_id ?? null
  )
  const planId = resolvedPlanId

  // Adjust price state
  const [showAdjust,    setShowAdjust]    = useState(false)
  const [adjType,       setAdjType]       = useState('SCHOLARSHIP')
  const [adjAmount,     setAdjAmount]     = useState('')
  const [adjReason,     setAdjReason]     = useState('')
  const [adjSaving,     setAdjSaving]     = useState(false)
  const [adjError,      setAdjError]      = useState('')
  const [adjSuccess,    setAdjSuccess]    = useState(false)

  // Record payment state
  const [showPayment,   setShowPayment]   = useState(false)
  const [payAmount,     setPayAmount]     = useState('')
  const [payMethod,     setPayMethod]     = useState('BANK_TRANSFER')
  const [payReference,  setPayReference]  = useState('')
  const [payCollectedAt,setPayCollectedAt]= useState(nowLocal)
  const [payNote,       setPayNote]       = useState('')
  const [payConfirm,    setPayConfirm]    = useState(false)
  const [paySaving,     setPaySaving]     = useState(false)
  const [payError,      setPayError]      = useState('')
  const [paySuccess,    setPaySuccess]    = useState(false)
  const [accessGranted, setAccessGranted] = useState(false)

  const uid            = student.user_id ?? student.userId
  const enrollmentId   = student.enrollment_id ?? student.enrollmentId
  // member_id from the payment overview may be absent — resolve from the cohort members list
  const [resolvedMemberId, setResolvedMemberId] = useState<number | string | null>(
    student.member_id ?? student.memberId ?? null
  )
  // Only use enrollment_id as fallback — NEVER user_id, it's not the cohort member record ID
  const memberId = resolvedMemberId ?? student.enrollment_id ?? student.enrollmentId ?? null

  useEffect(() => {
    setLoadingUser(true)
    // Fetch user detail and cohort member record in parallel
    Promise.allSettled([
      uid ? apiClient.get(`/admin/users/${uid}`) : Promise.resolve(null),
      apiClient.get(`/admin/cohorts/${cohortId}/members?${uid ? `user_id=${uid}&` : ''}size=100`),
    ]).then(([userRes, membersRes]) => {
      if (userRes.status === 'fulfilled' && userRes.value) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw = unwrap<any>(userRes.value.data)
        setUserDetail(raw?.user ?? raw)
      }
      if (membersRes.status === 'fulfilled') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw = unwrap<any>(membersRes.value.data)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const members: any[] = Array.isArray(raw?.members) ? raw.members
          : Array.isArray(raw?.content) ? raw.content
          : Array.isArray(raw)          ? raw
          : []
        // Match by user ID, enrollment ID, or email (most reliable cross-reference)
        const studentEmail = student.email?.toLowerCase()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const match = members.find((m: any) => {
          if (uid && String(m.user?.id ?? m.user_id ?? m.userId) === String(uid)) return true
          if (enrollmentId && String(m.enrollment_id ?? m.enrollmentId) === String(enrollmentId)) return true
          if (studentEmail && (m.user?.email ?? m.email ?? '').toLowerCase() === studentEmail) return true
          return false
        })
        if (match?.id) setResolvedMemberId(match.id)
      }
    }).finally(() => setLoadingUser(false))
  }, [uid, enrollmentId, cohortId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Resolve plan ID if not in student data
  useEffect(() => {
    if (resolvedPlanId || !uid) return
    apiClient.get(`/admin/enrollment-payment-plans?user_id=${uid}&size=5`)
      .then(r => {
        const d = unwrap<{ enrollment_payment_plans?: { id?: number; cohort_id?: number }[]; plans?: { id?: number; cohort_id?: number }[] }>(r.data)
        const plans = d?.enrollment_payment_plans ?? d?.plans ?? []
        // Only this cohort's plan: a user can have plans in other cohorts too.
        const mine = plans.find(p => String(p.cohort_id) === String(cohortId)) ?? plans.find(p => p.cohort_id == null)
        if (mine) setResolvedPlanId(mine.id ?? null)
      })
      .catch(() => {})
  }, [uid, resolvedPlanId])  // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch plan detail
  useEffect(() => {
    if (!planId) return
    setLoadingPlan(true)
    apiClient.get(`/admin/enrollment-payment-plans/${planId}`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setPlanDetail(d?.enrollment_payment_plan ?? d?.plan ?? d) })
      .catch(() => setPlanDetail(null))
      .finally(() => setLoadingPlan(false))
  }, [planId])

  function refetchPlan() {
    if (!planId) return
    apiClient.get(`/admin/enrollment-payment-plans/${planId}`)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then(r => { const d = unwrap<any>(r.data); setPlanDetail(d?.enrollment_payment_plan ?? d?.plan ?? d) })
      .catch(() => {})
  }

  async function handleAdjustPrice() {
    if (!planId || !adjAmount) { setAdjError('Amount is required.'); return }
    const outstanding = planDetail?.outstanding_amount ?? 0
    const amt = parseFloat(adjAmount)
    if (isNaN(amt) || amt <= 0) { setAdjError('Enter a valid positive amount.'); return }
    if (outstanding > 0 && amt > outstanding) { setAdjError(`Amount cannot exceed outstanding balance (${fmt(outstanding, planDetail?.currency ?? student.currency)}).`); return }
    setAdjSaving(true); setAdjError('')
    try {
      await apiClient.post(`/admin/enrollment-payment-plans/${planId}/price-adjustments`, {
        type: adjType, amount: amt, reason: adjReason || adjType,
      })
      setAdjSuccess(true); setShowAdjust(false)
      setAdjAmount(''); setAdjReason(''); setAdjType('SCHOLARSHIP')
      refetchPlan()
    } catch (e) { setAdjError(getApiError(e)) }
    finally { setAdjSaving(false) }
  }

  async function handleRecordPayment() {
    if (!planId || !payAmount) { setPayError('Amount is required.'); return }
    const amt = parseFloat(payAmount)
    if (isNaN(amt) || amt <= 0) { setPayError('Enter a valid positive amount.'); return }
    if (!payNote.trim()) { setPayError('Add a note for this payment.'); return }
    // The API rejects a manual payment without a collection date (collectedAt must not be null).
    if (!payCollectedAt) { setPayError('Enter the date the money was received.'); return }
    setPaySaving(true); setPayError('')
    try {
      const body: Record<string, unknown> = {
        amount: amt,
        currency: planDetail?.currency ?? student.currency ?? 'NGN',
        // The API validates `method` (it rejects the request when only payment_method is sent).
        method: payMethod,
        payment_method: payMethod,
        // The API requires a non-blank note.
        note: payNote.trim(),
      }
      if (payReference.trim()) body.reference = payReference.trim()
      body.collected_at = new Date(payCollectedAt).toISOString()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await apiClient.post(`/admin/enrollment-payment-plans/${planId}/manual-payments`, body)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const d = unwrap<any>(res.data)
      setPaySuccess(true); setShowPayment(false); setPayConfirm(false)
      setPayAmount(''); setPayMethod('BANK_TRANSFER'); setPayReference('')
      setPayCollectedAt(nowLocal()); setPayNote('')
      if (d?.enrollment_activated === true || d?.payment?.enrollment_activated === true) {
        setAccessGranted(true)
      }
      refetchPlan()
      onGraceSuccess?.()
    } catch (e) { setPayError(getApiError(e)) }
    finally { setPaySaving(false) }
  }

  const accountActive: boolean = userDetail
    ? (userDetail.status === 1 || userDetail.status === '1' || userDetail.status === 'ACTIVE')
    : true

  async function toggleAccount() {
    if (!uid) return
    const newStatus = accountActive ? 0 : 1
    setToggling(true); setActionError(''); setConfirm(false)
    try {
      await apiClient.patch(`/admin/users/${uid}`, { status: newStatus })
      setUserDetail((prev: Record<string, unknown>) => prev ? { ...prev, status: newStatus } : prev)
    } catch (err) { setActionError(getApiError(err)) } finally { setToggling(false) }
  }

  async function handleGraceExtension() {
    if (!graceDate) { setGraceError('Please select a new deadline date.'); return }
    if (!memberId)  { setGraceError('Could not resolve cohort member record — try refreshing the page.'); return }
    // Calculate additional_days from today (or next_due_date) to chosen date
    const today      = new Date(); today.setHours(0, 0, 0, 0)
    const targetDate = new Date(graceDate)
    const additionalDays = Math.ceil((targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    if (additionalDays <= 0) { setGraceError('New date must be in the future.'); return }
    setGraceSaving(true); setGraceError('')
    try {
      await apiClient.post(
        `/admin/cohorts/${cohortId}/members/${memberId}/payment-grace-extension`,
        { additional_days: additionalDays, reason: graceReason || 'Grace period extended by admin' }
      )
      setGraceSuccess(true)
      setShowGrace(false)
      setGraceDate(''); setGraceReason('')
      onGraceSuccess?.()

    } catch (e) { setGraceError(getApiError(e)) } finally { setGraceSaving(false) }
  }

  const payStatus    = student.status ?? student.plan_status ?? student.planStatus ?? null
  const outstanding  = student.outstanding_amount ?? student.amount_outstanding ?? student.amountOutstanding ?? 0
  const nextDue      = student.next_due_date ?? student.nextDueDate

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-[400px] z-50 bg-white shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-[#f3f4f6]">
          <h2 className="text-[15px] font-bold text-[#111827] font-display">Student Payment</h2>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-[#f3f4f6]">
            <Cancel01Icon size={15} color="#4b5563" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-5 [&>*]:shrink-0">
          {/* Student identity */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#f3f4f6] flex items-center justify-center flex-shrink-0">
              <span className="text-[14px] font-bold text-[#374151] font-display">
                {(student.name ?? student.email ?? '?').slice(0, 2).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-[#111827] font-display truncate">{student.name ?? '—'}</p>
              <p className="text-[12px] text-[#4b5563] font-body truncate">{student.email ?? '—'}</p>
            </div>
            {/* Account status chip — loaded async */}
            {!loadingUser && userDetail && (
              <span className={`ml-auto flex-shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-display ${
                accountActive ? 'bg-[#ecfdf3] text-[#027a48]' : 'bg-[#fef2f2] text-[#d51520]'
              }`}>
                {accountActive ? 'Active' : 'Suspended'}
              </span>
            )}
          </div>

          {/* Payment details */}
          <div className="rounded-[10px] border border-[#f3f4f6] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#f3f4f6]">
              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#6b7280] font-display">Payment Details</p>
            </div>
            {[
              { label: 'Payment Status',   value: payStatus
                  ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[payStatus.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{payStatus}</span>
                  : <span className="text-[#d1d5db]">—</span> },
              { label: 'Enrollment Status', value: student.enrollment_status
                  ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-[#eff6ff] text-[#1d4ed8]">{student.enrollment_status}</span>
                  : <span className="text-[#d1d5db]">—</span> },
              { label: 'Payment Mode',     value: (student.payment_mode ?? student.paymentMode ?? 'FULL').replace(/_/g, ' ') },
              { label: 'Amount Paid',      value: <span className="font-semibold text-[#027a48]">{fmt(student.amount_paid ?? student.amountPaid ?? 0, planDetail?.currency ?? student.currency)}</span> },
              { label: 'Outstanding',      value: <span className={`font-semibold ${outstanding > 0 ? 'text-[#d51520]' : 'text-[#9ca3af]'}`}>{fmt(outstanding, planDetail?.currency ?? student.currency)}</span> },
              { label: 'Next Due Date',    value: nextDue ? new Date(nextDue).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—' },
              ...((student.access_grace_extended_until) ? [{ label: 'Grace Extended Until', value: <span className="font-semibold text-[#d97706]">{new Date(student.access_grace_extended_until).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span> }] : []),
              ...((student.access_status) ? [{ label: 'Access Status', value: <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-[#fffbeb] text-[#d97706]">{student.access_status.replace(/_/g, ' ')}</span> }] : []),
              { label: 'Currency',         value: student.currency ?? '—' },
            ].map(({ label, value }, i, arr) => (
              <div key={label} className={`flex items-center justify-between px-4 py-3 ${i < arr.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                <span className="text-[12px] text-[#6b7280] font-body">{label}</span>
                <span className="text-[13px] font-medium text-[#111827] font-body text-right">{value}</span>
              </div>
            ))}
          </div>

          {actionError && (
            <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body">
              <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {actionError}
            </p>
          )}

          {/* Access granted banner */}
          {accessGranted && (
            <div className="rounded-[10px] border border-[#bbf7d0] bg-[#ecfdf3] p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Access granted</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">Payment threshold met — the student&apos;s cohort access has been automatically activated.</p>
              </div>
            </div>
          )}

          {/* Payment recorded success */}
          {paySuccess && !accessGranted && (
            <div className="rounded-[10px] border border-[#bbf7d0] bg-[#ecfdf3] p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Payment recorded</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The manual payment has been saved to the student&apos;s plan.</p>
              </div>
            </div>
          )}

          {/* Price adjustment success */}
          {adjSuccess && (
            <div className="rounded-[10px] border border-[#bbf7d0] bg-[#ecfdf3] p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Price adjusted</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The student&apos;s outstanding balance has been updated.</p>
              </div>
            </div>
          )}

          {/* Enrollment plan detail */}
          {planId && (
            <div className="rounded-[10px] border border-[#f3f4f6] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f9fafb] border-b border-[#f3f4f6]">
                <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#6b7280] font-display">Enrollment Plan</p>
              </div>
              {loadingPlan ? (
                <div className="p-4 flex items-center gap-2">
                  <Loading01Icon size={13} className="animate-spin text-[#9ca3af]" strokeWidth={1.5} />
                  <span className="text-[12px] text-[#9ca3af] font-body">Loading plan…</span>
                </div>
              ) : planDetail ? (
                <>
                  {[
                    { label: 'Mode',        value: (planDetail.payment_mode ?? 'FULL').replace(/_/g, ' ') },
                    { label: 'Currency',    value: planDetail.currency ?? student.currency ?? '—' },
                    { label: 'Total',       value: planDetail.total_amount != null ? fmt(planDetail.total_amount, planDetail?.currency ?? student.currency) : '—' },
                    { label: 'Paid',        value: <span className="font-semibold text-[#027a48]">{fmt(planDetail.amount_paid ?? 0, planDetail?.currency ?? student.currency)}</span> },
                    { label: 'Outstanding', value: <span className={`font-semibold ${(planDetail.outstanding_amount ?? 0) > 0 ? 'text-[#d51520]' : 'text-[#9ca3af]'}`}>{fmt(planDetail.outstanding_amount ?? 0, planDetail?.currency ?? student.currency)}</span> },
                    ...(planDetail.status ? [{ label: 'Plan Status', value: <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[planDetail.status.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{planDetail.status}</span> }] : []),
                    ...(planDetail.access_status ? [{ label: 'Access Status', value: <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display bg-[#fffbeb] text-[#d97706]">{planDetail.access_status.replace(/_/g, ' ')}</span> }] : []),
                  ].map(({ label, value }, i, arr) => (
                    <div key={label} className={`flex items-center justify-between px-4 py-2.5 ${i < arr.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                      <span className="text-[12px] text-[#6b7280] font-body">{label}</span>
                      <span className="text-[12px] font-medium text-[#111827] font-body text-right">{value}</span>
                    </div>
                  ))}
                  {/* Installments */}
                  {(planDetail.installments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-[#9ca3af] font-display">Installments</p>
                      {planDetail.installments!.map((inst, i) => (
                        <div key={inst.id} className={`flex items-center justify-between px-4 py-2 ${i < planDetail.installments!.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">#{inst.installment_number ?? i + 1}</span>
                            {inst.due_date && <span className="text-[11px] text-[#9ca3af] font-body ml-2">{new Date(inst.due_date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[12px] font-semibold text-[#111827] font-body">{fmt(inst.amount_due ?? inst.amount ?? inst.due_amount ?? 0, planDetail?.currency ?? student.currency)}</span>
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[inst.status?.toUpperCase() ?? ''] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{inst.status ?? '—'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Recent payments */}
                  {(planDetail.payments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-[#9ca3af] font-display">Payments Recorded</p>
                      {planDetail.payments!.slice(0, 5).map((p, i) => (
                        <div key={p.id} className={`flex items-center justify-between px-4 py-2 ${i < Math.min(planDetail.payments!.length, 5) - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">{(p.payment_method ?? p.method ?? 'MANUAL').replace(/_/g, ' ')}</span>
                            {(p.payment_date ?? p.collected_at ?? p.created_at) && <span className="text-[11px] text-[#9ca3af] font-body ml-2">{new Date((p.payment_date ?? p.collected_at ?? p.created_at)!).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                          </div>
                          <span className="text-[12px] font-semibold text-[#027a48] font-body">{fmt(p.amount_paid ?? p.amount ?? 0, p.currency_paid ?? planDetail?.currency ?? student.currency)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Adjustments */}
                  {(planDetail.price_adjustments ?? []).length > 0 && (
                    <div className="border-t border-[#f3f4f6]">
                      <p className="px-4 py-2 text-[10px] font-bold uppercase tracking-[0.06em] text-[#9ca3af] font-display">Price Adjustments</p>
                      {planDetail.price_adjustments!.map((a, i) => (
                        <div key={a.id} className={`flex items-center justify-between px-4 py-2 ${i < planDetail.price_adjustments!.length - 1 ? 'border-b border-[#f3f4f6]' : ''}`}>
                          <div>
                            <span className="text-[12px] font-medium text-[#374151] font-body">{(a.type ?? '—').replace(/_/g, ' ')}</span>
                            {a.reason && <p className="text-[11px] text-[#9ca3af] font-body mt-0.5 max-w-[180px] truncate">{a.reason}</p>}
                          </div>
                          <span className="text-[12px] font-semibold text-[#d97706] font-body">−{fmt(a.amount ?? 0, planDetail?.currency ?? student.currency)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="px-4 py-3 text-[12px] text-[#9ca3af] font-body">Plan details unavailable.</p>
              )}
            </div>
          )}

          {/* Adjust price form */}
          {showAdjust && planId && (
            <div className="rounded-[10px] border border-[#fde68a] bg-[#fffbeb] p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-[#d97706] font-display">Adjust Price</p>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Adjustment Type</label>
                <select value={adjType} onChange={e => setAdjType(e.target.value)}
                  className="h-9 px-3 border border-[#fde68a] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#d97706]">
                  {['SCHOLARSHIP','DISCOUNT','WAIVER','CORRECTION'].map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Amount to reduce (₦)</label>
                <input type="number" value={adjAmount} onChange={e => { setAdjAmount(e.target.value); setAdjError('') }}
                  placeholder="0.00" min={0}
                  className="h-9 px-3 border border-[#fde68a] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#d97706] placeholder:text-[#9ca3af]" />
                {(planDetail?.outstanding_amount ?? 0) > 0 && (
                  <p className="text-[11px] text-[#9ca3af] font-body">Outstanding: {fmt(planDetail!.outstanding_amount!, planDetail?.currency ?? student.currency)}</p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reason <span className="text-[#9ca3af] font-normal">(optional)</span></label>
                <input type="text" value={adjReason} onChange={e => setAdjReason(e.target.value)}
                  placeholder="e.g. Scholarship approved by board"
                  className="h-9 px-3 border border-[#fde68a] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#d97706] placeholder:text-[#9ca3af]" />
              </div>
              {adjError && <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body"><AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {adjError}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setShowAdjust(false); setAdjAmount(''); setAdjReason(''); setAdjError('') }}
                  className="flex-1 h-9 rounded-[8px] border border-[#e5e7eb] text-[12px] font-medium font-body hover:bg-white transition-colors">Cancel</button>
                <button onClick={handleAdjustPrice} disabled={adjSaving || !adjAmount}
                  className="flex-1 h-9 rounded-[8px] bg-[#d97706] text-[12px] font-semibold text-white font-display hover:bg-[#b45309] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {adjSaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Apply Adjustment
                </button>
              </div>
            </div>
          )}

          {/* Record payment form */}
          {showPayment && planId && (
            <div className="rounded-[10px] border border-[#bbf7d0] bg-[#f0fdf4] p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-[#027a48] font-display">Record Manual Payment</p>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Amount (₦)</label>
                <input type="number" value={payAmount} onChange={e => { setPayAmount(e.target.value); setPayError('') }}
                  placeholder="0.00" min={0}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#027a48] placeholder:text-[#9ca3af]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Currency</label>
                <input readOnly value={planDetail?.currency ?? student.currency ?? 'NGN'}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-[#f3f4f6] text-[#6b7280]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Payment Method</label>
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#027a48]">
                  {['BANK_TRANSFER','CASH','POS','CHEQUE','ONLINE','OTHER'].map(m => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reference / Receipt No. <span className="text-[#9ca3af] font-normal">(optional)</span></label>
                <input type="text" value={payReference} onChange={e => setPayReference(e.target.value)}
                  placeholder="e.g. TXN-20241014-001"
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#027a48] placeholder:text-[#9ca3af]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Date Collected</label>
                <input type="datetime-local" value={payCollectedAt} onChange={e => setPayCollectedAt(e.target.value)}
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#027a48]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Note</label>
                <input type="text" value={payNote} onChange={e => setPayNote(e.target.value)}
                  placeholder="e.g. Transfer from student's GTBank account"
                  className="h-9 px-3 border border-[#bbf7d0] rounded-[6px] text-[13px] font-body bg-white focus:outline-none focus:border-[#027a48] placeholder:text-[#9ca3af]" />
              </div>
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" checked={payConfirm} onChange={e => setPayConfirm(e.target.checked)}
                  className="mt-0.5 accent-[#027a48]" />
                <span className="text-[12px] text-[#374151] font-body leading-relaxed">I confirm this payment was received from the student and the amount is correct.</span>
              </label>
              {payError && <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body"><AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {payError}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setShowPayment(false); setPayAmount(''); setPayMethod('BANK_TRANSFER'); setPayReference(''); setPayCollectedAt(nowLocal()); setPayNote(''); setPayConfirm(false); setPayError('') }}
                  className="flex-1 h-9 rounded-[8px] border border-[#e5e7eb] text-[12px] font-medium font-body hover:bg-white transition-colors">Cancel</button>
                <button onClick={handleRecordPayment} disabled={paySaving || !payAmount || !payConfirm}
                  className="flex-1 h-9 rounded-[8px] bg-[#027a48] text-[12px] font-semibold text-white font-display hover:bg-[#065f46] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {paySaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Record Payment
                </button>
              </div>
            </div>
          )}

          {/* Grace extension success */}
          {graceSuccess && (
            <div className="rounded-[10px] border border-[#bbf7d0] bg-[#ecfdf3] p-4 flex items-start gap-3">
              <CheckmarkCircle01Icon size={16} color="#027a48" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#027a48] font-display">Grace period extended</p>
                <p className="text-[12px] text-[#065f46] font-body mt-0.5">The student&apos;s deadline has been updated and access restored if previously locked.</p>
              </div>
            </div>
          )}

          {/* Grace extension form */}
          {showGrace && (
            <div className="rounded-[10px] border border-[#bae6fd] bg-[#f0f9ff] p-4 flex flex-col gap-3">
              <p className="text-[13px] font-semibold text-[#0369a1] font-display">Extend Grace Period</p>
              {nextDue && (
                <p className="text-[11px] text-[#0369a1] font-body">
                  Current deadline: <span className="font-semibold">{new Date(nextDue).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </p>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">New deadline date</label>
                <input
                  type="date"
                  value={graceDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={e => { setGraceDate(e.target.value); setGraceError('') }}
                  className="h-9 px-3 border border-[#bae6fd] rounded-[6px] text-[13px] font-body text-[#111827] bg-white focus:outline-none focus:border-[#0369a1]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#374151] font-body">Reason <span className="text-[#9ca3af] font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={graceReason}
                  onChange={e => setGraceReason(e.target.value)}
                  placeholder="e.g. Approved by finance team"
                  className="h-9 px-3 border border-[#bae6fd] rounded-[6px] text-[13px] font-body text-[#111827] bg-white focus:outline-none focus:border-[#0369a1] placeholder:text-[#9ca3af]"
                />
              </div>
              {graceError && (
                <p className="flex items-center gap-1.5 text-[12px] text-[#d51520] font-body">
                  <AlertCircleIcon size={13} color="#d51520" strokeWidth={1.5} /> {graceError}
                </p>
              )}
              <div className="flex gap-2">
                <button onClick={() => { setShowGrace(false); setGraceDate(''); setGraceReason(''); setGraceError('') }}
                  className="flex-1 h-9 rounded-[8px] border border-[#e5e7eb] text-[12px] font-medium font-body hover:bg-white transition-colors">
                  Cancel
                </button>
                <button onClick={handleGraceExtension} disabled={graceSaving}
                  className="flex-1 h-9 rounded-[8px] bg-[#0369a1] text-[12px] font-semibold text-white font-display hover:bg-[#075985] disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors">
                  {graceSaving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  Confirm Extension
                </button>
              </div>
            </div>
          )}

          {/* Confirm suspend/reactivate */}
          {confirm && (
            <div className={`rounded-[10px] border p-4 flex flex-col gap-3 ${accountActive ? 'border-[#fecdca] bg-[#fef2f2]' : 'border-[#bbf7d0] bg-[#ecfdf3]'}`}>
              <p className="text-[13px] font-semibold text-[#111827] font-display">
                {accountActive ? `Suspend ${student.name ?? 'this student'}?` : `Reactivate ${student.name ?? 'this student'}?`}
              </p>
              <p className="text-[12px] text-[#4b5563] font-body leading-relaxed">
                {accountActive
                  ? 'They will lose access to the portal immediately. You can reactivate them once their payment is settled.'
                  : 'Their account will be restored and they can log in again.'}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(false)}
                  className="flex-1 h-9 rounded-[8px] border border-[#e5e7eb] text-[12px] font-medium font-body hover:bg-white transition-colors">
                  Cancel
                </button>
                <button onClick={toggleAccount} disabled={toggling}
                  className={`flex-1 h-9 rounded-[8px] text-[12px] font-semibold text-white font-display disabled:opacity-60 flex items-center justify-center gap-1.5 transition-colors ${
                    accountActive ? 'bg-[#d51520] hover:bg-[#b81119]' : 'bg-[#027a48] hover:bg-[#065f46]'
                  }`}>
                  {toggling && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
                  {accountActive ? 'Yes, Suspend' : 'Yes, Reactivate'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer — only show if we have the user's account details */}
        {!loadingUser && uid && !confirm && !showGrace && !showAdjust && !showPayment && (
          <div className="px-5 py-4 border-t border-[#f3f4f6] flex flex-col gap-2">
            {/* Record Payment */}
            {planId && (
              <button
                onClick={() => { setShowPayment(true); setPaySuccess(false); setAccessGranted(false); setPayError('') }}
                className="w-full h-10 rounded-[8px] text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#bbf7d0] bg-[#f0fdf4] text-[#027a48] hover:bg-[#dcfce7]"
              >
                <Payment01Icon size={15} strokeWidth={1.5} /> Record Manual Payment
              </button>
            )}
            {/* Adjust Price */}
            {planId && (
              <button
                onClick={() => { setShowAdjust(true); setAdjSuccess(false); setAdjError('') }}
                className="w-full h-10 rounded-[8px] text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#fde68a] bg-[#fffbeb] text-[#d97706] hover:bg-[#fef3c7]"
              >
                <PencilEdit01Icon size={15} strokeWidth={1.5} /> Adjust Price
              </button>
            )}
            {/* Extend grace period */}
            <button
              onClick={() => { setShowGrace(true); setGraceSuccess(false); setGraceError('') }}
              className="w-full h-10 rounded-[8px] text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] hover:bg-[#e0f2fe]"
            >
              <Time01Icon size={15} strokeWidth={1.5} /> Extend Grace Period
            </button>
            {/* Suspend / Reactivate */}
            <button
              onClick={() => setConfirm(true)}
              className={`w-full h-10 rounded-[8px] text-[13px] font-semibold font-display flex items-center justify-center gap-2 transition-colors ${
                accountActive
                  ? 'border border-[#fecdca] bg-[#fef2f2] text-[#d51520] hover:bg-[#fee2e2]'
                  : 'border border-[#bbf7d0] bg-[#ecfdf3] text-[#027a48] hover:bg-[#d1fae5]'
              }`}
            >
              {accountActive
                ? <><UserBlock01Icon size={15} strokeWidth={1.5} /> Suspend Account</>
                : <><CheckmarkCircle01Icon size={15} strokeWidth={1.5} /> Reactivate Account</>
              }
            </button>
          </div>
        )}
      </div>
    </>
  )
}

function PaymentsTab({ cohortId, programId }: { cohortId: string; programId: number | null }) {
  const [overview, setOverview]           = useState<PaymentOverview | null>(null)
  const [loading,  setLoading]            = useState(true)
  const [error,    setError]              = useState<string | null>(null)
  const [refreshing, setRefreshing]       = useState(false)
  const [selected, setSelected]           = useState<PaymentOverviewStudent | null>(null)
  const [search,   setSearch]             = useState('')
  const [showEnroll, setShowEnroll]       = useState(false)

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true)
    setError(null)
    try {
      const res = await apiClient.get(`/admin/cohorts/${cohortId}/payment-overview`)
      const raw = res.data
      setOverview((raw?.data ?? raw) as PaymentOverview)
    } catch (e) { setError(getApiError(e)) } finally { setLoading(false); setRefreshing(false) }
  }, [cohortId])

  useEffect(() => { load() }, [load])

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loading01Icon size={22} className="animate-spin text-[#d51520]" strokeWidth={1.5} />
    </div>
  )

  if (error) return (
    <div className="m-6 flex items-center gap-3 bg-[#fef2f2] border border-[#fecdca] rounded-[10px] p-4">
      <AlertCircleIcon size={16} color="#d51520" strokeWidth={1.5} />
      <p className="text-[13px] text-[#d51520] font-body">{error}</p>
    </div>
  )

  if (!overview) return null

  const students         = overview.students ?? overview.enrollments ?? []
  const filteredStudents = students.filter(s => {
    if (!search.trim()) return true
    const q = search.toLowerCase()
    return (s.name ?? '').toLowerCase().includes(q) || (s.email ?? '').toLowerCase().includes(q)
  })
  const totals           = overview.totals
  const totalEnrolled    = totals?.students    ?? overview.total_enrolled    ?? overview.totalEnrolled    ?? students.length
  const totalExpected    = totals?.expected    ?? 0
  const totalRevenue     = totals?.collected   ?? overview.total_revenue     ?? overview.totalRevenue     ?? 0
  const totalOutstanding = totals?.outstanding ?? overview.total_outstanding ?? overview.totalOutstanding ?? 0

  return (
    <>
      <div className="px-6 py-5">
        {/* Summary stat row */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Total Students',    value: String(totalEnrolled),    icon: <Invoice01Icon   size={18} color="#7c3aed" strokeWidth={1.5} />, tint: '#f5f3ff' },
            { label: 'Expected',          value: fmt(totalExpected),       icon: <Payment01Icon   size={18} color="#0369a1" strokeWidth={1.5} />, tint: '#f0f9ff' },
            { label: 'Collected',         value: fmt(totalRevenue),        icon: <Payment01Icon   size={18} color="#0d9488" strokeWidth={1.5} />, tint: '#f0fdfa' },
            { label: 'Outstanding',       value: fmt(totalOutstanding),    icon: <AlertCircleIcon size={18} color="#d97706" strokeWidth={1.5} />, tint: '#fffbeb' },
          ].map(({ label, value, icon, tint }) => (
            <div key={label} className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)] p-4">
              <div className="flex items-start justify-between mb-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#9ca3af] font-display">{label}</p>
                <div className="w-8 h-8 rounded-[8px] flex items-center justify-center flex-shrink-0" style={{ background: tint }}>
                  {icon}
                </div>
              </div>
              <p className="text-[22px] font-bold text-[#111827] font-display leading-none">{value}</p>
            </div>
          ))}
        </div>

        {/* Student payment table */}
        <div className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#f3f4f6] flex items-center gap-3">
            <p className="text-[13px] font-semibold text-[#111827] font-display flex-shrink-0">Per-Student Breakdown</p>
            <div className="relative flex-1 max-w-[240px]">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9ca3af]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z" />
              </svg>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name or email…"
                className="w-full h-8 pl-8 pr-3 rounded-[6px] border border-[#e5e7eb] text-[12px] text-[#111827] font-body outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
              />
            </div>
            <button
              onClick={() => load(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 h-8 px-3 border border-[#e5e7eb] rounded-[6px] text-[12px] font-body text-[#374151] hover:bg-[#f9fafb] transition-colors disabled:opacity-60 flex-shrink-0"
            >
              <RefreshIcon size={13} color="#4b5563" strokeWidth={1.5} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              onClick={() => setShowEnroll(true)}
              className="ml-auto flex items-center gap-1.5 h-8 px-3 bg-[#d51520] hover:bg-[#b81119] text-white rounded-[6px] text-[12px] font-semibold font-display flex-shrink-0 transition-colors"
            >
              <UserAdd01Icon size={13} strokeWidth={2} /> Enroll Student
            </button>
          </div>
          {students.length === 0 ? (
            <div className="py-14 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-[10px] bg-[#f3f4f6] flex items-center justify-center mb-3">
                <Payment01Icon size={22} color="#9ca3af" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-[#374151] font-display mb-1">No payment data yet</p>
              <p className="text-[12px] text-[#9ca3af] font-body">Payment data will appear once students complete a payment.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="bg-[#f9fafb]">
                  {['Student', 'Payment Mode', 'Status', 'Paid', 'Outstanding', 'Next Due'].map(h => (
                    <th key={h} className={`px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4b5563] font-display ${
                      h === 'Paid' || h === 'Outstanding' ? 'text-right' : 'text-left'
                    }`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, i) => {
                  const status = s.status ?? s.plan_status ?? s.planStatus ?? '—'
                  const outstanding = s.outstanding_amount ?? s.amount_outstanding ?? s.amountOutstanding ?? 0
                  return (
                    <tr
                      key={i}
                      onClick={() => setSelected(s)}
                      className="border-b border-[#f3f4f6] transition-colors cursor-pointer hover:bg-[#fafafa]"
                    >
                      <td className="px-4 py-3.5">
                        <p className="text-[13px] font-semibold text-[#111827] font-display">{s.name ?? '—'}</p>
                        {s.email && <p className="text-[11px] text-[#6b7280] font-body mt-0.5">{s.email}</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-[12px] text-[#374151] font-body">{(s.payment_mode ?? s.paymentMode ?? 'FULL').replace(/_/g, ' ')}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        {status !== '—'
                          ? <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold font-display ${PAY_STATUS[status.toUpperCase()] ?? 'bg-[#f3f4f6] text-[#4b5563]'}`}>{status}</span>
                          : <span className="text-[12px] text-[#d1d5db] font-body">—</span>}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="text-[13px] font-semibold text-[#111827] font-display">{fmt(s.amount_paid ?? s.amountPaid ?? 0, s.currency)}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className={`text-[13px] font-semibold font-display ${outstanding > 0 ? 'text-[#d51520]' : 'text-[#9ca3af]'}`}>
                          {fmt(outstanding, s.currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="text-[12px] text-[#6b7280] font-body">
                          {(s.next_due_date ?? s.nextDueDate)
                            ? new Date((s.next_due_date ?? s.nextDueDate)!).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
                            : '—'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selected && (
        <PaymentStudentSidebar student={selected} cohortId={cohortId} onClose={() => setSelected(null)} onGraceSuccess={() => { setSelected(null); load(true) }} />
      )}
      {showEnroll && (
        <EnrollStudentModal
          cohortId={cohortId}
          programId={programId}
          onClose={() => setShowEnroll(false)}
          onSuccess={() => { setShowEnroll(false); load(true) }}
        />
      )}
    </>
  )
}

// ── Tab: Closure ──────────────────────────────────────────────────────────────
interface ClosurePreviewParticipant {
  user_id: number
  user_name: string
  user_email: string
  completion_percent: number
  completion_status: string
  proposed_outcome: string
  already_graduated: boolean
}
interface IssuableCertificate { id: number; title: string; is_required: boolean }
interface ScheduleGate { passed: boolean; unresolved_count: number }
interface ClosurePreview {
  cohort_id: number
  cohort_status: string
  completion_pass_percent: number
  schedule_gate: ScheduleGate
  participant_count: number
  proposed_graduate_count: number
  participants: ClosurePreviewParticipant[]
  issuable_certificates: IssuableCertificate[]
}
interface ForumGroupOption { id: number; name: string; status?: string }
interface ClosureResult {
  cohort_status: string
  graduated_count: number
  incomplete_count: number
}

function ClosureTab({ cohortId, cohortStatus, onCohortClosed }: { cohortId: string; cohortStatus?: string; onCohortClosed?: () => void }) {
  const [preview,         setPreview]         = useState<ClosurePreview | null>(null)
  const [previewLoading,  setPreviewLoading]  = useState(false)
  const [previewError,    setPreviewError]    = useState('')
  const [forumGroups,     setForumGroups]     = useState<ForumGroupOption[]>([])
  const [selectedForums,  setSelectedForums]  = useState<Set<number>>(new Set())
  const [selectedCerts,   setSelectedCerts]   = useState<Set<number>>(new Set())
  const [graduateByThreshold, setGraduateByThreshold] = useState(true)
  const [manualIncludes,  setManualIncludes]  = useState<Set<number>>(new Set())
  const [manualExcludes,  setManualExcludes]  = useState<Set<number>>(new Set())
  const [completionDate,  setCompletionDate]  = useState(new Date().toISOString().split('T')[0])
  const [closing,         setClosing]         = useState(false)
  const [closeError,      setCloseError]      = useState('')
  const [result,          setResult]          = useState<ClosureResult | null>(null)
  const [showConfirm,     setShowConfirm]     = useState(false)

  const alreadyClosed = cohortStatus === 'CLOSED'

  useEffect(() => {
    async function loadForumGroups() {
      try {
        const res = await apiClient.get('/admin/forum-groups?status=ACTIVE&size=100')
        const raw = unwrap<{ forum_groups?: ForumGroupOption[]; groups?: ForumGroupOption[]; content?: ForumGroupOption[] } | ForumGroupOption[]>(res.data)
        const list: ForumGroupOption[] = Array.isArray(raw)
          ? raw
          : raw?.forum_groups ?? raw?.groups ?? (raw as { content?: ForumGroupOption[] })?.content ?? []
        setForumGroups(list.filter(g => (g.status ?? 'ACTIVE') === 'ACTIVE'))
      } catch { /* ignore */ }
    }
    loadForumGroups()
  }, [])

  async function loadPreview() {
    setPreviewLoading(true); setPreviewError('')
    try {
      const res = await apiClient.get(`/admin/cohorts/${cohortId}/closure-preview`)
      const data = unwrap<ClosurePreview>(res.data)
      setPreview(data)
      // Pre-select certificates marked as required
      const requiredIds = new Set(data.issuable_certificates.filter(c => c.is_required).map(c => c.id))
      setSelectedCerts(requiredIds)
      // Lock already-graduated students into Include — they were processed in a prior run
      const prevGraduated = new Set(data.participants.filter(p => p.already_graduated).map(p => p.user_id))
      if (prevGraduated.size > 0) setManualIncludes(prevGraduated)
    } catch (e) {
      setPreviewError(getApiError(e))
    } finally {
      setPreviewLoading(false)
    }
  }

  async function handleClose() {
    if (!preview) return
    setClosing(true); setCloseError('')
    try {
      const body: Record<string, unknown> = {
        graduate_by_threshold: graduateByThreshold,
        completion_date: completionDate,
        cancel_pending_invites: true,
      }
      if (manualIncludes.size > 0) body.graduate_user_ids = Array.from(manualIncludes)
      if (manualExcludes.size > 0) body.exclude_user_ids  = Array.from(manualExcludes)
      if (selectedForums.size > 0) body.forum_group_ids   = Array.from(selectedForums)
      if (selectedCerts.size  > 0) body.certificate_ids   = Array.from(selectedCerts)

      const res = await apiClient.post(`/admin/cohorts/${cohortId}/close`, body)
      const data = unwrap<ClosureResult>(res.data)
      setResult(data)
      onCohortClosed?.()
    } catch (e) {
      setCloseError(getApiError(e))
    } finally {
      setClosing(false)
    }
  }

  function toggleForum(id: number) {
    setSelectedForums(prev => { const s = new Set(prev); if (s.has(id)) { s.delete(id) } else { s.add(id) }; return s })
  }
  function toggleCert(id: number) {
    setSelectedCerts(prev => { const s = new Set(prev); if (s.has(id)) { s.delete(id) } else { s.add(id) }; return s })
  }
  function toggleManualInclude(uid: number) {
    setManualIncludes(prev => { const s = new Set(prev); if (s.has(uid)) { s.delete(uid) } else { s.add(uid) }; return s })
    setManualExcludes(prev => { const s = new Set(prev); s.delete(uid); return s })
  }
  function toggleManualExclude(uid: number) {
    setManualExcludes(prev => { const s = new Set(prev); if (s.has(uid)) { s.delete(uid) } else { s.add(uid) }; return s })
    setManualIncludes(prev => { const s = new Set(prev); s.delete(uid); return s })
  }

  // Success state
  if (result) {
    return (
      <div className="p-8 max-w-[640px]">
        <div className="bg-[#ecfdf3] border border-[#bbf7d0] rounded-[12px] p-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-full bg-[#16a34a] flex items-center justify-center flex-shrink-0">
              <CheckmarkCircle01Icon size={20} color="white" strokeWidth={2} />
            </div>
            <div>
              <h3 className="text-[16px] font-bold text-[#111827] font-display mb-1">Cohort Closed Successfully</h3>
              <p className="text-[13px] text-[#374151] font-body">
                <strong>{result.graduated_count}</strong> student{result.graduated_count !== 1 ? 's' : ''} graduated.{' '}
                <strong>{result.incomplete_count}</strong> marked incomplete.
              </p>
              <p className="text-[12px] text-[#6b7280] font-body mt-1">
                Graduates have been notified and added to the selected forum group(s).
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Already-closed state (no result yet loaded, but cohort status is CLOSED)
  if (alreadyClosed && !result) {
    return (
      <div className="p-8 max-w-[640px]">
        <div className="bg-[#f3f4f6] border border-[#e5e7eb] rounded-[12px] p-6 flex items-start gap-4">
          <div className="w-10 h-10 rounded-full bg-[#374151] flex items-center justify-center flex-shrink-0">
            <CheckmarkCircle01Icon size={20} color="white" strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-[#111827] font-display mb-1">This cohort is closed</h3>
            <p className="text-[13px] text-[#4b5563] font-body">
              The cohort has already been closed and students have been graduated. View the Certificates tab to see issued certificates.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-[780px] flex flex-col gap-6">
      {/* Intro */}
      <div>
        <h2 className="text-[16px] font-bold text-[#111827] font-display mb-1">Close Cohort</h2>
        <p className="text-[13px] text-[#6b7280] font-body">
          Closing a cohort graduates the selected students, issues certificates, adds them to forum groups, and sets the cohort status to CLOSED. This action is irreversible.
        </p>
      </div>

      {/* Step 1 — Load preview */}
      {!preview && (
        <div className="bg-white border border-[#eaecf0] rounded-[10px] p-6">
          <h3 className="text-[14px] font-semibold text-[#111827] font-display mb-1">Step 1 — Load Closure Preview</h3>
          <p className="text-[13px] text-[#6b7280] font-body mb-4">
            The preview checks the schedule gate, lists all students, and proposes outcomes based on the cohort&apos;s completion threshold.
          </p>
          {previewError && (
            <div className="flex items-start gap-2 px-3 py-2 rounded-[8px] bg-[#fef2f2] text-[#d51520] text-[13px] mb-3">
              <AlertCircleIcon size={14} strokeWidth={1.5} className="mt-0.5 flex-shrink-0" />
              {previewError}
            </div>
          )}
          <button
            onClick={loadPreview}
            disabled={previewLoading}
            className="flex items-center gap-2 h-9 px-4 rounded-[8px] bg-[#d51520] text-white text-[13px] font-semibold font-display hover:bg-[#b91219] transition-colors disabled:opacity-50"
          >
            {previewLoading && <Loading01Icon size={14} className="animate-spin" />}
            {previewLoading ? 'Loading Preview…' : 'Load Closure Preview'}
          </button>
        </div>
      )}

      {/* Preview loaded */}
      {preview && (
        <>
          {/* Schedule gate */}
          <div className={`border rounded-[10px] p-4 flex items-start gap-3 ${preview.schedule_gate.passed ? 'bg-[#ecfdf3] border-[#bbf7d0]' : 'bg-[#fef2f2] border-[#fecdca]'}`}>
            {preview.schedule_gate.passed
              ? <CheckmarkCircle01Icon size={18} color="#16a34a" strokeWidth={2} className="flex-shrink-0 mt-0.5" />
              : <AlertCircleIcon size={18} color="#d51520" strokeWidth={1.5} className="flex-shrink-0 mt-0.5" />}
            <div>
              <p className="text-[13px] font-semibold font-display" style={{ color: preview.schedule_gate.passed ? '#15803d' : '#b91219' }}>
                {preview.schedule_gate.passed ? 'Schedule gate passed — all sessions completed or cancelled' : `Schedule gate failed — ${preview.schedule_gate.unresolved_count} session(s) still unresolved`}
              </p>
              {!preview.schedule_gate.passed && (
                <p className="text-[12px] text-[#6b7280] font-body mt-0.5">
                  Mark all remaining sessions as Completed or Cancelled before closing.
                </p>
              )}
            </div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: 'Total Students', value: preview.participant_count },
              { label: 'Proposed Graduates', value: preview.proposed_graduate_count },
              { label: 'Completion Threshold', value: `${preview.completion_pass_percent}%` },
            ].map(s => (
              <div key={s.label} className="bg-white border border-[#eaecf0] rounded-[10px] p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af] font-display mb-1">{s.label}</p>
                <p className="text-[24px] font-bold text-[#111827] font-display">{s.value}</p>
              </div>
            ))}
          </div>

          {/* Graduate by threshold toggle */}
          <div className="bg-white border border-[#eaecf0] rounded-[10px] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[14px] font-semibold text-[#111827] font-display">Graduate by threshold</p>
                <p className="text-[12px] text-[#6b7280] font-body mt-0.5">
                  Auto-include all students at or above {preview.completion_pass_percent}% completion.
                </p>
              </div>
              <button
                onClick={() => setGraduateByThreshold(prev => !prev)}
                className={`relative w-10 h-6 rounded-full transition-colors ${graduateByThreshold ? 'bg-[#d51520]' : 'bg-[#d1d5db]'}`}
              >
                <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${graduateByThreshold ? 'left-5' : 'left-1'}`} />
              </button>
            </div>

            {/* Student table */}
            <div className="border border-[#f3f4f6] rounded-[8px] overflow-hidden">
              <div className="grid grid-cols-[1fr_80px_120px_88px_88px] items-center px-3 py-2 bg-[#f9fafb] border-b border-[#f3f4f6]">
                {['Student', 'Score', 'Proposed', 'Include', 'Exclude'].map(h => (
                  <span key={h} className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280] font-display">{h}</span>
                ))}
              </div>
              {preview.participants.map(p => {
                const isIncluded = manualIncludes.has(p.user_id)
                const isExcluded = manualExcludes.has(p.user_id)
                const effectiveOutcome = isIncluded ? 'GRADUATED' : isExcluded ? 'INCOMPLETE' : p.proposed_outcome
                return (
                  <div key={p.user_id} className={`grid grid-cols-[1fr_80px_120px_88px_88px] items-center px-3 py-2.5 border-b border-[#f3f4f6] last:border-b-0 ${p.already_graduated ? 'bg-[#f0fdf4]' : 'hover:bg-[#f9fafb]'}`}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-semibold text-[#111827] font-display truncate">{p.user_name}</p>
                        {p.already_graduated && (
                          <span className="flex-shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-bold font-display bg-[#dcfce7] text-[#15803d]">Graduated</span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6b7280] font-body truncate">{p.user_email}</p>
                    </div>
                    <p className="text-[13px] text-[#374151] font-body">{p.completion_percent}%</p>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold font-display w-fit ${effectiveOutcome === 'GRADUATED' ? 'bg-[#ecfdf3] text-[#15803d]' : 'bg-[#f3f4f6] text-[#4b5563]'}`}>
                      {effectiveOutcome}
                    </span>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={isIncluded}
                        disabled={p.already_graduated}
                        onChange={() => !p.already_graduated && toggleManualInclude(p.user_id)}
                        className={`w-4 h-4 rounded accent-[#d51520] ${p.already_graduated ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      />
                    </div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={isExcluded}
                        disabled={p.already_graduated}
                        onChange={() => !p.already_graduated && toggleManualExclude(p.user_id)}
                        className={`w-4 h-4 rounded accent-[#374151] ${p.already_graduated ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Forum groups */}
          <div className="bg-white border border-[#eaecf0] rounded-[10px] p-5">
            <p className="text-[14px] font-semibold text-[#111827] font-display mb-1">Add graduates to forum groups</p>
            <p className="text-[12px] text-[#6b7280] font-body mb-3">Select which alumni communities graduates will join.</p>
            {forumGroups.length === 0 ? (
              <p className="text-[13px] text-[#9ca3af] font-body">No active forum groups found. Create one in Forum Groups first.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {forumGroups.map(fg => (
                  <label key={fg.id} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={selectedForums.has(fg.id)}
                      onChange={() => toggleForum(fg.id)}
                      className="w-4 h-4 rounded accent-[#d51520]"
                    />
                    <span className="text-[13px] font-medium text-[#374151] font-body group-hover:text-[#111827]">{fg.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Certificates */}
          {preview.issuable_certificates.length > 0 && (
            <div className="bg-white border border-[#eaecf0] rounded-[10px] p-5">
              <p className="text-[14px] font-semibold text-[#111827] font-display mb-1">Issue certificates</p>
              <p className="text-[12px] text-[#6b7280] font-body mb-3">Select certificates to issue to graduating students.</p>
              <div className="flex flex-col gap-2">
                {preview.issuable_certificates.map(c => (
                  <label key={c.id} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={selectedCerts.has(c.id)}
                      onChange={() => toggleCert(c.id)}
                      className="w-4 h-4 rounded accent-[#d51520]"
                    />
                    <span className="text-[13px] font-medium text-[#374151] font-body group-hover:text-[#111827]">
                      {c.title}
                      {c.is_required && <span className="ml-1.5 text-[10px] font-bold text-[#d51520] font-display">REQUIRED</span>}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Completion date */}
          <div className="bg-white border border-[#eaecf0] rounded-[10px] p-5">
            <label className="block text-[14px] font-semibold text-[#111827] font-display mb-1">Completion date</label>
            <p className="text-[12px] text-[#6b7280] font-body mb-3">The official completion date recorded in graduation records.</p>
            <input
              type="date"
              value={completionDate}
              onChange={e => setCompletionDate(e.target.value)}
              className="h-10 px-3 rounded-[6px] border border-[#e5e7eb] text-[13px] text-[#111827] font-body focus:outline-none focus:ring-2 focus:ring-[#d51520]/20 focus:border-[#d51520]"
            />
          </div>

          {/* Close button */}
          <div className="flex flex-col gap-3">
            {closeError && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-[8px] bg-[#fef2f2] text-[#d51520] text-[13px]">
                <AlertCircleIcon size={14} strokeWidth={1.5} className="mt-0.5 flex-shrink-0" />
                {closeError}
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowConfirm(true)}
                disabled={closing || !preview.schedule_gate.passed}
                className="flex items-center gap-2 h-10 px-5 rounded-[8px] bg-[#d51520] text-white text-[14px] font-semibold font-display hover:bg-[#b91219] transition-colors disabled:opacity-50"
              >
                {closing && <Loading01Icon size={15} className="animate-spin" />}
                {closing ? 'Closing Cohort…' : 'Close Cohort & Graduate Students'}
              </button>
              {!preview.schedule_gate.passed && (
                <p className="text-[12px] text-[#d51520] font-body">Resolve all sessions first.</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Confirm close modal */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-[12px] shadow-xl w-[460px] max-w-[95vw]">
            <div className="px-6 pt-6 pb-4">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-[#fef2f2] flex items-center justify-center flex-shrink-0">
                  <AlertCircleIcon size={20} color="#d51520" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-[#111827] font-display mb-1">Close this cohort?</h3>
                  <p className="text-[13px] text-[#4b5563] font-body leading-relaxed">
                    This will graduate the selected students, issue certificates, and add them to the chosen forum groups. Graduates will be notified. <strong>This action cannot be undone.</strong>
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#f3f4f6]">
              <button
                onClick={() => setShowConfirm(false)}
                className="h-9 px-4 rounded-[8px] border border-[#e5e7eb] text-[13px] font-semibold text-[#374151] font-display hover:bg-[#f9fafb] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => { setShowConfirm(false); handleClose() }}
                disabled={closing}
                className="flex items-center gap-2 h-9 px-4 rounded-[8px] bg-[#d51520] text-white text-[13px] font-semibold font-display hover:bg-[#b91219] transition-colors disabled:opacity-50"
              >
                {closing && <Loading01Icon size={14} className="animate-spin" />}
                Yes, Close Cohort
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
const TABS = ['Curriculum', 'Schedule', 'People', 'Reviews', 'Payments', 'Certificates', 'Closure'] as const
type Tab = typeof TABS[number]

const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-[#ecfdf3] text-[#027a48]', UPCOMING: 'bg-[#eff6ff] text-[#1d4ed8]', CLOSED: 'bg-[#f3f4f6] text-[#4b5563]',
}

export default function CohortDetailPage() {
  const params        = useParams()
  const router        = useRouter()
  const searchParams  = useSearchParams()
  const cohortId      = params.cohortId as string
  // programId may be passed as a query param from the cohorts list or programs page
  const urlProgramId  = searchParams.get('programId') ? Number(searchParams.get('programId')) : null

  const [cohort, setCohort]       = useState<Cohort | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('Curriculum')
  const [loading, setLoading]     = useState(true)
  const { setCollapsed }          = useSidebar()

  // Auto-collapse sidebar when Curriculum tab is active
  useEffect(() => {
    setCollapsed(activeTab === 'Curriculum')
    return () => setCollapsed(false)
  }, [activeTab, setCollapsed])

  useEffect(() => {
    async function loadCohort() {
      try {
        const res = await apiClient.get(`/admin/cohorts/${cohortId}`)
        const raw = unwrap<Record<string, unknown>>(res.data)
        const c   = (raw && typeof raw === 'object' && 'cohort' in raw && raw.cohort && typeof raw.cohort === 'object' ? raw.cohort : raw) as Cohort
        setCohort(c)

        // Supplement dates from the program cohorts list if the single endpoint doesn't return them
        const pId = c?.programId ?? c?.program_id ?? c?.programmeId ?? c?.programme_id ?? c?.program?.id ?? c?.programme?.id ?? null
        if (pId) {
          try {
            const listRes = await apiClient.get(`/admin/programs/${pId}/cohorts?size=50`)
            const ld = unwrap<{ cohorts?: Cohort[]; content?: Cohort[] } | Cohort[]>(listRes.data)
            const list: Cohort[] = Array.isArray(ld)
              ? ld
              : (ld as { cohorts?: Cohort[]; content?: Cohort[] })?.cohorts
                ?? (ld as { cohorts?: Cohort[]; content?: Cohort[] })?.content
                ?? []
            const match = list.find(co => co.id === Number(cohortId))
            if (match) {
              setCohort(prev => prev ? {
                ...prev,
                start_date: prev.start_date ?? match.start_date,
                end_date:   prev.end_date   ?? match.end_date,
                startDate:  prev.startDate  ?? match.startDate,
                endDate:    prev.endDate    ?? match.endDate,
              } : prev)
            }
          } catch { /* ignore — dates stay as returned by single cohort endpoint */ }
        }
      } catch { /* ignore */ } finally { setLoading(false) }
    }
    loadCohort()
  }, [cohortId])

  const programId = urlProgramId ?? cohort?.programId ?? cohort?.program_id ?? cohort?.programmeId ?? cohort?.programme_id ?? cohort?.program?.id ?? cohort?.programme?.id ?? null

  function goBack() {
    if (programId) {
      router.push(`/admin/programs/${programId}`)
    } else {
      router.back()
    }
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-[#f3f4f6] flex-shrink-0">
        <button onClick={goBack}
          className="w-8 h-8 flex items-center justify-center rounded-[6px] hover:bg-[#f3f4f6] transition-colors">
          <ArrowLeft01Icon size={16} color="#374151" strokeWidth={1.5} />
        </button>
        {loading
          ? <div className="h-5 w-56 bg-[#f3f4f6] rounded animate-pulse" />
          : (
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="flex flex-col min-w-0">
                {cohort?.program && (
                  <p className="text-[11px] text-[#4b5563] font-body truncate">{cohort.program.title}</p>
                )}
                <h1 className="text-[16px] font-bold text-[#111827] font-display truncate">{cohort?.title ?? 'Cohort'}</h1>
              </div>
              {cohort?.status && (
                <span className={`flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold font-display ${STATUS_STYLE[cohort.status] ?? 'bg-[#f3f4f6] text-[#374151]'}`}>
                  {cohort.status}
                </span>
              )}
            </div>
          )
        }
        {cohort && (
          <div className="flex items-center gap-4 text-[12px] text-[#4b5563] font-body ml-auto flex-shrink-0">
            <span>Start: <span className="text-[#374151] font-medium">{formatDate(cohort.start_date ?? cohort.startDate)}</span></span>
            <span>End: <span className="text-[#374151] font-medium">{formatDate(cohort.end_date ?? cohort.endDate)}</span></span>
          </div>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 px-6 bg-white border-b border-[#f3f4f6] flex-shrink-0">
        {TABS.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`flex items-center gap-1.5 px-4 py-3 text-[13px] font-semibold font-display border-b-2 transition-colors ${
              activeTab === tab ? 'border-[#d51520] text-[#d51520]' : 'border-transparent text-[#4b5563] hover:text-[#374151]'
            }`}>
            {tab === 'Curriculum'   && <BookOpen01Icon    size={14} strokeWidth={1.5} />}
            {tab === 'Schedule'     && <VideoReplayIcon   size={14} strokeWidth={1.5} />}
            {tab === 'People'       && <UserGroup02Icon   size={14} strokeWidth={1.5} />}
            {tab === 'Reviews'      && <StarIcon          size={14} strokeWidth={1.5} />}
            {tab === 'Payments'     && <Payment01Icon     size={14} strokeWidth={1.5} />}
            {tab === 'Certificates' && <Certificate01Icon size={14} strokeWidth={1.5} />}
            {tab === 'Closure'      && <Mortarboard01Icon size={14} strokeWidth={1.5} />}
            {tab}
          </button>
        ))}
      </div>

      {/* Tab content — all three stay mounted so CurriculumTab state survives tab switches.
          display:contents makes the wrapper transparent to layout; display:none hides it. */}
      <div
        className="flex-1 bg-white"
        style={activeTab === 'Curriculum' ? { display: 'flex', flexDirection: 'column', overflow: 'hidden' } : { overflowY: 'auto' }}
      >
        <div style={activeTab === 'Curriculum' ? { display: 'contents' } : { display: 'none' }}>
          <CurriculumTab cohortId={cohortId} programId={programId} parentLoading={loading} onProgramIdResolved={id => setCohort(prev => prev ? { ...prev, program_id: id } : prev)} />
        </div>
        <div style={activeTab === 'Schedule' ? { display: 'contents' } : { display: 'none' }}>
          <ScheduleTab cohortId={cohortId} />
        </div>
        <div style={activeTab === 'People' ? { display: 'contents' } : { display: 'none' }}>
          <PeopleTab cohortId={cohortId} />
        </div>
        <div style={activeTab === 'Reviews' ? { display: 'contents' } : { display: 'none' }}>
          <ReviewsTab cohortId={cohortId} programId={programId} />
        </div>
        <div style={activeTab === 'Payments' ? { display: 'contents' } : { display: 'none' }}>
          <PaymentsTab cohortId={cohortId} programId={programId} />
        </div>
        <div style={activeTab === 'Certificates' ? { display: 'contents' } : { display: 'none' }}>
          <CertificatesTab cohortId={cohortId} programId={programId} />
        </div>
        <div style={activeTab === 'Closure' ? { display: 'contents' } : { display: 'none' }}>
          <ClosureTab
            cohortId={cohortId}
            cohortStatus={cohort?.status}
            onCohortClosed={() => setCohort(prev => prev ? { ...prev, status: 'CLOSED' } : prev)}
          />
        </div>
      </div>
    </div>
  )
}
