'use client'

import { Suspense, useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Search01Icon, Download01Icon, RefreshIcon, Loading01Icon,
  AlertCircleIcon, UserGroup02Icon, Payment01Icon,
} from 'hugeicons-react'
import { getApiError } from '@/lib/api-client'
import { useToast, ToastContainer } from '@/components/shared/Toast'
import {
  fetchRegistrationsPage, fetchAllRegistrations, regName, regStatus, regAmount,
  fmtAmount, formatDate, getInitials, downloadCSV, type Registration, type Pagination,
} from '@/lib/admin/registrations'
import { PayStatusBadge, RequeryCell } from '@/components/admin/registrations/RegistrationCells'
import { ProgrammeRegistrations } from '@/components/admin/registrations/ProgrammeRegistrations'

// Programme 37 on production. Registrations are filtered by program_id in the portal
// until GET /admin/waitlist supports a program_id filter (see BACKEND-REQUESTS).
const MASTERCLASS = { id: 37, title: 'AI Agents, Automation & Monetisation Masterclass' }

// ── Filter chips ──────────────────────────────────────────────────────────────
const STATUS_FILTERS = [
  { label: 'All',       value: '' },
  { label: 'Pending',   value: 'PENDING' },
  { label: 'Paid',      value: 'SUCCESS' },
  { label: 'Failed',    value: 'FAILED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'Refunded',  value: 'REFUNDED' },
]

// ── Page ──────────────────────────────────────────────────────────────────────
export default function AdminRegistrationsPage() {
  return <Suspense><RegistrationsInner /></Suspense>
}

function RegistrationsInner() {
  const tab = useSearchParams().get('tab') === 'masterclass' ? 'masterclass' : 'all'
  const { toasts, toast, removeToast } = useToast()
  const [entries, setEntries]             = useState<Registration[]>([])
  const [pagination, setPagination]       = useState<Pagination | null>(null)
  const [page, setPage]                   = useState(1)
  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState('')
  const [loading, setLoading]             = useState(true)
  const [error, setError]                 = useState('')
  const [exporting, setExporting]         = useState(false)

  const load = useCallback(async (pg = 1, q = search, sf = statusFilter) => {
    setLoading(true); setError('')
    try {
      const params: Record<string, string> = { page: String(pg), size: '20' }
      if (q.trim()) params.search = q.trim()
      if (sf)       params.access_fee_status = sf
      const { list, pagination: pag } = await fetchRegistrationsPage(params)
      setEntries(list)
      setPagination(pag)
      setPage(pg)
    } catch (err) {
      setError(getApiError(err))
    } finally { setLoading(false) }
  }, [search, statusFilter])

  useEffect(() => { if (tab === 'all') load(1) }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    load(1, search, statusFilter)
  }

  function handleStatusFilter(val: string) {
    setStatusFilter(val)
    load(1, search, val)
  }

  async function handleExport() {
    setExporting(true)
    try {
      const all = await fetchAllRegistrations(statusFilter ? { access_fee_status: statusFilter } : {})
      downloadCSV(all, `brixgate-registrations-${new Date().toISOString().slice(0, 10)}.csv`)
    } catch (err) {
      toast.error(getApiError(err))
    } finally { setExporting(false) }
  }

  const total      = pagination?.total_elements ?? entries.length
  const totalPages = pagination?.total_pages ?? 1

  const tabCls = (on: boolean) => `h-10 px-1 -mb-px border-b-2 text-[13px] font-medium font-display transition-colors ${
    on ? 'border-[#111827] text-[#111827]' : 'border-transparent text-[#6b7280] hover:text-[#111827]'}`

  return (
    <div className="p-10">
      {/* Page header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[22px] font-bold text-[#111827] font-display">Registrations</h1>
          <p className="text-[13px] text-[#4b5563] font-body mt-0.5">
            Prospects who paid the access fee to join a programme
          </p>
        </div>
        {tab === 'all' && <div className="flex items-center gap-2">
          <button
            onClick={() => load(page)}
            disabled={loading}
            className="h-9 px-3 rounded-[8px] border border-[#e5e7eb] text-[13px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] transition-colors flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshIcon size={13} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            onClick={handleExport}
            disabled={exporting || entries.length === 0}
            className="h-9 px-4 rounded-[8px] bg-[#d51520] text-[13px] font-semibold text-white font-display hover:bg-[#b81119] disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            {exporting
              ? <Loading01Icon size={13} className="animate-spin" strokeWidth={2} />
              : <Download01Icon size={13} strokeWidth={1.5} />}
            Export CSV
          </button>
        </div>}
      </div>

      <nav aria-label="Registration views" className="flex items-center gap-6 border-b border-[#eaecf0] mb-6">
        <Link href="/admin/registrations" aria-current={tab === 'all' ? 'page' : undefined} className={tabCls(tab === 'all')}>
          All programmes
        </Link>
        <Link href="/admin/registrations?tab=masterclass" aria-current={tab === 'masterclass' ? 'page' : undefined} className={tabCls(tab === 'masterclass')}>
          {MASTERCLASS.title}
        </Link>
      </nav>

      {tab === 'masterclass' ? (
        <ProgrammeRegistrations programId={MASTERCLASS.id} title={MASTERCLASS.title} toast={toast} />
      ) : (<>
      {/* Search + filters */}
      <div className="flex items-center gap-4 mb-6 flex-wrap">
        <form onSubmit={handleSearch}>
          <div className="relative w-[300px]">
            <Search01Icon size={15} color="#9ca3af" strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or email…"
              className="w-full h-9 pl-9 pr-4 border border-[#e5e7eb] rounded-[8px] text-[13px] font-body text-[#111827] placeholder:text-[#9ca3af] outline-none focus:border-[#d51520] focus:ring-2 focus:ring-[#d51520]/10 bg-white"
            />
          </div>
        </form>

        {/* Status filter chips */}
        <div className="flex items-center gap-2 flex-wrap">
          {STATUS_FILTERS.map(f => (
            <button
              key={f.value}
              onClick={() => handleStatusFilter(f.value)}
              className={`h-8 px-4 rounded-full text-[12px] font-medium font-display transition-colors ${
                statusFilter === f.value
                  ? 'bg-[#d51520] text-white'
                  : 'bg-white border border-[#e5e7eb] text-[#4b5563] hover:bg-[#f9fafb]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-center gap-2 text-[13px] text-[#d51520] font-body bg-[#fef2f2] border border-[#fecdca] rounded-[8px] px-4 py-3">
          <AlertCircleIcon size={15} color="#d51520" strokeWidth={1.5} />
          {error}
        </div>
      )}

      {/* Table card */}
      <div className="bg-white rounded-[10px] border border-[#eaecf0] shadow-[0px_1px_2px_rgba(16,24,40,.05)]">
        {/* Card header */}
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-[#f3f4f6]">
          <div className="flex items-center gap-2">
            <Payment01Icon size={16} strokeWidth={1.5} color="#9ca3af" />
            <h3 className="text-[15px] font-semibold text-[#111827] font-display">
              Access fee registrations
              {!loading && total > 0 && (
                <span className="ml-2 text-[12px] font-medium text-[#6b7280]">({total.toLocaleString()})</span>
              )}
            </h3>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-[#f9fafb]">
                {['Name', 'Email', 'Programme', 'Payment Status', 'Amount', 'Date', 'Action'].map(h => (
                  <th key={h} className={`px-4 py-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6b7280] font-display whitespace-nowrap ${h === 'Amount' || h === 'Action' ? 'text-right' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-t border-[#f3f4f6]">
                    {Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-4 py-3.5">
                        <div className="h-3.5 bg-[#f3f4f6] rounded animate-pulse" style={{ width: `${55 + (j * 9) % 35}%` }} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 px-6">
                    <div className="flex flex-col items-center text-center">
                      <div className="w-14 h-14 rounded-[12px] bg-[#f3f4f6] flex items-center justify-center mb-4">
                        <UserGroup02Icon size={24} color="#9ca3af" strokeWidth={1.5} />
                      </div>
                      <p className="text-[15px] font-semibold text-[#111827] font-display mb-1">No registrations yet</p>
                      <p className="text-[13px] text-[#6b7280] font-body max-w-[300px]">
                        {search
                          ? 'No results match your search. Try a different name or email.'
                          : statusFilter
                          ? 'No registrations with this payment status.'
                          : 'No access fee registrations yet. Enable access fee on a programme and share the link.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                entries.map(r => {
                  const name   = regName(r)
                  const status = regStatus(r)
                  const amt    = regAmount(r)
                  const isSucceeded = status === 'SUCCESS'

                  return (
                    <tr key={r.id} className={`border-t border-[#f3f4f6] transition-colors ${isSucceeded ? 'bg-[#f0fdf4] hover:bg-[#ecfdf3]' : 'hover:bg-[#f9fafb]'}`}>
                      {/* Name */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isSucceeded ? 'bg-[#dcfce7]' : 'bg-[#fef2f2]'}`}>
                            <span className={`text-[10px] font-bold font-display ${isSucceeded ? 'text-[#16a34a]' : 'text-[#d51520]'}`}>
                              {getInitials(name)}
                            </span>
                          </div>
                          <span className="text-[13px] font-medium text-[#111827] font-body whitespace-nowrap">{name}</span>
                        </div>
                      </td>
                      {/* Email */}
                      <td className="px-4 py-3.5">
                        <span className="text-[13px] text-[#374151] font-body">{r.email}</span>
                      </td>
                      {/* Programme */}
                      <td className="px-4 py-3.5">
                        <span className="text-[13px] text-[#374151] font-body">{r.program_name ?? '—'}</span>
                      </td>
                      {/* Payment status */}
                      <td className="px-4 py-3.5">
                        <PayStatusBadge status={status} />
                      </td>
                      {/* Amount */}
                      <td className="px-4 py-3.5 text-right">
                        <span className="text-[13px] text-[#374151] font-body font-medium tabular-nums">
                          {fmtAmount(amt.amount, amt.currency)}
                        </span>
                      </td>
                      {/* Date */}
                      <td className="px-4 py-3.5">
                        <span className="text-[13px] text-[#6b7280] font-body whitespace-nowrap">
                          {formatDate(r.created_at)}
                        </span>
                      </td>
                      {/* Action */}
                      <td className="px-4 py-3.5 text-right">
                        <RequeryCell row={r} toast={toast} onUpdated={next => setEntries(p => p.map(x => x.id === next.id ? next : x))} />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="px-6 py-4 border-t border-[#f3f4f6] flex items-center justify-between">
            <p className="text-[13px] text-[#6b7280] font-body">
              Showing {((page - 1) * 20) + 1}–{Math.min(page * 20, total)} of {total.toLocaleString()} entries
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => load(page - 1)}
                disabled={page <= 1}
                className="h-8 px-3 rounded-[6px] border border-[#e5e7eb] text-[12px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              <span className="px-3 text-[13px] text-[#374151] font-body">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => load(page + 1)}
                disabled={page >= totalPages}
                className="h-8 px-3 rounded-[6px] border border-[#e5e7eb] text-[12px] font-medium text-[#374151] font-body hover:bg-[#f9fafb] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      </>)}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  )
}
