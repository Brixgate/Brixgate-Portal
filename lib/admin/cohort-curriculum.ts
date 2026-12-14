import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, unwrap } from '@/lib/api-client'

// Field names from real dev responses (Mon 14 Dec 2026):
// GET /cohorts/5/modules and GET /admin/programs/1/modules?size=200.

export interface ProgramLesson { id: number; title: string; content_type?: string; duration?: number; order_index?: number }
export interface ProgramResource { id: number; title: string; type?: string; link?: string }
export interface ProgramModule {
  id: number; title: string; description?: string; order_index?: number; status?: string
  lessons?: ProgramLesson[]; resources?: ProgramResource[]
}
export interface CohortLesson { id: number; program_lesson_id?: number; title?: string; content_type?: string; order_index?: number }
export interface CohortModule {
  id: number; program_module_id?: number; title?: string; description?: string; order_index?: number
  module_status?: string; visibility_status?: string; lessons?: CohortLesson[]
}

const byOrder = <T extends { order_index?: number }>(a: T, b: T) => (a.order_index ?? 0) - (b.order_index ?? 0)
const key = (cohortId: string) => ['admin', 'cohorts', cohortId, 'curriculum']

/** The same two reads the old tab made: the cohort's modules and the programme's module bank. */
export function useCohortCurriculum(cohortId: string, programId: number | null) {
  return useQuery({
    queryKey: [...key(cohortId), programId],
    enabled: programId != null,
    queryFn: async () => {
      const [c, p] = await Promise.all([
        apiClient.get(`/cohorts/${cohortId}/modules`),
        apiClient.get(`/admin/programs/${programId}/modules?size=200`),
      ])
      const cd = unwrap<{ modules?: CohortModule[] } | CohortModule[]>(c.data)
      const pd = unwrap<{ modules?: ProgramModule[] } | ProgramModule[]>(p.data)
      const cohortModules = (Array.isArray(cd) ? cd : cd?.modules ?? []).slice().sort(byOrder)
      const programModules = (Array.isArray(pd) ? pd : pd?.modules ?? []).slice().sort(byOrder)
        .map((m) => ({ ...m, lessons: (m.lessons ?? []).slice().sort(byOrder) }))
      return { cohortModules, programModules }
    },
  })
}

/**
 * POST /admin/cohorts/{id}/content/selection with the old tab's body: modules and lessons,
 * each PUBLISHED and released now, and no resources. Modules keep the programme's order.
 */
export function useSaveCurriculum(cohortId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ modules, lessons }: { modules: ProgramModule[]; lessons: Set<number> }) => {
      const now = new Date().toISOString()
      const picked = modules.flatMap((m) => (m.lessons ?? []).filter((l) => lessons.has(l.id)).map((l) => ({ l, m })))
      return apiClient.post(`/admin/cohorts/${cohortId}/content/selection`, {
        modules: modules.map((m, i) => ({ program_module_id: m.id, order_index: i + 1, release_date: now, visibility_status: 'PUBLISHED' })),
        lessons: picked.map(({ l, m }, i) => ({ program_lesson_id: l.id, program_module_id: m.id, order_index: i + 1, release_date: now, visibility_status: 'PUBLISHED' })),
        resources: [],
      })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key(cohortId) }),
  })
}

const sentence = (s?: string) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '')
export const contentLabel = (l: ProgramLesson) => [sentence(l.content_type), l.duration ? `${l.duration} min` : ''].filter(Boolean).join(' · ')
export const resourceLabel = (r: ProgramResource) => (r.type ? (r.type.length <= 4 ? r.type.toUpperCase() : sentence(r.type)) : 'Resource')
