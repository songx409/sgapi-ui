/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useEffect, useRef } from 'react'

interface Point {
  x: number
  y: number
}

interface Ripple extends Point {
  since: number
}

const TAU = 2 * Math.PI
const RIPPLE_DURATION = 1.85
const WATER_PALETTES = {
  light: ['#277763', '#4b8d76', '#c2a978', '#124e43'],
  dark: ['#5ba58c', '#8ecab1', '#cbb77f', '#307965'],
}

function waterGradient(
  ctx: CanvasRenderingContext2D,
  width: number,
  colors: string[]
) {
  const gradient = ctx.createLinearGradient(0, 0, width, 0)
  gradient.addColorStop(0, `${colors[0]}00`)
  gradient.addColorStop(0.12, colors[0])
  gradient.addColorStop(0.37, colors[1])
  gradient.addColorStop(0.59, colors[2])
  gradient.addColorStop(0.83, colors[3])
  gradient.addColorStop(1, `${colors[0]}05`)
  return gradient
}

export function WaterField() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = ref.current
    const hero = element?.closest('main')
    const context = element?.getContext('2d')
    if (!element || !hero || !context) return
    const canvas = element
    const ctx = context

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let gradient: CanvasGradient
    let animation = 0
    let elapsed = 0
    let lastFrame = 0
    let inView = false
    let bounds = canvas.getBoundingClientRect()
    const pointer = { x: 0, y: 0, aimX: 0, aimY: 0, energy: 0, inside: false }
    const ripples: Ripple[] = []

    function render(time: number) {
      if (width === 0 || height === 0) return
      ctx.clearRect(0, 0, width, height)
      const narrow = width < 640
      const count = narrow ? 31 : 48
      const segments = narrow ? 72 : 118
      const waterY = narrow ? 0.43 : 0.48
      const reach = Math.max(100, Math.min(width * 0.145, 210))
      const motion = time * 0.27
      ctx.lineCap = 'round'
      ctx.strokeStyle = gradient

      for (let line = 0; line < count; line++) {
        const strand = (line / (count - 1)) * 2 - 1
        const fine = Math.sin(line * 2.64)
        const glint = line % 9 === 2 || line % 11 === 7
        ctx.globalAlpha = glint ? 0.39 : 0.14 + 0.12 * (0.5 + fine * 0.5)
        ctx.lineWidth = glint ? 1.15 : 0.67
        ctx.beginPath()

        for (let step = 0; step <= segments; step++) {
          const u = step / segments
          const x = u * width
          const wave = u * TAU
          const channel =
            waterY +
            0.102 * Math.sin(wave * 1.08 + 0.7) -
            0.054 * Math.sin(wave * 2.05 + 0.2) +
            0.015 * Math.sin(wave * 1.7 - motion)
          const widthShape = 0.087 + 0.087 * (0.5 + 0.5 * Math.cos(wave + 0.36))
          let y =
            height *
            (channel +
              strand * widthShape +
              0.033 * Math.sin(wave * 1.55 - strand * 2.7 - motion) +
              0.012 * Math.sin(wave * 3.5 - strand * 3.1 - motion * 1.25) +
              0.003 * fine * Math.sin(wave * 5.1 + strand - motion))

          if (pointer.energy > 0.01) {
            const dx = (x - pointer.x) / reach
            const dy = (y - pointer.y) / reach
            const field = dx * dx + dy * dy
            if (field < 1) {
              const falloff = (1 - field) ** 2
              y +=
                falloff *
                pointer.energy *
                (52 * Math.tanh(dy * 5) + 10 * Math.sin(dx * 4 - motion * 5))
            }
          }

          for (const ripple of ripples) {
            const age = time - ripple.since
            const distance = Math.hypot(x - ripple.x, (y - ripple.y) * 1.65)
            const band = (distance - age * 147) / 45
            if (Math.abs(band) < 1) {
              y +=
                Math.sin(band * Math.PI * 1.35) *
                (1 - Math.abs(band)) *
                (1 - age / RIPPLE_DURATION) *
                20
            }
          }

          if (step === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }

        ctx.stroke()
      }

      for (const ripple of ripples) {
        const age = time - ripple.since
        const strength = (1 - age / RIPPLE_DURATION) ** 2
        for (let ring = 0; ring < 2; ring++) {
          const radius = 12 + age * 147 - ring * 16
          if (radius <= 0) continue
          ctx.globalAlpha = strength * (ring === 0 ? 0.42 : 0.25)
          ctx.lineWidth = ring === 0 ? 1.2 : 0.7
          ctx.beginPath()
          ctx.ellipse(ripple.x, ripple.y, radius, radius * 0.61, 0, 0, TAU)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
    }

    function frame(now: number) {
      animation = 0
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0
      lastFrame = now
      elapsed += dt
      const easing = 1 - Math.exp(-dt * 11)
      pointer.x += (pointer.aimX - pointer.x) * easing
      pointer.y += (pointer.aimY - pointer.y) * easing
      pointer.energy += ((pointer.inside ? 1 : 0) - pointer.energy) * easing
      while (ripples.length && elapsed - ripples[0].since >= RIPPLE_DURATION) {
        ripples.shift()
      }
      render(elapsed)
      syncAnimation()
    }

    function syncAnimation() {
      if (inView && !document.hidden && !reduce.matches) {
        if (!animation) animation = requestAnimationFrame(frame)
        return
      }
      cancelAnimationFrame(animation)
      animation = 0
      lastFrame = 0
    }

    function resize() {
      bounds = canvas.getBoundingClientRect()
      width = bounds.width
      height = bounds.height
      if (!width || !height) return
      const scale = Math.min(window.devicePixelRatio || 1, 1.6)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      const dark = document.documentElement.classList.contains('dark')
      gradient = waterGradient(
        ctx,
        width,
        WATER_PALETTES[dark ? 'dark' : 'light']
      )
      render(reduce.matches ? 0 : elapsed)
    }

    function move(event: PointerEvent) {
      if (reduce.matches || event.pointerType === 'touch') return
      if (!pointer.inside) bounds = canvas.getBoundingClientRect()
      pointer.aimX = event.clientX - bounds.left
      pointer.aimY = event.clientY - bounds.top
      if (!pointer.inside && pointer.energy < 0.02) {
        pointer.x = pointer.aimX
        pointer.y = pointer.aimY
      }
      pointer.inside = true
    }

    function leave() {
      pointer.inside = false
    }

    function touchWater(event: PointerEvent) {
      if (reduce.matches || event.button !== 0) return
      if (
        event.target instanceof Element &&
        event.target.closest('a, button')
      ) {
        return
      }
      bounds = canvas.getBoundingClientRect()
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      if (y < 0 || y > height) return
      if (ripples.length === 3) ripples.shift()
      ripples.push({ x, y, since: elapsed })
    }

    function changeMotion() {
      if (reduce.matches) {
        pointer.energy = 0
        pointer.inside = false
        ripples.length = 0
        render(0)
      }
      syncAnimation()
    }

    function updateBounds() {
      bounds = canvas.getBoundingClientRect()
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      syncAnimation()
    })
    const sizeObserver = new ResizeObserver(resize)
    const themeObserver = new MutationObserver(resize)
    resize()
    observer.observe(hero)
    sizeObserver.observe(canvas)
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    hero.addEventListener('pointermove', move, { passive: true })
    hero.addEventListener('pointerleave', leave)
    hero.addEventListener('pointerdown', touchWater, { passive: true })
    window.addEventListener('scroll', updateBounds, { passive: true })
    document.addEventListener('visibilitychange', syncAnimation)
    reduce.addEventListener('change', changeMotion)

    return () => {
      cancelAnimationFrame(animation)
      observer.disconnect()
      sizeObserver.disconnect()
      themeObserver.disconnect()
      hero.removeEventListener('pointermove', move)
      hero.removeEventListener('pointerleave', leave)
      hero.removeEventListener('pointerdown', touchWater)
      window.removeEventListener('scroll', updateBounds)
      document.removeEventListener('visibilitychange', syncAnimation)
      reduce.removeEventListener('change', changeMotion)
    }
  }, [])

  return <canvas ref={ref} className='editorial-water' aria-hidden='true' />
}
