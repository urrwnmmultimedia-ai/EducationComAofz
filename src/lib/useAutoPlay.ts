import { useCallback, useEffect, useRef, useState } from 'react'

// ภาพเคลื่อนไหวในบทเรียน (ไม่ใช่เกม) เล่นเองเมื่อเลื่อนมาเห็นบนจอ — ไม่มีปุ่มเล่น/หยุด
// เบราว์เซอร์ที่ไม่มี IntersectionObserver (หรือสภาพแวดล้อมทดสอบ) ถือว่าเห็นทันทีหลังแสดงผล

// inView = กล่องอยู่บนจออย่างน้อยราว 1 ใน 3 ตอนนี้
export function useInView<T extends Element = HTMLElement>(threshold = 0.35) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setInView(e.isIntersecting)
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return { ref, inView }
}

// เรียก start() ครั้งเดียวตอนเห็นครั้งแรก (ใช้กับสื่อที่สาธิตให้ดู 1 รอบ แล้วให้ผู้เรียนลองเอง)
export function useAutoStart<T extends Element = HTMLElement>(start: () => void, threshold = 0.35) {
  const { ref, inView } = useInView<T>(threshold)
  const fired = useRef(false)
  const startRef = useRef(start)
  startRef.current = start
  useEffect(() => {
    if (!inView || fired.current) return
    // หน่วงนิดหนึ่งให้เห็นสภาพเริ่มต้นก่อนขยับ (เลื่อนผ่านเร็ว ๆ ยังไม่นับว่าเล่นแล้ว)
    const t = setTimeout(() => {
      fired.current = true
      startRef.current()
    }, 450)
    return () => clearTimeout(t)
  }, [inView])
  return { ref, inView }
}

// วนเล่นทีละขั้นไม่หยุด ขณะอยู่บนจอ (พ้นจอ = พักไว้ กลับมา = เล่นต่อ)
// jump(i) = ผู้เรียนแตะขั้นไหน ไปขั้นนั้นทันทีแล้วเล่นต่อจากตรงนั้น
// ขั้นสุดท้ายค้างไว้นานขึ้น (endHoldMs) ก่อนวนกลับขั้นแรก
export function useAutoCycle<T extends Element = HTMLElement>(n: number, stepMs: number, endHoldMs = stepMs * 1.6) {
  const { ref, inView } = useInView<T>()
  const [active, setActive] = useState(0)
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]))
  const [tick, setTick] = useState(0) // เปลี่ยนทุกครั้งที่เริ่มนับเวลาขั้นใหม่ (ใช้รีเซ็ตแถบเวลา)
  const go = useCallback((i: number) => {
    setActive(i)
    setTick((t) => t + 1)
    setSeen((s) => (s.has(i) ? s : new Set(s).add(i)))
  }, [])
  const last = active >= n - 1
  const wait = last ? endHoldMs : stepMs
  useEffect(() => {
    if (!inView || n < 2) return
    const t = setTimeout(() => go(last ? 0 : active + 1), wait)
    return () => clearTimeout(t)
  }, [inView, active, last, wait, n, go, tick])
  return { ref, inView, active, seen, jump: go, wait, tick }
}
