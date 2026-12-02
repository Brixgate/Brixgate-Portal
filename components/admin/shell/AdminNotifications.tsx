'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowClockwise, Bell } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import { apiClient, getApiError, unwrap } from '@/lib/api-client'
import { TONE_CLASSES } from '@/lib/tone'
import { cn } from '@/lib/utils'
import { FILTERS, styleFor, whenLabel, type AppNotification } from './notification-types'

type Filter = (typeof FILTERS)[number]

// Same calls as the old NotificationBell: list (page 1, size 10), mark one read, mark all read.
export function AdminNotifications() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<AppNotification[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [filter, setFilter] = useState<Filter>('All')
  const [markingAll, setMarkingAll] = useState(false)

  const load = useCallback(async () => {
    setStatus((s) => (s === 'ready' ? s : 'loading'))
    try {
      const res = await apiClient.get('/users/me/notifications', { params: { page: 1, size: 10 } })
      setItems(unwrap<{ notifications?: AppNotification[] }>(res.data)?.notifications ?? [])
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const unread = items.filter((n) => !n.is_read).length
  const shown = filter === 'All' ? items : items.filter((n) => styleFor(n.type).category === filter)

  async function markOne(n: AppNotification) {
    if (n.is_read) return
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
    try {
      await apiClient.patch(`/users/me/notifications/${n.id}/read`)
    } catch (err) {
      toast.error('Couldn’t mark that notification as read', { description: getApiError(err) })
      load()
    }
  }

  async function markAll() {
    setMarkingAll(true)
    try {
      await apiClient.patch('/users/me/notifications/read-all')
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })))
    } catch (err) {
      toast.error('Couldn’t mark notifications as read', { description: getApiError(err) })
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) load() }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
          <Bell size={18} aria-hidden />
          {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand ring-2 ring-surface" aria-hidden />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[400px] max-w-[calc(100vw-32px)]" aria-label="Notifications">
        <header className="flex items-center px-4 pt-3">
          <h2 className="type-section-title text-ink">Notifications</h2>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={markAll} loading={markingAll} disabled={!unread}>
            Mark all as read
          </Button>
        </header>
        <div role="tablist" aria-label="Filter notifications" className="flex gap-4 border-b border-border px-4">
          {FILTERS.map((f) => (
            <button
              key={f}
              role="tab"
              type="button"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                'relative h-9 text-[13px] font-medium text-ink-tertiary hover:text-ink',
                filter === f && 'text-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-t-sm after:bg-ink'
              )}
            >
              {f}
            </button>
          ))}
        </div>
        <NotificationList status={status} items={shown} filter={filter} onRetry={load} onOpen={markOne} />
      </PopoverContent>
    </Popover>
  )
}

function NotificationList({ status, items, filter, onRetry, onOpen }: {
  status: 'loading' | 'ready' | 'error'
  items: AppNotification[]
  filter: Filter
  onRetry: () => void
  onOpen: (n: AppNotification) => void
}) {
  if (status === 'loading') {
    return (
      <div className="grid gap-4 p-4" aria-busy="true" aria-label="Loading notifications">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3"><Skeleton className="size-8 rounded-md" /><div className="grid flex-1 gap-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-1/3" /></div></div>
        ))}
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="grid justify-items-start gap-2 p-4 text-sm text-ink-secondary">
        <p>We couldn’t load your notifications.</p>
        <Button size="sm" onClick={onRetry}><ArrowClockwise size={16} aria-hidden />Try again</Button>
      </div>
    )
  }
  if (!items.length) {
    return <p className="p-4 text-sm text-ink-secondary">{filter === 'All' ? 'You’re all caught up. New notifications will show here.' : `No ${filter.toLowerCase()} notifications.`}</p>
  }
  return (
    <ul className="max-h-[420px] overflow-y-auto">
      {items.map((n) => {
        const { icon: Icon, tone, category } = styleFor(n.type)
        return (
          <li key={n.id} className="border-b border-border-subtle last:border-b-0">
            <button type="button" onClick={() => onOpen(n)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-subtle">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-md', TONE_CLASSES[tone])}><Icon size={18} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm text-ink', !n.is_read && 'font-medium')}>{n.title || n.message}</span>
                <span className="mt-0.5 block text-xs text-ink-tertiary">{category} · {whenLabel(n.created_at)}</span>
              </span>
              <span className="w-2 shrink-0 pt-1.5">{!n.is_read && <span className="block size-2 rounded-full bg-brand" aria-label="Unread" />}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
