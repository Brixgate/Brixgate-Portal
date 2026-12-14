'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { apiClient, unwrap } from '@/lib/api-client'
import type { Cohort as LegacyCohort } from './legacy/shared'

export interface CohortRecord extends LegacyCohort {
  total_students?: number
  total_instructors?: number
  // Seen on GET /admin/cohorts/5 (dev, Mon 14 Dec 2026).
  admission_period?: string // "05 Aug 2026 - 13 Aug 2026"
  duration?: string // "4 Weeks"
  learning_format?: string // "ONLINE"
  frequency?: string // "WEEKLY"
}

interface CohortContextValue {
  cohortId: string
  programId: number | null
  cohort: CohortRecord | null
  loading: boolean
  setCohort: React.Dispatch<React.SetStateAction<CohortRecord | null>>
  /** True while the curriculum editor is open: the header hides its actions (one primary button per screen). */
  editing: boolean
  setEditing: (v: boolean) => void
}

const Ctx = createContext<CohortContextValue | null>(null)

export function useCohort(): CohortContextValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCohort must be used inside CohortProvider')
  return v
}

/** Loads the cohort once for every tab. Same two requests the old page made on load. */
export function CohortProvider({ children }: { children: React.ReactNode }) {
  const params = useParams()
  const searchParams = useSearchParams()
  const cohortId = params.cohortId as string
  const urlProgramId = searchParams.get('programId') ? Number(searchParams.get('programId')) : null
  const [cohort, setCohort] = useState<CohortRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await apiClient.get(`/admin/cohorts/${cohortId}`)
        const raw = unwrap<Record<string, unknown>>(res.data)
        const c = (raw && typeof raw === 'object' && 'cohort' in raw && raw.cohort && typeof raw.cohort === 'object' ? raw.cohort : raw) as CohortRecord
        if (cancelled) return
        setCohort(c)
        // As before: fill in dates from the programme's cohort list if the detail lacks them.
        const pId = c?.programId ?? c?.program_id ?? c?.programmeId ?? c?.programme_id ?? c?.program?.id ?? c?.programme?.id ?? null
        if (pId && !(c.start_date ?? c.startDate)) {
          try {
            const listRes = await apiClient.get(`/admin/programs/${pId}/cohorts?size=50`)
            const ld = unwrap<{ cohorts?: CohortRecord[] }>(listRes.data)
            const match = (ld?.cohorts ?? []).find((co) => co.id === Number(cohortId))
            if (match && !cancelled) setCohort((prev) => (prev ? { ...prev, start_date: prev.start_date ?? match.start_date, end_date: prev.end_date ?? match.end_date } : prev))
          } catch { /* dates stay as the detail returned them */ }
        }
      } catch {
        // header shows "Cohort" and each tab shows its own error
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [cohortId])

  const programId = urlProgramId ?? cohort?.programId ?? cohort?.program_id ?? cohort?.programmeId ?? cohort?.programme_id ?? cohort?.program?.id ?? cohort?.programme?.id ?? null

  return <Ctx.Provider value={{ cohortId, programId, cohort, loading, setCohort, editing, setEditing }}>{children}</Ctx.Provider>
}
