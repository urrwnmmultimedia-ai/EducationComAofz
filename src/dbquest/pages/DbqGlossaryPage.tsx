import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Lock, Search, X } from 'lucide-react'
import { useAuth } from '@/app/AuthContext'
import { ErrorBlock, LoadingBlock } from '@/components/StatusViews'
import { NongDataSays } from '@/components/illustrations/NongData'
import { course } from '@/content/course'
import { GLOSSARY, type GlossaryTerm } from '@/content/glossary'
import { useAsync } from '@/lib/useAsync'
import { fetchMap } from '../lesson/dbqLessonApi'

// ค้นด้วยคำไทย อังกฤษ หรือตัวย่อ (ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่าง)
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '')
export function matchTerm(t: GlossaryTerm, q: string): boolean {
  const k = norm(q)
  if (!k) return true
  return [t.th, t.en ?? '', t.abbr ?? '', t.def].some((x) => norm(x).includes(k))
}

const unitOf = (session: number) => course.sessions.find((s) => s.no === session)?.unit ?? null

// พจนานุกรมศัพท์ ม.5: เห็นศัพท์ของคาบที่ครูเปิดแล้ว (ครูดูตัวอย่างเห็นทั้งหมด) · ค้นหา + กรองตามหน่วย · กดไปคาบที่สอนศัพท์นั้น
export function DbqGlossaryPage() {
  const { identity } = useAuth()
  const isPreview = identity.role === 'admin'
  const map = useAsync(fetchMap, [])
  const [q, setQ] = useState('')
  const [unit, setUnit] = useState<number | null>(null)

  const open = useMemo(() => new Set((map.data ?? []).filter((m) => m.open).map((m) => m.session_no)), [map.data])
  const visible = GLOSSARY.filter((t) => isPreview || open.has(t.session))
  const lockedCount = GLOSSARY.length - visible.length
  const units = [...new Set(visible.map((t) => unitOf(t.session)).filter((u): u is number => u != null))].sort((a, b) => a - b)
  const shown = visible
    .filter((t) => unit == null || unitOf(t.session) === unit)
    .filter((t) => matchTerm(t, q))
    .sort((a, b) => a.session - b.session)

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-[1.45rem] leading-tight text-ink sm:text-[2.1rem] dark:text-white">ศัพท์ฐานข้อมูล</h1>
        <p className="mt-1 text-ink-2 dark:text-dq-300">
          {visible.length} คำจากคาบที่เรียนแล้ว{lockedCount > 0 && ` · อีก ${lockedCount} คำเปิดเมื่อเรียนถึงคาบนั้น`}
        </p>
      </header>

      {map.status === 'loading' && <LoadingBlock />}
      {map.status === 'error' && <ErrorBlock message={map.error} onRetry={map.reload} />}
      {map.status === 'success' &&
        (visible.length === 0 ? (
          <NongDataSays mood="think">ยังไม่มีศัพท์ให้ดู ครูเปิดคาบแรกเมื่อไร ศัพท์ของคาบนั้นจะมาอยู่ที่นี่</NongDataSays>
        ) : (
          <>
            <div className="sticky top-[4.5rem] z-10 flex flex-col gap-2 rounded-2xl bg-white/90 p-2 shadow-card ring-1 ring-line backdrop-blur dark:bg-dq-900/90 dark:ring-dq-800">
              <label className="flex min-h-11 items-center gap-2 rounded-xl bg-surface px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-action dark:bg-dq-800 dark:ring-dq-700">
                <Search className="size-5 shrink-0 text-ink-2 dark:text-dq-300" aria-hidden />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="ค้นหา เช่น คีย์หลัก, Record, DBMS"
                  className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-ink-2/70 dark:text-white"
                  aria-label="ค้นหาศัพท์"
                />
                {q && (
                  <button type="button" onClick={() => setQ('')} className="grid size-8 place-items-center rounded-full hover:bg-white dark:hover:bg-dq-700" aria-label="ล้างคำค้น">
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </label>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="กรองตามหน่วย">
                {[null, ...units].map((u) => (
                  <button
                    key={u ?? 'all'}
                    type="button"
                    aria-pressed={unit === u}
                    onClick={() => setUnit(u)}
                    className={`tq-press shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${
                      unit === u
                        ? 'bg-action text-white ring-action'
                        : 'bg-white text-ink-2 ring-line hover:bg-surface dark:bg-dq-900 dark:text-dq-200 dark:ring-dq-700'
                    }`}
                  >
                    {u == null ? 'ทุกหน่วย' : `หน่วย ${u}`}
                  </button>
                ))}
              </div>
            </div>

            {shown.length === 0 ? (
              <p className="rounded-2xl bg-surface px-4 py-3 text-ink-2 ring-1 ring-line dark:bg-dq-900 dark:text-dq-300 dark:ring-dq-800">
                ไม่พบศัพท์ "{q}" ลองค้นด้วยคำภาษาอังกฤษหรือตัวย่อดูนะ
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 min-[100rem]:grid-cols-4">
                {shown.map((t) => (
                  <li key={t.th} className="tq-card flex flex-col gap-2 p-4 dark:bg-dq-900 dark:ring-dq-800">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h2 className="text-lg leading-snug text-ink dark:text-white">{t.th}</h2>
                      {t.en && <span className="text-sm font-semibold text-db-700 dark:text-db-200">{t.en}</span>}
                      {t.abbr && (
                        <span className="rounded-md bg-db-50 px-1.5 py-0.5 font-mono text-xs font-bold text-db-700 dark:bg-db-700/30 dark:text-db-100">{t.abbr}</span>
                      )}
                    </div>
                    <p className="text-base leading-relaxed text-ink dark:text-dq-50">{t.def}</p>
                    {t.example && <p className="text-sm text-ink-2 dark:text-dq-300">ตัวอย่าง: {t.example}</p>}
                    <Link
                      to={`/db/lesson/${t.session}`}
                      className="mt-auto self-start text-sm font-semibold text-action-strong hover:underline dark:text-brand-300"
                    >
                      เรียนในคาบ {t.session} →
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {lockedCount > 0 && (
              <p className="flex items-center gap-2 text-sm text-ink-2 dark:text-dq-300">
                <Lock className="size-4" aria-hidden /> ศัพท์ของคาบที่ยังไม่เปิดจะขึ้นมาเองเมื่อครูเปิดคาบนั้น
              </p>
            )}
          </>
        ))}
    </div>
  )
}
