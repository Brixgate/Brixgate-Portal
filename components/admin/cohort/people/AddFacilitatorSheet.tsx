'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { getApiError } from '@/lib/api-client'
import { useAddFacilitator, useExperts, type Expert } from '@/lib/admin/cohort-people'
import { cn } from '@/lib/utils'

export function AddFacilitatorSheet({ cohortId, open, onClose }: { cohortId: string; open: boolean; onClose: () => void }) {
  const experts = useExperts(open)
  const add = useAddFacilitator(cohortId)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Expert | null>(null)
  const [role, setRole] = useState<'INSTRUCTOR' | 'ADMIN'>('INSTRUCTOR')

  const q = query.trim().toLowerCase()
  const list = (experts.data ?? []).filter((e) => !q || e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q))

  function close() { setQuery(''); setPicked(null); setRole('INSTRUCTOR'); onClose() }

  async function submit() {
    if (!picked) return
    try {
      await add.mutateAsync({ userId: picked.id, role })
      toast.success(`${picked.name} added as ${role === 'ADMIN' ? 'an admin' : 'an instructor'}`)
      close()
    } catch (err) {
      toast.error('Couldn’t add them to this cohort', { description: getApiError(err) })
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) close() }}>
      <SheetContent label="Add instructor or admin">
        <SheetHeader>
          <h2 className="font-display text-lg font-semibold text-ink">Add instructor or admin</h2>
          <p className="mt-1 text-[13px] text-ink-secondary">They’ll get access to this cohort’s sessions and students.</p>
        </SheetHeader>
        <SheetBody className="content-start gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="af-search" className="text-[13px] font-medium text-ink">Find a person</label>
            <Input id="af-search" placeholder="Name or email" value={query} onChange={(e) => { setQuery(e.target.value); setPicked(null) }} />
          </div>
          <div role="listbox" aria-label="People who can teach" className="max-h-[320px] overflow-y-auto rounded-md border border-border">
            {experts.isPending ? (
              <div className="grid gap-3 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full" />)}</div>
            ) : experts.isError ? (
              <p className="p-3 text-sm text-ink-secondary">We couldn’t load people. <button type="button" className="font-medium text-ink underline" onClick={() => experts.refetch()}>Try again</button></p>
            ) : !list.length ? (
              <p className="p-3 text-sm text-ink-secondary">{q ? 'No one matches that name or email.' : 'No instructors found.'}</p>
            ) : list.map((e) => (
              <button key={e.id} type="button" role="option" aria-selected={picked?.id === e.id} onClick={() => setPicked(e)}
                className={cn('flex w-full items-center gap-3 border-b border-border-subtle px-3 py-2.5 text-left last:border-b-0 hover:bg-surface-subtle', picked?.id === e.id && 'bg-info-tint')}>
                <PersonAvatar name={e.name} toneKey={e.email} size="sm" />
                <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{e.name}</span><span className="block truncate text-xs text-ink-tertiary">{e.email}</span></span>
              </button>
            ))}
          </div>
          <div className="grid gap-1.5">
            <span id="af-role" className="text-[13px] font-medium text-ink">Role in this cohort</span>
            <div role="radiogroup" aria-labelledby="af-role" className="flex rounded-md bg-sunken p-0.5">
              {(['INSTRUCTOR', 'ADMIN'] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}
                  className={cn('h-9 flex-1 rounded-[6px] text-[13px] font-medium text-ink-secondary', role === r && 'bg-surface text-ink shadow-raised')}>
                  {r === 'INSTRUCTOR' ? 'Instructor' : 'Admin'}
                </button>
              ))}
            </div>
          </div>
        </SheetBody>
        <SheetFooter className="justify-end">
          <Button type="button" onClick={close}>Cancel</Button>
          <Button type="button" variant="primary" disabled={!picked} loading={add.isPending} onClick={submit}>
            {add.isPending ? 'Adding…' : picked ? `Add ${picked.name.split(' ')[0]}` : 'Add to cohort'}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
