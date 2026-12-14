'use client'

import Link from 'next/link'
import { SectionError, SectionLoading } from '@/components/shared/SectionCard'
import { Banner } from '@/components/ui/banner'
import { Button } from '@/components/ui/button'
import { useCohort } from '@/components/admin/cohort/CohortContext'
import { useCohortCurriculum } from '@/lib/admin/cohort-curriculum'
import { usePrograms } from '@/lib/admin/overview'
import { CurriculumEditor } from './CurriculumEditor'
import { CurriculumList } from './CurriculumList'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function CohortCurriculum() {
  const { cohortId, programId, loading, editing, setEditing } = useCohort()
  const q = useCohortCurriculum(cohortId, programId)
  const programme = usePrograms().data?.find((p) => p.id === programId)?.title

  if (loading || q.isLoading) return <div className="p-8"><SectionLoading rows={5} /></div>
  if (!programId) return <div className="p-8"><Banner tone="danger">This cohort isn’t linked to a programme, so there’s no curriculum to choose from.</Banner></div>
  if (q.isError || !q.data) return <div className="p-8"><SectionError what="the curriculum" onRetry={() => q.refetch()} /></div>

  const { cohortModules, programModules } = q.data
  if (editing) return <CurriculumEditor cohortId={cohortId} current={cohortModules} bank={programModules} onDone={() => setEditing(false)} />

  const lessons = cohortModules.reduce((n, m) => n + (m.lessons?.length ?? 0), 0)
  return (
    <div className="grid content-start gap-6 p-8">
      <Banner tone="info">
        <span className="flex flex-wrap items-center justify-between gap-3">
          To change a module’s lessons or resources, edit it in the programme.
          <Link href={`/admin/programs/${programId}`} className="font-medium underline-offset-4 hover:underline">Open programme</Link>
        </span>
      </Banner>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="type-section-title text-ink">Cohort curriculum</h2>
          <p className="text-[13px] text-ink-tertiary">
            {plural(cohortModules.length, 'module')} · {plural(lessons, 'lesson')}, chosen from the {programme ?? 'programme’s'} {programme ? 'programme' : 'modules'}
          </p>
        </div>
        <Button onClick={() => setEditing(true)} disabled={!programModules.length}>Edit curriculum</Button>
      </div>
      {cohortModules.length ? <CurriculumList modules={cohortModules} bank={programModules} /> : (
        <div className="grid justify-items-start gap-3 rounded-lg border border-border bg-surface p-5 text-sm text-ink-secondary shadow-card">
          {programModules.length
            ? <>No modules chosen yet. Students see nothing until you pick modules from the programme.<Button size="sm" onClick={() => setEditing(true)}>Choose modules</Button></>
            : <>The programme has no modules yet. Add them in the programme first.</>}
        </div>
      )}
    </div>
  )
}
