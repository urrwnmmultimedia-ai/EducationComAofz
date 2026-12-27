import { Link, useLocation } from 'react-router'
import { Camera, Clock } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { photoPathFor } from '@/features/auth/authApi'
import { PHOTO_BONUS } from '@/lib/scoring'
import { useAsync } from '@/lib/useAsync'
import { fetchMyPhoto, photoPathOf } from './photoApi'

// เตือนนักเรียนที่ยังไม่มีรูปประจำตัวจริง ทุกหน้า จนกว่าจะส่งรูป (ครูอนุมัติแล้วได้ +3 คะแนน)
// ส่งแล้วรออนุมัติ → แถบบาง ๆ บอกสถานะ · มีรูปที่อนุมัติแล้ว (แม้สลับไปใช้ตัวการ์ตูน) → ไม่เตือน · ครูดูตัวอย่าง → ไม่เตือน
export function PhotoReminder() {
  const { identity } = useAuth()
  const { search } = useLocation()
  const st = identity.role === 'student' ? identity.student : null
  const hasPhoto = st ? photoPathOf(st.avatar) != null : true
  const state = useAsync(() => (st && !hasPhoto ? fetchMyPhoto() : Promise.resolve(null)), [st?.id, hasPhoto])
  if (!st || hasPhoto || !state.data || state.data.photo) return null
  // อยู่ในหน้าเลือกรูปอยู่แล้ว ไม่ต้องเตือนซ้ำ
  if (new URLSearchParams(search).get('tab') === 'avatar') return null

  if (state.data.pending) {
    return (
      <p className="mb-4 flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-2 text-sm text-sky-900 ring-1 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-100 dark:ring-sky-900">
        <Clock className="size-4 shrink-0" aria-hidden />
        ส่งรูปประจำตัวแล้ว รอครูอนุมัติ ครูอนุมัติแล้วได้คะแนนพิเศษ +{PHOTO_BONUS}
      </p>
    )
  }
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-gold-300/50 to-sun-300/40 px-4 py-3 ring-1 ring-gold-400/60 dark:from-amber-900/50 dark:to-amber-800/30 dark:ring-amber-700">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-amber-700 shadow-sm dark:bg-amber-950 dark:text-amber-200">
        <Camera className="size-5" aria-hidden />
      </span>
      <p className="min-w-0 flex-1 basis-48 text-base text-amber-950 dark:text-amber-50">
        <span className="font-semibold">ยังไม่มีรูปประจำตัว</span> ใส่รูปหน้าตัวเอง ครูอนุมัติแล้วได้
        <span className="mx-1 inline-block whitespace-nowrap rounded-full bg-white px-2 py-0.5 font-display text-amber-800 dark:bg-amber-950 dark:text-amber-200">+{PHOTO_BONUS} คะแนน</span>
      </p>
      <Link to={photoPathFor(identity)} className="tq-press rounded-full bg-action px-4 py-2 font-semibold text-white shadow-sm">
        ใส่รูปเลย
      </Link>
    </div>
  )
}
