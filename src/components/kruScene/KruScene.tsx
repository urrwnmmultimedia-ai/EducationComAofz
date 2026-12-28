import { useEffect, useRef, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { scoreEvolutionOf, type ScoreStage } from '@/components/evolution/scoreEvolution'
import { KRU_MARKUP, sceneryMarkup, wingsMarkup } from './art'
import { playScene, type SceneStatus } from './engine'
import { sceneRows, workScore, type SceneWork } from './model'
import './kruScene.css'

type Art = ComponentType<{ stage: number; className?: string; title?: string }>

export interface KruSceneProps {
  course: 'm3' | 'db'
  art: Art
  stages: ScoreStage[]
  title: string
  activities: string[]
  works: SceneWork[]
  status: SceneStatus
  before: number
  total: number
  onClose: () => void
}

const SAY: Record<SceneStatus, string> = {
  wait: 'ส่งงานแล้ว รอครูอ๊อฟตรวจอยู่นะ…',
  done: 'ครูอ๊อฟมาโปรดแล้ว! ✨',
  back: 'อืม… งานนี้ต้องแก้นะ',
  zero: 'ยังไม่เห็นงานของเธอเลย ส่งงานก่อนนะ ครูจึงจะส่งพลังให้ได้ 🥲',
}

const TONE = { ok: 'bg-emerald-50 text-emerald-900', wait: 'bg-sky-50 text-sky-900', back: 'bg-amber-100 text-amber-900', none: 'bg-rose-50 text-rose-800' }

// ฉากเต็มจอ (ใส่ key ให้เปลี่ยนเมื่อสถานะเปลี่ยน ฉากจะเริ่มเล่นใหม่ตั้งแต่ต้น)
export function KruScene({ course, art: ArtC, stages, title, activities, works, status, before, total, onClose }: KruSceneProps) {
  const rows = sceneRows(activities, works)
  const from = scoreEvolutionOf(before, stages).stage
  const to = scoreEvolutionOf(total, stages).stage
  const root = useRef<HTMLDivElement>(null)
  const [say, setSay] = useState(SAY[status])
  const [revealed, setRevealed] = useState(0)
  const [evolved, setEvolved] = useState(false)
  const [finished, setFinished] = useState(false)
  const [round, setRound] = useState(0)
  const stage = status === 'done' && !evolved ? from : to
  const evolves = status === 'done' && from.name !== to.name
  const { score, max } = workScore(works)

  // ค่าที่ฉากใช้ตอนเริ่มเล่น (ไม่ให้โหลดคะแนนซ้ำระหว่างเล่นทำให้ฉากเริ่มใหม่)
  const start = useRef({ pops: rows.map((r) => r.pop), evolves })
  start.current = { pops: rows.map((r) => r.pop), evolves }

  useEffect(() => {
    setSay(SAY[status])
    setRevealed(0)
    setEvolved(false)
    setFinished(false)
    return playScene(root.current!, {
      status,
      animal: course === 'm3' ? 'monkey' : 'buffalo',
      ...start.current,
      events: { say: setSay, row: (i) => setRevealed(i + 1), evolve: () => setEvolved(true), finish: () => {
        setFinished(true)
        if (status === 'done') setSay(`คาบนี้ได้คะแนนงาน ${workScore(works).score} คะแนน เก่งมาก! 🎉`)
      } },
    })
  }, [status, course, round])

  const shown = (i: number) => status !== 'done' || finished || i < revealed

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="ฉากครูอ๊อฟ" className="fixed inset-0 z-[110] overflow-y-auto bg-slate-950/95 p-3 text-slate-900">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-2 flex items-center justify-between gap-3 text-white">
          <p className="min-w-0 font-display text-lg">{title}</p>
          <button type="button" onClick={onClose} className="tq-press min-h-11 shrink-0 rounded-2xl bg-white/20 px-4 font-semibold ring-1 ring-white/40">
            ✕ ปิด
          </button>
        </div>
        <div ref={root} className={`ks-scene ${status} ${status === 'wait' ? '' : 'arrive'}`}>
          <svg className="bg" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" aria-hidden dangerouslySetInnerHTML={{ __html: sceneryMarkup(course) }} />
          <div className="say" role="status">
            {say}
          </div>
          {status === 'wait' && (
            <div className="hour" aria-hidden>
              ⏳
            </div>
          )}
          <div className="kru">
            <div className="body">
              <svg className="wings" viewBox="0 0 900 520" aria-hidden dangerouslySetInnerHTML={{ __html: wingsMarkup() }} />
              <div className="contents" dangerouslySetInnerHTML={{ __html: KRU_MARKUP }} />
            </div>
          </div>
          <div className="pet" data-ks="pet">
            <div className="move" data-ks="move">
              <div className="floor" />
              <div className="box" data-ks="box">
                <ArtC stage={stage.art} title={stage.name} className="art" />
              </div>
              <span className="pet-name">{stage.name}</span>
            </div>
          </div>
          <canvas className="fx" data-ks="fx" aria-hidden />
          <div className="flash" data-ks="flash" />
          {evolved && (
            <div className="evo">
              🌟 วิวัฒนาการ! {from.name} → {to.name}
            </div>
          )}
        </div>
        <section className="rounded-b-[22px] bg-white p-3">
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {rows.map((r, i) => (
              <li key={`${r.label}-${i}`} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-sm ${shown(i) ? TONE[r.tone] : 'bg-slate-100'}`}>
                <span className="min-w-0 truncate">{r.label}</span>
                <b className="whitespace-nowrap tabular-nums">{shown(i) ? r.value : '…'}</b>
              </li>
            ))}
          </ul>
          {works.map(
            (w) =>
              w.status === 'returned' &&
              w.feedback && (
                <p key={w.title} className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-900">
                  💬 ครู: {w.feedback}
                </p>
              ),
          )}
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-200 px-3 py-1.5 font-semibold">
            <span>
              คะแนนงานคาบนี้ <b className="text-xl tabular-nums">{status === 'done' && shown(rows.length - 1) ? `${score} / ${max}` : '–'}</b>
            </span>
            <span>
              สะสม <b className="text-xl tabular-nums">{status === 'done' && !finished ? before : total}</b>
            </span>
          </div>
          {status === 'done' && (
            <button type="button" onClick={() => setRound((n) => n + 1)} className="mt-2 min-h-11 w-full rounded-2xl bg-action font-semibold text-white">
              ▶ เล่นฉากอีกครั้ง
            </button>
          )}
        </section>
      </div>
    </div>,
    document.body,
  )
}
