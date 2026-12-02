import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { TONE_CLASSES, initialsOf, toneFor } from '@/lib/tone'
import { cn } from '@/lib/utils'

const SIZES = { sm: 'size-7', md: 'size-8', lg: 'size-9' } as const
const TEXT = { sm: 'text-[11px]', md: 'text-xs', lg: 'text-[13px]' } as const

interface PersonAvatarProps {
  name: string
  /** Stable key for the colour; defaults to the name. Pass the email when names can change. */
  toneKey?: string
  src?: string | null
  size?: keyof typeof SIZES
  className?: string
}

export function PersonAvatar({ name, toneKey, src, size = 'md', className }: PersonAvatarProps) {
  return (
    <Avatar className={cn(SIZES[size], className)}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className={cn('font-semibold', TEXT[size], TONE_CLASSES[toneFor(toneKey || name)])}>
        {initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  )
}
