import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { Meadow } from './Meadow'
import type { Power } from './midtermModel'

export type CharacterArt = ComponentType<{ stage: number; className?: string; title?: string }>

// เวลาของฉาก (วินาที): นับข้อที่ถูก + รวมพลัง → มอบคะแนนเข้าตัว → ระเบิดพลัง
const CHARGE = 2.6
const BURST = CHARGE + 0.9

// ค่ากระจายแบบคงที่ (ไม่สุ่มใหม่ทุกรอบวาด)
const spread = (i: number, mod: number) => ((i * 137 + 41) % mod) / mod

function Orbs({ power }: { power: Power }) {
  const orbs = useMemo(
    () =>
      Array.from({ length: power.orbs }, (_, i) => {
        const angle = (i / power.orbs) * Math.PI * 2 + spread(i, 7)
        const dist = 42 + spread(i, 29) * 30
        return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist, size: 6 + spread(i, 11) * (6 + power.level * 3), delay: spread(i, 53) * (CHARGE - 1) }
      }),
    [power],
  )
  return (
    <>
      {orbs.map((o, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute left-1/2 top-1/2 rounded-full"
          style={{ width: o.size, height: o.size, marginLeft: -o.size / 2, marginTop: -o.size / 2, background: power.tier.colors[1], boxShadow: `0 0 ${o.size * 2}px ${o.size / 2}px ${power.tier.colors[0]}` }}
          initial={{ x: `${o.x}vmin`, y: `${o.y}vmin`, opacity: 0, scale: 0.4 }}
          animate={{ x: 0, y: 0, opacity: [0, 1, 1, 0], scale: [0.4, 1.3, 0.6] }}
          transition={{ duration: 1, delay: o.delay, ease: 'easeIn' }}
        />
      ))}
    </>
  )
}

function Bolt({ i, count, color }: { i: number; count: number; color: string }) {
  const angle = (i / count) * 360 + spread(i, 13) * 30
  return (
    <motion.svg
      aria-hidden
      viewBox="0 0 24 100"
      className="absolute left-1/2 top-1/2 h-[34vmin] w-[8vmin]"
      style={{ marginLeft: '-4vmin', marginTop: '-34vmin', transformOrigin: '50% 100%', rotate: angle, filter: `drop-shadow(0 0 8px ${color})` }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0, 0.9, 0] }}
      transition={{ duration: 0.5, delay: BURST + spread(i, 17) * 1.2, repeat: Infinity, repeatDelay: 0.5 + spread(i, 19) }}
    >
      <polyline points="12,100 4,74 17,62 7,38 19,26 11,0" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    </motion.svg>
  )
}

// ฉากมอบพลังเต็มจอ: ความแรงทุกอย่างขึ้นกับคะแนน (ดู powerOf)
export function PowerScene({
  power,
  score,
  max,
  points,
  full,
  art: Art,
  stage,
  stageName,
  from,
  onClose,
}: {
  power: Power
  score: number // ตอบถูกกี่ข้อ
  max: number
  points: number // คะแนนที่ได้ = พลังที่มอบ
  full: number // คะแนนเต็มกลางภาค
  art: CharacterArt
  stage: number
  stageName: string
  from: { stage: number; name: string } | null // ร่างก่อนสอบ (null = คะแนนยังไม่ถึงเกณฑ์เปลี่ยนร่าง)
  onClose: () => void
}) {
  const still = useReducedMotion()
  const [shown, setShown] = useState(still ? score : 0)
  const [burst, setBurst] = useState(!!still)
  const [c1, c2] = power.tier.colors
  // ก่อนระเบิดพลังยังเป็นร่างเดิม แล้วเปลี่ยนร่างตอนพลังเข้าตัว
  const form = !burst && from ? from : { stage, name: stageName }

  useEffect(() => {
    if (still) return
    const t = setTimeout(() => setBurst(true), BURST * 1000)
    const count = animate(0, score, { duration: CHARGE, ease: 'easeIn', onUpdate: (v) => setShown(Math.round(v)) })
    return () => {
      clearTimeout(t)
      count.stop()
    }
  }, [score, still])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="ฉากมอบพลังจากคะแนนสอบ" className="fixed inset-0 z-[100] overflow-hidden bg-[#050816] text-white">
      <motion.div
        className="absolute inset-0"
        animate={burst && power.shake && !still ? { x: [0, -12, 10, -8, 6, -3, 0], y: [0, 6, -8, 5, -3, 2, 0] } : {}}
        transition={{ duration: 0.7 }}
      >
        <Meadow passed={power.passed} ratio={power.ratio} reveal={burst} still={!!still} />
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 50%, ${c1}${burst ? '66' : '22'} 0%, transparent 62%)`, transition: 'background 0.6s' }} />
        {/* แสงรัศมีหมุนรอบตัว */}
        <motion.div
          aria-hidden
          className="absolute left-1/2 top-1/2 size-[180vmax] -translate-x-1/2 -translate-y-1/2"
          style={{ background: `repeating-conic-gradient(from 0deg, ${c1}${power.level >= 2 ? '2b' : '14'} 0deg 6deg, transparent 6deg 18deg)`, maskImage: 'radial-gradient(circle, #000 8%, transparent 45%)' }}
          initial={{ opacity: 0 }}
          animate={still ? { opacity: 1 } : { opacity: burst ? 1 : 0.35, rotate: 360 }}
          transition={{ rotate: { duration: 30 - power.level * 5, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.6 } }}
        />
        {/* ลำแสงมอบพลังจากด้านบน */}
        <motion.div
          aria-hidden
          className="absolute left-1/2 top-0 h-[58%] -translate-x-1/2"
          style={{ width: `${power.beam}vmin`, background: `linear-gradient(to bottom, transparent, ${c2}cc 40%, #fff)`, filter: `blur(10px) drop-shadow(0 0 30px ${c1})`, transformOrigin: 'top' }}
          initial={still ? false : { scaleY: 0, opacity: 0 }}
          animate={{ scaleY: 1, opacity: burst ? 0.55 : 0.95 }}
          transition={{ delay: still ? 0 : CHARGE - 0.2, duration: 0.6 }}
        />
        {!still && <Orbs power={power} />}

        {/* รัศมีรอบตัวละคร */}
        <motion.div
          aria-hidden
          className="absolute left-1/2 top-1/2 size-[36vmin] rounded-full"
          style={{ marginLeft: '-18vmin', marginTop: '-18vmin', background: `radial-gradient(circle, ${c2}ee 0%, ${c1}99 45%, transparent 70%)`, filter: 'blur(6px)' }}
          initial={{ scale: 0.3 }}
          animate={burst && !still ? { scale: [power.aura, power.aura * 1.12, power.aura] } : { scale: still ? power.aura : 0.7 }}
          transition={burst && !still ? { duration: 1.4 - power.level * 0.2, repeat: Infinity } : { duration: CHARGE }}
        />
        {burst &&
          !still &&
          Array.from({ length: power.rings }, (_, i) => (
            <motion.span
              key={i}
              aria-hidden
              className="absolute left-1/2 top-1/2 size-[30vmin] rounded-full border-4"
              style={{ marginLeft: '-15vmin', marginTop: '-15vmin', borderColor: i % 2 ? '#fff' : c1, boxShadow: `0 0 24px ${c1}` }}
              initial={{ scale: 0.4, opacity: 1 }}
              animate={{ scale: 5, opacity: 0 }}
              transition={{ duration: 1.6, delay: i * 0.28, ease: 'easeOut' }}
            />
          ))}
        {burst && !still && Array.from({ length: power.bolts }, (_, i) => <Bolt key={i} i={i} count={power.bolts} color={c1} />)}

        <motion.div
          className="absolute left-1/2 top-1/2 grid size-[36vmin] place-items-center"
          style={{ marginLeft: '-18vmin', marginTop: '-18vmin' }}
          animate={still ? {} : burst ? { scale: 1 + power.ratio * 0.25, y: -6 - power.level * 5 } : { x: [0, -2 - power.level, 2 + power.level, 0] }}
          transition={burst ? { type: 'spring', stiffness: 160, damping: 9 } : { duration: 0.18, repeat: Infinity }}
        >
          <span style={{ filter: burst ? `drop-shadow(0 0 ${8 + power.level * 8}px ${c2})` : 'brightness(0.8)' }}>
            <motion.span
              key={form.stage}
              className="block"
              initial={from && burst && !still ? { scale: 0.2, rotate: -360, filter: 'brightness(6)' } : false}
              animate={{ scale: 1, rotate: 0, filter: 'brightness(1)' }}
              transition={{ duration: 1.1, ease: 'backOut' }}
            >
              <Art stage={form.stage} className="size-[30vmin]" title={form.name} />
            </motion.span>
          </span>
        </motion.div>

        {/* คะแนนที่ได้ ลอยลงมาตามลำแสงแล้วพุ่งเข้าตัวละคร */}
        {!still && !burst && (
          <motion.p
            aria-hidden
            className="absolute inset-x-0 top-1/2 text-center font-display text-7xl sm:text-8xl"
            style={{ marginTop: '-0.6em', color: '#fff', textShadow: `0 0 16px ${c1}, 0 0 40px ${c1}` }}
            initial={{ y: '-24vmin', scale: 0.4, opacity: 0 }}
            animate={{ y: ['-24vmin', '-22vmin', '0vmin'], scale: [0.4, 1.4, 0.2], opacity: [0, 1, 0] }}
            transition={{ delay: CHARGE, duration: BURST - CHARGE, times: [0, 0.45, 1] }}
          >
            +{points}
          </motion.p>
        )}

        {burst && !still && <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: from ? 1 : 0.3 + power.ratio * 0.7 }} animate={{ opacity: 0 }} transition={{ duration: from ? 1.3 : 0.7 }} />}
      </motion.div>

      <div className="absolute inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] px-4 text-center">
        <p className="text-base text-white/70">ตอบถูก</p>
        <p className="font-display text-6xl tabular-nums sm:text-7xl" style={{ textShadow: `0 0 24px ${c1}` }}>
          {shown}
          <span className="text-2xl text-white/60"> / {max} ข้อ</span>
        </p>
        <div className="mx-auto mt-2 h-4 w-full max-w-sm overflow-hidden rounded-full bg-white/10 ring-1 ring-white/30">
          <div className="h-full rounded-full" style={{ width: `${max ? (shown / max) * 100 : 0}%`, background: `linear-gradient(90deg, ${c1}, ${c2})`, boxShadow: `0 0 16px ${c1}` }} />
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3 px-4 text-center">
        {!burst && <p className="text-base text-white/70">กำลังมอบพลัง…</p>}
        {burst && (
          <motion.div initial={still ? false : { opacity: 0, scale: 2 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14, delay: still ? 0 : 0.35 }}>
            <p className="font-display text-4xl tabular-nums sm:text-5xl" style={{ textShadow: `0 0 24px ${c1}` }}>
              มอบพลัง +{points}
              <span className="text-xl text-white/70"> / {full} คะแนน</span>
            </p>
            <p className="mt-1 text-lg font-semibold">{power.passed ? '🌿 สอบผ่าน! ทุ่งหญ้าผลิบานต้อนรับ' : '🌱 ยังไม่ผ่าน แต่ต้นอ่อนงอกแล้ว รดด้วยการทบทวนอีกนิด'}</p>
            <p className="mt-1 font-display text-2xl sm:text-3xl" style={{ color: c2, textShadow: `0 0 20px ${c1}` }}>
              ⚡ {power.tier.name}
            </p>
            {from ? (
              <p className="mt-1 text-lg font-semibold">
                ✨ เปลี่ยนร่างแล้ว! {from.name} → {stageName}
              </p>
            ) : (
              <p className="mt-1 text-base text-white/85">{power.tier.line}</p>
            )}
          </motion.div>
        )}
        <button type="button" onClick={onClose} className="tq-press min-h-12 rounded-2xl bg-white/15 px-8 font-semibold ring-1 ring-white/40 hover:bg-white/25">
          {burst ? 'รับพลังแล้ว' : 'ข้ามฉาก'}
        </button>
      </div>
    </div>,
    document.body,
  )
}
