'use client'

import { useEffect } from 'react'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { CurriculumTab } from '@/components/admin/cohort/legacy/CurriculumTab'
import { useSidebar } from '@/lib/sidebar-context'

export default function Page() {
  const { cohortId, programId, loading, setCohort } = useCohort()
  const { setCollapsed } = useSidebar()
  // As before: the sidebar collapses on Curriculum to give the editor room.
  useEffect(() => {
    setCollapsed(true)
    return () => setCollapsed(false)
  }, [setCollapsed])
  return (
    <div className="-mb-px flex min-h-0 flex-1 flex-col overflow-hidden">
      <CurriculumTab cohortId={cohortId} programId={programId} parentLoading={loading}
        onProgramIdResolved={(id) => setCohort((prev) => (prev ? { ...prev, program_id: id } : prev))} />
    </div>
  )
}
