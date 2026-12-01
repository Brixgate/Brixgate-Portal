'use client'

import { usePathname } from 'next/navigation'
import { ThemeProvider as NextThemesProvider } from 'next-themes'

// Screens already rebuilt with the new design system. Every other screen is
// still hard-coded for light, so it stays light until it is rebuilt.
const REBUILT_ROUTES = ['/login', '/forgot-password', '/reset-password']

function isRebuilt(pathname: string): boolean {
  return REBUILT_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ''
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme="system"
      enableSystem
      enableColorScheme={false}
      disableTransitionOnChange
      storageKey="brixgate-theme"
      forcedTheme={isRebuilt(pathname) ? undefined : 'light'}
    >
      {children}
    </NextThemesProvider>
  )
}
