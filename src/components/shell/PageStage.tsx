import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { pageMotion } from '@/lib/pageMotion'
import { playMotion } from './playMotion'

// กรอบเนื้อหาของหน้า: เล่นภาพเปลี่ยนหน้าโดยไม่ถอด/สร้างคอมโพเนนต์ใหม่ (ข้อมูลในหน้าไม่หาย)
// เข้าด่านจะพุ่งออกจากจุดที่กด · calm = หน้าครู: จางเข้าเร็ว ๆ อย่างเดียว ให้ทำงานในคาบได้ไว
export function PageStage({ children, calm = false }: { children: ReactNode; calm?: boolean }) {
  const { pathname } = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)
  const press = useRef<{ x: number; y: number; at: number } | null>(null)

  useEffect(() => {
    const remember = (e: PointerEvent) => {
      press.current = { x: e.clientX, y: e.clientY, at: Date.now() }
    }
    window.addEventListener('pointerdown', remember, true)
    return () => window.removeEventListener('pointerdown', remember, true)
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (last.current === pathname || !el) return
    const kind = calm ? 'fade' : pageMotion(last.current, pathname)
    last.current = pathname
    const from = press.current
    const box = el.getBoundingClientRect()
    el.style.transformOrigin =
      kind === 'enter' && from && Date.now() - from.at < 1500 ? `${from.x - box.left}px ${from.y - box.top}px` : '50% 30%'
    playMotion(el, kind, calm ? 160 : 380)
  }, [pathname, calm])

  return <div ref={ref}>{children}</div>
}
