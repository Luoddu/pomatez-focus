import type { FocusQuadrant, FocusTask } from "./session";

export const macPersonal = Boolean(process.env.REACT_APP_MAC_VERSION);
const key = "pomatez-mac-local-plans-v1";
type Plan = { id: string; title: string; quadrant: FocusQuadrant; count: number };

function validate(plans: Plan[]) {
  if (!Array.isArray(plans) || plans.some(p =>
    !p || typeof p.id !== "string" || !/^local-[0-9a-f-]{36}$/.test(p.id) ||
    typeof p.title !== "string" || !p.title.trim() || p.title.length > 200 ||
    !["iu","inu","uni","unu"].includes(p.quadrant) ||
    !Number.isInteger(p.count) || p.count < 1 || p.count > 50
  ) || new Set(plans.map(p => p.id)).size !== plans.length)
    throw Error("本机任务数据异常，已保留原数据");
  return plans;
}
function plans(store: Storage): Plan[] {
  const raw = store.getItem(key);
  if (raw === null) return [];
  try { return validate(JSON.parse(raw)); }
  catch { throw Error("本机任务数据异常，已保留原数据"); }
}
function expand(rows: Plan[]): FocusTask[] {
  return rows.flatMap(p => Array.from({length:p.count}, (_, i): FocusTask => ({
    id: p.id + "-" + (i+1), taskId:p.id, source:"local", quadrant:p.quadrant,
    title:p.title + " · 第 " + (i+1) + " 个番茄", plannedToday:p.count,
  })));
}
export function readMacTasks(store: Storage) { return expand(plans(store)); }

// Only the plan persists here. Daily completion is derived from the existing session ledger.
export function updateMacTasks(store: Storage, change: Omit<Plan,"id"> | string) {
  const previous = plans(store);
  const next = typeof change === "string"
    ? previous.filter(p => p.id !== change)
    : [...previous, {...change, id:"local-"+crypto.randomUUID()}];
  validate(next);
  try { store.setItem(key, JSON.stringify(next)); }
  catch { throw Error("未能保存本机任务，请检查剩余空间"); }
  return expand(next);
}
