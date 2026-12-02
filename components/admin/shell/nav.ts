import {
  Books,
  Buildings,
  CalendarDots,
  Certificate,
  ChalkboardTeacher,
  ChartBar,
  ChatsCircle,
  CreditCard,
  HandCoins,
  House,
  Hourglass,
  IdentificationCard,
  ListChecks,
  Megaphone,
  SlidersHorizontal,
  Ticket,
  Tray,
  UsersThree,
  type Icon,
} from '@phosphor-icons/react'

export interface NavItem {
  label: string
  href: string
  icon: Icon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

// The approved structure (Workspace · Money · Admissions · Community). Pages that
// have not been merged into their new home yet (Instructors, Enrolments, Pay
// settings, Expert applications, Team requests) stay listed under the group they
// will move into, so nothing becomes unreachable during the rebuild.
export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { label: 'Overview', href: '/admin/dashboard', icon: House },
      { label: 'Cohorts', href: '/admin/cohorts', icon: CalendarDots },
      { label: 'Programmes', href: '/admin/programs', icon: Books },
      { label: 'People', href: '/admin/users', icon: UsersThree },
      { label: 'Instructors', href: '/admin/tutors', icon: ChalkboardTeacher },
      { label: 'Enrolments', href: '/admin/enrollments', icon: ListChecks },
      { label: 'Certificates', href: '/admin/certificates', icon: Certificate },
    ],
  },
  {
    label: 'Money',
    items: [
      { label: 'Payments', href: '/admin/payments', icon: CreditCard },
      { label: 'Coupons', href: '/admin/coupons', icon: Ticket },
      { label: 'Instructor payouts', href: '/admin/instructor-payouts', icon: HandCoins },
      { label: 'Pay settings', href: '/admin/instructor-pay-settings', icon: SlidersHorizontal },
    ],
  },
  {
    label: 'Admissions',
    items: [
      { label: 'Applications', href: '/admin/registrations', icon: Tray },
      { label: 'Expert applications', href: '/admin/expert-applications', icon: IdentificationCard },
      { label: 'Team requests', href: '/admin/organization-requests', icon: Buildings },
      { label: 'Waitlist', href: '/admin/waitlist', icon: Hourglass },
    ],
  },
  {
    label: 'Community',
    items: [
      { label: 'Announcements', href: '/admin/announcements', icon: Megaphone },
      { label: 'Forums', href: '/admin/forums', icon: ChatsCircle },
      { label: 'Polls', href: '/admin/polls', icon: ChartBar },
    ],
  },
]

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

// Breadcrumbs for the top bar. Detail pages show their parent; list pages show nothing.
const PARENTS: { pattern: RegExp; parent: NavItem }[] = ADMIN_NAV.flatMap((g) => g.items).map((item) => ({
  pattern: new RegExp(`^${item.href}/[^/]+`),
  parent: item,
}))

export function breadcrumbFor(pathname: string): NavItem | null {
  return PARENTS.find((p) => p.pattern.test(pathname))?.parent ?? null
}
