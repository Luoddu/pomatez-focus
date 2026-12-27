import { ProjectCatalog } from "./projectCatalog";
import { focusStartTask, RESEARCH_CONTEXT } from "./focusStart";
import React, {
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { withTaskCredit, partialProgress, resumableFreeTasks } from "./partialTomato";
import { CounterContext } from "contexts/CounterContext";
import { DEFAULT_WEIGHTS, loadWeights, saveWeights, effectiveCount, effectiveWeekCount, effectiveToneRecords, TomatoWeights } from "./weights";
import { loadTimerPreferences, saveTimerPreferences, PREFERENCES_CHANGED } from "./preferences";
import { usePreferenceSync } from "./usePreferenceSync";
import PreferenceSyncSettings from "./components/PreferenceSyncSettings";
import {
  FocusSession,
  FocusTask,
  FocusQuadrant,
  FocusProject,
  Mood,
  ProjectType,
  timeParts,
  finishChoices,
} from "./session";
import {
  EditQueue,
  OutboxItem,
  PendingEdit,
  QuickTask,
  RemovePlan,
  isCapturedTask,
} from "./editQueue";
import { recolorSession } from "./classification.js";
import { Journey, journeyDay, readJourney, reconcileJourney, gymRestTarget } from "./journey.js";
import { createJourneyApi } from './journeyApi.js';
import { loadReviews, saveReviews } from "./reviewCache";
import {
  projectQuickTasks,
  quickRows,
  bindQuickTask,
  mergeQuickRows,
  validateQuickReceipt,
  removePlanRows,
} from "./quickTasks";
import {
  readTaskSnapshot,
  writeTaskSnapshot,
  taskDay,
} from "./taskSnapshot";
import QuadrantBoard from "./components/QuadrantBoard";
import { sameTask, projectLocalCompletion } from "./localBoard";
import { macPersonal, readMacTasks, updateMacTasks } from "./macLocalTasks";
import { readBoardLayout, saveBoardLayout, projectBoardLayout, moveBoardGroup, rebindBoardGroup, taskCategory, setTaskCategory, categoryApplies } from "./boardLayout";
import FocusTimer from "./components/FocusTimer";
import FocusCapture from "./components/FocusCapture";
import HomeNotes from "./components/HomeNotes";
import {addUnscheduledRows, HOME_NOTES_CHANGED, HomeNote, pinHomeNotes, readHomeNotes, retireHomeNote} from "./homeNotes";
import ReviewPanel from "./components/ReviewPanel";
import SettingsPanel, { FocusConfig } from "./components/SettingsPanel";
import HistoryPanel from "./components/HistoryPanel";
import { useScientificRest, ScientificRestReminder } from "./components/ScientificRest";
import MiniView from "./components/MiniView";
import StatsPanel from "./components/StatsPanel";
import { HarvestProgress } from "./components/HarvestSync";
import { historyChanges } from "./cloud";
import {
  api,
  clock,
  groupTasks,
  parseTitle,
} from "./components/shared";
import {
  beijingWeekStart,
  tomatoRecordTone,
} from "./week";
import { CompletionQueue } from "./completionQueue";
import { isDataNotReady, isRetryableQuickEdit, isRetryableRead, isRetryableRecordFailure, retryDelay } from "./dataReadyRetry";
import { QuietSync, LocalMutation } from "./quietSync";
import { SyncFailures } from "./syncFailures";
import { playTimeUp } from "./sound";
import {
  shouldGenerateSilently,
  silentGenerateNotice,
} from "./silentgen";
import "./focus.css";
import "./components/healthDiary.css";
import { readRefresh, writeRefresh, refreshDue, refreshAttempt, refreshFailed, nextRefreshDelay, refreshLabel, refreshBoundary, RefreshStamp } from "./dailyRefresh";
import { ActualRestKind, RestLog, readRestLog, writeRestLog, openRest, closeRest, startRest, completedBeforeRest, restBackfillWindow, backfillRest, quickRest, cancelRest } from "./restLog";

// 仅未连接飞书时使用的演示数据，方便离线演示与截图
const demo: FocusTask[] = [
  {
    id: "demo-fig-1",
    title: "整理项目方案 · 第 1 个番茄",
    source: "local",
    taskId: "demo-fig",
    quadrant: "iu",
    doneToday: 1,
    plannedToday: 3,
  },
  {
    id: "demo-fig-2",
    title: "整理项目方案 · 第 2 个番茄",
    source: "local",
    taskId: "demo-fig",
    quadrant: "iu",
    doneToday: 1,
    plannedToday: 3,
  },
  {
    id: "demo-paper-done",
    title: "回复工作邮件",
    source: "local",
    taskId: "demo-paper",
    quadrant: "iu",
    kind: "done",
    doneToday: 2,
    plannedToday: 2,
  },
  {
    id: "demo-metal-1",
    title: "阅读学习资料 · 第 1 个番茄",
    source: "local",
    taskId: "demo-metal",
    quadrant: "inu",
    doneToday: 0,
    plannedToday: 2,
  },
  {
    id: "demo-metal-2",
    title: "阅读学习资料 · 第 2 个番茄",
    source: "local",
    taskId: "demo-metal",
    quadrant: "inu",
    doneToday: 0,
    plannedToday: 2,
  },
  {
    id: "demo-video-1",
    title: "整理待办事项 · 第 1 个番茄",
    source: "local",
    taskId: "demo-video",
    quadrant: "uni",
    doneToday: 0,
    plannedToday: 1,
  },
  {
    id: "demo-wechat-1",
    title: "整理个人笔记 · 第 1 个番茄",
    source: "local",
    taskId: "demo-wechat",
    quadrant: "unu",
    doneToday: 0,
    plannedToday: 1,
  },
  {
    id: "demo-split-1",
    title: "规划下一周任务 · 第 1 个番茄",
    source: "local",
    taskId: "demo-split",
    doneToday: 0,
    plannedToday: 1,
  },
];
// ?demoTasks=iu:17,inu:2x8,unu:1x8d3 仅供截图脚本构造象限分布场景（不连飞书时生效）。
// 语法 quadrant:任务数[x每任务番茄数[d已完成数]]；每 5 个任务掺一个长名字，
// 验证双列下长任务名仍省略号截断
const demoOverride = (): FocusTask[] | null => {
  const spec = new URLSearchParams(window.location.search).get(
    "demoTasks"
  );
  if (!spec) return null;
  const out: FocusTask[] = [];
  for (const part of spec.split(",")) {
    const match = part.match(/^(\w+):(\d+)(?:x(\d+)(?:d(\d+))?)?$/);
    if (!match) continue;
    const quadrant = match[1] as FocusTask["quadrant"];
    const taskCount = Number(match[2]);
    const plannedEach = Number(match[3] || 1);
    const doneEach = Number(match[4] || 0);
    for (let i = 1; i <= taskCount; i++) {
      const name =
        i % 5 === 0
          ? `截图任务 ${quadrant}-${i}：一个名字特别特别长需要在双列排布里仍然被省略号截断的示例任务`
          : `截图任务 ${quadrant}-${i}`;
      for (let p = 1; p <= plannedEach; p++)
        out.push({
          id: `shot-${quadrant}-${i}-${p}`,
          title: `${name} · 第 ${p} 个番茄`,
          source: "local",
          taskId: `shot-${quadrant}-${i}`,
          quadrant,
          kind: p <= doneEach ? "done" : undefined,
          doneToday: doneEach,
          plannedToday: plannedEach,
        });
    }
  }
  return out;
};
const demoTasks = demoOverride() || demo;
// 演示历史记录（[几天前, 当日番茄数]）：仅内存态展示，不写 localStorage，
// 让离线 demo 的月历有色阶、番茄地进入挂果阶段；连接飞书后完全不使用
const demoHistory = (): FocusSession[] => {
  const days: [number, number][] = [
    [0, 2],
    [1, 1],
    [3, 3],
    [4, 2],
    [6, 1],
    [7, 4],
    [8, 2],
    [10, 5],
    [11, 1],
    [13, 2],
    [14, 6],
    [15, 3],
    [17, 2],
    [18, 1],
    [20, 4],
    [21, 9],
    [22, 2],
    [24, 1],
    [25, 3],
    [27, 2],
    [28, 5],
    [29, 1],
    [31, 2],
    [32, 4],
    [33, 1],
  ];
  return days.map(([ago, count]) => {
    const started = new Date();
    started.setDate(started.getDate() - ago);
    // 近 7 天放上午、更早的放晚间：滚动窗口口径下统计页任何星期几打开
    // 都能确定性看到「产出重心从晚间移到上午」（近 7 天 vs 近 28 天）
    started.setHours(ago < 7 ? 10 : 20, 30, 0, 0);
    return {
      id: `demo-rec-${ago}`,
      task: demo[ago % demo.length],
      startedAt: started.getTime(),
      endedAt: started.getTime() + count * 1500 * 1000,
      plannedSeconds: 1500,
      elapsedSeconds: count * 1500,
      acceptedSeconds: count * 1500,
      completedCount: count,
      status: "saved",
      sync: "local",
    };
  });
};
const withActualGym = (plan: Journey, log: RestLog | null) => ({...plan,
  passedActions:[...plan.passedActions, ...(log?.scope === plan.scope ? log.events.filter(e =>
    e.kind === "gym" && e.presetKey && journeyDay(e.startedAt) === plan.day).map(e => e.presetKey!) : [])]});


export default function FocusApp() {
  const [weightState, setWeightState] = useState(() => {
    try { return { value: loadWeights(localStorage), error: "" }; }
    catch (e) { return { value: { ...DEFAULT_WEIGHTS }, error: (e as Error).message }; }
  });
  const weights = weightState.value;
  const persistWeights = (value: TomatoWeights) => {
    const saved = saveWeights(localStorage, value);
    setWeightState({ value: saved, error: "" });
    window.dispatchEvent(new Event(PREFERENCES_CHANGED));
  };
  const timer = useContext(CounterContext);
  const [tasks, setTasks] = useState<FocusTask[]>(() =>
      api() ? [] : demoTasks
    ),
    [selected, setSelected] = useState("");
  const [loadingTasks, setLoadingTasks] = useState(() => !!api());
  const [connectionReady, setConnectionReady] = useState(() => !api());
  const taskScope = useRef<string | null>(null);
  const cacheWarningShown = useRef(false);
  const [timerPreferences, setTimerPreferences] = useState(() => {
    try { return loadTimerPreferences(localStorage); } catch { return {focusMinutes:25,restMinutes:5}; }
  });
  const minutes = timerPreferences.focusMinutes;
  const [timerPreferenceError,setTimerPreferenceError]=useState("");
  const setTimerPreference = (value: any) => {
    try { setTimerPreferences(saveTimerPreferences(localStorage,value));setTimerPreferenceError("");window.dispatchEvent(new Event(PREFERENCES_CHANGED)); }
    catch(e){setTimerPreferenceError((e as Error).message);}
  };
  const setMinutes = (value:number) => setTimerPreference({...timerPreferences,focusMinutes:value});
  const [compact, setCompact] = useState(false),
    [pinned, setPinned] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false),
    [statsOpen, setStatsOpen] = useState(false),
    [connected, setConnected] = useState(false),
    [sourceKey, setSourceKey] = useState<string | null>(null),
    [todayCount, setTodayCount] = useState<number | null>(null),
    [quadrantField, setQuadrantField] = useState<string | null>(null);
  const preferenceSync = usePreferenceSync(sourceKey,connected);
  useEffect(()=>{
    const reload=()=>{
      try{setWeightState({value:loadWeights(localStorage),error:""});setTimerPreferences(loadTimerPreferences(localStorage));setTimerPreferenceError("");}
      catch(e){setTimerPreferenceError((e as Error).message);}
    };
    window.addEventListener(PREFERENCES_CHANGED,reload);
    return ()=>window.removeEventListener(PREFERENCES_CHANGED,reload);
  },[]);
  // 右下角浮出 toast：信息 3 秒自消；需要处理的错误常驻、带关闭 ×
  const [toast, setToast] = useState<{
    id: number;
    text: string;
    kind: "info" | "error";
  } | null>(null);
  const toastSeq = useRef(0);
  const notify = (text: string, kind: "info" | "error" = "info") =>
    setToast({ id: ++toastSeq.current, text, kind });
  const [busy, setBusy] = useState(false),
    [generating, setGenerating] = useState(false),
    [silentGenerating, setSilentGenerating] = useState(false),
    [accepted, setAccepted] = useState("25"),
    [completed, setCompleted] = useState(0),
    [completedTouched, setCompletedTouched] = useState(false),
    [reviewMood, setReviewMood] = useState<Mood | null>(null),
    [localTitle, setLocalTitle] = useState("");
  const [config, setConfig] = useState<FocusConfig>({
    appId: "",
    appSecret: "",
    baseUrl: "",
    planTable: "专注记录",
    dateField: "计划日",
    taskField: "任务",
    completedField: "已完成",
    quadrantField: "",
  });
  const [completionQueue] = useState(
    () => new CompletionQueue(localStorage)
  );
  const [queueRevision, setQueueRevision] = useState(0);
  useEffect(
    () =>
      completionQueue.subscribe(() => setQueueRevision((n) => n + 1)),
    [completionQueue]
  );
  const queued = completionQueue.entries.filter(
    (e) => e.sourceKey === sourceKey && e.state !== "done"
  );
  const queueFailed = queued.filter((e) => e.state === "failed");
  const refreshSequence = useRef(0);
  const syncing = useRef(false);
  const [failedRecordWrites] = useState(() => new SyncFailures(localStorage));
  const classifyRequested = useRef(new Set<string>());
  const manualSyncRequested = useRef(new Set<string>());
  const historyRetry = useRef(new Set<string>());
  const historyReads = useRef(new Map<string,{again:boolean;force:boolean}>());
  const lastHistoryRead = useRef(new Map<string,number>());
  const [historyStatus,setHistoryStatus] = useState<(HarvestProgress & {source:string}) | null>(null);
  const retryAttempts = useRef(new Map<string, number>());
  const initialHistorySource = useRef<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [harvestProgress, writeHarvestProgress] =
    useState<(HarvestProgress & {source:string|null}) | null>(null);
  const setHarvestProgress = (progress:HarvestProgress) => writeHarvestProgress({...progress,source:sourceKey});
  const [editQueue] = useState(() => new EditQueue(localStorage));
  const [captureTitle,setCaptureTitle]=useState("");
  const [editRevision, setEditRevision] = useState(0);
  useEffect(
    () => editQueue.subscribe(() => setEditRevision((n) => n + 1)),
    [editQueue]
  );
  const outbox = editQueue.entries.filter(
    (e) => e.sourceKey === sourceKey
  );
  const [quietSync] = useState(() => new QuietSync(localStorage));
  const [quietRevision, setQuietRevision] = useState(0);
  useEffect(() => quietSync.subscribe(() => setQuietRevision(n => n + 1)), [quietSync]);
  const collectMutations = (): LocalMutation[] => [
    ...timer.getSnapshot().records.filter(r => !r.cloudSynced).map(r => {
      const source = r.task.source === "feishu" ? r.task.sourceKey || "local" : sourceKey || "local";
      return { key: `record:${r.id}`, source, value: JSON.stringify([
        r.startedAt,r.endedAt,r.acceptedSeconds,r.completedCount,r.revision,r.colorRevision]) };
    }),
    ...editQueue.entries.map(e => ({ key: `edit:${e.sourceKey}:${e.id}`, source: e.sourceKey,
      value: JSON.stringify([e.kind,isCapturedTask(e),(e.payload as PendingEdit).after]) })),
    ...completionQueue.entries.filter(e => e.state !== "done").map(e => ({
      key: `complete:${e.sourceKey}:${e.planId}`, source: e.sourceKey, value: e.planId })),
  ];
  // Receipt/progress changes remove work but never restart the user's quiet window.
  useEffect(() => { if (connectionReady) quietSync.observe(collectMutations()); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timer.records, editRevision, queueRevision, sourceKey, connectionReady]);
  const syncAllowed = () => {
    quietSync.observe(collectMutations()); // also check fresh intents between in-flight writes
    return !!sourceKey && quietSync.allowed(sourceKey);
  };
  useEffect(() => {
    if (!sourceKey || !connected) return;
    const delay = quietSync.remaining(sourceKey);
    if (delay === null || delay <= 0) return;
    const wake = setTimeout(() => setQuietRevision(n => n + 1), Math.min(delay,2147483647));
    return () => clearTimeout(wake);
  }, [sourceKey, connected, quietRevision, quietSync]);
  useEffect(() => {
    const wake = () => setQuietRevision(n => n + 1);
    window.addEventListener("focus",wake);
    const unsubscribe = api()?.onSuspend?.(wake);
    return () => { window.removeEventListener("focus",wake); unsubscribe?.(); };
  }, []);
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const [boardRevision, setBoardRevision] = useState(0);
  const boardScope = !connectionReady ? null : connected ? sourceKey : "local";
  const macLocal = macPersonal && boardScope === "local";
  const boardLayout = useMemo(
    () => readBoardLayout(localStorage, boardScope),
    // Successful preference writes invalidate this cache; ticking seconds do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardScope, boardRevision]
  );
  const boardDayStart = new Date().setHours(0, 0, 0, 0);
  const baseBoardTasks = useMemo(() => completionQueue.project(
    projectQuickTasks(tasks, editQueue.entries.filter(e => e.sourceKey === sourceKey && !isCapturedTask(e)), sourceKey, boardDayStart), sourceKey
  // Queue revisions trigger projection; elapsed-second renders do not touch storage/sorting.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [tasks, sourceKey, editRevision, queueRevision, boardDayStart]);
  // Queue contents mutate behind a stable owner; its published revision invalidates this projection.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const localRecords = useMemo(() => timer.records.map(r=>editQueue.project(r,sourceKey)), [timer.records,editRevision,sourceKey,editQueue]);
  const boardTasks = useMemo(() => projectBoardLayout(projectLocalCompletion(baseBoardTasks, localRecords, boardDayStart), boardLayout), [baseBoardTasks, localRecords, boardDayStart, boardLayout]);
  const [noteRevision, setNoteRevision] = useState(0);
  useEffect(() => {
    const changed = (event:Event) => {
      if ((event as CustomEvent).detail === sourceKey) setNoteRevision(n=>n+1);
    };
    window.addEventListener(HOME_NOTES_CHANGED, changed);
    return () => window.removeEventListener(HOME_NOTES_CHANGED, changed);
  }, [sourceKey]);
  const retained = useMemo(() => {
    const notes:HomeNote[] = [];
    if (sourceKey) {
      try { notes.push(...readHomeNotes(sourceKey)); } catch { /* The capture toolbar reports storage errors. */ }
    }
    const pendingIds = new Map<string,string>();
    const hidden = new Set(completionQueue.entries.filter(e=>e.sourceKey===sourceKey && e.wholeTask && e.state!=="failed").map(e=>e.task.taskId));
    for (const e of editQueue.entries) {
      const q=e.payload as QuickTask;
      if(e.sourceKey!==sourceKey || e.kind!=="task" || q.capture || !q.keepOnHome) continue;
      const id=e.taskRows?.[0]?.taskId || "quick-"+q.id;
      pendingIds.set(id,q.id);
      if(q.finishOnBind) hidden.add(id);
      else notes.push({id,title:q.title,day:q.day,quadrant:q.quadrant});
    }
    const visible=notes.filter(n=>!hidden.has(n.id));
    return {visible,ids:new Set(visible.map(n=>n.id)),pendingIds,hidden};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey,noteRevision,editRevision,queueRevision]);
  const quadrantTasks = useMemo(() => !sourceKey ? boardTasks : projectBoardLayout(
    addUnscheduledRows(boardTasks.filter(t=>!retained.hidden.has(t.taskId)),sourceKey,retained.visible),boardLayout
  ), [boardTasks,retained,sourceKey,boardLayout]);
  const boardTasksRef = useRef(quadrantTasks);
  boardTasksRef.current = quadrantTasks;
  const moveBoard = (key: string, quadrant: FocusQuadrant, target?: string, after?: boolean) => {
    if (!boardScope || timer.blocked) return;
    try {
      const latest = readBoardLayout(localStorage, boardScope);
      const next = moveBoardGroup(boardTasksRef.current, latest, boardScope, key, quadrant, target, after);
      saveBoardLayout(localStorage, next);
      quietSync.touch(boardScope);
      setBoardRevision(n => n + 1);
    } catch (e: any) { notify(e.message || "看板安排未能保存", "error"); }
  };
  const editingIds = outbox
    .filter((e) => e.kind === "edit" || e.kind === "color")
    .map((e) => (e.payload as PendingEdit).before.id);
  const [demoSeed, setDemoSeed] = useState(demoHistory);
  const [dayReviews, setDayReviews] = useState<Record<string, string>>(
    {}
  );
  const [reviewState, setReviewState] = useState<
    "loading" | "loaded" | "error"
  >("loading");
  const reviewSource = useRef(sourceKey);
  reviewSource.current = sourceKey;
  const refreshReviews = async () => {
    const source = sourceKey;
    if (!source || !api()?.dailyReviews) return;
    try {
      const reply = await api().dailyReviews();
      if (reviewSource.current !== source) return;
      if (reply.sourceKey !== source) throw Error("复盘所属飞书表不符");
      setDayReviews(saveReviews(localStorage, source, reply.summaries));
      setReviewState("loaded");
    } catch {
      if (reviewSource.current === source) setReviewState("error");
    }
  };
  useEffect(() => {
    setDayReviews({});
    setReviewState(
      api() ? (sourceKey ? "loading" : "error") : "loaded"
    );
    if (!sourceKey) return;
    try {
      setDayReviews(loadReviews(localStorage, sourceKey));
    } catch {}
    refreshReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);
  const active = timer.active,
    parts = active ? timeParts(active) : null;
  const pending = timer.records.filter((r) => r.sync === "pending");
  const historyPending = timer.records.filter(
    (r) =>
      !r.cloudSynced &&
      (r.task.source === "local" || r.task.sourceKey === sourceKey)
  );
  // Demo 模式把内存态演示记录叠在真实记录后展示；接入飞书后只用真实记录
  const shownRecords = useMemo(() => api() ? localRecords : [...localRecords,...demoSeed], [localRecords,demoSeed]);
  const totalTomatoes = useMemo(
    () =>
      shownRecords
        .filter((r) => r.status === "saved")
        .reduce((n, r) => n + (r.completedCount || 0), 0),
    [shownRecords]
  );
  // 番茄园周制：北京时间周一起算的本周完成数驱动田里生长；
  // ?farmNow=<ms> 仅供设计稿/截图脚本 mock 时刻（天空与周窗口同口径）
  const farmNow = useMemo(() => {
    const v = new URLSearchParams(window.location.search).get(
      "farmNow"
    );
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, []);
  // ?genMock=1 仅供设计稿/截图脚本：不连飞书，本地按真实阶段顺序模拟推进
  const genMock = useMemo(
    () =>
      new URLSearchParams(window.location.search).get("genMock") ===
      "1",
    []
  );
  // 生成进度：主进程各阶段的真实事件经 preload 桥推到这里
  const [genStage, setGenStage] = useState<{
    stage: string;
    done?: number;
    total?: number;
    text?: string;
  } | null>(null);
  const genActive = useRef(false);
  const dayReadTried = useRef("");
  const [dailyRefresh, setDailyRefresh] = useState<{ source: string | null; stamp: RefreshStamp | null; error?: boolean }>({ source: null, stamp: null });
  useEffect(() => {
    if (!sourceKey) { setDailyRefresh({ source: null, stamp: null }); return; }
    try { setDailyRefresh({ source: sourceKey, stamp: readRefresh(localStorage, sourceKey) }); }
    catch (e: any) { setDailyRefresh({ source: sourceKey, stamp: null, error: true }); notify(e.message, "error"); }
  }, [sourceKey]);
  useEffect(() => {
    if (!api() || !api().onGenerateProgress) return;
    return api().onGenerateProgress((p: any) => {
      if (genActive.current) setGenStage(p);
    });
  }, []);
  useEffect(() => {
    if (!genStage || !["done", "error"].includes(genStage.stage))
      return;
    const timeout = setTimeout(() => setGenStage(null), 3000);
    return () => clearTimeout(timeout);
  }, [genStage]);
  const GEN_STAGE_TEXT: Record<string, string> = {
    connect: "正在连接飞书…",
    tasks: "正在读取任务…",
    records: "正在读取专注记录…",
    plan: "正在规划今日番茄…",
    verify: "正在回读校验…",
    refresh: "正在刷新看板…",
    error: "更新失败，点击重试",
  };
  const genStageText = genStage
    ? genStage.text ||
      (genStage.stage === "write"
        ? `正在写入 ${genStage.done}/${genStage.total}…`
        : GEN_STAGE_TEXT[genStage.stage] || "正在生成…")
    : "";
  // Stage-weight estimate, not elapsed time. Never finish before refresh resolves.
  const genPercent = !genStage
    ? 0
    : genStage.stage === "write"
    ? 55 +
      Math.round(
        30 *
          Math.min(
            1,
            Math.max(
              0,
              (genStage.done || 0) / Math.max(1, genStage.total || 1)
            )
          )
      )
    : (
        {
          connect: 8,
          tasks: 22,
          records: 38,
          plan: 52,
          verify: 90,
          refresh: 96,
          done: 100,
          error: 0,
        } as Record<string, number>
      )[genStage.stage] ?? 8;
  const weeklyTomatoes = useMemo(
    () => effectiveWeekCount(shownRecords, farmNow ?? Date.now(), weights),
    [shownRecords, farmNow, weights]
  );
  // 田里果实显示本周项目色；果筐总数仍是累计收获，最多 21 颗可见果实
  // 显示最近收获的项目色，避免旧颜色长期占据整个果筐。
  const weekTones = useMemo(
    () => effectiveToneRecords(shownRecords.filter(r => r.startedAt >= beijingWeekStart(farmNow ?? Date.now()) && r.startedAt < beijingWeekStart(farmNow ?? Date.now()) + 7 * 86400000), weights, 64).map(tomatoRecordTone),
    [shownRecords, farmNow, weights]
  );
  const pileTones = useMemo(
    () => effectiveToneRecords(shownRecords, weights, 21).map(tomatoRecordTone),
    [shownRecords, weights]
  );
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (e: any) {
      notify(e.message || "操作失败，请稍后重试", "error");
    } finally {
      setBusy(false);
    }
  };
  const refresh = async () => {
    if (!api()) return;
    const sequence = ++refreshSequence.current;
    setLoadingTasks(true);
    try {
      const status = await api().status();
      if (sequence !== refreshSequence.current) return;
      setConnected(status.configured);
      setSourceKey(status.sourceKey || null);
      setConnectionReady(true);
      if (status.configured) {
        const day = taskDay();
        const scope = `${status.sourceKey}|${day}`;
        if (taskScope.current !== scope) {
          taskScope.current = scope;
          const cached = readTaskSnapshot(
            localStorage,
            status.sourceKey
          );
          setTasks(cached || []);
          setTodayCount(cached?.length ?? null);
          setSelected("");
        }
        const rows: FocusTask[] = await api().today();
        if (sequence !== refreshSequence.current) return;
        if (day !== taskDay()) {
          setTasks([]);
          setSelected("");
          taskScope.current = null;
          return;
        }
        // Persist before retiring acknowledged completion intents. A restart must
        // never revive a completed chip from an older snapshot.
        const cached = writeTaskSnapshot(
          localStorage,
          status.sourceKey,
          rows
        );
        if (!cached && !cacheWarningShown.current) {
          cacheWarningShown.current = true;
          notify(
            "任务已加载，但未能保存启动缓存；下次打开仍需联网读取。",
            "error"
          );
        }
        setTasks(rows);
        if (cached) completionQueue.reconcile(status.sourceKey, rows);
        setTodayCount(rows.length);
        // 默认不预选；刷新只保留仍然存在的选中
        setSelected((previous) =>
          projectQuickTasks(
            rows,
            editQueue.entries,
            status.sourceKey
          ).some((t) => t.id === previous)
            ? previous
            : ""
        );
        // today() 完成四象限探测后重读 status，拿到命中结果
        const after = await api().status();
        if (sequence !== refreshSequence.current) return;
        if (after.sourceKey !== status.sourceKey) throw Error("任务来源已变化，请重新刷新");
        setQuadrantField(after.quadrantField ?? null);
      } else {
        // Demo tasks are only appropriate once local mode is confirmed.
        taskScope.current = null;
        if (macPersonal) {
          setTasks([]);
          setTasks(readMacTasks(localStorage));
        } else setTasks((previous) =>
          previous.length && previous.every((t) => t.source === "local")
            ? previous
            : demoTasks
        );
      }
      return status.configured ? status.sourceKey : null;
    } finally {
      if (sequence === refreshSequence.current) setLoadingTasks(false);
    }
  };
  useEffect(() => {
    run(refresh);
    if (api())
      api()
        .windowState()
        .then((state: { compact: boolean; pinned: boolean }) => {
          setCompact(state.compact);
          setPinned(state.pinned);
        })
        .catch(() =>
          notify("无法读取窗口状态，请重试切换小窗。", "error")
        );
    // One read at launch; subsequent refreshes are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (active?.status === "review") {
      const { base } = timeParts(active);
      setAccepted((Math.floor(base) / 60).toFixed(2));
      // 按分钟/番茄时长自动预填完成番茄数（floor）；用户点过快选后停止跟随
      setCompleted(
        Math.min(
          100,
          Math.max(0, Math.floor((base + partialProgress(active.task,active.plannedSeconds).credit + 1e-7) / (active.task.goalSeconds || active.plannedSeconds)))
        )
      );
      setCompletedTouched(false);
      // 进入新的结束确认页时感受重置为未选（可选，不强制）
      setReviewMood(null);
      windowMode(false, false);
    }
    // Initialize once when entering review; elapsed/pin renders must not reset the user's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, active?.status]);
  const handleAccepted = (value: string) => {
    setAccepted(value);
    if (active && !completedTouched) {
      const auto = Math.floor(
        (Number(value)*60 + partialProgress(active.task,active.plannedSeconds).credit + 1e-7) / (active.task.goalSeconds || active.plannedSeconds)
      );
      setCompleted(
        Number.isFinite(auto) ? Math.min(100, Math.max(0, auto)) : 0
      );
    }
  };
  const handleCompleted = (value: number) => {
    setCompletedTouched(true);
    setCompleted(value);
  };
  const writeSession = async (record:FocusSession, source:string) => {
    const writeAndSave = async (verifyOnly=false) => {
      const receipt = await api().sync(verifyOnly ? {...record,verifyCompletionOnly:true} : record);
      timer.markSynced(record.id, receipt);
      return receipt;
    };
    if (record.syncTarget === "plan" && (record.completedCount || 0) > 1 && record.task.planId && record.task.taskId) {
      return failedRecordWrites.withCompletionCheck(source,record,async verifyOnly => {
        const receipt = await writeAndSave(verifyOnly);
        if (timer.getSnapshot().records.find(r => r.id === record.id)?.sync !== "synced")
          throw Error("已尝试标记后续番茄，最终回读未能确认。请核对对应计划行后再手动同步。");
        return receipt;
      });
    }
    return writeAndSave();
  };
  const pullHistory = async (source:string,force:boolean,changed:boolean,refreshBoard=true) => {
    const activeRead=historyReads.current.get(source);
    if(activeRead) {
      activeRead.again ||= changed || force;
      activeRead.force ||= force;
      return;
    }
    const read={again:false,force:false};
    historyReads.current.set(source,read);
    lastHistoryRead.current.set(source,Date.now());
    setHistoryStatus({source,state:"busy",percent:0,historyOnly:true,text:"正在后台刷新历史"});
    try {
      do {
        read.again=false;
        historyRetry.current.delete(source);
        const before=new Map(timer.getSnapshot().records.map(r=>[r.id,r]));
        const full=force || read.force;
        force=false; read.force=false;
        const remote=await api().history(full);
        if(reviewSource.current!==source) return;
        if(remote.sourceKey!==source) throw Error("回读结果所属飞书表不符");
        const {incoming,missing}=historyChanges(before,timer.getSnapshot().records,source,remote);
        timer.mergeCloud(incoming,source,missing);
        setHistoryStatus(remote.missing ? {source,percent:0,state:"error",historyOnly:true,text:`还有 ${remote.missing} 条旧专注缺少完整明细`} : null);
      } while(read.again && reviewSource.current===source);
      if(refreshBoard && reviewSource.current===source) {
        await refreshReviews();
        if(reviewSource.current===source) await refresh();
      }
    } catch(e:any) {
      if(reviewSource.current!==source) return;
      if(isDataNotReady(e.message) || isRetryableRead(e.message) || /历史(?:记录目录已变化|明细版本暂时落后于目录)，请重新读取$/.test(e.message || "")) historyRetry.current.add(source);
      setHistoryStatus({source,percent:0,state:"error",historyOnly:true,text:`回读飞书成果失败：${e.message || "请重试"}`});
    } finally {
      historyReads.current.delete(source);
      if(read.again && reviewSource.current===source) void pullHistory(source,read.force,false);
    }
  };
  const pollHistory=useRef<()=>void>(()=>{});
  pollHistory.current=()=>{
    if(!connected || !sourceKey || timer.blocked || document.hidden || syncing.current ||
       historyReads.current.has(sourceKey) || historyRetry.current.has(sourceKey) ||
       !quietSync.allowed(sourceKey) || Date.now()-(lastHistoryRead.current.get(sourceKey)||0)<300000) return;
    void pullHistory(sourceKey,false,false,false);
  };
  useEffect(()=>{
    const poll=()=>pollHistory.current();
    const handle=window.setInterval(poll,300000);
    window.addEventListener("focus",poll);
    return ()=>{window.clearInterval(handle); window.removeEventListener("focus",poll);};
  },[]);
  const sync = async () => {
    if (
      !connected ||
      !sourceKey ||
      syncing.current ||
      genActive.current ||
      !api() ||
      timer.blocked ||
      editQueue.running ||
      editQueue.entries.some(
        (e) => e.sourceKey === sourceKey && e.state === "pending" && !isCapturedTask(e)
      ) ||
      completionQueue.running
    )
      return;
    if (timer.getSnapshot().records.some(r => !r.cloudSynced && !r.task.quickTask &&
      (r.task.source === "local" || r.task.sourceKey === sourceKey)) && !syncAllowed()) return;
    syncing.current = true;
    initialHistorySource.current = sourceKey;
    const classify = classifyRequested.current.has(sourceKey);
    setSyncBusy(true);
    setHarvestProgress({
      percent: 3,
      text: "正在核对本机成果",
      state: "busy",
    });
    const failures: string[] = [];
    const remainingFailures = () => [...failedRecordWrites.messages(sourceKey,timer.getSnapshot().records),...failures];
    const attempted = new Set<string>();
    const eligible = (r: FocusSession) =>
      !r.task.quickTask && !r.cloudSynced &&
      !failedRecordWrites.has(sourceKey,r) &&
      (r.task.source === "local" || r.task.sourceKey === sourceKey);
    let finishedRecordPass = false;
    let phase = "核对本机备份";
    try {
      if (timer.getSnapshot().records.some(eligible))
        await api().backupHistory(timer.getSnapshot());
      let complete = 0;
      let interrupted = false;
      const progress = (text: string, phase: number) => {
        const total = Math.max(
          1,
          complete + timer.getSnapshot().records.filter(eligible).length
        );
        setHarvestProgress({
          percent: Math.min(82, 5 + (77 * (complete + phase)) / total),
          text,
          state: "busy",
        });
      };
      do {
        for (let record of [...timer.getSnapshot().records]
          .filter(eligible)
          .reverse()) {
          if (!syncAllowed()) { interrupted = true; break; }
          if (attempted.has(record.id)) continue;
          attempted.add(record.id);
          let recordPhase = record.sync === "pending" ? "写回番茄记录" : "共享专注明细";
          try {
            let receipt: any;
            if (record.sync === "pending") {
              progress("正在写回原番茄 · 已收成果保留本机", 0.1);
              receipt = await writeSession(record,sourceKey);
              record = {
                ...record,
                sync: "synced",
                ...(receipt?.completionOwnedPlanIds
                  ? {
                      completionOwnedPlanIds:
                        receipt.completionOwnedPlanIds,
                    }
                  : {}),
                ...(receipt?.planId
                  ? { syncedPlanId: receipt.planId }
                  : {}),
              };
            }
            if (!syncAllowed()) { interrupted = true; break; }
            recordPhase = "共享专注明细";
            progress("正在共享专注明细", 0.55);
            const archived = await api().archiveHistory(record);
            timer.mergeCloud([archived], sourceKey);
            complete++;
            progress(`已共享 ${complete} 条 · 正在核对下一步`, 0);
            // 确认 N 个番茄的多行完成可能部分失败：会话本体已同步，
            // 未成的行号单独提示，可右键 chip 补标或到飞书核对
            const failedRows = receipt?.completion?.failed;
            if (failedRows?.length)
              failures.push(
                `「${
                  parseTitle(record.task.title).name
                }」第 ${failedRows
                  .map((f: any) => f.sequence)
                  .join("、")} 个番茄未能标记完成：${
                  failedRows[0].reason
                }`
              );
          } catch (e: any) {
            const time = (value:number) => new Date(value).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false});
            failedRecordWrites.add(sourceKey,record,
              `${time(record.startedAt)}–${time(record.endedAt!)}「${parseTitle(record.task.title).name}」${recordPhase}失败：${e.message || "未返回错误原因"}`);
          }
        }
      } while (syncAllowed() &&
        timer
          .getSnapshot()
          .records.some((r) => eligible(r) && !attempted.has(r.id))
      );
      if (interrupted || (classify && !syncAllowed())) {
        const errors = remainingFailures();
        setHarvestProgress({percent:100,text:"改动已保存 · 安静5分钟后继续同步",state:errors.length?"error":"done",errors});
        return;
      }
      finishedRecordPass = true;
      let classified = 0;
      if (classify && api().classifyHistory) {
        phase = "核对旧记录分类";
        setHarvestProgress({percent:83,text:"正在核对旧记录分类",state:"busy"});
        classifyRequested.current.delete(sourceKey);
        try {
          const result = await api().classifyHistory();
          classified = result.classified;
          if (result.skipped)
            failures.push(
              `${result.skipped} 条旧记录的项目关联不完整或与原记录不符，暂保持浅灰色。`
            );
        } catch (e: any) {
          failures.push(`旧番茄分类未完成：${e.message || "请重试"}`);
        }
      }
      void pullHistory(sourceKey,classify,complete>0 || manualSyncRequested.current.has(sourceKey));
      const errors = remainingFailures();
      if (manualSyncRequested.current.delete(sourceKey)) notify(
        errors.length
          ? `已同步可处理的成果，仍有待处理项：${errors[0]}`
          : classified
          ? `已同步，并为 ${classified} 条旧记录补上项目颜色。`
          : timer.getSnapshot().records.some(r=>!r.cloudSynced && (r.task.source==="local" || r.task.sourceKey===sourceKey))
          ? "尚有记录待核对，历史正在后台刷新。" : "专注成果已同步，历史正在后台刷新。",
        errors.length ? "error" : "info"
      );
      setHarvestProgress(
        errors.length
          ? {
              percent: 93,
              text: "部分成果待处理 · 本机记录保留",
              state: "error",
              errors,
            }
          : {
              percent: 100,
              text: complete
                ? "成果已收篮 · 已核对飞书"
                : "云端成果已核对",
              state: "done",
            }
      );
    } catch (e: any) {
      const errors = [...remainingFailures(),`${phase}失败：${e.message || "未返回错误原因"}`];
      setHarvestProgress({
        percent: 0,
        text: "暂未完成同步 · 本机成果保留",
        state: "error",
        errors,
      });
      if (manualSyncRequested.current.delete(sourceKey)) notify(`${phase}失败：${e.message || "未返回错误原因"}`, "error");
    } finally {
      syncing.current = false;
      setSyncBusy(false);
      // A queue change or quiet-window wake during readback saw the sync lock.
      // Only wake for new, still eligible work; failed writes keep their own retry policy.
      if (reviewSource.current !== sourceKey ||
          (finishedRecordPass && timer.getSnapshot().records.some(r => !attempted.has(r.id) && eligible(r)))) {
        setQuietRevision(n => n + 1);
      }
    }
  };
  const pendingIds = timer.records
    .filter(
      (r) =>
        !r.cloudSynced && !r.task.quickTask && !!sourceKey && !failedRecordWrites.has(sourceKey,r) &&
        (r.task.source === "local" || r.task.sourceKey === sourceKey)
    )
    .map((r) => `${r.id}:${r.sync}:${r.task.planId || ""}`)
    .join(",");
  const retryEdits = !editQueue.storageError && outbox.some(e => e.state === "failed" && isRetryableQuickEdit(e.error,e));
  const retryCompletions = !completionQueue.storageError && queueFailed.some(e => isDataNotReady(e.error));
  const retryRecords = !!sourceKey && failedRecordWrites.messages(sourceKey,timer.records).some(isRetryableRecordFailure);
  const retryHistory = !!sourceKey && historyRetry.current.has(sourceKey);
  const needsRetry = retryEdits || retryCompletions || retryRecords || retryHistory;
  const retryBusy = syncBusy || busy || generating || silentGenerating || editQueue.running || completionQueue.running;
  useEffect(() => {
    if (!sourceKey || !connected || retryBusy || timer.blocked) return;
    if (!needsRetry) {
      if (!retryAttempts.current.has(sourceKey)) return;
      const settled = setTimeout(() => retryAttempts.current.delete(sourceKey), retryDelay(4));
      return () => clearTimeout(settled);
    }
    const attempt = retryAttempts.current.get(sourceKey) || 0;
    const timeout = setTimeout(() => {
      if (syncing.current || editQueue.running || completionQueue.running) return;
      retryAttempts.current.set(sourceKey, attempt + 1);
      try {
        if (retryEdits) editQueue.retry(sourceKey, isRetryableQuickEdit);
        if (retryCompletions) completionQueue.retry(sourceKey, isDataNotReady);
      } catch { notify(editQueue.storageError || completionQueue.storageError || "本机队列未能恢复，请检查存储。", "error"); }
      if (retryRecords) failedRecordWrites.retry(sourceKey, isRetryableRecordFailure);
      if (retryHistory) initialHistorySource.current = null;
      setQuietRevision(n => n + 1);
    }, retryDelay(attempt));
    return () => clearTimeout(timeout);
  }, [sourceKey, connected, retryBusy, timer.blocked, needsRetry, retryEdits, retryCompletions,
    retryRecords, retryHistory, failedRecordWrites, editQueue, completionQueue, quietRevision]);

  useEffect(() => {
    if (connected && sourceKey && (pendingIds || classifyRequested.current.has(sourceKey) ||
      manualSyncRequested.current.has(sourceKey) || initialHistorySource.current !== sourceKey)) {
      sync();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingIds, connected, sourceKey, editRevision, queueRevision, quietRevision, generating, silentGenerating]);
  const requestSync = async (classify = false) => {
    if (!sourceKey) return;
    manualSyncRequested.current.add(sourceKey);
    if (classify) classifyRequested.current.add(sourceKey);
    failedRecordWrites.retry(sourceKey);
    quietSync.observe(collectMutations());
    quietSync.flush(sourceKey);
    if (editQueue.entries.some(e => e.sourceKey === sourceKey && e.state === "failed")) editQueue.retry(sourceKey);
    if (completionQueue.entries.some(e => e.sourceKey === sourceKey && e.state === "failed")) completionQueue.retry(sourceKey);
    await sync();
  };
  const addQuickTask = (
    title: string,
    quadrant: FocusQuadrant,
    count: number,
    project?: FocusProject,
    capture?: true
  ) => {
    if (macLocal && !capture) {
      setTasks(updateMacTasks(localStorage, {title, quadrant, count}));
      return;
    }
    if (!connected || !sourceKey || !api())
      throw Error("请先在设置中连接飞书");
    const id = crypto.randomUUID(),
      now = new Date();
    const payload: QuickTask = {
      id,
      sourceKey,
      title,
      quadrant,
      count,
      projectId: project?.id,
      projectType: project?.projectType,
      ...(capture?{capture}:{}),
      day: new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime(),
    };
    editQueue.add({
      id,
      sourceKey,
      kind: "task",
      payload,
      state: "pending",
    });
  };
  const projectCache = useRef(new ProjectCatalog());
  const loadProjects = useCallback(async (refresh = false): Promise<FocusProject[]> => {
    if (!sourceKey || !api()) throw Error("请先连接飞书以选择项目");
    return projectCache.current.load(sourceKey, () => api().projects(), refresh);
  }, [sourceKey]);
  useEffect(() => {
    const catalog = projectCache.current;
    if (sourceKey) void loadProjects().catch(() => {});
    else catalog.clear();
    return () => catalog.clear();
  }, [sourceKey, loadProjects]);
  const assertCategoryEditable = (task: FocusTask) => {
    if (!boardScope || ((task.sourceKey || "local") !== boardScope && !(task.source === "local" && !task.sourceKey))) throw Error("请连接这项任务所属的飞书表");
    if (editQueue.entries.some(e => (e.kind === "edit" || e.kind === "color") &&
      (e.attempted || e.state === "failed") && sameTask((e.payload as PendingEdit).after.task,task)))
      throw Error("同任务有已发送的修改，请等待同步完成或处理失败后再修改类型");
  };
  const changeTaskCategory = (task: FocusTask, type: ProjectType | "") => {
    assertCategoryEditable(task);
    const scope = task.sourceKey || "local";
    const layout = setTaskCategory(readBoardLayout(localStorage,scope),scope,task,type,timer.getSnapshot().records.map(r=>editQueue.project(r,sourceKey)));
    saveBoardLayout(localStorage,layout);
    quietSync.touch(boardScope!);
    setBoardRevision(n=>n+1);
  };
  // The durable task preference also covers history loaded after the click and
  // records saved later. Original records/outbox remain the only sync ledger.
  useEffect(() => {
    if (!boardScope || timer.blocked) return;
    const changes: OutboxItem[] = [];
    try {
      const localLayout = boardScope === "local" ? boardLayout : readBoardLayout(localStorage,"local");
      for (const original of timer.records) {
        if (original.status !== "saved") continue;
        const before = editQueue.project(original,sourceKey);
        const choice = taskCategory(before.task,before.task.source === "local" && !before.task.sourceKey ? localLayout : boardLayout);
        if (!choice || !categoryApplies(original,choice) || (before.colorOverride || "") === choice.type) continue;
        if (editQueue.categoryDiscarded(before,sourceKey || "local",choice.type,choice.at)) continue;
        const prior = editQueue.entries.find(e => (e.kind === "edit" || e.kind === "color") &&
          (e.payload as PendingEdit).before.id === before.id && e.sourceKey === sourceKey);
        if (prior?.attempted || prior?.state === "failed") continue;
        if (before.task.source === "local" && !before.cloudSynced && !prior) {
          timer.recolor(before.id,choice.type || undefined);
        } else if (connected && sourceKey) {
          const id = crypto.randomUUID();
          changes.push({id,sourceKey,kind:"color",state:"pending",payload:{id,sourceKey,before,after:recolorSession(before,choice.type || undefined)}});
        }
      }
      if (changes.length) editQueue.revise(changes);
    } catch(e:any) { notify(e.message || "类型已保存在本机，记录修改尚未保存，请检查本机存储", "error"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardScope,boardLayout,boardRevision,timer.records,editRevision,connected,sourceKey]);
  const editRecord = (before: FocusSession, after: FocusSession) => {
    const categoryChanged = before.colorOverride !== after.colorOverride;
    if (categoryChanged) assertCategoryEditable(after.task);
    if (!connected || !sourceKey || !api()) {
      if (before.task.source !== "local" || before.cloudSynced)
        throw Error("请连接原飞书表后修改");
      timer.addManual({ ...after, cloudSynced: false, sync: "local" });
      if (categoryChanged) changeTaskCategory(after.task,after.colorOverride || "");
      return;
    }
    if (
      before.task.source === "feishu" &&
      before.task.sourceKey !== sourceKey
    )
      throw Error("请连接这条记录所属的飞书表");
    const id = crypto.randomUUID();
    editQueue.revise([{
      id,
      sourceKey,
      kind: "edit",
      payload: { id, sourceKey, before, after },
      state: "pending",
    }]);
    if (categoryChanged) changeTaskCategory(after.task,after.colorOverride || "");
    notify("修改已保存在本机，最后一次操作后安静5分钟再同步。");
  };
  const recolorRecord = (before: FocusSession, type?: ProjectType) => {
    if (!api() && demoSeed.some(r=>r.id === before.id)) {
      setDemoSeed(rows=>rows.map(r=>sameTask(r.task,before.task) ? recolorSession(r,type) : r));
      return;
    }
    changeTaskCategory(before.task,type || "");
  };
  const editReady = useRef(false);
  editReady.current =
    connected &&
    !!sourceKey &&
    !syncing.current &&
    !syncBusy &&
    !busy &&
    !generating &&
    !silentGenerating &&
    !completionQueue.running &&
    !timer.blocked && !!sourceKey && quietSync.allowed(sourceKey);
  useEffect(() => {
    if (
      !sourceKey ||
      !api() ||
      !editReady.current ||
      syncing.current ||
      editQueue.running ||
      !outbox.some((e) => e.state === "pending" && !isCapturedTask(e))
    )
      return;
    editQueue
      .drain(
        sourceKey,
        async (item) => {
          const currentStatus = await api().status();
          if (currentStatus.sourceKey !== item.sourceKey)
            throw Error("飞书连接已变化，待同步内容仍保留在原表队列");
          if (!syncAllowed()) return false;
          if (item.kind === "task") {
            const q = item.payload as QuickTask;
            const rows: FocusTask[] =
              item.taskRows || (await api().createQuickTask(q)).tasks;
            validateQuickReceipt(q, rows);
            const layout = rebindBoardGroup(readBoardLayout(localStorage, item.sourceKey),
              `quick-${q.id}`, rows[0].taskId!);
            if (layout) { saveBoardLayout(localStorage, layout); setBoardRevision(n => n + 1); }
            editQueue.resolveTask(item.id, rows, (task) =>
              bindQuickTask(task, q, rows)
            );
            timer.bindQuick(q, rows);
            // Invalidate an older full refresh before applying the verified receipt.
            ++refreshSequence.current;
            setLoadingTasks(false);
            const isToday = q.day === new Date().setHours(0, 0, 0, 0);
            const fresh = isToday
              ? q.append
                ? mergeQuickRows(tasksRef.current, rows)
                : [
                    ...tasksRef.current.filter(
                      (t) => t.taskId !== rows[0].taskId
                    ),
                    ...rows,
                  ]
              : tasksRef.current;
            if (!writeTaskSnapshot(localStorage, sourceKey, fresh))
              throw Error(
                "任务已同步，但启动缓存未保存，保留回执等待重试"
              );
            if(q.keepOnHome){
              const taskId=rows[0].taskId!;
              pinHomeNotes(item.sourceKey,[{id:taskId,title:q.title,day:q.day,quadrant:q.quadrant}]);
              // A checkbox may have been clicked while createQuickTask was in flight.
              const latest=editQueue.entries.find(e=>e.id===item.id && e.sourceKey===item.sourceKey);
              if((latest?.payload as QuickTask)?.finishOnBind) completionQueue.enqueue(rows[0],item.sourceKey,true);
            }
            tasksRef.current = fresh;
            setTasks(fresh);
            setTodayCount(fresh.length);
            setSelected((previous) => {
              const i = quickRows(q).findIndex(
                (t) => t.id === previous
              );
              return i < 0 ? previous : rows[i].id;
            });
          } else if (item.kind === "remove") {
            const removal = item.payload as RemovePlan;
            if (removal.task.quickTask)
              throw Error(
                "新增番茄尚未同步，减少操作已保留，请先重试新增"
              );
            await api().removePlan(removal);
            ++refreshSequence.current;
            setLoadingTasks(false);
            const fresh = removePlanRows(tasksRef.current, [
              removal.task,
            ]);
            if (!writeTaskSnapshot(localStorage, sourceKey, fresh))
              throw Error("减少已同步，启动缓存待重试保存");
            tasksRef.current = fresh;
            setTasks(fresh);
            setTodayCount(fresh.length);
          } else {
            const edit = item.payload as PendingEdit;
            let latest = timer
              .getSnapshot()
              .records.find((r) => r.id === edit.before.id);
            if (!latest) throw Error("原记录不存在，修改未发送");
            if (latest.task.quickTask || edit.after.task.quickTask)
              throw Error(
                "此任务尚未同步，请先重试新增任务，再重试记录修改"
              );
            // Finish any in-flight original write before submitting its explicit correction.
            if (!latest.cloudSynced) {
              if (latest.sync === "pending") {
                await writeSession(latest,sourceKey);
                latest = timer
                  .getSnapshot()
                  .records.find((r) => r.id === edit.before.id)!;
              }
              if (!syncAllowed()) return false;
              const archived = await api().archiveHistory(latest);
              timer.mergeCloud([archived], sourceKey);
              latest = archived;
            }
            const before = {
              ...edit.before,
              task:
                edit.before.task.source === "local"
                  ? latest!.task
                  : edit.before.task,
              sync: "synced",
              completionOwnedPlanIds:
                edit.before.completionOwnedPlanIds ||
                ((latest!.revision || 0) === (edit.before.revision || 0)
                  ? latest!.completionOwnedPlanIds
                  : undefined),
            };
            if (!syncAllowed()) return false;
            if (item.kind === "color") {
              const colorBefore = {
                ...latest,
                colorOverride: edit.before.colorOverride,
                colorRevision: edit.before.colorRevision,
              };
              const colorAfter = {
                ...colorBefore,
                colorOverride: edit.after.colorOverride,
                colorRevision: edit.after.colorRevision,
              };
              if (colorBefore.colorOverride === colorAfter.colorOverride) return;
              const result = await api().recolorRecord({
                before: colorBefore,
                after: colorAfter,
              });
              timer.mergeCloud([result.record], sourceKey);
              return;
            }
            const after = {
              ...before,
              task:
                edit.after.task.id === edit.before.task.id
                  ? latest!.task
                  : edit.after.task,
              startedAt: edit.after.startedAt,
              endedAt: edit.after.endedAt,
              elapsedSeconds: edit.after.elapsedSeconds,
              acceptedSeconds: edit.after.acceptedSeconds,
              completedCount: edit.after.completedCount,
              segments: edit.after.segments,
              colorOverride: edit.after.colorOverride,
              colorRevision: edit.after.colorRevision,
              revision: (edit.before.revision || 0) + 1,
            };
            const result = await api().correctRecord({ before, after });
            timer.mergeCloud([result.record], sourceKey);
            if (result.warning) notify(result.warning, "error");
            await refresh();
          }
        },
        () => editReady.current && !syncing.current && syncAllowed()
      )
      .catch((e: any) => notify(e.message, "error"));
    // Queue listeners cause the next readiness check after a completed operation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    editRevision,
    sourceKey,
    connected,
    syncBusy,
    busy,
    generating,
    silentGenerating,
    queueRevision,
    quietRevision,
  ]);
  const windowMode = async (small: boolean, pin: boolean) => {
    try {
      const state = api()
        ? await api().windowMode({ compact: small, pinned: pin })
        : { compact: small, pinned: small && pin };
      setCompact(state.compact);
      setPinned(state.pinned);
      if (small && pin && !state.pinned)
        notify("置顶未生效，可点击置顶按钮重试。", "error");
    } catch {
      notify("窗口切换未完成，请重试。", "error");
    }
  };
  // 生成今日番茄：App 内原生走飞书 API，不弹任何外部窗口。
  // 点击后立即进入「连接飞书」阶段文字（乐观首帧），随后由主进程
  // 真实阶段事件推进；generating 锁 + 按钮 disabled 双重防重入
  const generate = (automatic = false) => {
    if (syncing.current || genActive.current || generating || silentGenerating) return;
    if (genMock) {
      // 截图/设计稿 mock：按真实阶段顺序本地推进（无网络、不写任何数据）
      const seq: {
        stage: string;
        done?: number;
        total?: number;
        wait: number;
      }[] = [
        { stage: "connect", wait: 600 },
        { stage: "tasks", wait: 700 },
        { stage: "records", wait: 600 },
        { stage: "plan", wait: 700 },
        { stage: "write", done: 3, total: 8, wait: 700 },
        { stage: "write", done: 8, total: 8, wait: 600 },
        { stage: "verify", wait: 600 },
      ];
      setGenerating(true);
      genActive.current = true;
      setGenStage({ stage: "connect" });
      let elapsed = 0;
      const timers = seq.map((s) => {
        const t = setTimeout(() => setGenStage(s), elapsed);
        elapsed += s.wait;
        return t;
      });
      timers.push(
        setTimeout(() => {
          setGenerating(false);
          genActive.current = false;
          setGenStage({ stage: "done", text: "模拟完成" });
          notify("模拟生成完成（截图 mock，未连接飞书）。");
        }, elapsed)
      );
      return;
    }
    if (!api() || !connected) {
      notify("请先在设置中连接飞书，再生成今日番茄。", "error");
      return;
    }
    if (!sourceKey) return;
    const attemptSource = sourceKey, attemptDay = taskDay();
    let stamp: RefreshStamp;
    try {
      const previous = readRefresh(localStorage, attemptSource);
      // The synchronously persisted attempt prevents restart/focus event replays.
      if (automatic && !refreshDue(Date.now(), previous)) return;
      stamp = refreshAttempt(attemptSource, previous, Date.now());
      writeRefresh(localStorage, stamp);
      setDailyRefresh({ source: attemptSource, stamp });
    } catch (e: any) {
      setDailyRefresh({ source: attemptSource, stamp: null, error: true });
      setGenStage({ stage: "error" }); notify(e.message, "error"); return;
    }
    genActive.current = true;
    setGenStage({ stage: "connect" });
    const completeGeneration = (r: any) =>
      setGenStage({
        stage: "done",
        text:
          r.blocked > 0
            ? "已完成，有跳过"
            : r.created > 0
            ? "已更新"
            : r.eligibleTasks === 0
            ? "无可生成任务"
            : "已是最新",
      });
    const generateAndRefresh = async () => {
      const status = await api().status();
      if (!status.configured || status.sourceKey !== attemptSource || taskDay() !== attemptDay)
        throw Error("日期或任务来源已变化，请重新刷新");
      const result = await api().generateToday();
      setGenStage({ stage: "refresh" });
      const loadedSource = await refresh();
      if (loadedSource !== attemptSource || reviewSource.current !== attemptSource || taskDay() !== attemptDay)
        throw Error("日期或任务来源已变化，请重新刷新");
      const completed = { ...stamp, completedAt: Date.now(), failedAt:0, retryAt:0 };
      writeRefresh(localStorage, completed);
      setDailyRefresh({ source: attemptSource, stamp: completed });
      return result;
    };
    // Background work keeps the board interactive; explicit clicks still get feedback.
    if (automatic || shouldGenerateSilently(todayCount)) {
      setSilentGenerating(true);
      (async () => {
        try {
          const r = await generateAndRefresh();
          completeGeneration(r);
          const notice = silentGenerateNotice(r);
          if (notice && !automatic) notify(notice);
        } catch (e: any) {
          if (automatic && taskDay()===attemptDay && reviewSource.current===attemptSource) {
            try {
              const failed=refreshFailed(stamp,Date.now());writeRefresh(localStorage,failed);
              setDailyRefresh({source:attemptSource,stamp:failed});
            } catch { setDailyRefresh({source:attemptSource,stamp,error:true}); }
          }
          setGenStage({ stage: "error" });
          notify(
            e.message || "后台更新今日番茄失败，请稍后重试",
            "error"
          );
        } finally {
          genActive.current = false;
          setSilentGenerating(false);
        }
      })();
      return;
    }
    setGenerating(true);
    setGenStage({ stage: "connect" });
    run(async () => {
      try {
        const r = await generateAndRefresh();
        const parts = [
          r.created > 0
            ? `已生成 ${r.created} 个今日番茄`
            : r.eligibleTasks === 0
            ? `没有可生成的任务：请${
                r.planningMode === "recent"
                  ? "勾选近日行动或将任务计划日设为今天"
                  : "将任务计划日设为今天"
              }并填写今日计划番茄数（已完成或放弃的任务不生成）`
            : "今日番茄已齐全，无需生成",
        ];
        if (r.blocked > 0)
          parts.push(`${r.blocked} 个任务数据不完整，已跳过`);
        if (r.capacityExceeded)
          parts.push(`超出建议日容量 ${r.capacityOverage} 个`);
        completeGeneration(r);
        notify(parts.join("；") + "。");
      } catch (e) {
        setGenStage({ stage: "error" });
        throw e;
      } finally {
        genActive.current = false;
        setGenerating(false);
      }
    });
  };
  // One local wake-up, no network polling or per-second storage. Native resume,
  // focus and visibility events catch sleep/clock changes; idle state catches deferrals.
  useEffect(() => {
    if (!connectionReady || !connected || !sourceKey || dailyRefresh.source !== sourceKey || genMock) return;
    let wake: number | undefined;
    const check = () => {
      if (wake !== undefined) window.clearTimeout(wake);
      const now = Date.now();
      const writing = busy || loadingTasks || syncBusy || generating || silentGenerating || editQueue.running || completionQueue.running;
      const blocked = writing || !!active || queued.some(e=>e.state==="pending") || editQueue.entries.some(e => e.sourceKey === sourceKey && e.state==="pending" && !isCapturedTask(e));
      const due = !dailyRefresh.error && refreshDue(now, dailyRefresh.stamp);
      const scope=`${sourceKey}|${taskDay(now)}`;
      if (due && !writing && taskScope.current!==scope && dayReadTried.current!==scope) {
        dayReadTried.current=scope;
        tasksRef.current=[];setTasks([]);setSelected("");
        refresh().catch(()=>notify("今日任务暂未载入，自动生成会补试；昨日记录已保留。","error"));
      } else if (due && !blocked && !genActive.current) generate(true);
      wake = window.setTimeout(check, due && blocked ? 60000 : nextRefreshDelay(now,dailyRefresh.stamp));
    };
    const visible = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", visible);
    const unsubscribe = api()?.onSuspend?.(check);
    check();
    return () => {
      if (wake !== undefined) window.clearTimeout(wake);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", visible);
      unsubscribe?.();
    };
    // Callback reads this render's readiness; never depend on ticking elapsed seconds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionReady, connected, sourceKey, dailyRefresh, busy, loadingTasks, syncBusy, generating, silentGenerating, active?.id, active?.status, queueRevision, editRevision, genMock]);
  // Both directions persist exact intent before asynchronous Feishu writes.
  const adjust = (taskId: string, delta: 1 | -1, historyTask?: FocusTask) => {
    if (!api() || !connected) {
      notify("请先在设置中连接飞书，再调整番茄数。", "error");
      return;
    }
    if (historyTask && (
      delta !== 1 || !sourceKey || historyTask.source !== "feishu" ||
      historyTask.sourceKey !== sourceKey || historyTask.taskId !== taskId ||
      !taskId || taskId.startsWith("quick-") || historyTask.quickTask ||
      historyTask.kind === "free" || loadingTasks ||
      taskScope.current !== `${sourceKey}|${taskDay()}`
    )) {
      notify("请先刷新今日任务，再为这项任务增加番茄。", "error");
      return;
    }
    // Read the durable queue now: successive clicks may share a render closure.
    const currentBoard = completionQueue.project(
      projectQuickTasks(tasksRef.current, editQueue.entries, sourceKey),
      sourceKey
    );
    const group = groupTasks(currentBoard).find(
      (g) => g.key === taskId
    );
    if ((!group && !historyTask) || !sourceKey) return;
    if (delta === 1) {
      const info =
        group?.tasks.find((t) => t.plannedToday != null) ||
        group?.tasks[0] || historyTask!;
      const sequence =
        Math.max(
          group ? info.plannedToday || 0 : 0,
          ...(group?.tasks.map((t) => parseTitle(t.title).pomodoro) || []),
          ...editQueue.entries
            .filter(
              (e) =>
                e.sourceKey === sourceKey &&
                e.kind === "remove" &&
                (e.payload as RemovePlan).day ===
                  new Date().setHours(0, 0, 0, 0) &&
                (e.payload as RemovePlan).task.taskId === taskId
            )
            .map(
              (e) =>
                parseTitle((e.payload as RemovePlan).task.title)
                  .pomodoro
            )
        ) + 1;
      if (sequence > 50) {
        notify("单个任务每日最多 50 个番茄", "error");
        return;
      }
      const id = crypto.randomUUID();
      const payload: QuickTask = {
        id,
        sourceKey,
        title: group?.name || parseTitle(info.title).name,
        quadrant: info.quadrant,
        projectType: info.projectType,
        count: 1,
        day: new Date().setHours(0, 0, 0, 0),
        append: {
          taskId,
          sequence,
          doneToday: group ? info.doneToday || 0 : 0,
          plannedToday:
            Math.max(group ? info.plannedToday || 0 : 0, group?.tasks.length || 0) + 1,
          description: group?.tasks.find((t) => t.description)
            ?.description || info.description,
        },
      };
      try {
        editQueue.add({
          id,
          sourceKey,
          kind: "task",
          payload,
          state: "pending",
        });
        setSelected(quickRows(payload)[0].id);
      } catch (e: any) {
        notify(e.message || "新增番茄未能保存在本机", "error");
      }
      return;
    }
    if (!group || active?.task.taskId === taskId) return;
    const victims = group.tasks.filter(
      (t) =>
        t.kind !== "done" &&
        t.kind !== "pending" &&
        !(t.creditedSeconds && t.creditedSeconds > 0) &&
        !t.appliedSessionIds?.length &&
        !timer
          .getSnapshot()
          .records.some(
            (r) => r.task.id === t.id && r.sync === "pending"
          )
    );
    const victim = victims.reduce<FocusTask | null>(
      (top, t) =>
        !top ||
        parseTitle(t.title).pomodoro > parseTitle(top.title).pomodoro
          ? t
          : top,
      null
    );
    if (!victim) return;
    const id = crypto.randomUUID();
    try {
      editQueue.add({
        id,
        sourceKey,
        kind: "remove",
        state: "pending",
        payload: {
          id,
          sourceKey,
          task: victim,
          day: new Date().setHours(0, 0, 0, 0),
        },
      });
      setSelected((previous) =>
        previous === victim.id ? "" : previous
      );
    } catch (e: any) {
      notify(e.message || "减少番茄未能保存在本机", "error");
    }
  };
  // Accept many clicks immediately; durable per-row intent is independent of
  // the existing serialized Feishu write/readback and history synchronization.
  const queueReady = useRef(false);
  queueReady.current =
    connected && !!sourceKey && !generating && !syncBusy && !busy && quietSync.allowed(sourceKey);
  useEffect(() => {
    if (
      !sourceKey ||
      !queueReady.current ||
      editQueue.running ||
      syncing.current ||
      completionQueue.running ||
      !completionQueue.entries.some(
        (e) => e.sourceKey === sourceKey && e.state === "pending"
      )
    )
      return;
    completionQueue
      .drain(
        sourceKey,
        async (planId, taskId) => {
          const status = await api().status();
          if (status.sourceKey !== sourceKey)
            throw Error("飞书连接已改变，请切回原连接后重试。");
          await api().completeToday({ planId, ...(taskId ? {scope:"task",taskId,sourceKey} : {}) });
          if(taskId) retireHomeNote(sourceKey,taskId);
        },
        () =>
          queueReady.current && !editQueue.running && !syncing.current && syncAllowed()
      )
      .then(() => {
        // One refresh per drained batch, never one full refresh per click.
        if (
          !completionQueue.entries.some(
            (e) => e.sourceKey === sourceKey && e.state === "pending"
          )
        )
          return refresh();
      })
      .catch((e: any) => notify(e.message, "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    queueRevision,
    editRevision,
    sourceKey,
    connected,
    generating,
    syncBusy,
    busy,
    quietRevision,
  ]);
  const completeChip = (task: FocusTask, wholeTask = false) => {
    if (macLocal && wholeTask && task.source === "local" && task.taskId) {
      if (active?.task.taskId === task.taskId) return;
      try {
        const next = updateMacTasks(localStorage, task.taskId);
        setTasks(next);
        if (!next.some(t => t.id === selected)) setSelected("");
        notify("已从本机任务板移除，专注记录已保留");
      } catch (err:any) { notify(err.message, "error"); }
      return;
    }
    if (!api() || !connected || !sourceKey) {
      notify("请先在设置中连接飞书，再标记完成。", "error");
      return;
    }
    if (active?.task.id === task.id || (wholeTask && active?.task.taskId === task.taskId)) {
      notify("这个番茄正在专注中，请先结束并确认本次专注。", "error");
      return;
    }
    try {
      completionQueue.enqueue(task, sourceKey, wholeTask);
      setSelected((previous) => (previous === task.id ? "" : previous));
    } catch (e: any) {
      notify(e.message, "error");
    }
  };
  // 导出按钮已按用户要求隐藏（HistoryPanel 不再渲染）；实现保留备用。
  // 恢复时：HistoryPanel 还原 onExport 按钮并接回此函数。
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const exportRecords = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            version: 1,
            records: timer.records,
            active,
            recoveryBackup: timer.blocked
              ? localStorage.getItem("pomatez-focus-v1")
              : undefined,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = `focus-records-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const addLocal = () => {
    if (macLocal) {
      try {
        const next = updateMacTasks(localStorage, {title:localTitle.trim(), quadrant:"inu", count:1});
        setTasks(next);
        setSelected(next[next.length-1].id);
        setLocalTitle("");
        setSettingsOpen(false);
      } catch (err:any) { notify(err.message, "error"); }
      return;
    }
    const t: FocusTask = {
      id: crypto.randomUUID(),
      title: localTitle.trim(),
      source: "local",
    };
    setTasks([...tasks, t]);
    setSelected(t.id);
    setLocalTitle("");
    setSettingsOpen(false);
  };
  // 自由番茄绑定当前连接状态；每次开始都用新 id
  const makeFreeTask = (): FocusTask => ({
    id: crypto.randomUUID(),
    title: "自由番茄",
    kind: "free" as const,
    source:
      connected && sourceKey ? ("feishu" as const) : ("local" as const),
    ...(sourceKey ? { sourceKey } : {}),
  });
  // 开始一个任务：把未同步的同一 planId 记录折算进 creditedSeconds 后再起计时
  const withPendingCredit = (task: FocusTask): FocusTask => {
    const records=timer.getSnapshot().records.map(record=>editQueue.project(record,sourceKey));
    return withTaskCredit(task,records,boardTasks);
  };
  const restScope = sourceKey || "local";
  const [actualRestLog, setActualRestLog] = useState<RestLog | null>(null);
  useEffect(() => {
    setActualRestLog(null);
    if (!connectionReady || !timer.ready || timer.blocked) return;
    try { setActualRestLog(readRestLog(localStorage, restScope)); }
    catch (error: any) { notify(error.message, "error"); }
    // Read once per source/readiness event, never on the timer's display tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restScope, connectionReady, timer.ready, timer.blocked]);
  const withRestEnd = (action: () => void, verified: () => boolean) => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("计时记录尚未就绪");
    const previous = readRestLog(localStorage, restScope);
    const changed = !!openRest(previous) || previous.events.some(e => e.estimated && e.endedAt !== null && e.endedAt > Date.now());
    const next = changed ? writeRestLog(localStorage, closeRest(previous, Date.now())) : previous;
    try {
      action();
      if (!verified()) throw Error("计时操作未保存，请重试");
    } catch (error) {
      if (changed) setActualRestLog(writeRestLog(localStorage, previous));
      throw error;
    }
    setActualRestLog(next);
  };
  const resumeFocus = () => {
    const paused = timer.getSnapshot().active;
    if (paused?.status !== "paused") return;
    withRestEnd(() => timer.resume(), () => {
      const current = timer.getSnapshot().active;
      return current?.id === paused.id && current.status === "active";
    });
  };
  const restAction = (kind: ActualRestKind, finish: boolean) => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("旅程尚未就绪");
    const snapshot = timer.getSnapshot(), previous = readRestLog(localStorage, restScope);
    if (snapshot.active?.status === "review") throw Error("请先确认当前番茄");
    if (finish) {
      if (openRest(previous)?.kind !== kind) throw Error("当前没有这项进行中的休息");
      setActualRestLog(writeRestLog(localStorage, closeRest(previous, Date.now())));
      return;
    }
    const now = Date.now();
    const plan = readJourney(localStorage, restScope, journeyDay(now));
    const next = startRest(previous, plan, kind, now,
      completedBeforeRest(snapshot.records, restScope, now), crypto.randomUUID());
    const persisted = writeRestLog(localStorage, next);
    try {
      timer.pause();
      if (timer.getSnapshot().active?.status === "active") throw Error("暂停未保存，请重试");
    } catch (error) {
      setActualRestLog(writeRestLog(localStorage, previous));
      throw error;
    }
    setActualRestLog(persisted);
  };
  const quickRestAction = (kind: ActualRestKind, beforeSessionId?: string, moveId?: string) => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("旅程尚未就绪");
    const snapshot = timer.getSnapshot(), previous = readRestLog(localStorage, restScope);
    const now = Date.now(), plan = readJourney(localStorage, restScope, journeyDay(now));
    const next = quickRest(previous, plan, kind, now, snapshot.records, snapshot.active,
      crypto.randomUUID(), beforeSessionId, moveId);
    setActualRestLog(writeRestLog(localStorage, next));
  };
  const cancelRestAction = (id: string) => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("旅程尚未就绪");
    const snapshot=timer.getSnapshot(), previous=readRestLog(localStorage,restScope);
    setActualRestLog(writeRestLog(localStorage,cancelRest(previous,id,Date.now(),snapshot.records,snapshot.active)));
  };
  const restWindow = () => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("旅程尚未就绪");
    const snapshot = timer.getSnapshot(), log = readRestLog(localStorage, restScope);
    if (openRest(log)) throw Error("请先结束当前休息，再补记其他事件");
    if (snapshot.active?.status === "active" || snapshot.active?.status === "review")
      throw Error("请先暂停或确认当前番茄，再补记休息");
    return restBackfillWindow(log, snapshot.records, snapshot.active, Date.now());
  };
  const saveRestBackfill = (kind: ActualRestKind, startedAt: number, endedAt: number) => {
    if (!connectionReady || !timer.ready || timer.blocked) throw Error("旅程尚未就绪");
    const snapshot = timer.getSnapshot(), log = readRestLog(localStorage, restScope);
    const plan = readJourney(localStorage, restScope, journeyDay(startedAt));
    const next = backfillRest(log, plan, kind, startedAt, endedAt, Date.now(), snapshot.records,
      snapshot.active, crypto.randomUUID());
    setActualRestLog(writeRestLog(localStorage, next));
  };
  const beginTask = (task: FocusTask) => {
    const previousId = timer.getSnapshot().active?.id;
    try {
      const readyTask = withPendingCredit(task);
      withRestEnd(() => timer.begin(readyTask, (readyTask.goalSeconds || minutes*60)/60), () => {
        const current = timer.getSnapshot().active;
        return !!current && current.status === "active" && current.id !== previousId;
      });
    } catch (error: any) { notify(error.message, "error"); }
  };
  const changeActiveTask = (id: string) => {
    const current = timer.getSnapshot().active;
    if (!current) return false;
    if (id === current.task.id) return true;
    const target: FocusTask | undefined =
      id === "__free__"
        ? {
            id: crypto.randomUUID(),
            title: "自由番茄",
            kind: "free",
            source: current.task.source,
            ...(current.task.sourceKey
              ? { sourceKey: current.task.sourceKey }
              : {}),
          }
        : boardTasks.find(
            (t) =>
              t.id === id && t.kind !== "done" && t.kind !== "pending"
          );
    if (!target) {
      notify("这个番茄已不可用，请重新选择。", "error");
      return false;
    }
    return timer.changeTask(withPendingCredit(target));
  };
  // Refresh display metadata without mutating the timer's accounting snapshot.
  const currentTaskMetadata =
    active &&
    boardTasks.find(
      (t) =>
        t.id === active.task.id && t.sourceKey === active.task.sourceKey
    );
  const activeDisplay = active
    ? {
        ...active,
        task: {
          ...active.task,
          description: currentTaskMetadata
            ? currentTaskMetadata.description
            : active.task.description,
        },
      }
    : null;
  // 同任务的下一个番茄（序号 +1），自由番茄没有“下一个”但总是可以再开一个
  const nextTask = (() => {
    if (!active || active.task.kind === "free") return null;
    const wanted = parseTitle(active.task.title).pomodoro + 1;
    return (
      boardTasks.find(
        (t) =>
          t.kind !== "done" &&
          t.kind !== "pending" &&
          t.taskId === active.task.taskId &&
          parseTitle(t.title).pomodoro === wanted
      ) || null
    );
  })();
  const nextAvailable = active?.task.kind === "free" || !!nextTask;
  const shownTime = parts?.overtime
    ? `+${clock(parts.overtime)}`
    : clock(
        timer.restSeconds || (active ? parts!.remaining : minutes * 60)
      );
  const overtimeActive = !!(active && parts && parts.overtime > 0);
  const overtimeRef = useRef(false);
  overtimeRef.current = overtimeActive;
  // 计时器语境的通知/错误也走 toast；超时时 notice 已由圆环下内联提示承担
  useEffect(() => {
    if (timer.error) notify(timer.error, "error");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.error]);
  useEffect(() => {
    if (timer.notice && !overtimeRef.current) notify(timer.notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.notice, timer.noticeSeq]);
  // 信息类 toast 3 秒自动消失；错误常驻直到用户关闭
  useEffect(() => {
    if (!toast || toast.kind === "error") return;
    const t = setTimeout(
      () =>
        setToast((cur) => (cur && cur.id === toast.id ? null : cur)),
      3000
    );
    return () => clearTimeout(t);
  }, [toast]);
  const view =
    active?.status === "review"
      ? "review"
      : active
      ? "timing"
      : "board";
  const [journeyProjection, setJourneyProjection] = useState<Journey | null>(null);
  const [journeyRefresh, setJourneyRefresh] = useState(0);
  const reportJourney = useCallback((plan: Journey) => setJourneyProjection(prev => JSON.stringify(prev) === JSON.stringify(plan) ? prev : plan), []);
  const currentJourneyDay = journeyDay(), currentJourneyScope = sourceKey || "local";
  const journeyContext=useRef<()=>any>(()=>null);
  journeyContext.current=()=>{const snapshot=timer.getSnapshot();return {scope:currentJourneyScope,ready:connectionReady&&timer.ready&&!timer.blocked&&!loadingTasks,records:snapshot.records,active:snapshot.active,tasks:boardTasks,restLog:readRestLog(localStorage,restScope)};};
  useEffect(()=>{
    const native=(window as any).focusApi;
    if(!native?.onJourneyRequest) return;
    const execute=createJourneyApi(localStorage,()=>journeyContext.current(),plan=>{
      if(plan.day===journeyDay()) reportJourney(plan);
      setJourneyRefresh(v=>v+1);
    });
    return native.onJourneyRequest(async({ticket,request}:any)=>{
      const response=await execute(request);
      try {await native.journeyResult({ticket,response});} catch (_) { /* main timed out/closed; CAS and receipt protect retry */ }
    });
  },[reportJourney]);
  useEffect(() => {
    if (!connectionReady || !timer.ready || timer.blocked) { setJourneyProjection(null); return; }
    try {
      reportJourney(reconcileJourney(readJourney(localStorage, currentJourneyScope, currentJourneyDay), shownRecords, timer.getSnapshot().active));
    } catch (_) { setJourneyProjection(null); }
    // Projection remains available on tomorrow/compact views. No periodic I/O or new store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionReady, timer.ready, timer.blocked, currentJourneyDay, currentJourneyScope, shownRecords, active?.id, reportJourney]);
  const gymAvailable = useMemo(() => !!(connectionReady && journeyProjection && journeyProjection.day === currentJourneyDay &&
    journeyProjection.scope === currentJourneyScope && gymRestTarget(withActualGym(journeyProjection, actualRestLog), shownRecords)),
    [connectionReady, journeyProjection, currentJourneyDay, currentJourneyScope, actualRestLog, shownRecords]);
  const restState = useScientificRest(timer.records, timer.ready && !timer.blocked, gymAvailable, weights);
  const goGym = gymAvailable ? () => {
    if (!timer.ready || timer.blocked || !connectionReady) throw Error("旅程尚未就绪");
    const snapshot = timer.getSnapshot();
    if (snapshot.active?.status === "review") throw Error("请先确认当前番茄");
    const previous = reconcileJourney(readJourney(localStorage, sourceKey || "local", journeyDay()), snapshot.records, snapshot.active);
    const target = gymRestTarget(withActualGym(previous, readRestLog(localStorage, restScope)), snapshot.records);
    if (!target) throw Error("当前旅程没有可进入的健身节点");
    restAction("gym", false);
  } : undefined;
  const restReminder = <ScientificRestReminder state={restState} onSleep={() => {
    restAction("nap", false);
  }} onGym={goGym} onFocus={() => {
    setSettingsOpen(false); setStatsOpen(false);
    const current = timer.getSnapshot().active;
    if (current) {
      if (current.status === "paused") resumeFocus();
      return;
    }
    beginTask(boardTasks.find(t => t.id === selected && t.kind !== "done" && t.kind !== "pending") || boardTasks.find(t => t.kind !== "done" && t.kind !== "pending") || makeFreeTask());
    if (!timer.getSnapshot().active) throw Error("番茄未开始");
  }} />;
  if (compact)
    return (
      <div className="focus-app compact">
        {restReminder}
      {weightState.error && <div role="alert" className="outbox-status weight-config-error">{weightState.error}；当前使用原始数量，请在设置中保存比例。</div>}
        <MiniView
          active={active}
          taskTitle={
            active?.task.title ||
            tasks.find((t) => t.id === selected)?.title ||
            ""
          }
          shownTime={shownTime}
          pinned={pinned}
          onPause={timer.pause}
          onResume={() => { try { resumeFocus(); } catch (error: any) { notify(error.message, "error"); } }}
          onFinish={timer.finish}
          onExpand={() => windowMode(false, pinned)}
          onTogglePin={() => windowMode(true, !pinned)}
        />
      </div>
    );
  const windowControls = {
    settingsOpen,
    onToggleSettings: () => setSettingsOpen(!settingsOpen),
    onToggleCompact: () => windowMode(true, true),
  };
  const capture = <FocusCapture title={captureTitle} onTitle={setCaptureTitle}
    allowEntry={view==="timing" && !!active}
    items={outbox.filter(isCapturedTask).map(e=>e.payload as QuickTask)}
    canCapture={connectionReady && connected && !!sourceKey && !timer.blocked && !editQueue.storageError}
    canOrganize={!active || active.status==="review"}
    onCapture={title=>addQuickTask(title,"unu",1,undefined,true)}
    loadProjects={loadProjects}
    onOrganize={(before,title,quadrant,count,project)=>{
      const current=timer.getSnapshot();
      if(!sourceKey||before.sourceKey!==sourceKey||(current.active&&current.active.status!=="review"))throw Error("请结束当前专注后，再整理原表事项");
      const references=[...(current.active?[current.active]:[]),...current.records];
      editQueue.releaseCapture(before,title,quadrant,count,project,references);
    }} />;
  return (
    <div className="focus-app">
      {restReminder}
      {quietSync.error && <aside role="alert" className="outbox-status">{quietSync.error}
        <button className="btn-text" onClick={()=>requestSync()}>手动同步</button></aside>}
      {weightState.error && <div role="alert" className="outbox-status weight-config-error">{weightState.error}；当前使用原始数量，请在设置中保存比例。</div>}
      {preferenceSync.status.conflicts.length>0 && !settingsOpen && <div className="outbox-status" role="alert">全局偏好有不同版本，请选择统一设置。<button className="btn-small outline" onClick={()=>setSettingsOpen(true)}>处理设置冲突</button></div>}
      {settingsOpen ? (
        <SettingsPanel
          config={config}
          weights={weights}
          weightsError={weightState.error}
          onWeights={persistWeights}
          preferencePanel={<><PreferenceSyncSettings status={preferenceSync.status} connected={connected} onSync={preferenceSync.sync} onEnable={preferenceSync.enable} onDisable={preferenceSync.disable} onResolve={preferenceSync.resolve} timer={timerPreferences} onTimer={setTimerPreference} />{timerPreferenceError && <p role="alert">{timerPreferenceError}</p>}</>}
          connected={connected}
          todayCount={todayCount}
          quadrantField={quadrantField}
          pendingCount={historyPending.length}
          busy={busy}
          canConnect={!!api()}
          localTitle={localTitle}
          hasActive={!!active}
          onConfig={setConfig}
          onSubmit={() =>
            run(async () => {
              if (
                completionQueue.running ||
                completionQueue.entries.some((e) => e.state !== "done")
              )
                throw Error("请先同步完待完成标记，再更换飞书连接。");
              await api().configure(config);
              setConfig({ ...config, appSecret: "" });
              await refresh();
            })
          }
          onSetup={() =>
            run(async () => {
              await api().setup();
              notify("原表专注字段已就绪，保存时会回写对应番茄。");
            })
          }
          onRetrySync={() => run(() => requestSync())}
          onReconcile={() => run(() => requestSync(true))}
          onLocalTitle={setLocalTitle}
          onAddLocal={addLocal}
          {...windowControls}
        />
      ) : statsOpen ? (
        <StatsPanel
          localUsage={restState.usage}
          recording={restState.status === "recording"}
          weights={weights}
          records={shownRecords}
          onClose={() => setStatsOpen(false)}
          {...windowControls}
        />
      ) : (
        <main className={`content view-${view}`}>
          {view === "review" && active ? (
            <ReviewPanel
              capture={capture}
              active={active}
              accepted={accepted}
              completed={completed}
              mood={reviewMood}
              connected={connected}
              nextAvailable={nextAvailable}
              onAccepted={handleAccepted}
              onCompleted={handleCompleted}
              onMood={setReviewMood}
              onFinishWhole={carry => {
                const split = finishChoices(active);
                timer.confirm(carry ? split.seconds : split.wholeSeconds, split.count, reviewMood ?? undefined, carry);
              }}
              onSave={() => {
                timer.confirm(
                  Math.round(Number(accepted) * 60),
                  completed,
                  reviewMood ?? undefined
                );
              }}
              onSaveRest={() => {
                timer.confirm(
                  Math.round(Number(accepted) * 60),
                  completed,
                  reviewMood ?? undefined
                );
                timer.startBreak();
              }}
              onSaveNext={() => {
                const target =
                  active.task.kind === "free"
                    ? active.task.title === RESEARCH_CONTEXT && active.task.projectType === "research"
                      ? focusStartTask([], null, makeFreeTask)
                      : makeFreeTask()
                    : nextTask;
                timer.confirm(
                  Math.round(Number(accepted) * 60),
                  completed,
                  reviewMood ?? undefined
                );
                if (target) beginTask(target);
              }}
              onDiscard={() => {
                timer.discard();
              }}
              onCut={() => timer.cut(Math.round(Number(accepted)*60),reviewMood ?? undefined)}
              onReturn={timer.returnToTiming}
            />
          ) : view === "timing" && active ? (
            <FocusTimer
              capture={capture}
              active={activeDisplay!}
              tasks={boardTasks.filter(
                (t) =>
                  !active.task.sourceKey ||
                  t.sourceKey === active.task.sourceKey
              )}
              onChangeTask={changeActiveTask}
              blocked={timer.blocked}
              restSeconds={timer.restSeconds}
              shownTime={shownTime}
              onPause={timer.pause}
              onResume={() => { try { resumeFocus(); } catch (error: any) { notify(error.message, "error"); } }}
              onFinish={timer.finish}
            />
          ) : (
            <QuadrantBoard
              capture={sourceKey ? <HomeNotes key={sourceKey} scope={sourceKey}
                onCapture={title=>addQuickTask(title,"unu",1,undefined,true)}
              >{capture}</HomeNotes> : capture}
              resumeFree={resumableFreeTasks(timer.records,sourceKey||"local")}
              onResumeFree={task=>beginTask({...task,creditedSeconds:0,appliedSessionIds:[]})}
              tasks={quadrantTasks}
              retainedIds={retained.ids}
              failedRetained={new Set(queued.filter(e=>e.wholeTask && e.state==="failed").map(e=>e.task.taskId!))}
              onFinishRetained={task=>{
                const pending=retained.pendingIds.get(task.taskId!);
                if(pending && sourceKey){
                  try { editQueue.finishHomeCapture(pending,sourceKey); } catch(e:any){ notify(e.message,"error"); }
                } else completeChip(task,true);
              }}
              boardScope={boardScope}
              onMove={timer.blocked ? undefined : moveBoard}
              selected={selected}
              onSelect={(id) =>
                setSelected((previous) => (previous === id ? "" : id))
              }
              minutes={minutes}
              onMinutes={setMinutes}
              breakMinutes={timerPreferences.restMinutes}
              restDuration={timer.restDuration}
              onBegin={() => {
                beginTask(focusStartTask(boardTasks, selected, makeFreeTask));
              }}
              onBreak={timer.startBreak}
              busy={!connectionReady}
              blocked={timer.blocked}
              canBreak={timer.records.length > 0}
              restSeconds={timer.restSeconds}
              totalTomatoes={totalTomatoes}
              effectiveTotal={effectiveCount(shownRecords, weights)}
              weekTomatoes={weeklyTomatoes}
              weekTones={weekTones}
              pileTones={pileTones}
              farmNow={farmNow}
              onAdjust={macLocal ? undefined : (id,delta)=>{
                const fallback=delta===1 && retained.ids.has(id) && !boardTasks.some(t=>t.taskId===id)
                  ? quadrantTasks.find(t=>t.taskId===id) : undefined;
                adjust(id,delta,fallback);
              }}
              activeTaskId={
                active && active.task.kind !== "free"
                  ? active.task.taskId || ""
                  : ""
              }
              onComplete={completeChip}
              completing={""}
              onAddTask={addQuickTask}
              loadProjects={macLocal ? undefined : loadProjects}
              onTaskCategory={boardScope ? changeTaskCategory : undefined}
              records={shownRecords}
              weights={weights}
              journalSource={sourceKey || ""}
              journalConnected={connected}
            />
          )}
          <HistoryPanel
            restState={restState}
            weights={weights}
            journey={{
              scope: sourceKey || "local",
              focusSeconds: Math.max(1,Number(minutes)*60),
              breakSeconds: timerPreferences.restMinutes*60,
              ready: timer.ready && !timer.blocked && connectionReady,
              active: timer.active,
              restLog: actualRestLog?.scope === restScope ? actualRestLog : null,
              restAction,
              quickRestAction,
              cancelRestAction,
              restWindow,
              saveRestBackfill,
              onPlan: reportJourney,
              refreshToken: journeyRefresh,
              begin: (target, sessionId) => {
                if (
                  !timer.ready ||
                  timer.blocked ||
                  !connectionReady ||
                  loadingTasks
                )
                  throw Error("任务和计时记录尚未就绪");
                if (target && sourceKey && taskScope.current !== `${sourceKey}|${taskDay()}`)
                  throw Error("日期已变化，请先生成今日番茄以刷新任务");
                const task = target || {
                  id: crypto.randomUUID(),
                  title: "自由番茄",
                  kind: "free" as const,
                  source: sourceKey
                    ? ("feishu" as const)
                    : ("local" as const),
                  ...(sourceKey ? { sourceKey } : {}),
                };
                withRestEnd(() => timer.begin(
                  withPendingCredit(task),
                  minutes,
                  sessionId
                ), () => timer.getSnapshot().active?.id === sessionId && timer.getSnapshot().active?.status === "active");
                if (timer.getSnapshot().active?.id !== sessionId)
                  throw Error("专注未开始，请检查计时器或存储状态");
              },
              change: (target) =>
                changeActiveTask(target?.id || "__free__"),
              pause: () => {
                if (timer.getSnapshot().active?.status === "review")
                  throw Error("请先确认当前专注，再进入休息");
                withRestEnd(() => timer.pause(), () => timer.getSnapshot().active?.status !== "active");
              },
              resume: () => {
                const paused = timer.getSnapshot().active;
                if (paused?.status === "paused") {
                  resumeFocus();
                  const resumed = timer.getSnapshot().active;
                  if (resumed?.id !== paused.id || resumed.status !== "active")
                    throw Error("恢复未保存，请检查存储并重试");
                }
              },
            }}
            records={shownRecords}
            pendingCount={historyPending.length}
            queueCount={outbox.length + queued.length}
            queueError={!!(editQueue.storageError || completionQueue.storageError || queueFailed.length || outbox.some(e => e.state === "failed"))}
            queueDetails={<>
                {(outbox.length > 0 || editQueue.storageError) && (
                  <aside className="outbox-status" role="status">
                    <span>
                      {editQueue.storageError ||
                        `${outbox.filter(e=>!isCapturedTask(e)).length} 项待同步 · ${outbox.filter(isCapturedTask).length} 项待整理 · 安静5分钟后统一同步`}
                    </span>
                    {outbox.map((e) => (
                      <span key={e.id}>
                        {e.kind === "task"
                          ? (e.payload as QuickTask).title
                          : e.kind === "remove"
                          ? "减少番茄"
                          : `${e.kind === "color" ? "颜色修改" : "记录修改"}「${parseTitle((e.payload as PendingEdit).before?.task?.title || "专注记录").name}」`}
                        ：{isCapturedTask(e)?"待整理":e.state === "failed" ? e.error : "等待同步"}
                        {(e.kind === "edit" || e.kind === "color") && e.state === "failed" && (
                          <button className="btn-text" disabled={editQueue.running || syncing.current}
                            title="停止重试这次失败修改；保留本机记录和恢复副本，不撤回已写入飞书的部分"
                            aria-label={`放弃未同步修改 ${e.id}`}
                            onClick={()=>{try {
                              if (!sourceKey) throw Error("任务来源尚未就绪");
                              editQueue.discardFailedEdit(sourceKey,e.id);
                              notify("已停止重试这次修改；本机原记录和恢复副本已保留，已写入飞书的部分不撤回。");
                            } catch (error:any) { notify(error.message || "无法放弃修改，原内容已保留","error"); }}}
                          >放弃这次修改</button>
                        )}
                      </span>
                    ))}
                    {outbox.some((e) => e.state === "failed") && (
                      <button
                        className="btn-text"
                        onClick={() => {
                          requestSync();
                        }}
                      >
                        重试待同步操作
                      </button>
                    )}
                  </aside>
                )}
                {(queued.length > 0 || completionQueue.storageError) && (
                  <aside
                    className="completion-status"
                    role="status"
                    aria-label="完成标记同步"
                  >
                    <span>
                      {completionQueue.storageError ||
                        `已在本机标记，${queued.length} 个待同步到飞书 · 可继续标记`}
                    </span>
                    {queueFailed.length > 0 && (
                      <>
                        <span>
                          {queueFailed.length} 个暂未同步：
                          {queueFailed[0].task.title} — {queueFailed[0].error}
                        </span>
                        <button
                          onClick={() => {
                            try {
                              requestSync();
                            } catch (e: any) {
                              notify(e.message, "error");
                            }
                          }}
                        >
                          重试未同步项
                        </button>
                      </>
                    )}
                  </aside>
                )}
            </>}
            canSync={connected && !!api()}
            syncBusy={syncBusy}
            syncProgress={harvestProgress?.source === sourceKey && harvestProgress.state!=="done"
              ? {...harvestProgress,retryScheduled:needsRetry}
              : historyStatus?.source===sourceKey ? {...historyStatus,retryScheduled:retryHistory} : null}
            activeStartedAt={active?.startedAt}
            onSync={() => requestSync()}
            tasks={baseBoardTasks}
            onAddManual={timer.addManual}
            onEdit={editRecord}
            appendSource={sourceKey || ""}
            onAppend={connected && connectionReady && !loadingTasks && !timer.blocked
              ? (task) => adjust(task.taskId!, 1, task)
              : undefined}
            onRecolor={recolorRecord}
            dayReviews={dayReviews}
            reviewState={reviewState}
            editingIds={editingIds}
            lockedIds={outbox.filter(e=>e.attempted || e.state === "failed").filter(e=>e.kind === "edit" || e.kind === "color").map(e=>(e.payload as PendingEdit).before.id)}
            onGenerate={() => generate()}
            refreshedLabel={dailyRefresh.source === sourceKey ? refreshLabel(dailyRefresh.stamp) ||
              (dailyRefresh.stamp?.failedAt && dailyRefresh.stamp.failedAt>=refreshBoundary(Date.now())
                ? dailyRefresh.stamp.retryAt ? "自动刷新待补试" : "自动刷新未完成"
                : Date.now()>=refreshBoundary(Date.now()) && active ? "待专注结束后刷新" : "") : ""}
            generating={generating || silentGenerating}
            genStageText={genStageText}
            genPercent={genPercent}
            genFailed={genStage?.stage === "error"}
            refreshBusy={busy || loadingTasks || syncBusy}
            onWeekGoalMet={(total, goal) => {
              notify(`本周目标达成 🍅（${total}/${goal}）`);
              playTimeUp();
            }}
            onMilestone={(m) => notify(`第 ${m} 面小旗升起了`)}
            onOpenStats={() => setStatsOpen(true)}
            {...windowControls}
          />
        </main>
      )}
      {toast && (
        <div
          className={`toast ${toast.kind}`}
          role={toast.kind === "error" ? "alert" : "status"}
        >
          <span>{toast.text}</span>
          {toast.kind === "error" && (
            <button
              className="toast-close"
              aria-label="关闭提示"
              onClick={() => setToast(null)}
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}
