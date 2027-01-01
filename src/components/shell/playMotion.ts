import type { PageMotion } from '@/lib/pageMotion'

// มีระยะลึก (perspective) ให้การสลับหน้าเหมือนหมุนแผงในเกม
const FRAMES: Record<PageMotion, Keyframe[]> = {
  enter: [{ opacity: 0, transform: 'scale(0.86)' }, { opacity: 1, transform: 'none' }],
  back: [{ opacity: 0, transform: 'scale(1.08)' }, { opacity: 1, transform: 'none' }],
  next: [{ opacity: 0, transform: 'perspective(75rem) translateX(3.5rem) rotateY(-7deg)' }, { opacity: 1, transform: 'none' }],
  prev: [{ opacity: 0, transform: 'perspective(75rem) translateX(-3.5rem) rotateY(7deg)' }, { opacity: 1, transform: 'none' }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
}

export function playMotion(el: Element | null, kind: PageMotion, duration = 380) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  el?.animate?.(FRAMES[kind], { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
}
