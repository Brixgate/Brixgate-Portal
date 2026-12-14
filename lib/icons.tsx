// The one icon list for the rebuilt portal. Icons come from Phosphor (regular) and
// Hugeicons (stroke, 1.5): each meaning has exactly one icon, picked from whichever
// pack draws it best. Import icons from here, not from either pack directly.
import type { ComponentType, SVGAttributes } from 'react'
import {
  ArrowClockwise, ArrowSquareOut, Bell, Books, Buildings, CalendarDots, CaretRight, ChalkboardTeacher,
  ChartBar, ChatsCircle, Check, Clock, Copy, CreditCard, DotsThree, Gear, HandCoins, House, Hourglass,
  HourglassMedium, IdentificationCard, LinkSimple, ListChecks, MagnifyingGlass, Megaphone, Plus, SidebarSimple, SignOut, SlidersHorizontal,
  Ticket, Trash, Tray, UsersThree, Wallet, WarningCircle, X,
} from '@phosphor-icons/react'
import {
  AiBrain02Icon, AiChipIcon, AiLearningIcon, Certificate01Icon, Mortarboard02Icon, Presentation01Icon,
  TeacherIcon, VideoReplayIcon,
} from 'hugeicons-react'

export type IconProps = Pick<SVGAttributes<SVGSVGElement>, 'className' | 'aria-hidden' | 'aria-label'> & {
  size?: number | string
}

export type AppIcon = ComponentType<IconProps>

type HugeIcon = ComponentType<IconProps & { strokeWidth?: number; color?: string }>

/** Draws a Hugeicon at the same weight as Phosphor regular, in the current text colour. */
function huge(Icon: HugeIcon, name: string): AppIcon {
  const Wrapped = ({ size = 18, ...rest }: IconProps) => <Icon size={size} strokeWidth={1.5} color="currentColor" {...rest} />
  Wrapped.displayName = `Huge(${name})`
  return Wrapped
}

export const Icons = {
  // Navigation
  overview: House,
  cohorts: CalendarDots,
  programmes: Books,
  people: UsersThree,
  instructors: ChalkboardTeacher,
  enrolments: ListChecks,
  certificates: huge(Certificate01Icon, 'Certificate01'),
  payments: CreditCard,
  coupons: Ticket,
  payouts: HandCoins,
  paySettings: SlidersHorizontal,
  applications: Tray,
  expertApplications: IdentificationCard,
  teamRequests: Buildings,
  waitlist: Hourglass,
  announcements: Megaphone,
  forums: ChatsCircle,
  polls: ChartBar,
  settings: Gear,

  // Learning (Hugeicons draws these better)
  ai: huge(AiBrain02Icon, 'AiBrain02'),
  aiSystem: huge(AiChipIcon, 'AiChip'),
  learning: huge(AiLearningIcon, 'AiLearning'),
  graduate: huge(Mortarboard02Icon, 'Mortarboard02'),
  teacher: huge(TeacherIcon, 'Teacher'),
  session: huge(Presentation01Icon, 'Presentation01'),
  recording: huge(VideoReplayIcon, 'VideoReplay'),

  // Money and status
  wallet: Wallet,
  stillToCollect: HourglassMedium,
  warning: WarningCircle,
  time: Clock,

  // Actions
  add: Plus,
  search: MagnifyingGlass,
  refresh: ArrowClockwise,
  openExternal: ArrowSquareOut,
  copy: Copy,
  done: Check,
  more: DotsThree,
  link: LinkSimple,
  delete: Trash,
  close: X,
  next: CaretRight,
  notifications: Bell,
  signOut: SignOut,
  sidebar: SidebarSimple,
} satisfies Record<string, AppIcon>
