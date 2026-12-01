'use client'

import { useEffect, useState } from 'react'
import { Certificate, CheckCircle, VideoCamera } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

const EVENTS = [
  { text: 'Halima Bello submitted Assignment 4', Icon: CheckCircle, color: 'text-chart-4' },
  { text: 'Chukwuemeka Eze joined the live session', Icon: VideoCamera, color: 'text-rail-ink' },
  { text: 'Certificate issued to Ngozi Okonkwo', Icon: Certificate, color: 'text-brand' },
]

export function ShowcaseProgress() {
  const [filled, setFilled] = useState(false)
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fill = setTimeout(() => setFilled(true), still ? 0 : 350)
    const rotate = still ? undefined : setInterval(() => setCurrent((i) => (i + 1) % EVENTS.length), 3400)
    return () => { clearTimeout(fill); clearInterval(rotate) }
  }, [])

  return (
    <>
      <div className="flex justify-between gap-2 text-xs leading-4">
        <span className="truncate">AI Prompt Engineering · Cohort 3</span>
        <span className="shrink-0 text-rail-ink-muted">Week 7 of 10</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-rail-border">
        <div
          className={cn(
            'h-full rounded-full bg-rail-ink transition-[width] duration-[1600ms] ease-out-expo motion-reduce:transition-none',
            filled ? 'w-[63%]' : 'w-0'
          )}
        />
      </div>
      <div className="relative mt-2.5 h-5 overflow-hidden">
        {EVENTS.map(({ text, Icon, color }, i) => (
          <span
            key={text}
            className={cn(
              'absolute inset-0 flex items-center gap-2 text-xs leading-4 text-rail-ink-muted transition-[opacity,translate] duration-500 ease-out-soft motion-reduce:transition-none',
              i === current ? 'opacity-100' : 'opacity-0',
              i !== current && (i === (current + EVENTS.length - 1) % EVENTS.length ? '-translate-y-2.5' : 'translate-y-2.5')
            )}
          >
            <Icon size={14} className={cn('shrink-0', color)} />
            <span className="truncate">{text}</span>
          </span>
        ))}
      </div>
    </>
  )
}
