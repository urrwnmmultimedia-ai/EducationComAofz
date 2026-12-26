import { useCallback, useEffect, useRef, useState } from 'react'
import { reportLeave } from './examGuardApi'

export const MAX_LEAVES = 3

// มือถือ: ดึงแถบแจ้งเตือน/ป๊อปอัปของระบบแวบเดียวทำให้หน้าเสียโฟกัส จึงรอก่อนนับ (สลับแอป/แท็บยังนับทันที)
export const TOUCH_BLUR_GRACE_MS = 3000
const isTouch = () => !!window.matchMedia?.('(pointer: coarse)').matches
// iPhone/iPad: เต็มจอของ Safari หลุดและขึ้นคำเตือนเมื่อพิมพ์ จึงไม่บังคับ
const isAppleTouch = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
const canFullscreen = () => typeof document !== 'undefined' && !!document.fullscreenEnabled && !isAppleTouch()

// กันสลับหน้าจอระหว่างสอบ: นับการออกจากหน้า (สลับแท็บ/แอป/หน้าต่าง หรือไปหน้าอื่นในเว็บ)
// ครบ MAX_LEAVES ครั้ง = เรียก onLimit (ส่งข้อสอบ) · tracked = นักเรียนจริง (ครูดูตัวอย่างไม่นับ) · active = กำลังทำข้อสอบ
export function useExamGuard({ examKey, tracked, active, onLimit }: { examKey: string; tracked: boolean; active: boolean; onLimit: () => void }) {
  const [leaves, setLeaves] = useState(0)
  const [warn, setWarn] = useState(false)
  const [full, setFull] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement)
  const [refused, setRefused] = useState(false)
  const done = useRef(false)
  const on = tracked && active
  const onRef = useRef(on)
  onRef.current = on

  // เซิร์ฟเวอร์เป็นตัวนับหลัก · ติดต่อไม่ได้ก็ยังนับในหน้านี้ต่อ
  const report = useCallback(
    (leave: boolean, sec: number) => {
      void reportLeave(examKey, leave, sec)
        .then((n) => setLeaves((old) => Math.max(old, n)))
        .catch(() => {})
    },
    [examKey],
  )

  useEffect(() => {
    if (tracked) report(false, 0)
  }, [tracked, report])

  useEffect(() => {
    if (!on) return
    let since: number | null = null
    let grace: ReturnType<typeof setTimeout> | undefined
    const touch = isTouch()
    const leave = () => {
      if (since !== null || done.current) return
      since = Date.now()
      setLeaves((n) => n + 1)
      setWarn(true)
      report(true, 0)
    }
    const onBlur = () => {
      if (!touch) return leave()
      clearTimeout(grace)
      grace = setTimeout(leave, TOUCH_BLUR_GRACE_MS)
    }
    const back = () => {
      if (document.visibilityState === 'hidden') return
      clearTimeout(grace)
      if (since === null) return
      const sec = Math.round((Date.now() - since) / 1000)
      since = null
      if (sec > 0) report(false, sec)
    }
    const onVisibility = () => (document.visibilityState === 'hidden' ? leave() : back())
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', back)
    return () => {
      clearTimeout(grace)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', back)
    }
  }, [on, report])

  // ออกจากข้อสอบไปหน้าอื่นในเว็บ (เช่น ย้อนไปเปิดบทเรียน) ก็นับ · หน่วง 0ms กัน StrictMode ถอด-ใส่ซ้ำ
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    clearTimeout(pending.current)
    return () => {
      if (onRef.current && !done.current) pending.current = setTimeout(() => report(true, 0), 0)
    }
  }, [report])

  const limitRef = useRef(onLimit)
  limitRef.current = onLimit
  const fired = useRef(false)
  const over = leaves >= MAX_LEAVES
  useEffect(() => {
    if (!on || !over || fired.current) return
    fired.current = true
    limitRef.current()
  }, [on, over])

  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  // iPhone ไม่รองรับเต็มจอ: ข้ามไป ไม่ให้ติดหน้าบังโจทย์
  const enterFullscreen = useCallback(() => {
    if (!canFullscreen() || document.fullscreenElement) return
    void document.documentElement.requestFullscreen().catch(() => setRefused(true))
  }, [])

  // เรียกก่อนปิดข้อสอบเมื่อส่งสำเร็จ
  const finish = useCallback(() => {
    done.current = true
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }, [])

  return {
    active: on,
    leaves,
    over: on && over,
    warn: on && warn,
    needFullscreen: on && canFullscreen() && !full && !refused,
    dismiss: () => {
      setWarn(false)
      enterFullscreen()
    },
    enterFullscreen,
    finish,
  }
}

export type ExamGuard = ReturnType<typeof useExamGuard>
