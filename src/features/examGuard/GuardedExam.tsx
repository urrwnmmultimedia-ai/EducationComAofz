import type { ReactNode, SyntheticEvent } from 'react'
import { MAX_LEAVES, type ExamGuard } from './useExamGuard'

const panel = 'space-y-3 rounded-3xl bg-white p-6 text-center shadow-raise ring-2 ring-amber-300 dark:bg-slate-900'
const button = 'tq-press w-full sm:w-auto min-h-12 rounded-2xl bg-action px-6 font-semibold text-white shadow-action hover:bg-brand-600 disabled:opacity-50'
const block = (e: SyntheticEvent) => e.preventDefault()

export const GUARD_RULE = `ห้ามสลับแท็บ แอป หรือออกจากหน้าสอบ · ครั้งที่ ${MAX_LEAVES} ระบบส่งข้อสอบทันที (ปิดการแจ้งเตือนก่อนเริ่ม)`

// ครอบโจทย์: ซ่อนโจทย์เมื่อเพิ่งสลับหน้า / ออกจากเต็มจอ / ครบจำนวนครั้ง และกันคัดลอก
export function GuardedExam({ guard, busy, error, onSubmitNow, children }: { guard: ExamGuard; busy: boolean; error: string | null; onSubmitNow: () => void; children: ReactNode }) {
  if (!guard.active) return <>{children}</>

  if (guard.over)
    return (
      <section className={panel} role="alert">
        <p className="text-xl font-semibold text-rose-600">ออกจากหน้าสอบครบ {MAX_LEAVES} ครั้ง</p>
        <p className="text-ink-2 dark:text-slate-300">{busy ? 'กำลังส่งข้อสอบ…' : 'ระบบส่งข้อสอบด้วยคำตอบที่ทำไว้'}</p>
        {error && <p className="text-rose-600">{error}</p>}
        {!busy && (
          <button type="button" className={button} onClick={onSubmitNow}>
            ส่งข้อสอบ
          </button>
        )}
      </section>
    )

  if (guard.warn)
    return (
      <section className={panel} role="alert">
        <p className="text-xl font-semibold text-rose-600">⚠️ ออกจากหน้าสอบ ครั้งที่ {guard.leaves} จาก {MAX_LEAVES}</p>
        <p className="text-ink-2 dark:text-slate-300">ครูเห็นจำนวนครั้งและเวลาที่หายไป · ครบ {MAX_LEAVES} ครั้งระบบส่งข้อสอบทันที</p>
        <button type="button" className={button} onClick={guard.dismiss}>
          กลับไปทำข้อสอบ
        </button>
      </section>
    )

  if (guard.needFullscreen)
    return (
      <section className={panel}>
        <p className="text-xl font-semibold text-ink dark:text-white">ข้อสอบต้องทำแบบเต็มจอ</p>
        <button type="button" className={button} onClick={guard.enterFullscreen}>
          เข้าเต็มจอเพื่อทำข้อสอบ
        </button>
      </section>
    )

  return (
    <div className="select-none space-y-4 [-webkit-touch-callout:none] [&_input]:select-text [&_textarea]:select-text" onCopy={block} onCut={block} onContextMenu={block}>
      {guard.leaves > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
          ออกจากหน้าสอบแล้ว {guard.leaves}/{MAX_LEAVES} ครั้ง
        </p>
      )}
      {children}
    </div>
  )
}
