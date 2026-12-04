import { useRef, useState } from 'react'
import { Camera, Clock, Trash2 } from 'lucide-react'
import { setMyAvatar } from '@/features/games/gamesApi'
import { useAsync } from '@/lib/useAsync'
import { PhotoAvatar } from './PhotoAvatar'
import { PhotoCropper } from './PhotoCropper'
import { fetchMyPhoto, removeMyPhoto, submitMyPhoto } from './photoApi'

// รูปประจำตัวจริง: เลือกรูปในเครื่อง → ตัดรอบหน้า → ครูอนุมัติ → ใช้แทนตัวการ์ตูนทุกที่ (ลบได้ทุกเมื่อ)
// ใช้ในแท็บ อวาตาร์ ของหน้า "ฉัน" ทั้ง ม.3 และ ม.5 (สแกน QR ของครูมาที่นี่)
export function PhotoSection({ studentId, isPreview, onChanged }: { studentId: string; isPreview: boolean; onChanged: () => Promise<void> | void }) {
  const state = useAsync(() => (isPreview ? Promise.resolve(null) : fetchMyPhoto()), [studentId, isPreview])
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const run = async (job: () => Promise<void>, ok: string, fail: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await job()
      await onChanged()
      state.reload()
      setMsg({ ok: true, text: ok })
    } catch {
      setMsg({ ok: false, text: fail })
    } finally {
      setBusy(false)
    }
  }

  const photo = state.data?.photo ?? null
  const pending = state.data?.pending ?? null
  const using = state.data?.using_photo ?? false

  return (
    <section className="tq-card flex flex-col gap-4 p-5 dark:bg-dq-900 dark:ring-dq-800">
      <div>
        <h2 className="text-lg text-brand-900 dark:text-white">รูปประจำตัวของฉัน</h2>
        <p className="mt-1 text-sm text-ink-2 dark:text-dq-300">
          ใช้รูปหน้าตัวเองแทนตัวการ์ตูน เพื่อนและครูจะเห็นในหน้าอันดับและหน้าอื่น ๆ · ครูดูก่อนขึ้นจริง · ลบได้ทุกเมื่อ · ครูอนุมัติครั้งแรกได้คะแนนพิเศษ +3
        </p>
      </div>

      {isPreview ? (
        <p className="rounded-2xl bg-xp-300/40 px-4 py-2 text-base">โหมดครู: นักเรียนเลือกรูปในเครื่อง ตัดรอบหน้า แล้วส่งให้ครูอนุมัติได้ตรงนี้</p>
      ) : file ? (
        <PhotoCropper
          file={file}
          busy={busy}
          onCancel={() => setFile(null)}
          onDone={(blob) =>
            void run(
              async () => {
                await submitMyPhoto(studentId, blob)
                setFile(null)
              },
              'ส่งรูปแล้ว รอครูอนุมัติ รูปจะขึ้นแทนตัวการ์ตูนทันทีที่ครูกดอนุมัติ',
              'ส่งรูปไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
            )
          }
        />
      ) : (
        <>
          {(photo || pending) && (
            <div className="flex flex-wrap gap-5">
              {photo && (
                <figure className="flex flex-col items-center gap-1.5">
                  <PhotoAvatar path={photo} className="size-24" />
                  <figcaption className="text-sm font-semibold text-ink-2 dark:text-dq-300">{using ? 'ใช้อยู่ตอนนี้' : 'อนุมัติแล้ว'}</figcaption>
                  {!using && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => setMyAvatar('photo'), 'กลับมาใช้รูปของฉันแล้ว', 'เปลี่ยนไม่สำเร็จ ลองใหม่อีกครั้ง')}
                      className="tq-press rounded-full bg-action px-3 py-1 text-sm font-semibold text-white"
                    >
                      ใช้รูปนี้
                    </button>
                  )}
                </figure>
              )}
              {pending && (
                <figure className="flex flex-col items-center gap-1.5">
                  <PhotoAvatar path={pending} className="size-24 opacity-80" />
                  <figcaption className="flex items-center gap-1 rounded-full bg-sun-300/50 px-2 py-0.5 text-sm font-semibold text-amber-900 dark:text-amber-100">
                    <Clock className="size-3.5" aria-hidden /> รอครูอนุมัติ
                  </figcaption>
                </figure>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                if (!f.type.startsWith('image/')) return setMsg({ ok: false, text: 'เลือกได้เฉพาะไฟล์รูปภาพ' })
                setMsg(null)
                setConfirmDelete(false)
                setFile(f)
              }}
            />
            <button
              type="button"
              disabled={busy || state.status === 'loading'}
              onClick={() => input.current?.click()}
              className="tq-press flex min-h-11 items-center gap-2 rounded-full bg-action px-5 font-semibold text-white shadow-sm disabled:opacity-60"
            >
              <Camera className="size-5" aria-hidden />
              {photo || pending ? 'เปลี่ยนรูป' : 'เลือกรูปจากเครื่อง'}
            </button>
            {(photo || pending) &&
              (confirmDelete ? (
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  ลบรูปและกลับไปใช้ตัวการ์ตูน?
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(removeMyPhoto, 'ลบรูปแล้ว กลับไปใช้ตัวการ์ตูน', 'ลบไม่สำเร็จ ลองใหม่อีกครั้ง').then(() => setConfirmDelete(false))}
                    className="tq-press rounded-full bg-rose-600 px-3 py-1.5 font-semibold text-white"
                  >
                    ลบเลย
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="tq-press rounded-full px-3 py-1.5 font-semibold ring-1 ring-line dark:ring-dq-700">
                    ไม่ลบ
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="tq-press flex min-h-11 items-center gap-1.5 rounded-full px-4 font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 dark:text-rose-300 dark:ring-rose-900 dark:hover:bg-rose-950"
                >
                  <Trash2 className="size-4" aria-hidden /> ลบรูปของฉัน
                </button>
              ))}
          </div>
          <p className="text-sm text-ink-2 dark:text-dq-300">ใช้รูปหน้าตัวเองคนเดียว เห็นหน้าชัด ไม่ใช่รูปเพื่อนหรือดารา</p>
        </>
      )}

      {state.status === 'error' && <p className="text-sm text-rose-700 dark:text-rose-300">โหลดสถานะรูปไม่สำเร็จ</p>}
      {msg && <p className={`text-base ${msg.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>{msg.text}</p>}
    </section>
  )
}
