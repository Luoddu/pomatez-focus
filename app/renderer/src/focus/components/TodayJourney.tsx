import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FocusSession, FocusTask } from "../session";
import {
  Journey,
  JourneySlot,
  completion,
  fitJourneyDay,
  journeyHour,
  journeySlotTimes,
  occupiedRestStages,
  JourneyTime,
  journeyDay,
  locked,
  moveSlot,
  readJourney,
  reconcileJourney,
  journeyDisplayPlan,
  applyJourneyTemplate,
  restActions,
  REST_LABELS,
  resolveTask,
  taskRef,
  writeJourney,
} from "../journey.js";
import { parseTitle, LogoIcon } from "./shared";
import { tomatoRecordTone } from "../week";
import { tomatoWeight, formatEffective, TomatoWeights } from "../weights";
import {
  JourneyRestIcon,
  JourneyOutline,
  JourneySettingsIcon,
} from "./JourneyIcons";
import JourneyTemplates from "./JourneyTemplates";
import { ACTUAL_REST, ActualRestKind, RestEvent, RestLog, openRest, restClock, currentRestShortcut } from "../restLog";

const localTimeInput = (at: number) => {
  const d = new Date(at);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0,19);
};
const journeyClock = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const journeyDetail = (day: string, at: number) => journeyDay(at) === day
  ? journeyClock(at) : `${journeyHour(day, at)}点（${journeyClock(at)}）`;
type RestEntry = {kind:ActualRestKind; start:string; end:string; suggestedStart:number|null; suggestedEnd:number};
const sameTimeInput = (value: string, at: number) =>
  (value.length === 16 ? `${value}:00` : value) === localTimeInput(at);
const restEntryTimes = (entry: RestEntry) => ({
  startedAt: entry.suggestedStart !== null && sameTimeInput(entry.start,entry.suggestedStart)
    ? entry.suggestedStart : new Date(entry.start).getTime(),
  endedAt: sameTimeInput(entry.end,entry.suggestedEnd) ? entry.suggestedEnd : new Date(entry.end).getTime(),
});

export type JourneyControls = {
  scope: string;
  ready: boolean;
  active: FocusSession | null;
  restLog: RestLog | null;
  cancelRestAction: (id: string) => void;
  quickRestAction: (kind: ActualRestKind, beforeSessionId?: string, moveId?: string) => void;
  restAction: (kind: ActualRestKind, finish: boolean) => void;
  restWindow: () => { startedAt: number | null; endedAt: number };
  saveRestBackfill: (kind: ActualRestKind, startedAt: number, endedAt: number) => void;
  begin: (task: FocusTask | null, sessionId: string) => void;
  change: (task: FocusTask | null) => boolean;
  pause: () => void;
  resume: () => void;
  onPlan?: (plan: Journey) => void;
  refreshToken?: number;
  focusSeconds?: number;
  breakSeconds?: number;
};
export default function TodayJourney({
  records,
  tasks,
  controls,
  weights,
}: {
  records: FocusSession[];
  tasks: FocusTask[];
  controls: JourneyControls;
  weights?: TomatoWeights;
}) {
  const [offset, setOffset] = useState(0),
    [plan, setPlan] = useState<Journey | null>(null),
    [error, setError] = useState("");
  const [edit, setEdit] = useState<string | null>(null),
    [choice, setChoice] = useState(""),
    [destination, setDestination] = useState("");
  const [settings, setSettings] = useState(false);
  const day = journeyDay(Date.now(), offset), scope = controls.scope;
  const [restMenu, setRestMenu] = useState<ActualRestKind | null>(null);
  const [restEntry, setRestEntry] = useState<RestEntry | null>(null);
  const [restNow, setRestNow] = useState(Date.now());
  const ongoing = openRest(controls.restLog);
  useEffect(() => {
    if (!ongoing || offset !== 0) return;
    let tick: ReturnType<typeof setInterval> | undefined;
    const syncVisibility = () => {
      if (tick) clearInterval(tick);
      tick = undefined;
      setRestNow(Date.now());
      if (!document.hidden) tick = setInterval(() => setRestNow(Date.now()), 1000);
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => { if (tick) clearInterval(tick); document.removeEventListener("visibilitychange", syncVisibility); };
  }, [ongoing, offset]);
  useEffect(() => { setRestMenu(null); setRestEntry(null); }, [scope, day]);
  useEffect(() => {
    if (!restMenu) return;
    const outside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".journey-rest-controls,.journey-rest-button")) setRestMenu(null);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setRestMenu(null); };
    document.addEventListener("click", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("click", outside); document.removeEventListener("keydown", escape); };
  }, [restMenu]);
  const ref = useRef<Journey | null>(null);
  const drag = useRef<string | null>(null);
  const [draggingRest, setDraggingRest] = useState(false);
  const restDrag = useRef<{kind:ActualRestKind; id?:string} | null>(null);
  const dragRest = (e: React.DragEvent, kind: ActualRestKind, id?: string) => {
    restDrag.current = {kind,id};
    setDraggingRest(true);
    e.dataTransfer.setData("text/plain", `rest:${kind}`);
    e.dataTransfer.effectAllowed = id ? "move" : "copy";
  };
  const quick = (kind: ActualRestKind, toggle = false) => attempt(() => {
    const recent=currentRestShortcut(controls.restLog,kind,records,Date.now());
    if(toggle && recent) controls.cancelRestAction(recent.id);
    else controls.quickRestAction(kind);
    setRestMenu(null);
  });
  const persist = (next: Journey) => {
    const valid = writeJourney(localStorage, next);
    ref.current = valid;
    setPlan(valid);
    if (valid.day === journeyDay()) controls.onPlan?.(valid);
    return valid;
  };
  const attempt = (fn: () => void) => {
    try {
      fn();
      setError("");
    } catch (e: any) {
      setError(e.message || "旅程未保存，请重试");
    }
  };
  useEffect(() => {
    setEdit(null);
    setSettings(false);
    ref.current = null;
    setPlan(null);
    if (!controls.ready) return;
    attempt(() =>
      persist(
        reconcileJourney(
          readJourney(localStorage, scope, day),
          records,
          controls.active
        )
      )
    );
    // A record event or day/source change reconciles outlines, never the one-second clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, day, controls.ready, controls.refreshToken]);
  useEffect(() => {
    if (
      !controls.ready ||
      !ref.current ||
      ref.current.day !== day ||
      ref.current.scope !== scope
    )
      return;
    try {
      const next = reconcileJourney(
        ref.current,
        records,
        controls.active
      );
      if (JSON.stringify(next) !== JSON.stringify(ref.current))
        persist(next);
    } catch (e: any) {
      setError(e.message || "旅程未保存，请重试");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, controls.active?.id, controls.ready, scope, day]);
  const displayPlan = useMemo(
    () => plan ? journeyDisplayPlan(plan, records, controls.active) : null,
    [plan, records, controls.active]
  );
  const done = useMemo(
    () => (displayPlan ? completion(displayPlan, records) : {}),
    [displayPlan, records]
  );
  const nowMinute = Math.floor(Date.now()/60000);
  const fitted = useMemo(
    () => displayPlan ? fitJourneyDay(displayPlan, records, controls.active,
      controls.restLog?.scope === scope ? controls.restLog.events : [],
      controls.focusSeconds,controls.breakSeconds,Date.now()) : null,
    // Start times change on record edits or session changes, never on elapsed-second ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displayPlan, records, controls.restLog, scope, controls.active?.id, controls.active?.startedAt, controls.active?.status,
      controls.active?.plannedSeconds, controls.active?.task.source, controls.active?.task.sourceKey,
      controls.focusSeconds,controls.breakSeconds,nowMinute]
  );
  const timeline: {starts:Record<string,JourneyTime>;end:JourneyTime|null} = fitted?.timeline || {starts:{},end:null};
  const shownPlan = fitted?.plan || displayPlan;
  const slotTimes = useMemo(() => shownPlan ? journeySlotTimes(shownPlan, records, controls.active) : {}, [shownPlan, records, controls.active]);
  const slots = shownPlan?.stages.flatMap((s) => s.slots) || [],
    selected = slots.find((s) => s.id === edit);
  const options = useMemo(() => {
    const values: FocusTask[] = [],
      keys = new Set<string>();
    for (const t of tasks) {
      try {
        const r = taskRef(t);
        if (
          r.source === "local"
            ? scope !== "local"
            : r.sourceKey !== scope
        )
          continue;
        const key = `${r.source}:${r.sourceKey}:${r.key}`;
        if (!keys.has(key)) {
          keys.add(key);
          values.push(t);
        }
      } catch (_) {}
    }
    return values;
  }, [tasks, scope]);
  const chosen = options.find((t) => t.id === choice);
  const selectedRef =
    choice === "__preset__"
      ? selected?.task || null
      : chosen
      ? taskRef(chosen)
      : choice
      ? selected?.task || null
      : null;
  const today = offset === 0;
  const actualRests = useMemo(() => controls.restLog?.scope === scope
    ? controls.restLog.events.filter(e => journeyDay(e.startedAt) === day) : [], [controls.restLog, scope, day]);
  const occupiedStages = useMemo(() => displayPlan
    ? occupiedRestStages(displayPlan, done, controls.active, actualRests) : new Set<string>(),
    [displayPlan, done, controls.active, actualRests]);
  const restDetails = (event: RestEvent) => {
    const when = (at: number) => new Date(at).toLocaleTimeString("zh-CN", {hour12:false});
    return `${ACTUAL_REST[event.kind].label}${event.estimated ? "（估算）" : ""} · ${when(event.startedAt)}—${event.endedAt === null ? "进行中" : when(event.endedAt)} · ${restClock(event, restNow)} · 第${event.afterCount}个番茄后`;
  };
  const actualAt = (position: number) => actualRests
    .filter(e => Math.min(e.afterCount, slots.length) === position)
    .map(event => <span className="journey-rest journey-actual-rest" key={event.id}>
      <button className={`journey-rest-button${event.endedAt === null ? " is-ongoing" : " is-passed"}`}
        data-rest-event={event.id} data-after-count={event.afterCount}
        data-preset-key={event.presetKey || ""} data-rest-kind={event.kind}
        data-rest-state={event.endedAt === null ? "ongoing" : "completed"}
        title={`${event.estimated ? "已安排" : event.endedAt === null ? "正在进行" : "已完成"} · ${restDetails(event)}`}
        aria-label={`${event.estimated ? "已安排" : event.endedAt === null ? "正在进行" : "已完成"} · ${restDetails(event)}`}
        draggable={today && event.endedAt !== null}
        onDragStart={e => dragRest(e,event.kind,event.id)} onDragEnd={() => { restDrag.current=null; setDraggingRest(false); }}
        onContextMenu={e => { e.preventDefault(); if(today) setRestMenu(event.kind); }}
        onClick={() => { if(today) attempt(() => controls.cancelRestAction(event.id)); }} disabled={!today}>
        <JourneyRestIcon kind={event.kind} lit />
      </button>
    </span>);
  const commitRest = (kind: ActualRestKind, finish: boolean) => attempt(() => {
    if (finish && ongoing?.kind !== kind) {
      const window = controls.restWindow();
      setRestEntry({kind, start:window.startedAt === null ? "" : localTimeInput(window.startedAt), end:localTimeInput(window.endedAt),
        suggestedStart:window.startedAt, suggestedEnd:window.endedAt});
      setRestMenu(null);
      return;
    }
    controls.restAction(kind, finish);
    setRestMenu(null);
  });
  const open = (p: JourneySlot) => {
    setEdit(p.id);
    setError("");
    const match = options.find((t) => {
      try {
        const r = taskRef(t);
        return (
          p.task &&
          r.source === p.task.source &&
          r.sourceKey === p.task.sourceKey &&
          r.key === p.task.key
        );
      } catch (_) {
        return false;
      }
    });
    setChoice(match?.id || (p.task ? "__preset__" : ""));
    setDestination(
      shownPlan!.stages.find((s) => s.slots.some((v) => v.id === p.id))!.id
    );
  };
  const current = !!(
    selected?.binding &&
    controls.active?.id === selected.binding.sessionId
  );
  const saveTask = () =>
    attempt(() => {
      if (!ref.current || !selected || done[selected.id])
        throw Error("已完成的番茄保留实际任务");
      const target = selectedRef
        ? resolveTask(selectedRef, tasks, scope)
        : null;
      if (current && selectedRef && !target)
        throw Error("预设任务今天没有可用番茄，请刷新或重新选任务");
      if (current && !controls.change(target))
        throw Error("当前任务未更换，请先结束确认或刷新任务");
      const next = JSON.parse(JSON.stringify(ref.current)) as Journey;
      next.stages
        .flatMap((s) => s.slots)
        .find((s) => s.id === selected.id)!.task = selectedRef;
      persist(next);
      setEdit(null);
    });
  const beginSlot = (p: JourneySlot) => {
    if (!today || journeyDay() !== plan?.day || !controls.ready)
      throw Error("只能开始当天旅程");
    if (controls.active) throw Error("请先结束并确认当前专注");
    const available = fitJourneyDay(ref.current!,records,controls.active,
      controls.restLog?.scope===scope?controls.restLog.events:[],controls.focusSeconds,controls.breakSeconds,Date.now());
    if (!available.plan.stages.some(s=>s.slots.some(v=>v.id===p.id)))
      throw Error("这个番茄已超出今日24点预算，请明天再安排");
    const target = p.task ? resolveTask(p.task, tasks, scope) : null;
    if (p.task && !target)
      throw Error(
        "预设任务今天没有可用番茄，请生成今日番茄或重新选任务"
      );
    const next = JSON.parse(JSON.stringify(ref.current)) as Journey;
    const id = crypto.randomUUID();
    next.resting = null;
    next.restingAction = null;
    next.stages
      .flatMap((s) => s.slots)
      .find((s) => s.id === p.id)!.binding = { sessionId: id, unit: 0 };
    persist(next); // A failed plan write must never start an unlinked timer.
    try {
      controls.begin(target, id);
    } catch (e) {
      persist(reconcileJourney(next, records, controls.active));
      throw e;
    }
    setEdit(null);
  };
  const start = (p: JourneySlot) => attempt(() => beginSlot(p));
  const move = (
    id: string,
    stage: string,
    before: string | null = null
  ) =>
    attempt(() => {
      persist(
        moveSlot(
          ref.current!,
          id,
          stage,
          before,
          records,
          controls.active
        )
      );
    });
  const nextSlot = slots.find(
    (p) =>
      !done[p.id] &&
      !(controls.active && p.binding?.sessionId === controls.active.id)
  );
  const toggleRest = (stageId: string, index: number) =>
    attempt(() => {
      if (!today || !ref.current || ref.current.day !== journeyDay())
        throw Error("只能进入当天休息");
      const previous = ref.current,
        key = `${stageId}:${index}`;
      const continuing =
        previous.resting === stageId &&
        (previous.restingAction || `${stageId}:0`) === key;
      const next = JSON.parse(JSON.stringify(previous)) as Journey;
      next.resting = continuing ? null : stageId;
      next.restingAction = continuing ? null : key;
      if (continuing && !next.passedActions.includes(key))
        next.passedActions.push(key);
      persist(next); // Do not change the timer if the journey write fails.
      try {
        if (continuing) controls.resume();
        else controls.pause();
      } catch (e) {
        persist(previous);
        throw e;
      }
    });
  const restEntryKind = restEntry?.kind;
  useEffect(() => {
    if (!edit && !settings && !restEntryKind) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog =
      document.querySelector<HTMLElement>(".journey-dialog");
    dialog?.querySelector<HTMLElement>("select,input,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEdit(null);
        setSettings(false);
        setRestEntry(null);
      }
      if (e.key === "Tab" && dialog) {
        const items = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            "button:not(:disabled),select,input"
          )
        );
        const first = items[0],
          last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previous?.isConnected) previous.focus();
    };
  }, [edit, settings, restEntryKind]);
  return (
    <div
      className="card journey-card"
      data-day={day}
      data-scope={scope}
      data-trimmed={fitted?.hidden.length || 0}
    >
      <div className="journey-heading">
        <strong
          title={`${Object.keys(done).length}/${slots.length} 个番茄 · 24点结束${fitted?.hidden.length ? ` · 已收起${fitted.hidden.length}个来不及完成的轮廓` : ""}`}
        >
          {today ? "今日旅程" : "明日旅程"}
        </strong>
        <span className="journey-heading-actions">
          {today && <span className="journey-rest-controls">
            {(["meal", "nap", "gym"] as ActualRestKind[]).map(kind => {
              const recent = currentRestShortcut(controls.restLog,kind,records,Date.now());
              const state = recent ? recent.endedAt === null ? "ongoing" : "completed" : "planned";
              return <button key={kind}
              className={`btn-text journey-rest-start${state === "ongoing" ? " is-ongoing" : recent ? " is-recorded" : ""}`}
              data-rest-kind={kind} data-rest-state={state}
              aria-label={ACTUAL_REST[kind].record}
              title={recent ? `再次点击取消本轮记录并撤回占时；拖到番茄前补记；右键精确记录 · ${recent.estimated ? "已安排" : state === "ongoing" ? "正在进行" : "最近已完成"} · ${restDetails(recent)}` : `点击记录${ACTUAL_REST[kind].label}；拖到番茄前补记；右键精确记录`}
              aria-pressed={!!recent} aria-expanded={restMenu === kind} disabled={!controls.ready || !controls.restLog}
              draggable onDragStart={e => dragRest(e,kind)} onDragEnd={() => { restDrag.current=null; setDraggingRest(false); }}
              onContextMenu={e => { e.preventDefault(); setRestMenu(kind); }}
              onClick={() => quick(kind, true)}>
              <JourneyRestIcon kind={kind} lit={!!recent} />
              {ongoing?.kind === kind && <small role="timer">{restClock(ongoing, restNow)}</small>}
            </button>})}
            {restMenu && <div className="journey-rest-menu" role="group" aria-label={`${ACTUAL_REST[restMenu].label}选项`}>
              <button className="btn-text" disabled={ongoing?.kind === restMenu} onClick={() => commitRest(restMenu, false)}>
                {ACTUAL_REST[restMenu].begin}
              </button>
              <button className="btn-text" onClick={() => commitRest(restMenu, true)}>
                {ACTUAL_REST[restMenu].finish}
              </button>
            </div>}
          </span>}
          <button
            className="btn-text"
            aria-label={today ? "明天" : "今天"}
            title={today ? "预设明天旅程" : "返回今日旅程"}
            onClick={() => setOffset(today ? 1 : 0)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M3 10h18M8 2v6M16 2v6M8 14h2M14 14h2M8 18h2" />
            </svg>
          </button>
          <button
            className="btn-text"
            aria-label="设置"
            title="可视化旅程模板"
            disabled={!plan}
            onClick={() => {
              setSettings(true);
              setEdit(null);
              setError("");
            }}
          >
            <JourneySettingsIcon />
          </button>
          {today &&
            plan &&
            !plan.resting &&
            nextSlot &&
            !controls.active && (
              <button
                className="btn-text"
                aria-label="开始"
                title="开始下一个旅程番茄"
                onClick={() => start(nextSlot)}
              >
                ▶
              </button>
            )}
        </span>
      </div>
      {!plan && (
        <div className="journey-note">
          {error || "等待任务与记录载入"}
        </div>
      )}
      {plan && (
        <>
          <div className="journey-stages">
            {actualAt(0)}
            {shownPlan!.stages.map((s, i) => (
              <div
                className={`journey-stage${
                  plan.resting === s.id ? " is-resting" : ""
                }`}
                key={s.id}
                data-stage={s.id}
                onDragOver={(e) => {
                  if (drag.current || restDrag.current) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag.current) move(drag.current, s.id);
                  drag.current = null;
                }}
              >
                <div className="journey-slots">
                  {s.slots.map((p, j) => {
                    const actual = done[p.id],
                      running =
                        !!p.binding &&
                        controls.active?.id === p.binding.sessionId;
                    const position = slots.findIndex(v => v.id === p.id) + 1;
                    const stageTime = timeline.starts[s.id];
                    const terminal = p.id === slots[slots.length-1]?.id &&
                      (j !== 0 || s.time === null || timeline.end?.kind === "actual");
                    const times = slotTimes[p.id];
                    const futureTime = !actual && !running && !times
                      ? terminal && timeline.end?.kind !== "actual" ? timeline.end
                        : j === 0 && stageTime?.kind !== "actual" ? stageTime : null
                      : null;
                    return (
                      <React.Fragment key={p.id}>
                      {today && actual && <span className={`journey-rest-drop${draggingRest ? " is-visible" : ""}`}
                        data-rest-drop-before={actual.id} title="拖到这里补记前面的生活空档"
                        onDragOver={e => { if(restDrag.current) { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add("is-over"); } }}
                        onDragLeave={e => e.currentTarget.classList.remove("is-over")}
                        onDrop={e => {
                          e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove("is-over");
                          const source=restDrag.current;
                          if(source) attempt(() => controls.quickRestAction(source.kind,actual.id,source.id));
                          restDrag.current=null; setDraggingRest(false);
                        }} />}
                      <button
                        key={p.id}
                        data-journey-slot={p.id}
                        data-complete={!!actual}
                        data-effective-count={actual ? tomatoWeight(actual, weights) : undefined}
                        data-active={running}
                        className={`journey-tomato${
                          actual ? " is-complete" : ""
                        }${running ? " is-active" : ""}`}
                        draggable={!actual && !running}
                        title={`${i + 1}段 · 第${j + 1}个 · ${
                          actual
                            ? `有效 ${formatEffective(tomatoWeight(actual, weights))} 个：` +
                              parseTitle(actual.task.title).name
                            : running
                            ? "进行中：" +
                              parseTitle(controls.active!.task.title)
                                .name
                            : p.task
                            ? parseTitle(p.task.title).name
                            : "未关联任务"
                        }`}
                        aria-label={`旅程第${i + 1}段第${j + 1}个番茄`}
                        onClick={() => open(p)}
                        onDragStart={(e) => {
                          if (
                            locked(shownPlan!, p, records, controls.active)
                          ) {
                            e.preventDefault();
                            return;
                          }
                          drag.current = p.id;
                          e.dataTransfer.setData("text/plain", p.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => (drag.current = null)}
                        onDragOver={(e) => {
                          if (drag.current || restDrag.current) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (restDrag.current) {
                            const source = restDrag.current;
                            attempt(() => {
                              if (!actual) throw Error("请拖到已完成番茄之前的空档");
                              controls.quickRestAction(source.kind,actual.id,source.id);
                            });
                            restDrag.current=null; setDraggingRest(false);
                          } else if (drag.current)
                            move(drag.current, s.id, p.id);
                          drag.current = null;
                        }}
                      >
                        {actual || running ? (
                          <span style={{ opacity: actual ? tomatoWeight(actual, weights) : 1 }}><LogoIcon
                            size={22}
                            tone={
                              actual
                                ? tomatoRecordTone(actual)
                                : "#e2ab52"
                            }
                          /></span>
                        ) : (
                          <JourneyOutline size={22} />
                        )}
                        {times?.start !== undefined && <small className="journey-time-corner"
                          data-time-kind="actual" title={`实际专注开始 ${journeyDetail(plan.day, times.start)}${actual?.endedAt ? ` · 结束 ${journeyDetail(plan.day,actual.endedAt)}` : ""}`}>
                          {journeyHour(plan.day, times.start)}
                        </small>}
                        {terminal && times?.start === undefined && times?.end !== undefined && <small className="journey-time-corner"
                          data-time-kind="actual" title={`实际专注结束 ${journeyDetail(plan.day, times.end)}`}>
                          {journeyHour(plan.day, times.end)}
                        </small>}
                        {futureTime && <small className="journey-time-corner"
                          data-time-kind={futureTime.kind}
                          title={`${futureTime.kind === "estimate" ? "预计" : "计划"}${terminal ? "结束" : "开始"} ${journeyDetail(plan.day, futureTime.at)}`}>
                          {journeyHour(plan.day, futureTime.at)}
                        </small>}
                      </button>
                      {actualAt(position)}
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="journey-rest">
                  {restActions(s).map((kind, n) => {
                    const key = `${s.id}:${n}`,
                      resting =
                        plan.resting === s.id &&
                        (plan.restingAction || `${s.id}:0`) === key;
                    if (!resting && !plan.passedActions.includes(key) && occupiedStages.has(s.id)) return null;
                    if (actualRests.some(event => event.presetKey === key && event.kind === kind)) return null;
                    return (
                      <button
                        key={key}
                        className={`journey-rest-button${
                          resting ? " is-ongoing" : plan.passedActions.includes(key)
                            ? " is-passed"
                            : ""
                        }`}
                        data-rest-kind={kind}
                        data-rest-state={resting ? "ongoing" : plan.passedActions.includes(key) ? "completed" : "planned"}
                        data-rest-index={n}
                        aria-label={`${resting ? "继续" : "休息"}：${
                          REST_LABELS[kind]
                        }`}
                        aria-pressed={resting}
                        disabled={!today}
                        title={
                          resting
                            ? `${REST_LABELS[kind]}中 · 点击结束并继续`
                            : `${REST_LABELS[kind]} · 点击按默认时长记录，可拖到番茄前补记`
                        }
                        draggable={today && (kind === "meal" || kind === "nap" || kind === "gym")}
                        onDragStart={e => { if (kind === "meal" || kind === "nap" || kind === "gym") dragRest(e,kind); }}
                        onDragEnd={() => { restDrag.current=null; setDraggingRest(false); }}
                        onContextMenu={e => { if (kind === "meal" || kind === "nap" || kind === "gym") { e.preventDefault(); setRestMenu(kind); } }}
                        onClick={() => kind === "meal" || kind === "nap" || kind === "gym" ? quick(kind) : toggleRest(s.id, n)}
                      >
                        <JourneyRestIcon kind={kind} lit={resting || plan.passedActions.includes(key)} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {error && plan && (
        <p className="journey-error" role="alert">
          {error}
        </p>
      )}
      {restEntry && createPortal(
        <div className="journey-overlay" onClick={() => setRestEntry(null)}>
          <section className="journey-dialog journey-rest-dialog" role="dialog" aria-modal="true"
            aria-label={`补记${ACTUAL_REST[restEntry.kind].label}`} onClick={e => e.stopPropagation()}>
            <div className="journey-dialog-heading"><h3>补记{ACTUAL_REST[restEntry.kind].label}</h3>
              <button className="btn-text" aria-label="关闭休息补记" onClick={() => setRestEntry(null)}>关闭</button></div>
            <p className="journey-note">{restEntry.start ? "默认从上一事件结束算起，可以调整起止时间。" : "未找到上一事件，请填写实际开始时间。"}</p>
            <label className="journey-label">开始时间<input aria-label="休息开始时间" type="datetime-local" step="1" value={restEntry.start}
              onChange={e => { setRestEntry({...restEntry,start:e.target.value}); setError(""); }} /></label>
            <label className="journey-label">结束时间<input aria-label="休息结束时间" type="datetime-local" step="1" value={restEntry.end}
              onChange={e => { setRestEntry({...restEntry,end:e.target.value}); setError(""); }} /></label>
            <p className="journey-note">时长 {Number.isFinite(restEntryTimes(restEntry).startedAt) && restEntryTimes(restEntry).endedAt > restEntryTimes(restEntry).startedAt
              ? restClock(restEntryTimes(restEntry) as RestEvent) : "—"}</p>
            {error && <p className="journey-error" role="alert">{error}</p>}
            <div className="journey-dialog-actions"><button className="btn-primary" onClick={() => attempt(() => {
              const times = restEntryTimes(restEntry);
              controls.saveRestBackfill(restEntry.kind,times.startedAt,times.endedAt);
              setRestEntry(null);
            })}>保存休息补记</button><button className="btn-text" onClick={() => setRestEntry(null)}>取消</button></div>
          </section>
        </div>,document.body)}
      {(selected || settings) &&
        createPortal(
          <div
            className="journey-overlay"
            onClick={() => {
              setEdit(null);
              setSettings(false);
            }}
          >
            <section
              className="journey-dialog"
              role="dialog"
              aria-modal="true"
              aria-label={settings ? "设置番茄旅程" : "旅程任务"}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="journey-dialog-heading">
                <h3>
                  {settings
                    ? `${today ? "今日" : "明日"}旅程设置`
                    : done[selected!.id]
                    ? "已完成番茄"
                    : current
                    ? "更换当前任务"
                    : "预设任务"}
                </h3>
                <button
                  className="btn-text"
                  aria-label="关闭旅程编辑"
                  onClick={() => {
                    setEdit(null);
                    setSettings(false);
                  }}
                >
                  关闭
                </button>
              </div>
              {settings ? (
                <JourneyTemplates
                  plan={plan!}
                  today={today}
                  activeToday={today && !!controls.active}
                  onApply={(t) => {
                    if (
                      !ref.current ||
                      ref.current.scope !== scope ||
                      ref.current.day !== day
                    )
                      throw Error(
                        "日期或任务来源已变化，请重新打开模板"
                      );
                    persist(
                      applyJourneyTemplate(
                        ref.current,
                        t,
                        records,
                        controls.active
                      )
                    );
                    setSettings(false);
                  }}
                />
              ) : (
                selected && (
                  <>
                    {done[selected.id] ? (
                      <p>
                        实际任务：
                        {parseTitle(done[selected.id].task.title).name}
                      </p>
                    ) : (
                      <>
                        <label className="journey-label">
                          这个番茄做什么？
                          <select
                            aria-label="预设番茄任务"
                            value={choice}
                            onChange={(e) => setChoice(e.target.value)}
                          >
                            <option value="">
                              自由番茄 · 暂不关联
                            </option>
                            {selected.task && (
                              <option value="__preset__">
                                保留预设：
                                {parseTitle(selected.task.title).name}
                              </option>
                            )}
                            {options.map((t) => (
                              <option key={t.id} value={t.id}>
                                {parseTitle(t.title).name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {selected.task &&
                          !resolveTask(selected.task, tasks, scope) && (
                            <p className="journey-note">
                              预设任务当前无可用日计划。可先保存预设，次日生成今日番茄后再开始；或选择其他任务。
                            </p>
                          )}
                        {!current && (
                          <label className="journey-label">
                            移动到
                            <select
                              aria-label="移动番茄到阶段"
                              value={destination}
                              onChange={(e) =>
                                setDestination(e.target.value)
                              }
                            >
                              {plan!.stages.map((s, i) => (
                                <option key={s.id} value={s.id}>
                                  第{i + 1}段 → {s.rest}
                                </option>
                              ))}
                            </select>
                            <button
                              className="btn-text"
                              onClick={() => {
                                move(selected.id, destination);
                                setEdit(null);
                              }}
                            >
                              移动
                            </button>
                          </label>
                        )}
                        <div className="journey-dialog-actions">
                          <button
                            className="btn-primary"
                            onClick={saveTask}
                          >
                            {current ? "更换任务" : "保存任务"}
                          </button>
                          {today && !controls.active && (
                            <button
                              className="btn-primary"
                              onClick={() =>
                                attempt(() => {
                                  const next = JSON.parse(
                                    JSON.stringify(ref.current)
                                  ) as Journey;
                                  next.stages
                                    .flatMap((s) => s.slots)
                                    .find(
                                      (s) => s.id === selected.id
                                    )!.task = selectedRef;
                                  const valid = persist(next);
                                  beginSlot(
                                    valid.stages
                                      .flatMap((s) => s.slots)
                                      .find(
                                        (s) => s.id === selected.id
                                      )!
                                  );
                                })
                              }
                            >
                              开始这个番茄
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )
              )}
              {error && (
                <p className="journey-error" role="alert">
                  {error}
                </p>
              )}
            </section>
          </div>,
          document.body
        )}
    </div>
  );
}
