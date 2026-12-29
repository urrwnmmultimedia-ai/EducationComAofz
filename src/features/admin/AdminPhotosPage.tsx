import { useLive } from '@/lib/useLive'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Maximize2, QrCode, X } from 'lucide-react'
import { PhotoAvatar } from '@/components/avatar/PhotoAvatar'
import { fetchPhotoQueue, reviewPhoto } from '@/components/avatar/photoApi'
import { Avatar } from '@/components/characters/Characters'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { useAsync } from '@/lib/useAsync'

type Course = 'design_m3' | 'dbquest_m5'

// ลิงก์ใน QR: หน้าแรก + ?photo=1 → เข้าสู่ระบบแล้วไปแท็บ อวาตาร์ ของวิชาตัวเองทันที
export const photoQrUrl = () => `${window.location.origin}/?photo=1`

function QrImage({ size }: { size: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    void QRCode.toDataURL(photoQrUrl(), { width: size * 2, margin: 1, color: { dark: '#14326b', light: '#ffffff' } }).then(setSrc)
  }, [size])
  return src ? <img src={src} alt="QR ไปหน้าเลือกรูปประจำตัว" style={{ width: size, height: size }} className="rounded-xl" /> : <div style={{ width: size, height: size }} />
}

// ครู: QR ให้นักเรียนสแกน + รูปที่รออนุมัติ (กดผ่าน/ไม่ผ่านทีละรูป หรืออนุมัติทั้งหมด)
export function AdminPhotosPage({ course = 'design_m3' }: { course?: Course }) {
  const queue = useAsync(fetchPhotoQueue, [])
  useLive(queue.reload, 'teacher')
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const items = (queue.data ?? []).filter((q) => q.course === course)

  const review = async (ids: string[], approve: boolean) => {
    setBusy(ids.length > 1 ? 'all' : (ids[0] ?? null))
    setError(null)
    try {
      for (const id of ids) await reviewPhoto(id, approve)
    } catch {
      setError('บันทึกไม่สำเร็จบางรูป ลองใหม่อีกครั้ง')
    } finally {
      setBusy(null)
      queue.reload()
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl text-ink">รูปประจำตัวนักเรียน</h1>
        <p className="text-sm text-ink-2">นักเรียนสแกน QR → เข้าสู่ระบบ → เลือกรูปในเครื่อง เว็บตัดรอบหน้าให้ → ครูอนุมัติแล้วรูปขึ้นแทนตัวการ์ตูนทุกที่</p>
      </header>

      <section className="tq-card flex flex-wrap items-center gap-5 p-5">
        <QrImage size={180} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="flex items-center gap-2 text-lg text-brand-900">
            <QrCode className="size-5" aria-hidden /> QR สำหรับนักเรียน
          </h2>
          <p className="break-all font-mono text-sm text-ink-2">{photoQrUrl()}</p>
          <p className="text-sm text-ink-2">ใช้ได้ทั้ง ม.3 และ ม.5 เข้าสู่ระบบด้วยรหัสนักเรียนแล้วไปหน้ารูปของวิชาตัวเอง</p>
          <button type="button" onClick={() => setFull(true)} className="tq-press flex min-h-11 items-center gap-2 self-start rounded-full bg-action px-5 font-semibold text-white">
            <Maximize2 className="size-4" aria-hidden /> แสดงเต็มจอ
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg text-brand-900">รออนุมัติ {queue.status === 'success' && `(${items.length})`}</h2>
          {items.length > 1 && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void review(items.map((i) => i.student_id), true)}
              className="tq-press rounded-full bg-emerald-600 px-4 py-2 font-semibold text-white disabled:opacity-60"
            >
              {busy === 'all' ? 'กำลังอนุมัติ…' : `อนุมัติทั้งหมด ${items.length} รูป`}
            </button>
          )}
        </div>
        {error && <p className="text-base text-rose-700">{error}</p>}
        {queue.status === 'loading' && <LoadingBlock />}
        {queue.status === 'error' && <ErrorBlock message={queue.error} onRetry={queue.reload} />}
        {queue.status === 'success' &&
          (items.length === 0 ? (
            <EmptyBlock>ยังไม่มีรูปรออนุมัติ</EmptyBlock>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {items.map((q) => (
                <li key={q.student_id} className="tq-card flex flex-col items-center gap-2 p-4 text-center">
                  <div className="flex items-end gap-2">
                    <Avatar name={q.avatar} className="size-10 opacity-70" />
                    <span className="pb-3 text-ink-2" aria-hidden>→</span>
                    <PhotoAvatar path={q.pending} className="size-24" label={`รูปใหม่ของ ${q.name}`} />
                  </div>
                  <p className="w-full break-words font-semibold text-ink">{q.nickname || q.name}</p>
                  <p className="w-full break-words text-xs text-ink-2">
                    {q.name} · {q.classroom_name ?? 'ไม่มีห้อง'}
                    {q.number != null && ` เลขที่ ${q.number}`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void review([q.student_id], false)}
                      className="tq-press grid size-11 place-items-center rounded-full text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                      aria-label={`ไม่อนุมัติรูปของ ${q.name}`}
                    >
                      <X className="size-5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void review([q.student_id], true)}
                      className="tq-press flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 font-semibold text-white disabled:opacity-50"
                    >
                      <Check className="size-5" aria-hidden /> {busy === q.student_id ? '…' : 'อนุมัติ'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </section>

      {full && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-white p-6" role="dialog" aria-label="QR เต็มจอ">
          <p className="text-center font-display text-3xl text-brand-900 sm:text-5xl">สแกนเพื่อเลือกรูปประจำตัว</p>
          <QrImage size={Math.min(560, Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.62))} />
          <p className="break-all text-center font-mono text-lg text-ink-2 sm:text-2xl">{photoQrUrl()}</p>
          <button type="button" onClick={() => setFull(false)} className="tq-press absolute right-4 top-4 grid size-12 place-items-center rounded-full bg-surface ring-1 ring-line" aria-label="ปิด">
            <X className="size-6" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}

export function DbqAdminPhotosPage() {
  return <AdminPhotosPage course="dbquest_m5" />
}
