import type { FocusSession } from "./session";
import type { Journey } from "./journey.js";
import { journeyDay, journeyRecordSourceMatches, restActions } from "./journey.js";

export type ActualRestKind = "meal" | "nap" | "gym";
export const ACTUAL_REST = {
  meal: { label:"吃饭", record:"吃饭记录", begin:"去吃饭", finish:"吃完了" },
  nap: { label:"小憩", record:"小憩记录", begin:"去睡觉", finish:"睡醒了" },
  gym: { label:"健身", record:"健身记录", begin:"去健身", finish:"练完了" },
};
export type RestEvent = {
  id: string;
  kind: ActualRestKind;
  startedAt: number;
  endedAt: number | null;
  afterCount: number;
  presetKey: string | null;
  estimated?: true;
};
export type RestLog = { version: 2; scope: string; events: RestEvent[] };
const MAX_EVENTS = 2048;
const timestamp = (n: unknown): n is number =>
  Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= 8640000000000000;
const text = (s: unknown, max: number): s is string =>
  typeof s === "string" && s.length > 0 && s.length <= max;
export const restLogKey = (scope: string) => `pomatez-rest-log-v2:${encodeURIComponent(scope)}`;
export const legacyRestLogKey = (scope: string) => `pomatez-rest-log-v1:${encodeURIComponent(scope)}`;
export function validateRestLog(raw: any, scope: string): RestLog {
  if (!text(scope, 1000) || ![1,2].includes(raw?.version) || raw.scope !== scope ||
      !Array.isArray(raw.events) || raw.events.length > MAX_EVENTS)
    throw Error("休息记录损坏，原记录已保留");
  const ids = new Set<string>();
  let previousEnd = 0;
  const events = raw.events.map((e: any, index: number): RestEvent => {
    if (!text(e?.id, 100) || ids.has(e.id) || !(raw.version === 1 ? ["meal", "nap"] : ["meal", "nap", "gym"]).includes(e.kind) ||
        !timestamp(e.startedAt) || e.startedAt < previousEnd ||
        !(e.endedAt === null || (timestamp(e.endedAt) && e.endedAt >= e.startedAt)) ||
        (e.endedAt === null && index !== raw.events.length - 1) ||
        !Number.isSafeInteger(e.afterCount) || e.afterCount < 0 || e.afterCount > 1000000 ||
        !(e.presetKey === null || text(e.presetKey, 150)))
      throw Error("休息记录损坏，原记录已保留");
    ids.add(e.id);
    previousEnd = e.endedAt ?? e.startedAt;
    return { id:e.id, kind:e.kind, startedAt:e.startedAt, endedAt:e.endedAt,
      afterCount:e.afterCount, presetKey:e.presetKey, ...(e.estimated === true ? {estimated:true as const} : {}) };
  });
  return { version:2, scope, events };
}
export function readRestLog(storage: Storage, scope: string): RestLog {
  const current = storage.getItem(restLogKey(scope));
  const raw = current === null ? storage.getItem(legacyRestLogKey(scope)) : current;
  if (raw === null) return validateRestLog({version:2, scope, events:[]}, scope);
  if (raw.length > 600000) throw Error("休息记录过大，原记录已保留");
  try {
    const parsed = JSON.parse(raw);
    if (parsed.version !== (current === null ? 1 : 2)) throw Error("Invalid storage version");
    return validateRestLog(parsed, scope);
  }
  catch (_) { throw Error("休息记录损坏，原记录已保留"); }
}
export function writeRestLog(storage: Storage, log: RestLog): RestLog {
  const next = validateRestLog(log, log.scope), key = restLogKey(log.scope);
  // Refuse to overwrite corrupt bytes, including an empty string.
  readRestLog(storage, log.scope);
  const encoded = JSON.stringify(next);
  storage.setItem(key, encoded);
  if (storage.getItem(key) !== encoded) throw Error("休息记录未保存，请检查本地存储并重试");
  return next;
}
export const openRest = (log: RestLog | null): RestEvent | undefined =>
  log?.events.find(e => e.endedAt === null);
export function closeRest(log: RestLog, now: number): RestLog {
  const original = validateRestLog(log, log.scope);
  if (!timestamp(now)) throw Error("系统时间无效");
  const valid = {...original, events:original.events
    .filter(e => !(e.estimated && e.startedAt >= now))
    .map(e => e.estimated && e.endedAt !== null && e.endedAt > now ? {...e, endedAt:now} : e)};
  const current = openRest(valid);
  if (!current) return valid;
  if (!timestamp(now) || now < current.startedAt) throw Error("系统时间早于休息开始，请校准时间后重试");
  return { ...valid, events:valid.events.map(e => e.id === current.id ? {...e, endedAt:now} : e) };
}

export const defaultRestMinutes = (kind: ActualRestKind, afterMeal = false): number =>
  kind === "meal" ? 30 : kind === "gym" ? 60 : afterMeal ? 50 : 20;

// Estimates share the existing rest log; focus timestamps are only read.
export function quickRest(log: RestLog, plan: Journey, kind: ActualRestKind, now: number,
  records: FocusSession[], active: FocusSession | null, id: string,
  beforeSessionId?: string, moveId?: string): RestLog {
  const original = validateRestLog(log, log.scope);
  if (!timestamp(now) || plan.scope !== log.scope || plan.day !== journeyDay(now))
    throw Error("旅程日期或来源已变化，请重试");
  if (active?.status === "active" || active?.status === "review")
    throw Error("请先暂停或确认当前番茄，再记录休息");
  const moving = moveId ? original.events.find(e => e.id === moveId) : undefined;
  if (moveId && (!moving || moving.kind !== kind || journeyDay(moving.startedAt) !== plan.day))
    throw Error("休息记录已变化，请重新拖动");
  if (moving?.endedAt === null) throw Error("请先结束当前休息再移动");
  let valid = {...original, events:original.events.filter(e => e.id !== moveId)};
  const ongoing = openRest(valid);
  if (ongoing) {
    if (beforeSessionId) throw Error("请先结束当前休息再补记历史空档");
    valid = closeRest(valid,now);
    if (ongoing.kind === kind) return valid;
  }
  const focus = [...records, ...(active ? [active] : [])].filter(r => inScope(r,log.scope));
  const dayFocus = focus.filter(r => journeyDay(r.startedAt) === plan.day);
  let start: number, limit: number;
  const midnight = new Date(now); midnight.setHours(24,0,0,0);
  if (beforeSessionId) {
    const target = dayFocus.find(r => r.id === beforeSessionId && r.status === "saved");
    if (!target) throw Error("目标番茄不在当天已保存的旅程记录中");
    if (target.startedAt > now) throw Error("这个番茄的开始时间还在未来，暂时不能补记");
    limit = target.startedAt;
    const previous = dayFocus.filter(r => r.id !== target.id && timestamp(r.endedAt) && r.endedAt! <= limit);
    if (!previous.length) throw Error("这两个番茄之间没有可补记的空档");
    start = Math.max(...previous.map(r => r.endedAt!));
  } else {
    limit = midnight.getTime();
    const end = restBackfillWindow(valid,records,active,now).startedAt;
    const tail = valid.events.filter(e => journeyDay(e.startedAt) === plan.day).slice(-1)[0];
    start = tail && tail.endedAt !== null && tail.endedAt > now ? tail.endedAt
      : end !== null && journeyDay(end) === plan.day && now-end >= 20*60000 ? end : now;
    // Consecutive clicks append to the preceding estimate, including backfilled estimates.
    if (tail?.estimated && tail.endedAt !== null && (!end || tail.endedAt >= end)) start=tail.endedAt;
  }
  // Pack at the first available interval; never overwrite another rest.
  for (const e of valid.events) {
    if (e.endedAt! <= start) continue;
    if (e.startedAt <= start) start=e.endedAt!;
    else { limit=Math.min(limit,e.startedAt); break; }
  }
  const preceding = valid.events.find(e => e.endedAt === start);
  const endedAt = Math.min(limit,start+defaultRestMinutes(kind,preceding?.kind === "meal")*60000);
  if (endedAt <= start || journeyDay(start) !== plan.day) throw Error("这段空档已满，无法再放入生活活动");
  for (const r of focus) {
    if (unknownFocus(r) && endedAt > r.startedAt) throw Error("旧专注没有可靠的结束时间");
    if (intervals(r).some(s => start < s.end && endedAt > s.start)) throw Error("这段时间已有专注记录");
  }
  const event: RestEvent = {id:moving?.id || id, kind, startedAt:start, endedAt,
    afterCount:completedBeforeRest(records,log.scope,start),
    presetKey:moving?.presetKey ?? nextPreset(valid,plan,kind), estimated:true};
  return validateRestLog({...valid,events:[...valid.events,event].sort((a,b)=>a.startedAt-b.startedAt)},log.scope);
}
// Cancel only the selected event. Compact its contiguous estimated tail, never focus.
export function cancelRest(log: RestLog, id: string, now: number,
  records: FocusSession[], active: FocusSession | null): RestLog {
  const valid = validateRestLog(log,log.scope);
  const selected = valid.events.find(e => e.id === id);
  if (!timestamp(now) || !selected || journeyDay(selected.startedAt) !== journeyDay(now))
    throw Error("休息记录或日期已变化，请刷新后重试");
  const focus = [...records,...(active ? [active] : [])].filter(r => inScope(r,log.scope));
  const removed = selected.endedAt === null ? 0 : selected.endedAt-selected.startedAt;
  let edge = selected.endedAt;
  const events = valid.events.filter(e => e.id !== id).map(e => {
    if (e.startedAt < selected.startedAt) return e;
    if (!removed || !e.estimated || e.endedAt === null || e.startedAt !== edge ||
        e.afterCount !== selected.afterCount) { edge=null; return e; }
    const shifted = {...e,startedAt:e.startedAt-removed,endedAt:e.endedAt-removed};
    if (focus.some(r => (unknownFocus(r) && shifted.endedAt > r.startedAt) ||
      intervals(r).some(s => shifted.startedAt < s.end && shifted.endedAt > s.start))) {
      edge=null; return e;
    }
    edge=e.endedAt;
    return shifted;
  });
  return validateRestLog({...valid,events},log.scope);
}

export function completedBeforeRest(records: FocusSession[], scope: string, now: number): number {
  return records.filter(r => r.status === "saved" && journeyDay(r.startedAt) === journeyDay(now) &&
    r.startedAt <= now && (!r.endedAt || r.endedAt <= now) &&
    journeyRecordSourceMatches(r, scope))
    .reduce((sum, r) => sum + (Number.isInteger(r.completedCount) && r.completedCount! >= 0 && r.completedCount! <= 100 ? r.completedCount! : 0), 0);
}
export function startRest(log: RestLog, plan: Journey, kind: ActualRestKind, now: number,
  afterCount: number, id: string): RestLog {
  const current = openRest(log);
  if (current?.kind === kind) return validateRestLog(log, log.scope);
  if (plan.scope !== log.scope || plan.day !== journeyDay(now)) throw Error("旅程日期或来源已变化，请重试");
  const next = closeRest(log, now);
  if (next.events.length >= MAX_EVENTS) throw Error("休息记录已达到上限，原记录已保留");
  const presetKey = nextPreset(next, plan, kind);
  return validateRestLog({...next, events:[...next.events, {id, kind, startedAt:now, endedAt:null, afterCount, presetKey}]}, log.scope);
}
function nextPreset(log: RestLog, plan: Journey, kind: ActualRestKind) {
  const consumed = new Set(log.events.filter(e => journeyDay(e.startedAt) === plan.day && e.kind === kind).map(e => e.presetKey));
  return plan.stages.flatMap(stage => restActions(stage).map((value, i) => ({value,key:`${stage.id}:${i}`})))
    .find(p => p.value === kind && !consumed.has(p.key) && !plan.passedActions.includes(p.key))?.key ?? null;
}
export function restClock(event: RestEvent, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor(((event.endedAt ?? now) - event.startedAt) / 1000));
  const mins = Math.floor(seconds / 60), tail = String(seconds % 60).padStart(2, "0");
  return mins < 60 ? `${String(mins).padStart(2,"0")}:${tail}` : `${Math.floor(mins/60)}:${String(mins%60).padStart(2,"0")}:${tail}`;
}

const inScope = (r: FocusSession, scope: string) =>
  r.status === "saved" ? journeyRecordSourceMatches(r, scope) :
    scope === "local" ? r.task.source === "local" : r.task.source === "feishu" && r.task.sourceKey === scope;
const intervals = (r: FocusSession) => r.segments ??
  (r.endedAt === undefined ? [] : [{start:r.startedAt, end:r.endedAt}]);
const unknownFocus = (r: FocusSession) => r.segments === undefined && r.endedAt === undefined && r.elapsedSeconds > 0;

export function restBackfillWindow(log: RestLog, records: FocusSession[], active: FocusSession | null,
  now: number): { startedAt: number | null; endedAt: number } {
  if (active && inScope(active,log.scope) && unknownFocus(active))
    throw Error("这项旧专注没有可靠的结束时间，请先确认番茄，再补记休息");
  const ended = validateRestLog(log, log.scope).events.map(e => e.endedAt).filter(timestamp);
  for (const r of [...records, ...(active ? [active] : [])]) {
    if (!inScope(r, log.scope)) continue;
    if (timestamp(r.endedAt)) ended.push(r.endedAt);
    for (const s of intervals(r)) if (timestamp(s.end)) ended.push(s.end);
  }
  const past = ended.filter(at => at <= now);
  return { startedAt:past.length ? Math.max(...past) : null, endedAt:now };
}

export function backfillRest(log: RestLog, plan: Journey, kind: ActualRestKind,
  startedAt: number, endedAt: number, now: number, records: FocusSession[],
  active: FocusSession | null, id: string): RestLog {
  if (!timestamp(startedAt) || !timestamp(endedAt) || !timestamp(now) || endedAt <= startedAt || endedAt > now)
    throw Error("请选择有效的起止时间，结束须晚于开始且不能在未来");
  if (openRest(log)) throw Error("请先结束当前休息，再补记其他事件");
  const valid = validateRestLog(log,log.scope);
  if (valid.events.some(e => startedAt < e.endedAt! && endedAt > e.startedAt))
    throw Error("这段时间已有休息记录，请调整休息起止时间");
  if (active?.status === "active" || active?.status === "review")
    throw Error("请先暂停或确认当前番茄，再补记休息");
  for (const r of [...records, ...(active ? [active] : [])]) {
    if (!inScope(r, log.scope)) continue;
    if (unknownFocus(r) && startedAt < now && endedAt > r.startedAt)
      throw Error("旧专注缺少可靠的结束时间，请先确认或调整休息时段");
    if (intervals(r).some(s => startedAt < s.end && endedAt > s.start))
      throw Error("这段时间已有专注记录，请调整休息起止时间");
  }
  if (plan.scope !== log.scope || plan.day !== journeyDay(startedAt)) throw Error("旅程日期或来源已变化，请重试");
  if (valid.events.length >= MAX_EVENTS) throw Error("休息记录已达到上限，原记录已保留");
  const event: RestEvent = {id,kind,startedAt,endedAt,afterCount:completedBeforeRest(records,log.scope,startedAt),
    presetKey:nextPreset(valid,plan,kind)};
  return validateRestLog({...valid,events:[...valid.events,event].sort((a,b)=>a.startedAt-b.startedAt)},log.scope);
}

// Header shortcuts belong to the current completed-tomato boundary. Historical
// events remain in the log/timeline and must never become a new round's toggle.
export function currentRestShortcut(log: RestLog | null, kind: ActualRestKind,
  records: FocusSession[], now: number): RestEvent | null {
  if (!log) return null;
  const recent = log.events.filter(e => e.kind === kind && journeyDay(e.startedAt) === journeyDay(now)).slice(-1)[0];
  if (!recent) return null;
  if (recent.endedAt === null) return recent;
  return recent.afterCount === completedBeforeRest(records, log.scope, now) ? recent : null;
}
