// นับความก้าวหน้าบทเรียน: คาบที่ผ่านแล้ว และหน่วยที่ครบทุกคาบ
export function countProgress(items: { unit: string | number | null; done: boolean }[]) {
  const units = new Map<string | number, boolean>()
  for (const i of items) if (i.unit != null) units.set(i.unit, (units.get(i.unit) ?? true) && i.done)
  const done = items.filter((i) => i.done).length
  return {
    done,
    total: items.length,
    left: items.length - done,
    unitsDone: [...units.values()].filter(Boolean).length,
    unitsTotal: units.size,
  }
}
