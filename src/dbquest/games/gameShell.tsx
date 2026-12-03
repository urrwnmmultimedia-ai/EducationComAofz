import { useCallback, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, RotateCcw, Star } from 'lucide-react'
import { Link } from 'react-router'
import { completeStep, submitGameResult, type GameResult } from '../lesson/dbqLessonApi'

// ชิ้นส่วนร่วมของเกม DB Quest ทุกแบบ (Memory Match, BST Quest): ปุ่ม ดาว หน้าผลลัพธ์ และการส่งคะแนน

export const secondaryBtn =
  'inline-flex min-h-12 items-center rounded-2xl px-4 font-display text-dq-700 ring-2 ring-dq-200 hover:bg-dq-50 dark:text-dq-200 dark:ring-dq-700 dark:hover:bg-dq-800'
// ปุ่มทองนูน: ขอบล่างหนาให้ดูเป็นปุ่มกดจริง
export const goldBtn = 'dq-gold-btn inline-flex min-h-14 items-center gap-2 rounded-2xl px-7 font-display text-xl text-orange-950 disabled:opacity-60'
export const glassBtn =
  'inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white/10 px-5 font-display text-white ring-1 ring-white/30 hover:bg-white/20'
export const chip = 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15'
export const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

// เกมที่ฝังอยู่ในขั้น "เกมประจำหน่วย" ของหน้าคาบ: เล่นจบแล้วไปขั้นถัดไปได้ทันที
export interface Embedded {
  // เซิร์ฟเวอร์บันทึกขั้นเกมแล้ว (xp ของขั้น)
  onStepDone: (xp: number) => void
  nextLabel: string
  onNext: () => void
}

export type SubmitState = { result?: GameResult; error?: string } | null

// จับเวลาเล่น + ส่งคะแนนครั้งเดียวตอนจบ (เล่นจบ = ผ่านขั้น "เกม" ของคาบ)
export function useGameSubmit(gameKey: string, sessionNo: number, embedded?: Embedded) {
  const [submit, setSubmit] = useState<SubmitState>(null)
  const startedAt = useRef(0)
  const onStepDone = useRef(embedded?.onStepDone)
  onStepDone.current = embedded?.onStepDone

  const begin = useCallback(() => {
    setSubmit(null)
    startedAt.current = Date.now()
  }, [])

  // คืนเวลาที่ใช้ (วินาที) ให้หน้าผลลัพธ์ แล้วส่งคะแนนเบื้องหลัง
  const finish = useCallback(
    (score: number) => {
      // เซิร์ฟเวอร์รับเวลาเล่น 10–7200 วินาที
      const duration = Math.min(7200, Math.max(10, Math.round((Date.now() - startedAt.current) / 1000)))
      void (async () => {
        try {
          const result = await submitGameResult(gameKey, score, duration)
          // เซิร์ฟเวอร์ตรวจว่ามีคะแนนจริง ไม่ต้องกดซ้ำในหน้าคาบ
          if (!result.preview) {
            const step = await completeStep(sessionNo, 'game').catch(() => null)
            if (step) onStepDone.current?.(step.xp)
          }
          setSubmit({ result })
        } catch (e) {
          setSubmit({ error: e instanceof Error ? e.message : 'บันทึกคะแนนไม่สำเร็จ' })
        }
      })()
      return duration
    },
    [gameKey, sessionNo],
  )
  return { submit, begin, finish }
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-end gap-1.5" aria-label={`${n} ดาว`}>
      {[1, 2, 3].map((i) => (
        <Star
          key={i}
          aria-hidden
          className={`${i === 2 ? 'size-14' : 'size-11'} ${i <= n ? 'dq-star-on fill-xp-400 text-xp-500' : 'fill-white/10 text-white/30'}`}
          style={{ animationDelay: `${(i - 1) * 140}ms` }}
        />
      ))}
    </span>
  )
}

export function GameResultView({
  heading,
  score,
  detail,
  extra,
  sessionNo,
  submit,
  onAgain,
  embedded,
}: {
  heading: string
  score: number
  detail: ReactNode
  extra?: ReactNode
  sessionNo: number
  submit: SubmitState
  onAgain: () => void
  embedded?: Embedded
}) {
  const r = submit?.result
  return (
    <section className="dq-stage space-y-5 rounded-[1.75rem] px-6 py-8 text-center text-white">
      <h2 className="text-2xl sm:text-3xl">{heading}</h2>
      <div className="mx-auto grid size-32 place-items-center rounded-full bg-linear-to-b from-white to-dq-100 text-dq-800 shadow-[0_0_0_6px_rgb(255_255_255/0.12),inset_0_-6px_12px_rgb(30_70_150/0.18),0_18px_36px_-12px_rgb(0_0_0/0.6)]">
        <span>
          <span className="block font-display text-5xl leading-none">{score}</span>
          <span className="text-sm text-dq-600">คะแนน</span>
        </span>
      </div>
      <p className="text-base text-dq-100">{detail}</p>
      {extra}
      <div aria-live="polite" className="space-y-2">
        {!submit && <p className="text-dq-200">กำลังบันทึกคะแนน…</p>}
        {submit?.error && <p className="text-rose-200">{submit.error}</p>}
        {r && (
          <>
            <Stars n={r.stars} />
            {r.preview ? (
              <p className="text-base">โหมดครู: ไม่บันทึกคะแนน</p>
            ) : (
              <>
                <p className="font-display text-xl text-xp-300">
                  {r.score >= r.best_score ? 'สถิติใหม่! คะแนนนี้นับเป็นเหรียญของคาบ' : 'ลองอีกรอบเพื่อทำคะแนนให้สูงขึ้นสิ'}
                </p>
                <p className="text-base text-dq-100">
                  สถิติดีที่สุด {r.best_score} คะแนน · {r.best_stars} ดาว
                </p>
              </>
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onAgain} className={glassBtn}>
          <RotateCcw className="size-4" aria-hidden /> เล่นอีกครั้ง
        </button>
        {embedded ? (
          <button type="button" onClick={embedded.onNext} disabled={!submit} className={goldBtn}>
            {embedded.nextLabel} <ArrowRight className="size-5" aria-hidden />
          </button>
        ) : (
          <Link to={`/db/lesson/${sessionNo}?after=game`} className={goldBtn}>
            ไปขั้นต่อไปของคาบ {sessionNo} <ArrowRight className="size-5" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  )
}
