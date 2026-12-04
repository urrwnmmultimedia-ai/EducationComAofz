import { useEffect, useState } from 'react'
import { cachedPhotoUrl, photoUrl } from './photoApi'

// กรอบรูปประจำตัวให้เข้ากับเว็บ: ม.3 น้ำเงิน-ทอง · ม.5 ฟ้าฐานข้อมูล (ดูจากหน้าที่เปิดอยู่)
export function photoFrameClass(): string {
  const db = typeof window !== 'undefined' && window.location.pathname.startsWith('/db')
  return db
    ? 'bg-gradient-to-br from-db-300 via-white to-db-600 shadow-[0_4px_12px_-4px_rgb(14_116_144/0.55)]'
    : 'bg-gradient-to-br from-gold-300 via-brand-300 to-brand-700 shadow-[0_4px_12px_-4px_rgb(20_45_100/0.55)]'
}

// รูปจริงในกรอบวงกลม · ระหว่างโหลด/โหลดไม่ได้ แสดงวงสีพื้นแทน (fallback = ตัวการ์ตูนที่ส่งมา)
export function PhotoAvatar({ path, className, label, fallback }: { path: string; className?: string; label?: string; fallback?: React.ReactNode }) {
  const [url, setUrl] = useState<string | null>(() => cachedPhotoUrl(path))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setFailed(false)
    const hit = cachedPhotoUrl(path)
    if (hit) setUrl(hit)
    else void photoUrl(path).then((u) => alive && (u ? setUrl(u) : setFailed(true)))
    return () => {
      alive = false
    }
  }, [path])

  if (failed && fallback) return <>{fallback}</>
  return (
    <span className={`inline-block shrink-0 overflow-hidden rounded-full p-[3px] ${photoFrameClass()} ${className ?? 'size-20'}`} role="img" aria-label={label ?? 'รูปประจำตัว'}>
      <span className="block size-full overflow-hidden rounded-full bg-surface ring-2 ring-white dark:bg-dq-800 dark:ring-dq-900">
        {url && <img src={url} alt="" className="size-full object-cover" draggable={false} onError={() => setFailed(true)} />}
      </span>
    </span>
  )
}
