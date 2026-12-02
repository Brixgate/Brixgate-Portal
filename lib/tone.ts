// Three set colours add life without noise. A person always gets the same one.
export type Tone = 1 | 2 | 3

export const TONE_CLASSES: Record<Tone | 'danger' | 'neutral', string> = {
  1: 'bg-tone-1-bg text-tone-1-fg',
  2: 'bg-tone-2-bg text-tone-2-fg',
  3: 'bg-tone-3-bg text-tone-3-fg',
  danger: 'bg-brand-tint text-danger-text',
  neutral: 'bg-sunken text-ink-secondary',
}

/** Picks a tone from a stable string (a name or email), so it never changes between visits. */
export function toneFor(key: string): Tone {
  let hash = 7
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return ((hash % 3) + 1) as Tone
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase() || '?'
}
