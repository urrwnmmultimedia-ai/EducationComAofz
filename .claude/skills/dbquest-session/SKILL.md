---
name: dbquest-session
description: Build one complete M.5 (ม.5) DB Quest session in the full format first finished for session 3 — 7 steps (เปิดคาบแบบไกด์, บทเรียนมีภารกิจ+ภาพเคลื่อนไหวเล่นเอง, ฝึกปฏิบัติแบบด่าน+เกมซ้อม, เกมประจำหน่วย, ใบงานทีละหน้า 5 คะแนน, สอบท้ายคาบ 10 ข้อเก็บคะแนนอัตโนมัติ, ปิดคาบ สรุป→ภารกิจ→ก่อน-หลังเรียน), plus answer keys, game deck, tests and the SQL/deploy steps. Use when the user asks to do "คาบที่ N ของ ม.5 / DB Quest", wants a ม.5 session to have งาน/ใบงาน and สอบ/ข้อสอบเพื่อเก็บคะแนน, or a new sNN.json.
---

# Build an M.5 DB Quest session (template: session 3)

Reference implementation: `src/content/units/s03.json` + `supabase/answer_keys/s03.json` + `supabase/dbq_games/data-hierarchy-match.json`. Read them first and copy the shape. Session list/titles/units: `src/content/units/course.json`. Do **one session at a time**. Reply in Thai.

## Rules (from the user)
- Ask before `git commit` / push. Ask before using Chrome; test only in teacher mode (โหมดครู ส่งได้แต่ไม่บันทึก).
- Live Supabase (project ref in `.env`) is **not** in the connected Supabase account — never assume you can run SQL; write files, tell the user which to run and what the check query returns.
- Non-game animations play by themselves and loop, **no play/pause/stop button**; easy diagram on every card (see memory `lesson-animations-autoplay`).
- Each step shows one thing at a time (ไม่ขึ้นมาพร้อมกันให้งง).
- Content is AI draft: approximate numbers labelled as ค่าประมาณ.

## Session standard (user, 2026-12-03) — reference: session 5 (`s05.json`, commits 1d33119, 22153d9)
Every new session, ม.5 and ม.3, follows this. Read session 5 first.
1. **เปิดคาบ = ลงมือทำ ไม่ใช่ถามตอบ.** No typing questions: `warmup: []`, no `warmupGuide`, set `warmupActivity` (enum in `src/content/lesson.ts`) and build the activity in `src/dbquest/lesson/warmup<Topic>.tsx` like `warmupModels.tsx` (`model-sort`): the topic's data hands-on in stages shown **one at a time** (tap a chip → tap a slot / tap two nodes to link), wrong move = chip shakes and returns (no penalty, count `misses`), each stage ends with a short insight box, last stage = tap one choice answering `intro.bigQuestion` → `guessText` becomes the guess the closing compares with. Route it in `WarmupStep` (`DbqLessonPage.tsx`). Rewrite `intro.bigQuestion`, `intro.guide` (after-lesson slots) and `intro.recap` so they match the activity's question. Use data different from the graded questions.
2. **Full 2 hours (steps in `course.json`: 10/35/25/20/15/10/5).** Lesson 5 cards (split a heavy card in two) with 2+ visuals each and a `steps`/`table`/`tip`; practice 5 questions + 5 `practiceLevels` + 3 drills; worksheet pages cover every card; quiz 10; closing 4.
3. **Animations about the topic itself, self-playing.** Bespoke widgets (e.g. `treeWidgets.tsx`: insert, search, skew) with `AutoFrame`/`useAutoCycle`/`AutoTimeline`, no buttons; one "what goes wrong" animation (e.g. skewed tree) per session.
4. **Game built for the topic**, not only Memory Match, when the topic is a process (BST Quest: `type: 'bst'` deck in the `deckSchema` union, `BstGame.tsx` on `gameShell.tsx`). About 5 rounds / 30 moves, `time_limit_sec` 600, score 0–100 (no SQL change), includes a "trap" round and a challenge round.
5. **Answers computed, not guessed:** every numeric/tree answer in content and keys is asserted in a test using the real logic (`bst.test.ts` style).
6. **คู่หูวิวัฒนาการในคาบ (user, 2026-12-04 — ลิง ม.3 / ทุย ม.5 อยู่ในบทเรียนตั้งแต่คาบ 5):** add `BY_SESSION.db[N]` in `src/components/evolution/buddyLines.ts` — one short line per step key (warmup, lesson, practice, game, worksheet, quiz, wrapup) tied to that session's real content (the warm-up story, the lesson's main idea, how the game actually scores, the worksheet task, the closing question). Read the game component first: say only what it really rewards (e.g. BST Quest = fewer mistakes → more stars). Thai, one or two sentences, no new facts that the lesson doesn't teach, don't touch lesson content. Category chips (`FEEDS`) and the race track at the closing step come for free (`EvoBuddy.tsx`, `src/dbquest/EvoBuddyDb.tsx`, shown when session ≥ `BUDDY_FROM_SESSION`). Add a `buddyLine` assertion for the new session in `src/components/evolution/evoRace.test.ts`. The race is anonymous (counts per stage, never names) — keep it that way unless the user says otherwise.
7. **ศัพท์ของคาบ (หน้า ศัพท์ /db/glossary, user 2026-12-04):** add the session's key terms to `src/content/glossary.ts` (`session: N`) with the definition worded as the lesson teaches it (Thai, English, abbreviation, short example from the lesson). Students see a term once session N is unlocked. `src/content/glossary.test.ts` fails if the Thai/English/abbreviation does not appear in `sNN.json`.

## Files to create/edit for session N (NN = 2-digit)
1. `src/content/units/sNN.json` — content only, **no keys named answer/answers/correct/solution/key/keys** (`scripts/check-content.mjs` fails the build). Schema: `src/content/lesson.ts`.
2. `supabase/answer_keys/sNN.json` — `{ session, unit, items[] }`, one item per graded question: `item_type` = `check` (card) | `practice` | `wrapup` (closing) | `quiz` | `worksheet`; `grade_type` matches the question `type` (`rubric` for worksheet). Answer formats: mcq `{choice}` (0-based) · multi `{choices[]}` · fill `{accept[]}` · order `{order[ids]}` · match/classify `{pairs{}}`. `hint` must not give the answer.
3. `supabase/dbq_games/<slug>.json` — Memory Match deck `{game_key, title, instructions, time_limit_sec, pairs[6]{id,term,meaning}}`; `game.slug` in sNN.json = `game_key`.
4. New widgets (if any) in `src/dbquest/lesson/widgets.tsx` → `DBQ_WIDGETS`, documented in the file header; need `dark:` classes. Shared look: `AutoFrame`/`AutoTimeline` from `src/components/diagram/AutoBits.tsx`, `useAutoCycle`/`useAutoStart` from `src/lib/useAutoPlay.ts`, big detail panel (icon tile + `text-xl` heading + `text-base sm:text-lg leading-relaxed`).
5. Tests in `src/dbquest/lesson/widgets.test.tsx` (copy the `คาบ 3 DB Quest` + `สอบท้ายคาบ 3` describe blocks and change the session).

## sNN.json checklist (all parts = full format)
- `intro`: `bigQuestion`, `why`, `goals` (2–4), **`guide`** (2 slots — this switches the deluxe 3D look on), `recap` (explains the big question, shown at wrap-up).
- `warmup` (≤3 questions) + `warmupGuide` index-aligned (2 slots each, `hint` = "เช่น …" sentence starter, never the answer).
- `cards[]` (3–4): `id`, `title`, `icon`, `goal`, `blocks` (each card ≥1 visual: `flow` / `diagram` hub|layers|compare / `widget` / `table`), `check` question. A widget must not use the same data as the card's check (no free answers).
- `practice` (3) + `practiceLevels` index-aligned (`icon,title,tip,widget?` helper) + `practiceBonus` drills (`groups` 2–4, every group used, item text must not appear in any graded question — test enforces).
- `game` `{slug,title,description}`.
- `worksheet` `{item_id: ws-sNN, title, instructions (numbered 1–5), type: text, max_score: 5, table:{minFields,maxFields,rows, why?|query?|hierarchy?|dbms?}}` (`dbms` = s04 page: DBMS name, DBMS jobs, users + rights) — the `table` flags add wizard pages (`src/dbquest/lesson/tableSheetModel.ts` + `WorksheetWizard.tsx`). If the session needs a new kind of page, add a flag + `SheetPage` id + missing parts + wizard page + teacher view (`TableWorksheetView`) + review page, like `hierarchy` was added for session 3. Old submissions must still load (`parseSheet` defaults). Rubric (5 × 1 point) + `sample` go in the answer key.
- **`quiz` `{title, intro, questions[10]}`** — สอบท้ายคาบ: ids `sNN-q1…q10`, mix mcq/fill/multi/order, cover every card, **different prompts** from checks/practice/closing (test checks). Keys `item_type: "quiz"`.
- `closing` `{title, blocks (reallife + table scenario), questions[4], levels[4]}`.
- `summary` (exactly 3) and `recap {items, widget}`; `recap.widget` picks the visual in `RecapBoard` (`recap-table` s02, `recap-hierarchy` s03) — item order must match the visual's highlight order; add a new visual in `RecapBoard` if needed.

## How the quiz/score system works (built for session 3 — reuse, don't rebuild)
- Migration `supabase/migrations/20261028000027_dbquest_session_quiz.sql` (= `supabase/updates/dbquest_session_quiz.sql`): table `dbq_quiz_results`, step `quiz` appears automatically for any session with `item_type='quiz'` keys (`dbq_applicable_steps`), `dbq_submit_quiz(p_session, p_answers)` grades once (returns score + correct/wrong per item, never keys), `dbq_complete_step('quiz')`, `dbq_session_state.quiz`, reset clears quiz, gradebook `quizzes`/`quiz` columns.
- Score: category `unit_quiz` (ทดสอบท้ายหน่วย) = average over sessions that have a quiz (not taken = 0) + teacher's manual unit_quiz as one more part. Per-session medals (`dbq_session_medals`) average worksheet + game + quiz of that session. Everything is keyed by `session_no`, so a new session's worksheet/game/quiz is picked up automatically — no SQL change.
- Frontend: `QuizStep` in `DbqLessonPage.tsx` → `QuizExam.tsx` (intro → one question at a time → review + confirm → submit once → `ScoreRing` result). So a new session only needs `quiz` in sNN.json + keys — **no new SQL migration**.
- Step minutes in `course.json` must total 120 (`content.test.ts`).

## Build + verify
```
node scripts/build-dbquest-seed.mjs   # seed_dbquest.sql + seed/answer_keys.sql + updates/dbquest_content.sql
node scripts/build-setup-sql.mjs
node scripts/check-content.mjs
npx tsc -b ; npx vitest run ; npm run build
```
Common test failures: drill text overlapping a graded prompt; recap order ≠ visual; SSR render shows "เล่นต่อเมื่อเลื่อนกลับมา" (inView is false on server) — assert on titles, not "กำลังเล่นอัตโนมัติ".

## Tell the user (deploy order matters)
1. **Push code to GitHub** (`main`, Vercel deploys from it). `git` may not be on PATH here — ask the user to commit/push via VS Code or GitHub Desktop, or to install Git. Nothing shows on the live site until this is done.
2. If the quiz migration isn't installed yet: run `supabase/updates/dbquest_session_quiz.sql` (only after the new frontend is deployed — old frontend doesn't know step `quiz`).
3. Run `supabase/updates/dbquest_content.sql` (content, worksheet, game deck, all keys incl. quiz).
4. Teacher unlocks session N for the class in admin; open with Ctrl+F5.
Check query: `select 'quiz' = any(public.dbq_applicable_steps(N)) as has_quiz_step, (select count(*) from public.dbq_answer_keys where session_no = N and item_type = 'quiz') as quiz_items;` → `true`, `10`.

## Game how-to and practice helpers (user, 2026-12-03)
- The how-to strip above the unit game defaults to card-matching text. Any game that is not memory-match MUST set `game.howTo` (3 × `{icon, text}`) in `sNN.json` describing that game's real controls (s05 `bst-quest` = root → left/right → 🎯).
- Practice levels whose question needs a diagram/tree to solve: the helper (always open; there is no show/hide button since 2026-12-03) is a **static, finished diagram** of the question's own numbers (user, 2026-12-03: not an animation) plus a 🙋 how-to line; the student still does the walk/count. s05 `bst-hint-path|count|skew` in `src/dbquest/lesson/bstHints.tsx` (trees deeper than 5 levels draw as a diagonal chain); tests assert the helper's numbers = the prompt's bold list. Write prompts in steps (**ขั้นที่ 1** / **ขั้นที่ 2**), say which number is the root, and how to operate the input (e.g. arrows for order).

## Added in session 6 (2026-12-23)
- Warm-up activity `model-pick` (`warmupPick.tsx`, 3 stages: link friendship lines → build product cards → choose a model). Register new activities in the `warmupActivity` enum in `src/content/lesson.ts` and route them in `ActivityWarmup` (`DbqLessonPage.tsx`).
- Game deck type `pick` (`pick.ts`, `PickGame.tsx`, `dbq_games/model-pick.json`): add the type to `deckSchema` in `dbqLessonApi.ts` and route it in `DbqGamePage.tsx`.
- Worksheet flag `table.graphdoc: true` adds graph / document / choose-model pages (`tableSheetModel.ts`, `WorksheetWizard.tsx`, teacher view `TableWorksheet.tsx`).
- Graph logic with asserted answers lives in `src/dbquest/graph.ts`; the prompt text in `s06.json` must contain the same pair lists (checked in `s06.test.tsx`).
- Names/data used in the warm-up must not appear in any graded prompt (tested).

## ห้ามมีคำตอบให้กดใต้ช่องพิมพ์ (ครูสั่ง 2026-12-28)

ใบงาน/ช่องตอบทุกแบบ นักเรียนต้องพิมพ์เอง: ห้ามเพิ่มปุ่มตัวเลือกคำตอบใต้ input/textarea · ช่วยนำด้วย hint/placeholder ได้
