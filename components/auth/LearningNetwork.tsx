'use client'

import { useEffect, useRef } from 'react'

interface Node { x: number; y: number; vx: number; vy: number }
interface Pulse { a: Node; b: Node; t: number; red: boolean }

const NODE_COUNT = 30
const LINK_DISTANCE = 150

/** Slow drifting network behind the sign-in panel. Draws one still frame under reduced motion. */
export function LearningNetwork({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const pulses: Pulse[] = []
    let nodes: Node[] = []
    let w = 0
    let h = 0
    let frame = 0
    let raf = 0

    function draw() {
      if (!ctx) return
      ctx.clearRect(0, 0, w, h)
      for (const n of nodes) {
        if (!still) { n.x += n.vx; n.y += n.vy }
        if (n.x < 0 || n.x > w) n.vx *= -1
        if (n.y < 0 || n.y > h) n.vy *= -1
      }
      const links: [Node, Node][] = []
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d >= LINK_DISTANCE) continue
          links.push([a, b])
          ctx.strokeStyle = `rgba(154,169,190,${((1 - d / LINK_DISTANCE) * 0.16).toFixed(3)})`
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
        }
      }
      ctx.fillStyle = 'rgba(241,244,248,0.28)'
      for (const n of nodes) { ctx.beginPath(); ctx.arc(n.x, n.y, 1.6, 0, Math.PI * 2); ctx.fill() }

      if (!still && frame % 70 === 0 && links.length) {
        const [a, b] = links[Math.floor(random() * links.length)]
        pulses.push({ a, b, t: 0, red: pulses.length % 3 === 0 })
      }
      for (let k = pulses.length - 1; k >= 0; k--) {
        const p = pulses[k]
        p.t += 0.012
        if (p.t >= 1) { pulses.splice(k, 1); continue }
        ctx.fillStyle = p.red ? 'rgba(255,41,78,0.9)' : 'rgba(241,244,248,0.75)'
        ctx.beginPath()
        ctx.arc(p.a.x + (p.b.x - p.a.x) * p.t, p.a.y + (p.b.y - p.a.y) * p.t, 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
      frame++
      if (!still) raf = requestAnimationFrame(draw)
    }

    function resize() {
      if (!canvas || !ctx) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // Wait for a real size (the panel is hidden on phones), then keep nodes inside it.
      if (!nodes.length && w && h) {
        nodes = Array.from({ length: NODE_COUNT }, () => ({
          x: random() * w, y: random() * h, vx: (random() - 0.5) * 0.18, vy: (random() - 0.5) * 0.18,
        }))
      }
      for (const n of nodes) { n.x = Math.min(n.x, w); n.y = Math.min(n.y, h) }
      cancelAnimationFrame(raf)
      if (w && h) draw()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    return () => { observer.disconnect(); cancelAnimationFrame(raf) }
  }, [])

  return <canvas ref={ref} aria-hidden className={className} />
}
