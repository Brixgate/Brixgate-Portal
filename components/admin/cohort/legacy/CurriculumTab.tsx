'use client'

// Moved verbatim from app/(admin-portal)/admin/cohorts/[cohortId]/page.tsx (Thu 3 Dec 2026).
// Rebuilt tab by tab to the approved design; until then this file must keep its exact behaviour.

import { useState, useEffect, useCallback, useRef } from 'react'
import { Loading01Icon, BookOpen01Icon, CheckmarkCircle01Icon, AlertCircleIcon, DatabaseIcon, ArrowDown01Icon, ArrowRight01Icon, VideoReplayIcon, File01Icon, PencilEdit01Icon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { ProgramModuleLesson, ProgramModule, CohortModule, ResourceTypeChip } from './shared'

export function CurriculumTab({ cohortId, programId, parentLoading, onProgramIdResolved }: { cohortId: string; programId: number | null; parentLoading?: boolean; onProgramIdResolved?: (id: number) => void }) {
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
        <div className="px-6 py-4 border-b border-[#f3f4f6] flex items-center justify-between shrink-0 bg-white">
          <div>
            <p className="text-[13px] font-semibold text-text-pri font-display">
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
              className="flex items-center gap-2 h-9 px-4 border border-border-def rounded-8 text-[12px] font-medium text-[#374151] font-display hover:bg-bg-hover transition-colors disabled:opacity-50">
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
                <div className="w-5 h-5 rounded bg-border-def animate-pulse shrink-0" />
                <div className="h-4 bg-border-def rounded animate-pulse flex-1" />
              </div>
            ))
          ) : assignedModules.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <div className="w-14 h-14 rounded-12 bg-[#f3f4f6] flex items-center justify-center mb-4">
                <BookOpen01Icon size={28} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-text-pri font-display mb-1">No modules assigned</p>
              <p className="text-[13px] text-[#4b5563] font-body max-w-[280px]">
                Click &ldquo;Edit Curriculum&rdquo; to assign modules from the programme pool
              </p>
              <button onClick={enterEditMode} disabled={entering}
                className="mt-5 flex items-center gap-2 h-9 px-4 bg-[#d51520] text-white rounded-8 text-[12px] font-semibold font-display hover:bg-brix-red-hover transition-colors disabled:opacity-50">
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
                  }} className="w-full flex items-center gap-3 px-6 py-4 hover:bg-bg-hover transition-colors text-left">
                    {isOpen
                      ? <ArrowDown01Icon  size={14} color="#4b5563" strokeWidth={2} className="shrink-0" />
                      : <ArrowRight01Icon size={14} color="#4b5563" strokeWidth={2} className="shrink-0" />}
                    <div className="w-6 h-6 rounded-full bg-[#fef2f2] flex items-center justify-center shrink-0">
                      <span className="text-[10px] font-bold text-[#d51520] font-display">{idx + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-text-pri font-display truncate">{m.title}</p>
                      {m.description && <p className="text-[11px] text-[#4b5563] font-body mt-0.5 truncate">{m.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}</p>}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {m.status && (
                        <span className={`text-[9px] font-bold font-display px-1.5 py-0.5 rounded-[3px] uppercase tracking-wide ${
                          m.status === 'PUBLISHED' ? 'bg-status-success-bg text-[#027a48]' : 'bg-status-warning-bg text-[#b45309]'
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
                          <div className="h-3 bg-border-def rounded animate-pulse w-1/3" />
                        </div>
                      ) : (
                        <>
                          {lessons.length > 0 && (
                            <div className="mb-3">
                              <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#4b5563] font-display mb-1.5 pl-9">Lessons</p>
                              <div className="flex flex-col gap-0.5 pl-9">
                                {lessons.map(l => (
                                  <div key={l.id} className="flex items-center gap-2 py-1.5">
                                    <VideoReplayIcon size={12} color="#4b5563" strokeWidth={1.5} className="shrink-0" />
                                    <span className="text-[12px] font-medium text-[#374151] font-body flex-1 truncate">{l.title}</span>
                                    <span className="text-[10px] text-[#4b5563] font-body shrink-0">{l.content_type}{l.duration ? ` · ${l.duration}min` : ''}</span>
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
                                    <File01Icon size={12} color="#4b5563" strokeWidth={1.5} className="shrink-0" />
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
      <div className="w-[320px] shrink-0 border-r border-[#f3f4f6] flex flex-col">
        <div className="px-5 py-4 border-b border-[#f3f4f6] bg-white shrink-0">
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
                <div className="w-5 h-5 rounded bg-border-def animate-pulse shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="h-3.5 bg-border-def rounded animate-pulse w-3/4 mb-1.5" />
                  <div className="h-3 bg-border-def rounded animate-pulse w-1/2" />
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
                    state !== 'none' ? 'bg-[#fef9f9]' : 'hover:bg-bg-hover'
                  }`}>
                    {/* 3-state checkbox */}
                    <button
                      onClick={() => toggleModule(m)}
                      className={`w-5 h-5 rounded-[5px] border-2 shrink-0 flex items-center justify-center transition-all ${
                        state === 'full'
                          ? 'bg-[#d51520] border-[#d51520]'
                          : state === 'partial'
                          ? 'bg-white border-[#d51520]'
                          : 'border-[#d1d5db] bg-white hover:border-text-mute'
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
                        state !== 'none' ? 'text-[#d51520]' : 'text-text-pri'
                      }`}>{m.title}</p>
                      {m.description && (
                        <p className="text-[11px] text-text-sec font-body mt-0.5 truncate">{m.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}</p>
                      )}
                    </button>
                    {/* Expand toggle */}
                    <button
                      onClick={() => toggleExpand(m)}
                      className="w-7 h-7 flex items-center justify-center rounded-6 hover:bg-[#f3f4f6] transition-colors shrink-0"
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
                    <div className="bg-bg-hover border-t border-[#f3f4f6] px-4 py-2">
                      {isLoading ? (
                        <div className="py-3 pl-11">
                          <div className="h-3 bg-border-def rounded animate-pulse w-1/2 mb-2" />
                          <div className="h-3 bg-border-def rounded animate-pulse w-2/3" />
                        </div>
                      ) : lessons.length === 0 ? (
                        <p className="text-[12px] text-text-mute font-body py-3 pl-11">No lessons in this module</p>
                      ) : (
                        <div className="py-1">
                          {lessons.map(l => {
                            const checked = selectedLessonIds.has(l.id)
                            return (
                              <button key={l.id} onClick={() => toggleLesson(l.id, m.id)}
                                className="w-full flex items-center gap-2.5 py-2 px-1 rounded-6 hover:bg-[#f0f0f2] transition-colors text-left group">
                                <div className={`w-4 h-4 rounded-4 border-2 shrink-0 flex items-center justify-center transition-all ml-8 ${
                                  checked ? 'bg-[#d51520] border-[#d51520]' : 'border-[#d1d5db] bg-white group-hover:border-text-mute'
                                }`}>
                                  {checked && (
                                    <svg width="8" height="6" viewBox="0 0 8 6" fill="none">
                                      <path d="M1 3l2 2 4-4" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                </div>
                                <VideoReplayIcon size={11} color={checked ? '#d51520' : '#9ca3af'} strokeWidth={1.5} className="shrink-0" />
                                <span className={`flex-1 text-[12px] font-medium font-body truncate min-w-0 ${checked ? 'text-[#d51520]' : 'text-[#374151]'}`}>
                                  {l.title}
                                </span>
                                {l.content_type && (
                                  <span className="text-[10px] text-text-mute font-body shrink-0">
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
        <div className="px-6 py-4 border-b border-[#f3f4f6] flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <BookOpen01Icon size={14} color="#d51520" strokeWidth={1.5} />
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#d51520] font-display">Cohort Curriculum</p>
            </div>
            <p className="text-[12px] text-text-sec font-body">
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
              className="h-9 px-4 rounded-8 border border-border-def text-[12px] font-medium text-[#374151] font-body hover:bg-bg-hover transition-colors">
              Cancel
            </button>
            <button onClick={saveCurriculum} disabled={saving}
              className="h-9 px-4 rounded-8 bg-[#d51520] text-[12px] font-semibold text-white font-display hover:bg-brix-red-hover disabled:opacity-50 flex items-center gap-2 transition-colors">
              {saving && <Loading01Icon size={12} className="animate-spin" strokeWidth={2} />}
              Save Curriculum
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {selectedModuleCount === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-14 h-14 rounded-12 bg-[#f3f4f6] flex items-center justify-center mb-4">
                <BookOpen01Icon size={24} color="#d1d5db" strokeWidth={1.5} />
              </div>
              <p className="text-[14px] font-semibold text-text-pri font-display mb-1">No modules selected</p>
              <p className="text-[13px] text-text-sec font-body max-w-[280px]">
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
                  <div key={m.id} className={`rounded-10 border px-4 py-3.5 transition-colors ${
                    state === 'full' ? 'border-[#fecdca] bg-[#fef2f2]' : 'border-border-def bg-bg-hover'
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-[#d51520] flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-bold text-white font-display">{idx + 1}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-[13px] font-semibold font-display truncate ${
                          state === 'full' ? 'text-[#d51520]' : 'text-text-pri'
                        }`}>{m.title}</p>
                        <p className="text-[11px] text-text-sec font-body mt-0.5">
                          {selectedForMe.length} of {lessons.length} lesson{lessons.length !== 1 ? 's' : ''} included
                        </p>
                      </div>
                      {state === 'partial' && (
                        <span className="text-[9px] font-bold font-display px-1.5 py-0.5 rounded-4 uppercase bg-status-warning-bg text-[#b45309] border border-[#fde68a] shrink-0">
                          Partial
                        </span>
                      )}
                      {state === 'full' && (
                        <CheckmarkCircle01Icon size={14} color="#d51520" strokeWidth={1.5} className="shrink-0" />
                      )}
                    </div>
                    {state === 'partial' && selectedForMe.length > 0 && (
                      <div className="mt-2.5 pt-2.5 border-t border-border-def pl-9 flex flex-col gap-1">
                        {selectedForMe.map(l => (
                          <div key={l.id} className="flex items-center gap-2">
                            <VideoReplayIcon size={11} color="#9ca3af" strokeWidth={1.5} className="shrink-0" />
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
