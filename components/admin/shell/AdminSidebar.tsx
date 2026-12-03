'use client'

import { useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { SidebarSimple } from '@phosphor-icons/react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useSidebar } from '@/lib/sidebar-context'
import { cn } from '@/lib/utils'
import { ADMIN_NAV, isActive, type NavItem } from './nav'

const COLLAPSE_BELOW = 1280

function NavLink({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  const Icon = item.icon
  const link = (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        'relative flex h-[34px] items-center gap-2.5 rounded-md border border-transparent px-2.5 text-sm font-medium',
        'text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle hover:text-ink',
        collapsed && 'justify-center px-0',
        // Active page in brand red (approved Thu 3 Dec 2026). danger-text is the red that passes 4.5:1 on the tint in both themes.
        active &&
          'border-brand-border bg-brand-tint font-semibold text-danger-text before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-[3px] before:rounded-r-[3px] before:bg-brand'
      )}
    >
      <Icon size={18} weight="regular" className={active ? 'text-danger-text' : 'text-ink-tertiary'} aria-hidden />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  )
  if (!collapsed) return link
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  )
}

export function AdminSidebar() {
  const pathname = usePathname() ?? ''
  const { collapsed, setCollapsed, toggleCollapsed } = useSidebar()

  // Collapse to icons on narrower screens (design: below 1280px).
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${COLLAPSE_BELOW - 1}px)`)
    const sync = () => setCollapsed(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [setCollapsed])

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-screen shrink-0 flex-col border-r border-border bg-surface p-3',
        'transition-[width] duration-200 ease-[var(--ease-out-expo)] motion-reduce:transition-none',
        collapsed ? 'w-[64px]' : 'w-[248px]'
      )}
    >
      <div className={cn('flex h-10 items-center', collapsed ? 'justify-center' : 'justify-between pl-1.5')}>
        <Link href="/admin/dashboard" className="flex items-center gap-2.5 rounded-md" aria-label="Brixgate admin, go to Overview">
          <Image src="/images/Logo red.png" alt="" width={20} height={24} />
          {!collapsed && (
            <span className="font-display text-[17px] leading-5 font-bold text-ink">Brixgate</span>
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            className="grid size-8 place-items-center rounded-md text-ink-tertiary hover:bg-sunken hover:text-ink"
          >
            <SidebarSimple size={18} aria-hidden />
          </button>
        )}
      </div>

      <nav aria-label="Admin" className="-mx-3 mt-1 flex-1 overflow-y-auto px-3 pb-3">
        {ADMIN_NAV.map((group) => (
          <div key={group.label} className="grid gap-0.5">
            {collapsed ? (
              <div className="mx-2 my-3 h-px bg-border-subtle" aria-hidden />
            ) : (
              <div className="px-2.5 pt-4 pb-1.5 text-xs font-medium text-ink-tertiary">{group.label}</div>
            )}
            {group.items.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      {collapsed && (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label="Expand sidebar"
          className="mx-auto grid size-8 place-items-center rounded-md text-ink-tertiary hover:bg-sunken hover:text-ink"
        >
          <SidebarSimple size={18} aria-hidden />
        </button>
      )}
    </aside>
  )
}
