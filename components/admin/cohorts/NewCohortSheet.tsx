'use client'

import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader } from '@/components/ui/sheet'
import { getApiError } from '@/lib/api-client'
import { durationLabel, useCreateCohort } from '@/lib/admin/cohorts'
import type { Program } from '@/lib/admin/overview'
import { dateWAT } from '@/lib/format'
import { Icons } from '@/lib/icons'
import { cn } from '@/lib/utils'

const schema = z
  .object({
    programId: z.string().min(1, 'Choose a programme.'),
    title: z.string().trim().min(1, 'Give the cohort a name.'),
    startDate: z.string().min(1, 'Choose a start date.'),
    endDate: z.string().min(1, 'Choose an end date.'),
    admissionStart: z.string(),
    admissionEnd: z.string(),
    learningFormat: z.string(),
    frequency: z.string(),
    maxStudents: z.coerce.number().int('Use a whole number.').min(1, 'At least 1 student.').max(5000, 'That’s more than 5,000.'),
    status: z.enum(['UPCOMING', 'OPEN']),
    description: z.string(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate > v.startDate, { path: ['endDate'], message: 'End date must be after the start date.' })
  .refine((v) => Boolean(v.admissionStart) === Boolean(v.admissionEnd), { path: ['admissionEnd'], message: 'Add both admission dates, or neither.' })
  .refine((v) => !v.admissionStart || !v.admissionEnd || v.admissionEnd >= v.admissionStart, { path: ['admissionEnd'], message: 'Admission must close after it opens.' })

type FormValues = z.input<typeof schema>

const selectCls = 'h-10 w-full rounded-md border border-border-strong bg-surface pl-3 pr-9 text-sm text-ink'

export function NewCohortSheet({ open, onClose, programs, defaultProgramId }: {
  open: boolean
  onClose: () => void
  programs: Program[]
  defaultProgramId: string
}) {
  const create = useCreateCohort()
  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      programId: defaultProgramId, title: '', startDate: '', endDate: '', admissionStart: '', admissionEnd: '',
      learningFormat: '', frequency: '', maxStudents: 30, status: 'UPCOMING', description: '',
    },
  })

  useEffect(() => { if (open) reset({ ...watch(), programId: defaultProgramId || programs[0]?.id?.toString() || '' }) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const [start, end, status, programId] = watch(['startDate', 'endDate', 'status', 'programId'])
  const programme = programs.find((p) => String(p.id) === programId)
  const span = start && end && end > start ? `${dateWAT(start)} – ${dateWAT(end)} · ${durationLabel(start, end).toLowerCase()}` : ''

  async function onSubmit(v: FormValues) {
    try {
      const parsed = schema.parse(v)
      await create.mutateAsync(parsed)
      toast.success(`${parsed.title} created`, { description: 'Add its sessions in the cohort’s Schedule tab.' })
      reset()
      onClose()
    } catch (err) {
      toast.error('Couldn’t create the cohort', { description: getApiError(err) })
    }
  }

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <SheetContent label="New cohort" className="max-w-[520px]">
        <form onSubmit={handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col" noValidate>
          <SheetHeader>
            <h2 className="font-display text-lg font-semibold text-ink">New cohort</h2>
            <p className="mt-1 text-[13px] text-ink-secondary">
              {programme ? `${programme.title} · uses this programme’s curriculum and pricing.` : 'A dated run of a programme.'}
            </p>
          </SheetHeader>
          <SheetBody className="gap-[18px]">
            <Field id="nc-programme" label="Programme" error={errors.programId?.message}>
              <select id="nc-programme" className={selectCls} {...register('programId')} aria-invalid={!!errors.programId}>
                <option value="">Choose a programme</option>
                {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </Field>
            <Field id="nc-title" label="Cohort name" error={errors.title?.message}
              hint={programme ? `Shown to students as “${programme.title} · ${watch('title') || 'Cohort 5'}”.` : undefined}>
              <Input id="nc-title" className="h-10" placeholder="Cohort 5" {...register('title')} aria-invalid={!!errors.title} />
            </Field>
            <fieldset className="grid gap-3">
              <legend className="mb-2.5 text-[13px] font-medium text-ink">Dates</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="nc-start" label="Starts" error={errors.startDate?.message}>
                  <Input id="nc-start" type="date" className="h-10" {...register('startDate')} aria-invalid={!!errors.startDate} />
                </Field>
                <Field id="nc-end" label="Ends" error={errors.endDate?.message}>
                  <Input id="nc-end" type="date" className="h-10" {...register('endDate')} aria-invalid={!!errors.endDate} />
                </Field>
              </div>
              {span && <p className="flex items-center gap-1.5 text-xs text-ink-tertiary"><Icons.cohorts size={14} aria-hidden />{span}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="nc-adm1" label="Admission opens (optional)">
                  <Input id="nc-adm1" type="date" className="h-10" {...register('admissionStart')} />
                </Field>
                <Field id="nc-adm2" label="Admission closes (optional)" error={errors.admissionEnd?.message}>
                  <Input id="nc-adm2" type="date" className="h-10" {...register('admissionEnd')} aria-invalid={!!errors.admissionEnd} />
                </Field>
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="nc-format" label="Format">
                <select id="nc-format" className={selectCls} {...register('learningFormat')}>
                  <option value="">Not set</option><option value="LIVE">Live session</option><option value="ONLINE">Online</option>
                </select>
              </Field>
              <Field id="nc-freq" label="Frequency">
                <select id="nc-freq" className={selectCls} {...register('frequency')}>
                  <option value="">Not set</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option>
                </select>
              </Field>
              <Field id="nc-max" label="Max students" error={errors.maxStudents?.message}>
                <Input id="nc-max" inputMode="numeric" className="h-10 tabular-nums" {...register('maxStudents')} aria-invalid={!!errors.maxStudents} />
              </Field>
            </div>
            <div className="grid gap-1.5">
              <span id="nc-status" className="text-[13px] font-medium text-ink">Status</span>
              <div role="radiogroup" aria-labelledby="nc-status" className="flex rounded-md bg-sunken p-0.5">
                {([['UPCOMING', 'Upcoming'], ['OPEN', 'Open for admission']] as const).map(([v, l]) => (
                  <button key={v} type="button" role="radio" aria-checked={status === v} onClick={() => setValue('status', v)}
                    className={cn('h-9 flex-1 rounded-[6px] text-[13px] font-medium text-ink-secondary', status === v && 'bg-surface text-ink shadow-raised')}>{l}</button>
                ))}
              </div>
            </div>
            <Field id="nc-desc" label="Description (optional)">
              <textarea id="nc-desc" rows={3} {...register('description')}
                className="w-full resize-y rounded-md border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-tertiary" placeholder="January intake for working engineers. Evening classes." />
            </Field>
            <p className="flex items-start gap-2 rounded-md bg-info-tint px-3 py-2.5 text-[13px] leading-[18px] text-ink">
              <Icons.time size={16} className="mt-px shrink-0 text-info" aria-hidden />
              Session days and times (WAT) are added in the cohort’s Schedule tab once it’s created.
            </p>
          </SheetBody>
          <SheetFooter className="justify-end">
            <Button type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={create.isPending}>{create.isPending ? 'Creating…' : 'Create cohort'}</Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
