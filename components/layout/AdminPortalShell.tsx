'use client'

import { AdminSidebar } from '@/components/admin/shell/AdminSidebar'
import { AdminTopbar } from '@/components/admin/shell/AdminTopbar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SidebarProvider } from '@/lib/sidebar-context'

export default function AdminPortalShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <TooltipProvider delayDuration={200}>
        <div className="flex h-screen overflow-x-hidden bg-canvas">
          <AdminSidebar />
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <AdminTopbar />
            <main className="flex-1">{children}</main>
          </div>
        </div>
      </TooltipProvider>
    </SidebarProvider>
  )
}
