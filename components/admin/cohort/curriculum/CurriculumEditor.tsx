'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { getApiError } from '@/lib/api-client'
import { contentLabel, useSaveCurriculum, type CohortModule, type ProgramModule } from '@/lib/admin/cohort-curriculum'
import { Icons } from '@/lib/icons'
import { cn } from '@/lib/utils'

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

function Check({ state, label, onChange }: { state: 'all' | 'some' | 'none'; label: string; onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = state === 'some' }, [state])
  return <input ref={ref} type="checkbox" checked={state === 'all'} onChange={onChange} aria-label={label} className="size-4 shrink-0 accent-ink" />
}

/** Pick modules and lessons from the programme. Starts from what the cohort has now, lesson by lesson. */
export function CurriculumEditor({ cohortId, current, bank, onDone }: { cohortId: string; current: CohortModule[]; bank: ProgramModule[]; onDone: () => void }) {
  const initial = useMemo(() => ({
    modules: new Set(current.map((m) => m.program_module_id).filter((x): x is number => x != null)),
    lessons: new Set(current.flatMap((m) => (m.lessons ?? []).map((l) => l.program_lesson_id)).filter((x): x is number => x != null)),
  }), [current])
  const [mods, setMods] = useState(() => new Set(initial.modules))
  const [lessons, setLessons] = useState(() => new Set(initial.lessons))
  const [open, setOpen] = useState<number | null>(null)
  const save = useSaveCurriculum(cohortId)

  const diff = (a: Set<number>, b: Set<number>) => Array.from(a).filter((x) => !b.has(x)).length + Array.from(b).filter((x) => !a.has(x)).length
  const changes = diff(mods, initial.modules) + diff(lessons, initial.lessons)
  const chosen = bank.filter((m) => mods.has(m.id))
  const lessonCount = chosen.reduce((n, m) => n + (m.lessons ?? []).filter((l) => lessons.has(l.id)).length, 0)

  const stateOf = (m: ProgramModule): 'all' | 'some' | 'none' => {
    if (!mods.has(m.id)) return 'none'
    const ls = m.lessons ?? []
    const n = ls.filter((l) => lessons.has(l.id)).length
    return n === ls.length ? 'all' : 'some'
  }
  // Partly chosen → all lessons; all chosen → removed.
  function toggleModule(m: ProgramModule) {
    const on = stateOf(m) === 'all'
    setMods((p) => { const n = new Set(p); if (on) n.delete(m.id); else n.add(m.id); return n })
    setLessons((p) => { const n = new Set(p); (m.lessons ?? []).forEach((l) => (on ? n.delete(l.id) : n.add(l.id))); return n })
  }
  function toggleLesson(m: ProgramModule, id: number) {
    setLessons((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
    setMods((p) => new Set(p).add(m.id))
  }
  function submit() {
    save.mutate({ modules: chosen, lessons }, {
      onSuccess: () => { toast.success(`Curriculum saved: ${plural(chosen.length, 'module')}, ${plural(lessonCount, 'lesson')}`); onDone() },
      onError: (e) => toast.error(`Curriculum not saved. ${getApiError(e)}`),
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-8 lg:grid-cols-2">
        <section aria-labelledby="bank-title" className="min-w-0 self-start rounded-lg border border-border bg-surface shadow-card">
          <header className="border-b border-border-subtle px-5 py-3.5">
            <h2 id="bank-title" className="type-section-title text-ink">Programme modules</h2>
            <p className="text-[13px] text-ink-tertiary">Tick a module, or open it to pick lessons</p>
          </header>
          <ul className="divide-y divide-border-subtle">
            {bank.map((m) => (
              <li key={m.id}>
                <div className="flex items-center gap-3 px-5 py-3">
                  <Check state={stateOf(m)} label={`Include ${m.title}`} onChange={() => toggleModule(m)} />
                  <button type="button" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{m.title}</span>
                    <span className="shrink-0 text-[13px] text-ink-tertiary">{plural(m.lessons?.length ?? 0, 'lesson')}</span>
                    <Icons.next size={16} className={cn('shrink-0 text-ink-tertiary transition-transform', open === m.id && 'rotate-90')} aria-hidden />
                  </button>
                </div>
                {open === m.id && (
                  <ul className="grid gap-1 bg-surface-subtle px-5 py-2 pl-12">
                    {(m.lessons ?? []).length ? (m.lessons ?? []).map((l) => (
                      <li key={l.id}>
                        <label className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
                          <input type="checkbox" checked={lessons.has(l.id)} onChange={() => toggleLesson(m, l.id)} className="size-4 shrink-0 accent-ink" />
                          <span className="min-w-0 flex-1 text-ink">{l.title}</span>
                          <span className="shrink-0 text-[13px] text-ink-tertiary">{contentLabel(l)}</span>
                        </label>
                      </li>
                    )) : <li className="py-1.5 text-[13px] text-ink-tertiary">This module has no lessons yet.</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="chosen-title" className="min-w-0 self-start rounded-lg border border-border bg-surface shadow-card">
          <header className="border-b border-border-subtle px-5 py-3.5">
            <h2 id="chosen-title" className="type-section-title text-ink">In this cohort</h2>
            <p className="text-[13px] text-ink-tertiary">{plural(chosen.length, 'module')} · {plural(lessonCount, 'lesson')}</p>
          </header>
          {chosen.length ? (
            <ol className="divide-y divide-border-subtle">
              {chosen.map((m, i) => {
                const total = m.lessons?.length ?? 0
                const n = (m.lessons ?? []).filter((l) => lessons.has(l.id)).length
                return (
                  <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-sunken text-xs tabular-nums text-ink-secondary">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{m.title}</span>
                      <span className="block text-[13px] text-ink-tertiary">{n} of {total} lessons</span>
                    </span>
                    {n < total && <StatusBadge tone="warning">Partial</StatusBadge>}
                  </li>
                )
              })}
            </ol>
          ) : <p className="p-5 text-sm text-ink-secondary">Nothing chosen yet. Tick modules on the left.</p>}
        </section>
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-border bg-surface px-8 py-3">
        <span className="mr-auto text-[13px] text-ink-tertiary" aria-live="polite">{changes ? plural(changes, 'unsaved change') : 'No changes yet'}</span>
        <Button onClick={onDone} disabled={save.isPending}>Cancel</Button>
        <Button variant="primary" onClick={submit} disabled={save.isPending || !changes}>{save.isPending ? 'Saving…' : 'Save curriculum'}</Button>
      </div>
    </div>
  )
}
