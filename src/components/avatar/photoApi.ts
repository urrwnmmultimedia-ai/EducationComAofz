import { z } from 'zod'
import { supabase } from '@/lib/supabase'

// รูปประจำตัวจริง (migration 034): ที่เก็บไฟล์ avatars แบบส่วนตัว → ต้องขอลิงก์ชั่วคราว (signed URL)
// รูปที่อนุมัติแล้วอยู่ใน students.avatar เป็น 'photo:<path>'
export const PHOTO_PREFIX = 'photo:'
export const photoPathOf = (avatar: string): string | null => (avatar.startsWith(PHOTO_PREFIX) ? avatar.slice(PHOTO_PREFIX.length) : null)

const BUCKET = 'avatars'
const TTL_SEC = 60 * 60

// ---------- ลิงก์รูป: รวมคำขอในจังหวะเดียวกันเป็นครั้งเดียว (หน้าอันดับมีหลายสิบรูป) + จำไว้จนใกล้หมดอายุ ----------
const cache = new Map<string, { url: string; exp: number }>()
const waiting = new Map<string, ((url: string | null) => void)[]>()
let timer: ReturnType<typeof setTimeout> | null = null

async function flush() {
  timer = null
  const paths = [...waiting.keys()]
  const callbacks = new Map(waiting)
  waiting.clear()
  let urls: Record<string, string> = {}
  try {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, TTL_SEC)
    urls = Object.fromEntries((data ?? []).filter((d) => d.path && d.signedUrl).map((d) => [d.path as string, d.signedUrl as string]))
  } catch {
    // ไม่มีเน็ต: แสดงตัวการ์ตูนแทน
  }
  const exp = Date.now() + (TTL_SEC - 120) * 1000
  for (const p of paths) {
    const url = urls[p] ?? null
    if (url) cache.set(p, { url, exp })
    for (const cb of callbacks.get(p) ?? []) cb(url)
  }
}

export function photoUrl(path: string): Promise<string | null> {
  const hit = cache.get(path)
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.url)
  return new Promise((resolve) => {
    waiting.set(path, [...(waiting.get(path) ?? []), resolve])
    timer ??= setTimeout(() => void flush(), 0)
  })
}
export const cachedPhotoUrl = (path: string) => {
  const hit = cache.get(path)
  return hit && hit.exp > Date.now() ? hit.url : null
}

const removeFiles = async (paths: string[]) => {
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths).catch(() => undefined)
}
const removeSchema = z.object({ remove: z.array(z.string()) })

async function call(fn: string, args?: Record<string, unknown>): Promise<unknown> {
  // ฟังก์ชันใหม่ยังไม่อยู่ใน database.types ทุกตัว: เรียกแบบไม่ผูกชนิด
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(fn, args)
  if (error) throw new Error(error.message)
  return data
}

// ---------- นักเรียน ----------
const myPhotoSchema = z.object({
  photo: z.string().nullable(),
  pending: z.string().nullable(),
  using_photo: z.boolean(),
  bonus: z.coerce.number().default(0), // คะแนนพิเศษที่ได้แล้ว (035)
})
export type MyPhoto = z.infer<typeof myPhotoSchema>
export const fetchMyPhoto = async () => myPhotoSchema.parse(await call('my_photo'))

// อัปโหลดรูปที่ตัดแล้ว → ส่งให้ครูอนุมัติ → ลบรูปเก่าที่รออยู่
export async function submitMyPhoto(studentId: string, blob: Blob): Promise<void> {
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${studentId}/${crypto.randomUUID()}.${ext}`
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  try {
    const res = removeSchema.parse(await call('submit_my_photo', { p_path: path }))
    await removeFiles(res.remove)
  } catch (e) {
    await removeFiles([path])
    throw e
  }
}

export async function removeMyPhoto(): Promise<void> {
  const res = removeSchema.parse(await call('remove_my_photo'))
  await removeFiles(res.remove)
}

// ---------- ครู ----------
const queueSchema = z.array(
  z.object({
    student_id: z.string(),
    student_code: z.string(),
    number: z.number().nullable(),
    name: z.string(),
    nickname: z.string().nullable(),
    classroom_name: z.string().nullable(),
    course: z.string(),
    avatar: z.string(),
    pending: z.string(),
    submitted_at: z.string().nullable(),
  }),
)
export type PhotoQueueItem = z.infer<typeof queueSchema>[number]
export const fetchPhotoQueue = async () => queueSchema.parse(await call('admin_photo_queue'))

export async function reviewPhoto(studentId: string, approve: boolean): Promise<void> {
  const res = removeSchema.parse(await call('admin_review_photo', { p_student_id: studentId, p_approve: approve }))
  await removeFiles(res.remove)
}
