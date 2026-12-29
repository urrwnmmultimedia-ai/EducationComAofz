import { useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

// แถว "ทุกคน" ใน score_ticks (migration 042): งาน/คาบ/การตั้งค่าเปลี่ยน
export const EVERYONE = '00000000-0000-0000-0000-000000000000'

// รวบสัญญาณถี่ ๆ เป็นการโหลดครั้งเดียว และเว้นช่วงขั้นต่ำ · ซ่อนแท็บอยู่ = รอจนกลับมาดู
export function throttled(run: () => void, gapMs: number, delayMs: () => number, visible: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let last = -Infinity
  let dirty = false
  const fire = () => {
    timer = null
    if (!visible()) return
    dirty = false
    last = Date.now()
    run()
  }
  return {
    poke() {
      dirty = true
      if (!timer && visible()) timer = setTimeout(fire, Math.max(delayMs(), last + gapMs - Date.now()))
    },
    wake() {
      if (dirty) this.poke()
    },
    stop() {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}

// โหลดใหม่เมื่อคะแนน/ความคืบหน้าเปลี่ยน
//   who = id นักเรียน (เฉพาะของคนนั้น + ส่วนกลาง) · 'all' (ของทุกคน: อันดับ) · 'teacher' (ของทุกคน แต่ครูคนเดียว จึงอัปเดตเร็วกว่า) · null = ไม่ฟัง
export function useLive(reload: () => void, who: string | null) {
  const latest = useRef(reload)
  latest.current = reload

  useEffect(() => {
    if (!who) return
    const teacher = who === 'teacher'
    const all = who === 'all' || teacher
    // หน้ารวมทุกคนมีสัญญาณถี่และคิดหนักกว่า จึงเว้น 10 วินาที · สุ่มหน่วงกันทั้งห้องยิงพร้อมกัน
    const t = throttled(
      () => latest.current(),
      teacher ? 5_000 : all ? 10_000 : 3_000,
      () => (teacher ? 500 : 800 + Math.random() * (all ? 4_000 : 1_000)),
      () => document.visibilityState !== 'hidden',
    )
    let dropped = false
    const channel = supabase
      .channel(`score-ticks-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'score_ticks', ...(all ? {} : { filter: `key=in.(${who},${EVERYONE})` }) }, () => t.poke())
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') dropped = true
        else if (dropped) t.poke() // เน็ตหลุดแล้วต่อใหม่: สัญญาณช่วงที่หลุดหายไป โหลดใหม่เลย
      })
    // มือถือพักจอ สัญญาณอาจหาย: กลับมาที่แท็บให้โหลดใหม่
    const onShow = () => (document.visibilityState === 'visible' ? t.poke() : undefined)
    document.addEventListener('visibilitychange', onShow)
    return () => {
      t.stop()
      document.removeEventListener('visibilitychange', onShow)
      void supabase.removeChannel(channel)
    }
  }, [who])
}
