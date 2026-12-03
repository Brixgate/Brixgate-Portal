'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SectionCard, SectionError } from '@/components/shared/SectionCard'
import { Skeleton } from '@/components/ui/skeleton'
import { apiClient, unwrap } from '@/lib/api-client'
import type { Cohort, Program } from '@/lib/admin/overview'
import { cn } from '@/lib/utils'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKS = [[1, 7], [8, 14], [15, 21], [22, 31]] as const

interface Enrolment { created_at?: string }

function buckets(list: Enrolment[], view: 'year' | 'month', month: number) {
  const year = new Date().getFullYear()
  const dates = list.map((e) => (e.created_at ? new Date(e.created_at) : null)).filter((d): d is Date => !!d && d.getFullYear() === year)
  if (view === 'year') return MONTHS.map((label, i) => ({ label, count: dates.filter((d) => d.getMonth() === i).length }))
  return WEEKS.map(([a, b], i) => ({
    label: `Week ${i + 1}`,
    count: dates.filter((d) => d.getMonth() === month && d.getDate() >= a && d.getDate() <= b).length,
  }))
}

export function EnrolmentTrend({ programs, cohorts }: { programs: Program[]; cohorts: Cohort[] }) {
  const [view, setView] = useState<'year' | 'month'>('year')
  const [month, setMonth] = useState(new Date().getMonth())
  const [programId, setProgramId] = useState('')
  const [cohortId, setCohortId] = useState('')

  // Same request as before: page 1, size 100, filtered by cohort or programme.
  const query = useQuery({
    queryKey: ['admin', 'cohort-enrollments', 'trend', programId, cohortId],
    queryFn: async () => {
      const p = new URLSearchParams({ page: '1', size: '100' })
      if (cohortId) p.set('cohort_id', cohortId)
      else if (programId) p.set('program_id', programId)
      const res = await apiClient.get(`/admin/cohort-enrollments?${p}`)
      return unwrap<{ enrollments?: Enrolment[] }>(res.data).enrollments ?? []
    },
  })
  const data = buckets(query.data ?? [], view, month)
  const empty = data.every((d) => d.count === 0)
  const programCohorts = cohorts.filter((c) => String(c.program_id) === programId)
  const selectCls = 'h-8 rounded-md border border-border-strong bg-surface pl-3 pr-9 text-[13px] text-ink'

  return (
    <SectionCard
      title="Enrolments"
      description={view === 'year' ? `By month, ${new Date().getFullYear()}` : `By week, ${MONTHS[month]} ${new Date().getFullYear()}`}
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <label className="sr-only" htmlFor="trend-programme">Programme</label>
          <select id="trend-programme" className={selectCls} value={programId} onChange={(e) => { setProgramId(e.target.value); setCohortId('') }}>
            <option value="">All programmes</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          {programId && (
            <>
              <label className="sr-only" htmlFor="trend-cohort">Cohort</label>
              <select id="trend-cohort" className={selectCls} value={cohortId} onChange={(e) => setCohortId(e.target.value)}>
                <option value="">All cohorts</option>
                {programCohorts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </>
          )}
          {view === 'month' && (
            <>
              <label className="sr-only" htmlFor="trend-month">Month</label>
              <select id="trend-month" className={selectCls} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
            </>
          )}
          <div role="group" aria-label="Group by" className="flex rounded-md bg-sunken p-0.5">
            {(['year', 'month'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={cn('h-7 rounded-[6px] px-2.5 text-[13px] font-medium text-ink-secondary', view === v && 'bg-surface text-ink shadow-raised')}>
                {v === 'year' ? 'Year' : 'Month'}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {query.isPending ? <div className="p-5"><Skeleton className="h-[220px] w-full" /></div> : query.isError ? (
        <SectionError what="enrolments" onRetry={() => query.refetch()} />
      ) : (
        <div className="relative h-[260px] px-3 pt-4 pb-2">
          {empty && <p className="absolute inset-0 grid place-items-center text-sm text-ink-secondary">No enrolments in this period.</p>}
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--ink-tertiary)', fontSize: 12 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: 'var(--ink-tertiary)', fontSize: 12 }} />
              <Tooltip cursor={{ stroke: 'var(--border-strong)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13 }} formatter={(v) => [v, 'Enrolments']} />
              <Area type="monotone" dataKey="count" stroke="var(--brand)" strokeWidth={2} fill="var(--brand)" fillOpacity={0.08} activeDot={{ r: 4, fill: 'var(--brand)', stroke: 'var(--surface)', strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </SectionCard>
  )
}
