import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ScanFace, ZoomIn } from 'lucide-react'
import { photoFrameClass } from './PhotoAvatar'

// ตัดรูปเป็นวงกลมรอบหน้า: ใช้ตัวหาหน้าที่มากับเบราว์เซอร์ (FaceDetector มีใน Chrome บน Android ส่วนใหญ่)
// ไม่มี/หาไม่เจอ → นักเรียนลากและซูมเอง · ไม่ส่งรูปไปที่อื่นนอกจากที่เก็บของเว็บ · ไม่โหลดโมเดลหลายสิบ MB
const VIEW = 288 // ขนาดกรอบตัดบนจอ (px)
const OUT = 320 // ขนาดรูปที่อัปโหลด (px) ไฟล์ราว 15–40 KB
const MAX_SRC = 1600 // ย่อรูปจากกล้องก่อน ให้ลากลื่นบนมือถือ

interface Box { x: number; y: number; width: number; height: number }
type FaceState = 'found' | 'none' | 'unsupported'

async function loadSource(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(async () => {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  })
  const scale = Math.min(1, MAX_SRC / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  if ('close' in bmp) bmp.close()
  return c
}

async function detectFace(src: HTMLCanvasElement): Promise<Box | null | undefined> {
  const FD = (window as unknown as { FaceDetector?: new (o: object) => { detect: (s: CanvasImageSource) => Promise<{ boundingBox: Box }[]> } }).FaceDetector
  if (!FD) return undefined
  try {
    const faces = await new FD({ fastMode: true, maxDetectedFaces: 5 }).detect(src)
    if (!faces.length) return null
    return faces.map((f) => f.boundingBox).sort((a, b) => b.width * b.height - a.width * a.height)[0]
  } catch {
    return undefined
  }
}

// ตำแหน่งตัดเริ่มต้น: มีหน้า → กรอบกว้างราว 2.2 เท่าของหน้า ให้หน้าอยู่กลางค่อนบน · ไม่มี → สี่เหลี่ยมใหญ่สุดค่อนไปทางบน
export function initialCrop(w: number, h: number, face: Box | null | undefined) {
  const max = Math.min(w, h)
  if (face) {
    const size = Math.min(max, Math.max(face.width, face.height) * 2.2)
    return clampCrop(w, h, { cx: face.x + face.width / 2, cy: face.y + face.height * 0.55, size })
  }
  return clampCrop(w, h, { cx: w / 2, cy: h > w ? h * 0.4 : h / 2, size: max })
}

export function clampCrop(w: number, h: number, c: { cx: number; cy: number; size: number }) {
  const size = Math.max(Math.min(c.size, Math.min(w, h)), Math.min(64, w, h))
  const half = size / 2
  return { size, cx: Math.min(Math.max(c.cx, half), w - half), cy: Math.min(Math.max(c.cy, half), h - half) }
}

export function PhotoCropper({ file, busy, onCancel, onDone }: { file: File; busy: boolean; onCancel: () => void; onDone: (blob: Blob) => void }) {
  const view = useRef<HTMLCanvasElement>(null)
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null)
  const [crop, setCrop] = useState({ cx: 0, cy: 0, size: 1 })
  const [face, setFace] = useState<FaceState>('unsupported')
  const [error, setError] = useState<string | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    let alive = true
    setSrc(null)
    setError(null)
    void (async () => {
      try {
        const c = await loadSource(file)
        const f = await detectFace(c)
        if (!alive) return
        setFace(f === undefined ? 'unsupported' : f ? 'found' : 'none')
        setCrop(initialCrop(c.width, c.height, f))
        setSrc(c)
      } catch {
        if (alive) setError('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น (ไฟล์ .jpg หรือ .png)')
      }
    })()
    return () => {
      alive = false
    }
  }, [file])

  useEffect(() => {
    const ctx = view.current?.getContext('2d')
    if (!ctx || !src) return
    ctx.imageSmoothingQuality = 'high'
    ctx.clearRect(0, 0, VIEW, VIEW)
    ctx.drawImage(src, crop.cx - crop.size / 2, crop.cy - crop.size / 2, crop.size, crop.size, 0, 0, VIEW, VIEW)
  }, [src, crop])

  if (error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-base text-rose-700 dark:text-rose-300">{error}</p>
        <button type="button" onClick={onCancel} className="tq-press rounded-full bg-surface px-4 py-2 font-semibold ring-1 ring-line dark:bg-dq-800 dark:ring-dq-700">
          กลับ
        </button>
      </div>
    )
  }
  if (!src) return <p className="py-10 text-center text-ink-2 dark:text-dq-300">กำลังหาหน้าในรูป…</p>

  const max = Math.min(src.width, src.height)
  const zoom = max / crop.size
  const setZoom = (z: number) => setCrop((c) => clampCrop(src.width, src.height, { ...c, size: max / z }))
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY }
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return
    const k = crop.size / VIEW
    const dx = (e.clientX - drag.current.x) * k
    const dy = (e.clientY - drag.current.y) * k
    drag.current = { x: e.clientX, y: e.clientY }
    setCrop((c) => clampCrop(src.width, src.height, { ...c, cx: c.cx - dx, cy: c.cy - dy }))
  }
  const save = () => {
    const out = document.createElement('canvas')
    out.width = OUT
    out.height = OUT
    const ctx = out.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, crop.cx - crop.size / 2, crop.cy - crop.size / 2, crop.size, crop.size, 0, 0, OUT, OUT)
    out.toBlob((b) => {
      if (b && b.type === 'image/webp') onDone(b)
      else out.toBlob((j) => j && onDone(j), 'image/jpeg', 0.88) // Safari รุ่นเก่าทำ webp ไม่ได้
    }, 'image/webp', 0.85)
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <p className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${face === 'found' ? 'bg-mint-500/15 text-emerald-800 dark:text-emerald-200' : 'bg-sun-300/40 text-amber-900 dark:text-amber-100'}`}>
        <ScanFace className="size-4" aria-hidden />
        {face === 'found' ? 'เจอหน้าแล้ว จัดให้อยู่กลางกรอบ ปรับเพิ่มได้' : face === 'none' ? 'ยังหาหน้าไม่เจอ ลากรูปให้หน้าอยู่ในวงกลม' : 'ลากรูปและซูมให้หน้าอยู่ในวงกลม'}
      </p>
      <div className={`relative rounded-full p-1.5 ${photoFrameClass()}`} style={{ width: VIEW + 12, height: VIEW + 12 }}>
        <canvas
          ref={view}
          width={VIEW}
          height={VIEW}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          className="block cursor-grab touch-none rounded-full bg-surface ring-4 ring-white active:cursor-grabbing dark:ring-dq-900"
          style={{ width: VIEW, height: VIEW }}
          aria-label="ลากเพื่อเลื่อนรูป"
        />
      </div>
      <label className="flex w-full max-w-xs items-center gap-3 text-sm font-semibold text-ink-2 dark:text-dq-300">
        <ZoomIn className="size-5 shrink-0" aria-hidden />
        <span className="sr-only">ซูม</span>
        <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-[var(--color-action)]" />
      </label>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className="tq-press min-h-11 rounded-full bg-surface px-5 font-semibold ring-1 ring-line dark:bg-dq-800 dark:text-white dark:ring-dq-700">
          ยกเลิก
        </button>
        <button type="button" onClick={save} disabled={busy} className="tq-press min-h-11 rounded-full bg-action px-5 font-semibold text-white shadow-sm disabled:opacity-60">
          {busy ? 'กำลังส่ง…' : 'ส่งให้ครูอนุมัติ'}
        </button>
      </div>
    </div>
  )
}
