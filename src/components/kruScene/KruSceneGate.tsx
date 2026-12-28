import { useEffect, useState } from 'react'
import { useAsync } from '@/lib/useAsync'
import { useLive } from '@/lib/useLive'
import type { SceneStatus } from './engine'
import { KruScene, type KruSceneProps } from './KruScene'
import { readSeen, sceneStatus, shouldOpen, writeSeen, type SceneData, type SceneWork } from './model'

export interface KruSceneGateProps extends Pick<KruSceneProps, 'course' | 'art' | 'stages' | 'title' | 'activities'> {
  sessionNo: number
  studentId: string | null // null = ครูดูตัวอย่าง
  finished: boolean // นักเรียนจบคาบแล้ว
  load: () => Promise<SceneData>
  refreshKey?: unknown
}

const DEMO: Record<SceneStatus, SceneWork['status']> = { wait: 'submitted', done: 'graded', back: 'returned', zero: 'missing' }
const DEMO_LABEL: Record<SceneStatus, string> = { wait: '⏳ รอตรวจ', done: '✅ ตรวจแล้ว', back: '↩ ส่งคืน', zero: '❌ ไม่ส่ง' }

const OPEN_BUTTON = 'tq-press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-amber-400 px-4 font-display text-amber-950'

// ปุ่ม + ฉากครูอ๊อฟของคาบ: ฟังสถานะงานแบบ Realtime แล้วเด้งฉากเองเมื่อจบคาบ/ครูตรวจ/ส่งคืน/ส่งงานแก้
export function KruSceneGate(props: KruSceneGateProps) {
  return props.studentId ? <StudentGate {...props} studentId={props.studentId} /> : <TeacherDemo {...props} />
}

function StudentGate({ sessionNo, studentId, finished, load, refreshKey, ...scene }: KruSceneGateProps & { studentId: string }) {
  const res = useAsync(load, [sessionNo, studentId, finished, refreshKey])
  useLive(res.reload, studentId)
  // ระหว่างโหลดใหม่ใช้ข้อมูลล่าสุดต่อ ฉากไม่หายวูบ
  const [data, setData] = useState<SceneData | null>(null)
  if (res.status === 'success' && res.data !== data) setData(res.data)

  const key = `tq-kru-${scene.course}-${studentId}-${sessionNo}`
  const status = data ? sceneStatus(data.works) : null
  const [open, setOpen] = useState(false)
  const [before, setBefore] = useState(0)

  useEffect(() => {
    if (!data || !status) return
    const seen = readSeen(key)
    if (!open && !shouldOpen(status, seen, finished)) return
    if (!open || seen?.status !== status) {
      setBefore(seen?.total ?? data.total)
      setOpen(true)
    }
    writeSeen(key, { status, total: data.total })
  }, [data, status, finished, key, open])

  if (!data || !status || (!finished && !readSeen(key))) return null
  return (
    <>
      <button
        type="button"
        className={OPEN_BUTTON}
        onClick={() => {
          setBefore(data.total)
          setOpen(true)
        }}
      >
        🪽 ดูฉากครูอ๊อฟ
      </button>
      {open && <KruScene key={status} {...scene} works={data.works} status={status} before={before} total={data.total} onClose={() => setOpen(false)} />}
    </>
  )
}

// ครูดูตัวอย่าง: เลือกสถานะเองได้ ใช้คะแนนสมมติ ไม่อ่านและไม่บันทึกอะไร
function TeacherDemo({ sessionNo, finished, load, refreshKey, studentId, ...scene }: KruSceneGateProps) {
  const [status, setStatus] = useState<SceneStatus | null>(null)
  const works: SceneWork[] = status
    ? [{ title: 'ใบงานตัวอย่าง', status: DEMO[status], score: status === 'done' ? 9 : null, max: 10, feedback: status === 'back' ? 'ตัวอย่างคอมเมนต์ของครู' : null }]
    : []
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-100 p-2 text-sm text-amber-950">
      <span className="font-semibold">🪽 ดูตัวอย่างฉากครูอ๊อฟ:</span>
      {(Object.keys(DEMO) as SceneStatus[]).map((s) => (
        <button key={s} type="button" onClick={() => setStatus(s)} className="min-h-11 rounded-xl bg-white px-3 font-semibold ring-1 ring-amber-300">
          {DEMO_LABEL[s]}
        </button>
      ))}
      {status && <KruScene key={status} {...scene} works={works} status={status} before={36} total={46} onClose={() => setStatus(null)} />}
    </div>
  )
}
