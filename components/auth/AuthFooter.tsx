import { ThemeToggle } from '@/components/theme/ThemeToggle'

export function AuthFooter() {
  return (
    <footer className="flex items-center justify-between gap-4 text-xs leading-4 text-ink-tertiary">
      <span>© {new Date().getFullYear()} Brixgate</span>
      <ThemeToggle />
    </footer>
  )
}
