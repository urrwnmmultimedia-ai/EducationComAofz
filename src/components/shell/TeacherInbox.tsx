import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { CourseKey } from '@/app/brand'
import { fetchSubmissions } from '@/dbquest/admin/dbqAdminApi'
import { supabase } from '@/lib/supabase'
import { useAsync } from '@/lib/useAsync'
import { useLive } from '@/lib/useLive'

interface Inbox {
  count: number
  latest: { at: string; who: string; work: string } | null
}

async function fetchM3Inbox(): Promise<Inbox> {
  const { data, count, error } = await supabase
    .from('submissions')
    .select('submitted_at, student_id, assignment_id', { count: 'exact' })
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: false, nullsFirst: false })
    .limit(1)
  if (error) throw error
  const row = data?.[0]
  if (!row?.submitted_at) return { count: count ?? 0, latest: null }
  const [s, a] = await Promise.all([
    supabase.from('students').select('first_name, nickname').eq('id', row.student_id).maybeSingle(),
    supabase.from('assignments').select('title').eq('id', row.assignment_id).maybeSingle(),
  ])
  return {
    count: count ?? 0,
    latest: { at: row.submitted_at, who: s.data?.nickname || s.data?.first_name || 'นักเรียน', work: a.data?.title ?? '' },
  }
}

async function fetchDbInbox(): Promise<Inbox> {
  const list = await fetchSubmissions({ status: 'pending' })
  let top: (typeof list)[number] | null = null
  for (const s of list) if (!top || Date.parse(s.submitted_at ?? '') > Date.parse(top.submitted_at ?? '')) top = s
  return {
    count: list.length,
    latest: top?.submitted_at ? { at: top.submitted_at, who: top.student.nickname || top.student.name, work: top.assignment.title } : null,
  }
}

// ป้ายงานรอตรวจมุมจอ เห็นได้ทุกหน้าครู · มีงานส่งใหม่แล้วบอกชื่อคนส่งทันที
export function TeacherInbox({ course }: { course: CourseKey }) {
  const res = useAsync(course === 'm3' ? fetchM3Inbox : fetchDbInbox, [course])
  useLive(res.reload, 'teacher')
  const data = res.status === 'success' ? res.data : null
  const seen = useRef<{ course: CourseKey; at: number } | null>(null)
  const [fresh, setFresh] = useState<Inbox['latest']>(null)

  useEffect(() => {
    if (!data) return
    const at = data.latest ? Date.parse(data.latest.at) : 0
    // โหลดครั้งแรกของวิชา = จำไว้เฉย ๆ ไม่ใช่งานใหม่
    if (seen.current?.course !== course) {
      seen.current = { course, at }
      setFresh(null)
    } else if (at > seen.current.at) {
      seen.current.at = at
      setFresh(data.latest)
    }
  }, [data, course])

  if (!data || (data.count === 0 && !fresh)) return null

  const slot = document.getElementById('tq-inbox-slot')

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 md:bottom-4 flex max-w-[min(20rem,calc(100vw-2rem))] flex-col items-end gap-2">
      {fresh && (
        <div role="status" className="flex items-start gap-2 rounded-2xl bg-white p-3 text-sm shadow-lg ring-2 ring-gold-400">
          <span className="min-w-0 break-words text-ink">
            📥 <b>{fresh.who}</b> ส่งงาน {fresh.work}
          </span>
          <button type="button" onClick={() => setFresh(null)} aria-label="ปิดการแจ้งเตือน" className="shrink-0 text-ink-2 hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
      <Link
        to={course === 'm3' ? '/admin/assignments' : '/db/admin/grading'}
        onClick={() => setFresh(null)}
        className="tq-press hidden rounded-full md:block bg-action px-4 py-2 text-sm font-semibold text-white shadow-action"
      >
        รอตรวจ {data.count}
      </Link>
      {slot &&
        data.count > 0 &&
        createPortal(
          <span className="rounded-full bg-rose-600 px-1.5 text-[10px] font-bold leading-4 text-white" aria-label={`รอตรวจ ${data.count}`}>
            {data.count > 99 ? '99+' : data.count}
          </span>,
          slot,
        )}
    </div>
  )
}
