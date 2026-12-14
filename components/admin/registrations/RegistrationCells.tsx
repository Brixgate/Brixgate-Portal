'use client'

import { useState } from 'react'
import { Loading01Icon, ArrowReloadHorizontalIcon } from 'hugeicons-react'
import { apiClient, unwrap, getApiError } from '@/lib/api-client'
import { mergeRequery, regReference, regStatus, type Registration } from '@/lib/admin/registrations'

const STATUS_CFG: Record<string, { cls: string; label: string }> = {
  NOT_PAID:  { cls: 'bg-gray-100  text-gray-500  border border-gray-200',  label: 'Not paid'  },
  PENDING:   { cls: 'bg-amber-50  text-amber-700 border border-amber-200', label: 'Pending'   },
  SUCCESS:   { cls: 'bg-green-50  text-green-700 border border-green-200', label: 'Paid'      },
  FAILED:    { cls: 'bg-red-50    text-red-600   border border-red-200',   label: 'Failed'    },
  CANCELLED: { cls: 'bg-gray-100  text-gray-500  border border-gray-200',  label: 'Cancelled' },
  REFUNDED:  { cls: 'bg-blue-50   text-blue-600  border border-blue-200',  label: 'Refunded'  },
}

export function PayStatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? { cls: 'bg-gray-100 text-gray-500 border border-gray-200', label: status || 'Unknown' }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {cfg.label}
    </span>
  )
}

/** Requery for PENDING / FAILED rows: asks the backend for the payment's latest status. */
export interface Notify { success: (m: string) => void; error: (m: string) => void }

export function RequeryCell({ row, onUpdated, toast }: {
  row: Registration
  onUpdated: (r: Registration) => void
  toast: Notify
}) {
  const [loading, setLoading] = useState(false)
  const status = regStatus(row)
  const reference = regReference(row)

  if (status !== 'PENDING' && status !== 'FAILED') return <span className="text-[12px] text-[#d0d5dd] font-body">—</span>
  if (!reference) return <span className="text-[12px] text-[#9ca3af] font-body">No reference</span>

  const requery = async () => {
    setLoading(true)
    try {
      const res = await apiClient.get(`/waitlist/access-fee-payments/${encodeURIComponent(reference)}`)
      const next = mergeRequery(row, unwrap<unknown>(res.data))
      onUpdated(next)
      const now = regStatus(next)
      toast.success(now === status ? `Still ${now.toLowerCase()}` : `Status updated: ${now.toLowerCase()}`)
    } catch (e) {
      toast.error(getApiError(e))
    } finally { setLoading(false) }
  }

  return (
    <button
      onClick={requery}
      disabled={loading}
      className="inline-flex items-center gap-1.5 h-7 px-3 border border-[#e5e7eb] rounded-[6px] text-[11px] font-semibold font-display text-[#374151] hover:bg-[#f9fafb] disabled:opacity-50 transition-colors"
    >
      {loading
        ? <Loading01Icon size={12} strokeWidth={2} className="animate-spin" />
        : <ArrowReloadHorizontalIcon size={12} strokeWidth={1.5} />}
      {loading ? 'Checking…' : 'Requery'}
    </button>
  )
}
