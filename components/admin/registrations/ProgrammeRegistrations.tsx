'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search01Icon, Download01Icon, RefreshIcon, AlertCircleIcon, UserGroup02Icon } from 'hugeicons-react'
import { getApiError } from '@/lib/api-client'
import {
  fetchAllRegistrations, regName, regPhone, regRole, regStatus, regReference, regAmount,
  fmtAmount, formatDateTime, downloadCSV, type Registration,
} from '@/lib/admin/registrations'
import { PayStatusBadge, RequeryCell, type Notify } from './RegistrationCells'

const STATUS_FILTERS = [
  { label: 'All', value: '' }, { label: 'Paid', value: 'SUCCESS' },
  { label: 'Pending', value: 'PENDING' }, { label: 'Failed', value: 'FAILED' },
]
const HEADERS = ['Name', 'Email', 'WhatsApp', 'What best describes you', 'Payment status', 'Amount', 'Reference', 'Registered', '']

/** Every access-fee registration for one programme, filtered in the portal by program_id. */
export function ProgrammeRegistrations({ programId, title, toast }: { programId: number; title: string; toast: Notify }) {
  const [rows, setRows] = useState<Registration[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [newestFirst, setNewestFirst] = useState(true)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const all = await fetchAllRegistrations()
      setRows(all.filter(r => r.program_id === programId))
    } catch (e) { setError(getApiError(e)) } finally { setLoading(false) }
  }, [programId])

  useEffect(() => { load() }, [load])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows
      .filter(r => !status || regStatus(r) === status)
      .filter(r => !q || [regName(r), r.email, regPhone(r), regReference(r)].some(v => v.toLowerCase().includes(q)))
      .sort((a, b) => {
        const d = new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
        return newestFirst ? -d : d
      })
  }, [rows, search, status, newestFirst])

  const paid = rows.filter(r => regStatus(r) === 'SUCCESS')
  const collected = (cur: string) => paid.reduce((s, r) => {
    const a = regAmount(r); return a.currency?.toUpperCase() === cur ? s + (a.amount ?? 0) : s
  }, 0)
  const summary = [
    { label: 'Registrations', value: rows.length.toLocaleString() },
    { label: 'Paid', value: paid.length.toLocaleString() },
    { label: 'Collected (NGN)', value: fmtAmount(collected('NGN'), 'NGN') },
    { label: 'Collected (USD)', value: fmtAmount(collected('USD'), 'USD') },
  ]

  return (
    <div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {summary.map(s => (
          <div key={s.label} className="bg-white rounded-[10px] border border-[#eaecf0] px-5 py-4">
            <p className="text-[12px] text-[#6b7280] font-body">{s.label}</p>
            <p className="text-[20px] font-semibold text-[#111827] font-display tabular-nums mt-1">{loading ? '—' : s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="relative w-[300px]">
          <Search01Icon size={15} color="#9ca3af" strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            aria-label="Search registrations"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name, email, phone or reference…"
            className="w-full h-9 pl-9 pr-4 border border-[#e5e7eb] rounded-[8px] text-[13px] font-body text-[#111827] placeholder:text-[#9ca3af] outline-none focus:border-[#d51520] focus:ring-2 focus:ring-[#d51520]/10 bg-white"
          />
        </div>
        {STATUS_FILTERS.map(f => (
          <button key={f.value} onClick={() => setStatus(f.value)} aria-pressed={status === f.value}
            className={`h-8 px-4 rounded-full text-[12px] font-medium font-display transition-colors ${
              status === f.value ? 'bg-[#111827] text-white' : 'bg-white border border-[#e5e7eb] text-[#4b5563] hover:bg-[#f9fafb]'}`}>
            {f.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <button onClick={load} disabled={loading}
            className="h-9 px-3 rounded-[8px] border border-[#e5e7eb] text-[13px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] flex items-center gap-1.5 disabled:opacity-50">
            <RefreshIcon size={13} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            onClick={() => downloadCSV(visible, `brixgate-${programId}-registrations-${new Date().toISOString().slice(0, 10)}.csv`, true)}
            disabled={loading || visible.length === 0}
            className="h-9 px-4 rounded-[8px] bg-[#d51520] text-[13px] font-semibold text-white font-display hover:bg-[#b81119] disabled:opacity-50 flex items-center gap-2">
            <Download01Icon size={13} strokeWidth={1.5} /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 text-[13px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-[8px] px-4 py-3">
          <AlertCircleIcon size={15} color="#d51520" strokeWidth={1.5} /> {error}
          <button onClick={load} className="ml-auto font-semibold underline">Retry</button>
        </div>
      )}

      <div className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)]">
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-[#f3f4f6]">
          <h3 className="text-[15px] font-semibold text-[#111827] font-display">
            {title}
            {!loading && <span className="ml-2 text-[12px] font-medium text-[#6b7280]">({visible.length.toLocaleString()})</span>}
          </h3>
          <button onClick={() => setNewestFirst(v => !v)} className="text-[12px] font-medium text-[#374151] font-body hover:underline">
            {newestFirst ? 'Newest first' : 'Oldest first'}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-[#f9fafb]">
                {HEADERS.map((h, i) => (
                  <th key={i} className={`px-4 py-3 text-[12px] font-semibold text-[#6b7280] font-display whitespace-nowrap ${h === 'Amount' ? 'text-right' : 'text-left'}`}>
                    {h || <span className="sr-only">Action</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-t border-[#f3f4f6]">
                  {HEADERS.map((_, j) => <td key={j} className="px-4 py-3.5"><div className="h-3.5 bg-[#f3f4f6] rounded animate-pulse" /></td>)}
                </tr>
              )) : visible.length === 0 ? (
                <tr><td colSpan={HEADERS.length} className="py-16 px-6 text-center">
                  <UserGroup02Icon size={24} color="#9ca3af" strokeWidth={1.5} className="mx-auto mb-3" />
                  <p className="text-[15px] font-semibold text-[#111827] font-display mb-1">
                    {rows.length === 0 ? 'No registrations yet' : 'No matches'}
                  </p>
                  <p className="text-[13px] text-[#6b7280] font-body">
                    {rows.length === 0 ? 'People who register on the masterclass page will appear here.' : 'Try another search or status.'}
                  </p>
                </td></tr>
              ) : visible.map(r => {
                const a = regAmount(r)
                return (
                  <tr key={r.id} className="border-t border-[#f3f4f6] hover:bg-[#f9fafb] text-[13px] font-body text-[#374151]">
                    <td className="px-4 py-3.5 font-medium text-[#111827] whitespace-nowrap">{regName(r)}</td>
                    <td className="px-4 py-3.5">{r.email}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap tabular-nums">{regPhone(r) || '—'}</td>
                    <td className="px-4 py-3.5">{regRole(r) || '—'}</td>
                    <td className="px-4 py-3.5"><PayStatusBadge status={regStatus(r)} /></td>
                    <td className={`px-4 py-3.5 text-right tabular-nums whitespace-nowrap ${a.paid ? 'font-medium text-[#111827]' : 'text-[#9ca3af]'}`}
                      title={a.paid ? 'Amount paid' : 'Amount due (not paid)'}>{fmtAmount(a.amount, a.currency)}</td>
                    <td className="px-4 py-3.5 font-mono text-[12px] whitespace-nowrap">{regReference(r) || '—'}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-[#6b7280]">{formatDateTime(r.created_at)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <RequeryCell row={r} toast={toast} onUpdated={next => setRows(p => p.map(x => x.id === next.id ? next : x))} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
