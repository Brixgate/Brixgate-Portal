import {
  BookOpen,
  CalendarDots,
  Certificate,
  ClipboardText,
  EnvelopeSimple,
  Gear,
  ListChecks,
  Megaphone,
  UsersThree,
  Wallet,
  type Icon,
} from '@phosphor-icons/react'
import type { Tone } from '@/lib/tone'

// Field names copied from the existing NotificationBell, which reads them from
// GET /users/me/notifications. Do not rename without a real payload.
export interface AppNotification {
  id: number
  user_id: number
  title: string
  message: string
  type: NotificationType
  reference_type: string | null
  reference_id: number | null
  is_read: boolean
  read_at: string | null
  created_at: string
}

export type NotificationType =
  | 'PAYMENT'
  | 'COURSE'
  | 'COHORT'
  | 'ASSIGNMENT'
  | 'CERTIFICATE'
  | 'INVITE'
  | 'SYSTEM'
  | 'ANNOUNCEMENT'
  | 'QUIZ'
  | 'SCHEDULE'

export type NotificationCategory = 'Payments' | 'Learning' | 'People' | 'General'

interface TypeStyle {
  icon: Icon
  tone: Tone | 'neutral'
  category: NotificationCategory
}

const TYPES: Record<NotificationType, TypeStyle> = {
  PAYMENT: { icon: Wallet, tone: 2, category: 'Payments' },
  COURSE: { icon: BookOpen, tone: 1, category: 'Learning' },
  ASSIGNMENT: { icon: ClipboardText, tone: 1, category: 'Learning' },
  QUIZ: { icon: ListChecks, tone: 1, category: 'Learning' },
  CERTIFICATE: { icon: Certificate, tone: 1, category: 'Learning' },
  SCHEDULE: { icon: CalendarDots, tone: 1, category: 'Learning' },
  COHORT: { icon: UsersThree, tone: 3, category: 'People' },
  INVITE: { icon: EnvelopeSimple, tone: 3, category: 'People' },
  ANNOUNCEMENT: { icon: Megaphone, tone: 'neutral', category: 'General' },
  SYSTEM: { icon: Gear, tone: 'neutral', category: 'General' },
}

export function styleFor(type: string): TypeStyle {
  return TYPES[type as NotificationType] ?? TYPES.SYSTEM
}

export const FILTERS: ('All' | NotificationCategory)[] = ['All', 'Payments', 'Learning', 'People']

/** "12 minutes ago", "Yesterday, 4:12 PM", "Fri 30 Oct" in WAT. */
export function whenLabel(iso: string, now = Date.now()): string {
  const then = new Date(iso)
  const minutes = Math.floor((now - then.getTime()) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const opts = { timeZone: 'Africa/Lagos' } as const
  if (hours < 48) {
    const time = then.toLocaleTimeString('en-GB', { ...opts, hour: 'numeric', minute: '2-digit', hour12: true })
    return `Yesterday, ${time.toUpperCase()}`
  }
  // "Tue 1 Sep", plus the year when it isn't this year. Built by hand: en-GB writes "Sept".
  const part = (o: Intl.DateTimeFormatOptions) => then.toLocaleDateString('en-GB', { ...opts, ...o })
  const month = MONTHS[Number(part({ month: 'numeric' })) - 1]
  const year = part({ year: 'numeric' })
  const thisYear = new Date(now).toLocaleDateString('en-GB', { ...opts, year: 'numeric' })
  return `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${month}${year === thisYear ? '' : ` ${year}`}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
