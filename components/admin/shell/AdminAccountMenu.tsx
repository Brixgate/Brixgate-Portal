'use client'

import { useRouter } from 'next/navigation'
import { ArrowSquareOut, SignOut } from '@phosphor-icons/react'
import { PersonAvatar } from '@/components/shared/PersonAvatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/lib/auth-context'
import { useAvatar } from '@/lib/use-avatar'

// Same actions as the old menu, minus the "Settings" item that linked to "#".
export function AdminAccountMenu() {
  const router = useRouter()
  const { user, logout } = useAuth()
  const { avatar } = useAvatar()
  const name = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : 'Admin'

  async function handleLogout() {
    await logout()
    router.push('/login')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded-full" aria-label="Account menu">
          <PersonAvatar name={name} toneKey={user?.email} src={avatar ?? user?.profileImageUrl} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        <DropdownMenuLabel>
          <p className="truncate text-sm font-medium text-ink">{name}</p>
          {user?.email && <p className="mt-0.5 truncate text-xs text-ink-tertiary">{user.email}</p>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href="https://brixgate.com" target="_blank" rel="noopener noreferrer">
            <ArrowSquareOut aria-hidden />
            Brixgate website
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem danger onSelect={handleLogout}>
          <SignOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
