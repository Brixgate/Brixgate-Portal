'use client'

import { useState } from 'react'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { contentLabel, resourceLabel, type CohortModule, type ProgramModule } from '@/lib/admin/cohort-curriculum'
import { Icons } from '@/lib/icons'
import { cn } from '@/lib/utils'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Read view: the cohort's modules in order; open one to see its lessons and the programme's resources. */
export function CurriculumList({ modules, bank }: { modules: CohortModule[]; bank: ProgramModule[] }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <ol className="divide-y divide-border-subtle rounded-lg border border-border bg-surface shadow-card">
      {modules.map((m, i) => {
        const source = bank.find((b) => b.id === m.program_module_id)
        const lessonIds = new Set((m.lessons ?? []).map((l) => l.program_lesson_id))
        const lessons = (source?.lessons ?? []).filter((l) => lessonIds.has(l.id))
        const resources = source?.resources ?? []
        const published = (m.module_status ?? m.visibility_status ?? '').toUpperCase() === 'PUBLISHED'
        const isOpen = open === m.id
        return (
          <li key={m.id}>
            <button type="button" onClick={() => setOpen(isOpen ? null : m.id)} aria-expanded={isOpen}
              className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-surface-subtle">
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sunken text-[13px] font-medium tabular-nums text-ink-secondary">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{m.title || source?.title || 'Untitled module'}</span>
                {(m.description || source?.description) && <span className="block truncate text-[13px] text-ink-tertiary">{m.description || source?.description}</span>}
              </span>
              <span className="hidden shrink-0 text-[13px] text-ink-tertiary sm:block">{plural(m.lessons?.length ?? 0, 'lesson')} · {plural(resources.length, 'resource')}</span>
              <StatusBadge tone={published ? 'success' : 'neutral'}>{published ? 'Published' : 'Draft'}</StatusBadge>
              <Icons.next size={16} className={cn('shrink-0 text-ink-tertiary transition-transform', isOpen && 'rotate-90')} aria-hidden />
            </button>
            {isOpen && (
              <div className="grid gap-6 border-t border-border-subtle bg-surface-subtle px-5 py-4 pl-16 md:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-[13px] font-medium text-ink-secondary">Lessons</h3>
                  {lessons.length || m.lessons?.length ? (
                    <ul className="grid gap-2 text-sm">
                      {(lessons.length ? lessons : (m.lessons ?? []).map((l) => ({ id: l.id, title: l.title ?? 'Lesson', content_type: l.content_type }))).map((l) => (
                        <li key={l.id} className="flex justify-between gap-3">
                          <span className="text-ink">{l.title}</span>
                          <span className="shrink-0 text-[13px] text-ink-tertiary">{contentLabel(l)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-[13px] text-ink-tertiary">No lessons chosen for this module.</p>}
                </div>
                <div>
                  <h3 className="mb-2 text-[13px] font-medium text-ink-secondary">Resources</h3>
                  {resources.length ? (
                    <ul className="grid gap-2 text-sm">
                      {resources.map((r) => (
                        <li key={r.id} className="flex justify-between gap-3">
                          {r.link ? (
                            <a href={r.link} target="_blank" rel="noopener noreferrer" className="text-ink underline-offset-4 hover:underline">
                              {r.title}<span className="sr-only"> (opens in a new tab)</span>
                            </a>
                          ) : <span className="text-ink">{r.title}</span>}
                          <span className="shrink-0 text-[13px] text-ink-tertiary">{resourceLabel(r)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-[13px] text-ink-tertiary">No resources in the programme for this module.</p>}
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
