'use client'

import { useEffect } from 'react'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { CohortCurriculum } from '@/components/admin/cohort/curriculum/CohortCurriculum'

export default function Page() {
  const { setEditing } = useCohort()
  // Leaving the tab closes the editor.
  useEffect(() => () => setEditing(false), [setEditing])
  return <CohortCurriculum />
}
