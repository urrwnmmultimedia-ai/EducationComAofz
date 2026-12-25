import { motion } from 'framer-motion'
import { Avatar } from '@/components/characters/Characters'

export interface BoardRow {
  rank: number
  nickname: string
  avatar: string
  gold: number
  silver: number
  bronze: number
  is_me: boolean
  classroom_name?: string | null
  number?: number | null
}

// ข้อมูลเล็กใต้ชื่อ: ห้อง · เลขที่ (ฐานข้อมูลก่อน 036 ไม่มีเลขที่)
export const rowMeta = (r: BoardRow) => [r.classroom_name, r.number != null ? `เลขที่ ${r.number}` : null].filter(Boolean).join(' · ')

const MEDAL = ['🥇', '🥈', '🥉']
const PODIUM_H = ['h-24', 'h-16', 'h-12'] // อันดับ 1, 2, 3

function Medals({ r }: { r: BoardRow }) {
  return (
    <span className="whitespace-nowrap font-display tabular-nums text-ink dark:text-white" aria-label={`ทอง ${r.gold} เงิน ${r.silver} ทองแดง ${r.bronze}`}>
      🥇{r.gold} 🥈{r.silver} 🥉{r.bronze}
    </span>
  )
}

// อันดับตามเหรียญรายคาบ ใช้ทั้ง ม.3 และ ม.5
// - 3 อันดับแรกขึ้นโพเดียม (ถ้าเสมอกันเกิน 3 คน แสดงเป็นข้อความเสมอแทน โพเดียมไม่มีความหมาย)
// - ทุกแถวมีเลขอันดับ คะแนนเท่ากันบอก "ร่วม" · แถวของฉันเด่นและสรุปอันดับไว้บนสุด
// - ใต้ชื่อบอกห้องและเลขที่เสมอ
export function LeaderboardList({ rows }: { rows: BoardRow[]; showRoom?: boolean }) {
  const tie = new Map<number, number>()
  for (const r of rows) tie.set(r.rank, (tie.get(r.rank) ?? 0) + 1)
  const me = rows.find((r) => r.is_me)
  const noMedals = rows.every((r) => r.gold + r.silver + r.bronze === 0)
  const top = rows.filter((r) => r.rank <= 3)
  const podium = !noMedals && top.length >= 2 && top.length <= 3
  const rest = podium ? rows.filter((r) => r.rank > 3) : rows
  const leaderTie = tie.get(1) ?? 0

  return (
    <div className="flex flex-col gap-4">
      {me && (
        <p className="tq-card flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-base text-ink dark:bg-dq-900 dark:text-white dark:ring-dq-800">
          <span className="font-semibold">
            ฉันอยู่อันดับ <span className="font-display text-xl tabular-nums text-action-strong dark:text-brand-300">{me.rank}</span>
            {(tie.get(me.rank) ?? 0) > 1 && <span className="text-ink-2 dark:text-dq-300"> (ร่วม {tie.get(me.rank)} คน)</span>}
          </span>
          <Medals r={me} />
        </p>
      )}

      {noMedals ? (
        <p className="rounded-2xl bg-surface px-4 py-3 text-ink-2 ring-1 ring-line dark:bg-dq-900 dark:text-dq-300 dark:ring-dq-800">
          ยังไม่มีใครได้เหรียญ ทำใบงาน เกม และกิจกรรมของคาบให้ครบ แล้วเป็นคนแรกที่ขึ้นนำ
        </p>
      ) : (
        !podium &&
        leaderTie > 3 && (
          <p className="rounded-2xl bg-gold-300/30 px-4 py-3 text-amber-950 ring-1 ring-gold-300/60 dark:text-amber-100">
            ตอนนี้เสมอกันที่อันดับ 1 ถึง {leaderTie} คน ใครได้เหรียญเพิ่มคาบหน้าก็ขึ้นนำคนเดียวทันที
          </p>
        )
      )}

      {podium && (
        <ol className="grid grid-cols-3 items-end gap-2 sm:gap-4" aria-label="สามอันดับแรก">
          {[top[1], top[0], top[2]].map((r, i) =>
            r ? (
              <motion.li
                key={`${r.rank}-${r.nickname}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: [0.15, 0, 0.3][i] }}
                className="flex min-w-0 flex-col items-center text-center"
              >
                <Avatar name={r.avatar} className={r.rank === 1 ? 'size-16 sm:size-20' : 'size-12 sm:size-16'} />
                <span className={`mt-1 w-full truncate font-display ${r.is_me ? 'text-amber-800 dark:text-amber-200' : 'text-ink dark:text-white'}`}>
                  {r.nickname}
                  {r.is_me && ' (ฉัน)'}
                </span>
                {rowMeta(r) && <span className="w-full truncate text-xs text-ink-2 dark:text-dq-300">{rowMeta(r)}</span>}
                <span className="text-sm">
                  <Medals r={r} />
                </span>
                <span
                  className={`mt-1 grid w-full place-items-center rounded-t-2xl font-display text-3xl text-white shadow-inner ${PODIUM_H[r.rank - 1] ?? 'h-12'} ${
                    r.rank === 1 ? 'bg-gradient-to-b from-gold-300 to-amber-500' : r.rank === 2 ? 'bg-gradient-to-b from-slate-300 to-slate-400' : 'bg-gradient-to-b from-orange-300 to-orange-500'
                  }`}
                >
                  {r.rank}
                </span>
              </motion.li>
            ) : (
              <li key={`empty-${i}`} />
            ),
          )}
        </ol>
      )}

      <ol className="flex flex-col gap-2">
        {rest.map((r, i) => {
          const gap = i > 0 && r.rank - (rest[i - 1]?.rank ?? r.rank) > 1
          const shared = (tie.get(r.rank) ?? 0) > 1
          return (
            <motion.li key={`${r.rank}-${r.nickname}-${i}`} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
              {gap && <p className="py-1 text-center text-slate-400">⋯</p>}
              <div
                className={`flex items-center gap-3 rounded-2xl p-3 shadow-sm ring-1 ${
                  r.is_me ? 'bg-sun-300/40 ring-sun-400' : 'bg-white ring-line dark:bg-dq-900 dark:ring-dq-800'
                }`}
              >
                <span className="flex w-12 shrink-0 flex-col items-center leading-none">
                  <span className="font-display text-xl tabular-nums text-action-strong dark:text-brand-300">
                    {!shared && r.rank <= 3 ? MEDAL[r.rank - 1] : r.rank}
                  </span>
                  {shared && <span className="mt-0.5 text-[0.65rem] font-semibold text-ink-2 dark:text-dq-300">ร่วม</span>}
                </span>
                <Avatar name={r.avatar} className="size-10 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-ink dark:text-white">
                    {r.nickname} {r.is_me && <span className="text-sm text-amber-800 dark:text-amber-200">(ฉัน)</span>}
                  </span>
                  {rowMeta(r) && <span className="block truncate text-xs text-ink-2 dark:text-dq-300">{rowMeta(r)}</span>}
                </span>
                <Medals r={r} />
              </div>
            </motion.li>
          )
        })}
      </ol>
    </div>
  )
}
