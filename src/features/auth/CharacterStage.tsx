import { COURSES, type CourseKey } from '@/app/brand'
import { PlayIcon, SubjectEmblem } from '@/components/illustrations/SubjectEmblem'
import { BrandLockup } from '@/components/shell/Shell'
import { EvolutionArt as Buffalo } from '@/dbquest/EvolutionArt'
import { EvolutionArtM3 as Monkey } from '@/features/student/EvolutionArtM3'

// ตัวละครชุดเดียวกับที่นักเรียนเลี้ยงในเว็บ

// hero = ตัวเด่นบนฐาน · path = สามขั้นของการวิวัฒนาการ (เลขลำดับภาพในไฟล์ของแต่ละตัว)
const CAST = [
  { course: 'm3' as CourseKey, Art: Monkey, name: 'ลิง', hero: 2, path: [0, 8, 11], meta: 'ม.3 มี 3 หน่วย 20 คาบ' },
  { course: 'db' as CourseKey, Art: Buffalo, name: 'ทุย', hero: 5, path: [0, 6, 11], meta: 'ม.5 มี 7 หน่วย 20 คาบ' },
]

export function CharacterStage() {
  return (
    <div className="mx-auto w-full max-w-md lg:max-w-none">
      <BrandLockup />
      <p className="mt-3 font-display text-lg font-semibold text-ink lg:mt-6 lg:text-2xl">เรียนไป ตัวละครวิวัฒนาการไป</p>

      <ul className="mt-3 grid grid-cols-2 gap-3 lg:mt-5 lg:gap-5">
        {CAST.map(({ course, Art, name, hero, path, meta }) => (
          <li key={course} className={`tq-fighter tq-fighter--${course} flex min-w-0 flex-col items-center text-center lg:p-4`}>
            <div className="tq-pad relative grid size-28 place-items-center lg:size-44">
                <div className="tq-float relative size-full">
                  <Art stage={hero} className="size-full" title={`${name} ตัวละครของ${COURSES[course].subject}`} />
                </div>
            </div>
            <p className="mt-2 flex items-center gap-2 text-left font-display text-sm font-bold leading-tight text-ink lg:text-lg">
              <SubjectEmblem course={course} className="size-8 shrink-0 lg:size-10" />
              {COURSES[course].subject}
            </p>
            <p className="mt-1 hidden text-sm text-ink-2 lg:block">{meta}</p>
            <div className="mt-2 hidden items-center gap-1 lg:flex" aria-hidden>
                {path.map((stage, i) => (
                  <span key={stage} className="flex items-center gap-1">
                    {i > 0 && <PlayIcon className="size-3 text-action" />}
                    <Art stage={stage} className="size-14" />
                  </span>
                ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
