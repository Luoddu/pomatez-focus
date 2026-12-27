import FarmShare from "./FarmShare";
import { useGoalPopover } from "./useGoalPopover";
import ResearchGoal from "./ResearchGoal";
import { loadResearchGoals } from "../research";
import HarvestSync, { HarvestProgress } from "./HarvestSync";
import TodayJourney, { JourneyControls } from "./TodayJourney";
import ScientificRest, { RestState } from "./ScientificRest";
import SleepPanel from "./SleepPanel";
import { companionGreeting } from "../wellbeing.js";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FocusSession,
  FocusTask,
  ProjectType,
  isSpikyMood,
  moodLabel,
} from "../session";
import {
  tomatoRecordTone,
  PROJECT_LABELS,
  PROJECT_TONES,
  tomatoCategoryLabel,
  harvestTier,
  beijingWeekStart,
  beijingMonthStart,
  crossedFlags,
} from "../week";
import {
  WEEK_GOAL_DEFAULT,
  goalFill,
  goalMet,
  goalProgressRatio,
  isValidGoal,
  loadWeekGoals,
  saveWeekGoal,
  weekKeyOf,
} from "../weekgoal";
import { useCountUp } from "../countup";
import {
  LogoIcon,
  WindowControls,
  durationText,
  parseTitle,
  recordTime,
} from "./shared";
import { useCalendarNotes } from "../useCalendarNotes";
import HeatmapCalendar from "./HeatmapCalendar";
import ManualEntry from "./ManualEntry";
import ManualEntryDialog from "./ManualEntryDialog";
import { dailyFocusTheme } from "../stats";
import { PROJECT_TYPES, recordCategory } from "../classification.js";
import { reviewDayKey, reviewTheme } from "../reviewCache";
import {
  DEFAULT_WEIGHTS,
  effectiveCount,
  effectiveRecords,
  effectiveWeekCount,
  formatEffective,
  hasDiscountedRecords,
} from "../weights";
import type { TomatoWeights } from "../weights";

function countSize(value: string) {
  return { "--digit-ems": Math.max(1, value.length * .58) } as React.CSSProperties;
}

function researchInk(count: string) {
  // Compress the count range so weekly and lifetime totals share one legible red scale.
  const depth = Math.min(100, 100 * Math.log1p(Number(count)) / Math.log1p(1000));
  return `color-mix(in srgb, #c86c5c, #a13229 ${depth}%)`;
}

function OverviewRatio({ part, total, label }: { part: string; total: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    // Measure the two nonshrinking runs in em. CSS can then fit the same
    // digits to the available column on resize and in the share snapshot.
    const width = Array.from(row.children).reduce((sum, child) => sum + child.getBoundingClientRect().width, 0);
    const size = parseFloat(getComputedStyle(row).fontSize);
    if (width > 0 && size > 0) row.style.setProperty("--ratio-ems", String(width / size));
  }, [part, total]);
  return <div ref={ref} className="metric-ratio" aria-label={label}>
    <b style={{ color: researchInk(part) }}>{part}</b><em><i aria-hidden="true">/</i>{total}</em>
  </div>;
}

const WEEK_CHARS = "日一二三四五六";
const dayLabel = (value: number) => {
  const date = new Date(value);
  const today = new Date();
  const week = `周${WEEK_CHARS[date.getDay()]}`;
  if (date.toDateString() === today.toDateString())
    return `今天 · ${week}`;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString())
    return `昨天 · ${week}`;
  const md = `${date.getMonth() + 1}.${date.getDate()}`;
  const year =
    date.getFullYear() !== today.getFullYear()
      ? `${date.getFullYear()}.`
      : "";
  return `${year}${md} · ${week}`;
};
// 今天空态邀请语：按本地日期做种子，一天内稳定
const TODAY_INVITES = [
  "田里还空着，种一颗 25 分钟的番茄吧 🍅",
  "稻草人等你开工啦 🌾",
  "今日第一颗番茄，就从现在开始 🌱",
  "小种子已备好，点下开始就会发芽 🌱",
  "农夫不忙，田里慌，来种一颗吧 🍅",
  "今天的第一垄地，等你来翻 ✨",
  "泡杯茶，点「整理科研上下文」，番茄自己长 🍵",
  "空田不丢人，种下就赢了 🌻",
  "蝴蝶都来了，就差你的第一颗番茄 🦋",
  "攒番茄的好天气，别浪费啦 ☀️",
];
const todayInvite = () => {
  const guidance = companionGreeting(Date.now(), 0);
  if (guidance.kind !== "day") return guidance.text;
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor(
    (now.getTime() - start.getTime()) / 86400000
  );
  return TODAY_INVITES[
    (now.getFullYear() * 400 + dayOfYear) % TODAY_INVITES.length
  ];
};
// 同步状态 → 圆点 + 文案：绿=已上云、橙=待同步、灰=本地。颜色弱依赖，
// 文案始终完整，色点只是快速扫读锚点
const syncInfo = (
  record: FocusSession
): { cls: string; text: string } => {
  if (record.cloudRowMissing) return {cls:"is-local",text:"云端未查到原行 · 本机留存"};
  if (record.cloudSynced)
    return { cls: "is-synced", text: "已共享到飞书" };
  if (record.sync === "synced")
    return {
      cls: "is-pending",
      text:
        record.syncTarget === "plan"
          ? "已记账 · 待共享成果"
          : "旧会话已记账 · 待共享成果",
    };
  if (record.sync === "pending")
    return { cls: "is-pending", text: "待同步飞书" };
  return { cls: "is-local", text: "本地记录" };
};

const SyncBadge = ({ record }: { record: FocusSession }) => {
  const { cls, text } = syncInfo(record);
  return (
    <span className={`r-sync ${cls}`}>
      <i className="r-sync-dot" aria-hidden="true" />
      {text}
    </span>
  );
};

// 铅笔小图标：记录行的「修改」入口，悬浮行时浮现
const PencilIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M11.2 2.3a1.4 1.4 0 0 1 2 0l.5.5a1.4 1.4 0 0 1 0 2L6 12.5l-2.9.7.7-2.9L11.2 2.3Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

// 里程碑小旗：未达成时只改变颜色，旗面始终直立。

export default function HistoryPanel({
  records,
  pendingCount,
  queueCount, queueError, queueDetails,
  canSync,
  syncBusy,
  syncProgress = null,
  activeStartedAt,
  onSync,
  tasks,
  onAddManual,
  onEdit,
  onAppend,
  appendSource,
  onRecolor,
  dayReviews = {},
  reviewState = "loaded",
  editingIds = [],
  lockedIds = [],
  onGenerate,
  refreshedLabel,
  generating,
  genStageText,
  genPercent,
  genFailed,
  refreshBusy,
  settingsOpen,
  onToggleSettings,
  onToggleCompact,
  onWeekGoalMet,
  onOpenStats,
  onMilestone,
  restState,
  journey,
  weights,
}: {
  records: FocusSession[];
  weights?: TomatoWeights;
  pendingCount: number;
  queueCount: number;
  queueError: boolean;
  queueDetails: React.ReactNode;
  canSync: boolean;
  syncBusy: boolean;
  syncProgress?: HarvestProgress | null;
  activeStartedAt?: number;
  onSync: () => void;
  tasks: FocusTask[];
  onAddManual: (record: FocusSession) => void;
  onEdit?: (before: FocusSession, after: FocusSession) => void;
  onAppend?: (task: FocusTask) => void;
  appendSource?: string;
  onRecolor?: (record: FocusSession, type?: ProjectType) => void;
  dayReviews?: Record<string, string>;
  reviewState?: "loading" | "loaded" | "error";
  editingIds?: string[];
  lockedIds?: string[];
  onGenerate: () => void;
  refreshedLabel: string;
  generating: boolean;
  genStageText: string;
  genPercent: number;
  genFailed: boolean;
  refreshBusy: boolean;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onToggleCompact: () => void;
  onWeekGoalMet?: (total: number, goal: number) => void;
  onOpenStats?: () => void;
  onMilestone?: (milestone: number) => void;
  restState: RestState;
  journey: JourneyControls;
}) {
  const [queueOpen, setQueueOpen] = useState(false);
  const macLocal = !!process.env.REACT_APP_MAC_VERSION && !canSync;
  const hasQueueDetails = queueCount > 0 || queueError;
  useEffect(() => { if (!hasQueueDetails) setQueueOpen(false); }, [hasQueueDetails]);
  const [entryOpen, setEntryOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<FocusSession | null>(
    null
  );
  const [openDays, setOpenDays] = useState<string[]>([]);
  const [colorMenu, setColorMenu] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [colorError, setColorError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const menuRecord = records.find((r) => r.id === colorMenu?.id);
  useEffect(() => {
    if (!colorMenu) return;
    const close = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node))
        setColorMenu(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setColorMenu(null);
    };
    menuRef.current
      ?.querySelector<HTMLButtonElement>("button")
      ?.focus();
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
    };
  }, [colorMenu]);
  // 周目标：覆盖表（仅按周键），chip 显示本周已收/目标，悬浮开弹窗仅改本周
  const [goals, setGoals] = useState(loadWeekGoals);
  const [researchGoals, setResearchGoals] = useState(loadResearchGoals);
  const { notes, noteError } = useCalendarNotes();
  const [calendarNow, setCalendarNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setCalendarNow(Date.now());
    refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [records]);
  useEffect(()=>{const reload=()=>{setGoals(loadWeekGoals());setResearchGoals(loadResearchGoals());};window.addEventListener("pomatez:preferences-changed",reload);return ()=>window.removeEventListener("pomatez:preferences-changed",reload);},[]);
  const modeKey = "pomatez-focus-calendar-view-v1";
  const [researchOnly, setResearchOnly] = useState(() => {
    try { return localStorage.getItem(modeKey) === "research"; } catch { return false; }
  });
  const selectCalendar = (onlyResearch: boolean) => {
    setResearchOnly(onlyResearch);
    try { localStorage.setItem(modeKey, onlyResearch ? "research" : "all"); } catch { /* Current session still switches. */ }
  };
  const [goalInput, setGoalInput] = useState("");
  const [goalError, setGoalError] = useState("");
  const weekTotal = effectiveWeekCount(records, Date.now(), weights);
  // Compare values, not prop identity: an equivalent settings object is no change.
  const weightsKey = JSON.stringify({ ...DEFAULT_WEIGHTS, ...weights });
  const currentGoal = goals[weekKeyOf(Date.now())] ?? WEEK_GOAL_DEFAULT;
  const goalEditor = useGoalPopover(() => { setGoalInput(String(currentGoal)); setGoalError(""); });
  const weekMet = goalMet(weekTotal, currentGoal);
  // 达成庆祝只在「本会话内由未达成变成达成」时触发一次；
  // 挂载基线已达成（历史达成/重开 App）不重复播报
  const celebratedRef = useRef<{
    week: string;
    weightsKey: string;
    celebrated: boolean;
  } | null>(null);
  useEffect(() => {
    const key = weekKeyOf(Date.now());
    const baseline = celebratedRef.current;
    if (!baseline || baseline.week !== key || baseline.weightsKey !== weightsKey) {
      celebratedRef.current = { week: key, weightsKey, celebrated: weekMet };
      return;
    }
    if (weekMet && !baseline.celebrated) {
      baseline.celebrated = true;
      onWeekGoalMet?.(weekTotal, currentGoal);
    }
  }, [weekMet, weekTotal, currentGoal, onWeekGoalMet, weightsKey]);
  const saveGoal = () => {
    const value = Number(goalInput);
    if (!isValidGoal(value)) {
      setGoalError("请输入 1–350 的整数");
      return;
    }
    setGoals(saveWeekGoal(Date.now(), value));
    goalEditor.close();
    setGoalError("");
  };
  const todayRecords = records.filter(
    (r) =>
      new Date(r.startedAt).toDateString() === new Date().toDateString()
  );
  const completedTotal = (list: FocusSession[]) =>
    list.reduce((total, record) => total + (record.completedCount ?? 0), 0);
  // 保存番茄后概览数字 count-up 滚动到新值（纯展示层，减动效时跳变）
  const shownTodayTomatoes = useCountUp(
    completedTotal(todayRecords)
  );
  const saved = records.filter(r => r.status === "saved");
  const research = saved.filter(r => recordCategory(r) === "research");
  const researchSince = (start: number) => formatEffective(effectiveCount(
    research.filter(r => r.startedAt >= start && r.startedAt <= calendarNow), weights
  ));
  const weeklyResearch = researchSince(beijingWeekStart(calendarNow));
  const monthlyResearch = researchSince(beijingMonthStart(calendarNow));
  // The existing count-up hook interpolates integers; effective values must not round up.
  const shownWeekTotal = formatEffective(weekTotal);
  const todayEffective = effectiveCount(todayRecords, weights);
  const todayDiscounted = hasDiscountedRecords(todayRecords, weights);
  const totalTomatoes = effectiveCount(records, weights);
  const todayTier = harvestTier(todayDiscounted ? todayEffective : shownTodayTomatoes);
  // Preserve existing milestone notifications; the compact farm bar needs no timer.
  const milestoneBase = useRef<{ total: number; weightsKey: string } | null>(null);
  useEffect(() => {
    if (!milestoneBase.current || milestoneBase.current.weightsKey !== weightsKey) {
      milestoneBase.current = { total: totalTomatoes, weightsKey };
      return;
    }
    const prev = milestoneBase.current.total;
    milestoneBase.current.total = totalTomatoes;
    const crossed = crossedFlags(prev, totalTomatoes);
    if (!crossed.length) return;
    const top = crossed[crossed.length - 1];
    onMilestone?.(top);
  }, [totalTomatoes, weightsKey, onMilestone]);
  const todayCount = todayDiscounted ? formatEffective(todayEffective) : String(shownTodayTomatoes);
  const researchCount = String(completedTotal(research));
  const savedCount = String(completedTotal(saved));
  const groups = records
    .slice()
    .sort((a, b) => b.startedAt - a.startedAt)
    .reduce((result, record) => {
      const label = dayLabel(record.startedAt);
      const group = result.find((item) => item.date === label);
      if (group) group.records.push(record);
      else result.push({ date: label, records: [record] });
      return result;
    }, [] as { date: string; records: FocusSession[] }[]);
  // 今天永远在最前，即使还没有任何记录
  const todayKey = dayLabel(Date.now());
  if (!groups.length || groups[0].date !== todayKey)
    groups.unshift({ date: todayKey, records: [] });
  const renderRecords = (items: FocusSession[], interactive = false) => (
    <ul className="record-list">
      {items.map((r) => {
        return (
          <li
            className="record"
            key={r.id}
            tabIndex={interactive && onRecolor ? 0 : undefined}
            aria-label={
              interactive && onRecolor
                ? "专注记录，右键更改番茄分类"
                : undefined
            }
            onContextMenu={(e) => {
              if (!interactive || !onRecolor) return;
              e.preventDefault();
              setColorError("");
              setColorMenu({
                id: r.id,
                x: Math.max(
                  8,
                  Math.min(
                    e.clientX,
                    window.innerWidth - 224
                  )
                ),
                y: Math.max(
                  8,
                  Math.min(
                    e.clientY,
                    window.innerHeight - 325
                  )
                ),
              });
            }}
            onKeyDown={(e) => {
              if (
                !interactive || !onRecolor ||
                !(
                  e.key === "ContextMenu" ||
                  (e.shiftKey && e.key === "F10")
                )
              )
                return;
              e.preventDefault();
              const rect =
                e.currentTarget.getBoundingClientRect();
              setColorError("");
              setColorMenu({
                id: r.id,
                x: Math.min(
                  rect.left,
                  window.innerWidth - 224
                ),
                y: Math.max(
                  8,
                  Math.min(
                    rect.bottom,
                    window.innerHeight - 325
                  )
                ),
              });
            }}
          >
            <span
              className={`r-icon${
                isSpikyMood(r.mood) ? " spiky" : ""
              }`}
              title={`${
                r.colorOverride
                  ? `手动分类：${
                      PROJECT_LABELS[r.colorOverride]
                    }`
                  : tomatoCategoryLabel(r.task)
              }${
                r.mood != null
                  ? ` · 本次感受：${moodLabel(r.mood)}`
                  : ""
              }`}
            >
              <LogoIcon
                size={14}
                tone={tomatoRecordTone(r)}
                spiky={isSpikyMood(r.mood)}
              />
            </span>
            <div className="r-main">
              <div className="r-line1">
                <span className="r-time">
                  {recordTime(r.startedAt)} —{" "}
                  {r.endedAt ? recordTime(r.endedAt) : ""}
                </span>
                <span className="r-task">
                  {parseTitle(r.task.title).name}
                </span>
                <span className="r-dur">
                  {durationText(r.acceptedSeconds || 0)}
                </span>
              </div>
              <div className="r-sub">
                {hasDiscountedRecords([r], weights) ? "有效" : "完成"} {formatEffective(effectiveCount([r], weights))} 个 ·{" "}
                <SyncBadge record={r} />
                {interactive && onEdit && (
                  <button
                    className="btn-text record-edit"
                    aria-label={`修改记录 ${r.id}`}
                    title="修改这条记录"
                    disabled={lockedIds.includes(r.id)}
                    onClick={() => {
                      setEntryOpen(false);
                      setEditRecord(r);
                    }}
                  >
                    <PencilIcon />
                    {editingIds.includes(r.id)
                      ? "修改 · 待同步"
                      : "修改"}
                  </button>
                )}
                {interactive && onAppend && appendSource &&
                  r.task.source === "feishu" &&
                  r.task.sourceKey === appendSource &&
                  r.task.taskId &&
                  !r.task.taskId.startsWith("quick-") &&
                  !r.task.quickTask && r.task.kind !== "free" && (
                  <button
                    className="adjust-btn record-append"
                    aria-label={`增加番茄：${parseTitle(r.task.title).name}`}
                    title="为这项任务增加一个今日番茄"
                    onClick={() => onAppend(r.task)}
                  >
                    ＋
                  </button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="right-col">
      <div className="side-section overview-section">
        <div className="side-title">
          概览
          <span className="side-title-actions">
            <FarmShare />
            {onOpenStats && (
              <button
                className="btn-text overview-action"
                aria-label="专注统计"
                title="周 / 月 / 季 / 年统计与时段热力"
                onClick={onOpenStats}
              >
                统计
              </button>
            )}
            {/* Same compact feedback for both foreground and background work. */}
            {macLocal ? <span className="btn-text" title="点四象限的＋添加任务，飞书可在设置中选配">本机模式</span> : <button
              className={`btn-text gen-btn overview-action${
                generating ? " busy" : ""
              }${refreshedLabel && !genStageText ? " refreshed" : ""
              }${genFailed ? " failed" : ""}${
                genPercent === 100 ? " complete" : ""
              }`}
              aria-label="生成今日番茄"
              title={
                genStageText
                  ? `${genStageText}${
                      generating
                        ? "（按步骤估算进度，非耗时百分比）"
                        : ""
                    }`
                  : `${refreshedLabel || "每天08:30自动刷新"} · 点击手动刷新今日番茄`
              }
              disabled={refreshBusy || generating}
              onClick={onGenerate}
            >
              <span
                className="gen-label"
                aria-live="polite"
                aria-atomic="true"
              >
                {genStageText || refreshedLabel || "08:30自动刷新"}
              </span>
              {genStageText && (
                <span
                  className="gen-track"
                  role={generating ? "progressbar" : undefined}
                  aria-label="今日番茄步骤进度"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={genPercent}
                  aria-valuetext={`${genStageText}，步骤估算 ${genPercent}%`}
                >
                  <span
                    className="gen-fill"
                    style={{
                      width: `${genFailed ? 100 : genPercent}%`,
                    }}
                  />
                </span>
              )}
            </button>}
          </span>
          <WindowControls
            settingsOpen={settingsOpen}
            onToggleSettings={onToggleSettings}
            onToggleCompact={onToggleCompact}
          />
        </div>
        <div className="stat-grid">
          <div className="card stat overview-metrics" role="group" aria-label="番茄概览">
            <div className="overview-metric" data-stat="今日番茄" title={todayDiscounted ? "按有效番茄比例折算" : undefined}>
              <strong style={countSize(todayCount)} data-tier={todayTier || undefined}>{todayCount}</strong>
              <span className="metric-caption">今日番茄</span>
            </div>
            {([["本周科研番茄", weeklyResearch], ["本月科研番茄", monthlyResearch]] as const).map(([label, count]) => (
              <div className="overview-metric" key={label} data-stat={label}>
                <strong style={{ ...countSize(count), color: researchInk(count) }}>{count}</strong>
                <span className="metric-caption">{label}</span>
              </div>
            ))}
            <div className="overview-metric" data-stat="科研番茄 / 总番茄" title={researchCount + " / " + savedCount}>
              <OverviewRatio part={researchCount} total={savedCount} label={"科研番茄 / 总番茄 " + researchCount + " / " + savedCount} />
              <span className="metric-caption">科研番茄 / 总番茄</span>
            </div>
          </div>
          <TodayJourney records={records} weights={weights} tasks={tasks} controls={journey} />
        </div>

      </div>
      <div className="rest-calendar-group">
      <div className="rhythm-dashboard">
        <ScientificRest state={restState} compact />
        <SleepPanel notes={notes} />
      </div>
      <div className="side-section calendar-section">
        <div className="side-title research-goals-title">
          番茄月历
          <ResearchGoal records={records} weights={weights} goals={researchGoals} onGoals={setResearchGoals}
            selected={researchOnly} onSelect={()=>selectCalendar(true)} now={calendarNow} />
          <span className="weekgoal" {...goalEditor.bindings}>
            <button
              type="button"
              className={`weekgoal-chip${weekMet ? " met" : ""}`}
              aria-label="查看全部番茄月历"
              aria-pressed={!researchOnly}
              aria-expanded={goalEditor.open}
              aria-describedby="total-goal-help"
              onClick={() => { selectCalendar(false); goalEditor.close(); }}
              onKeyDown={e => {
                if (e.key === "ArrowDown") {
                  e.preventDefault(); goalEditor.show();
                }
              }}
            >
              <span
                className="wg-fill"
                aria-hidden="true"
                style={{
                  width: `${
                    Math.round(
                      goalProgressRatio(weekTotal, currentGoal) * 1000
                    ) / 10
                  }%`,
                  ...(weekMet
                    ? {}
                    : {
                        background: goalFill(
                          goalProgressRatio(weekTotal, currentGoal)
                        ),
                      }),
                }}
              />
              <span className="wg-text">
                周目标 <span className="wg-now">{shownWeekTotal}</span>/
                <span className="wg-goal">{currentGoal}</span>
              </span>
            </button>
            <span id="total-goal-help" hidden>点击查看全部番茄；悬停或按 ↓ 设置周目标</span>
            {goalEditor.open && (
              <div
                className="weekgoal-pop"
                role="dialog"
                aria-label="设置本周目标"
              >
                <div className="weekgoal-row">
                  <input
                    type="number"
                    min={1}
                    max={350}
                    step={1}
                    value={goalInput}
                    aria-label="本周目标数"
                    onChange={(e) => setGoalInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveGoal();
                    }}
                  />
                  <button
                    type="button"
                    className="btn-small outline"
                    onClick={saveGoal}
                  >
                    保存
                  </button>
                </div>
                {goalError ? (
                  <div className="weekgoal-error" role="alert">
                    {goalError}
                  </div>
                ) : (
                  <div className="weekgoal-hint">
                    仅本周生效，未设置的周默认 {WEEK_GOAL_DEFAULT}
                  </div>
                )}
              </div>
            )}
          </span>
        </div>
        <HeatmapCalendar notes={notes} noteError={noteError} records={records} goals={researchOnly ? researchGoals : goals} weights={weights} researchOnly={researchOnly} now={calendarNow}
          renderDayRecords={(day, researchItems) => {
            const selected = groups.find(group => group.date === dayLabel(day.getTime()));
            const items = researchItems ? [...researchItems].sort((a,b)=>b.startedAt-a.startedAt) : selected?.records;
            return items?.length ? renderRecords(items) : <p className="record-invite">{researchOnly ? "当天没有科研记录" : "当天没有专注记录"}</p>;
          }} />
      </div>
      </div>
      <div className="side-section records-section">
        <div className="side-title">
          专注积累
          <span className="side-title-actions">
            <HarvestSync progress={syncProgress} />
            {hasQueueDetails && <button type="button" className="btn-text" aria-label="同步队列"
              aria-haspopup="dialog" title="查看待同步事项与处理详情" onClick={() => setQueueOpen(true)}>
              {queueError ? "待处理" : "队列"}{queueCount > 0 && `·${queueCount}`}
            </button>}
            <button
              className="btn-text"
              onClick={() => setEntryOpen((open) => !open)}
            >
              {entryOpen ? "收起" : "补记"}
            </button>
            {!macLocal && <button
              className="btn-text"
              aria-label="手动同步"
              title={
                !canSync
                  ? "请先连接飞书"
                  : pendingCount
                  ? `上传 ${pendingCount} 条待同步记录并获取其他电脑成果`
                  : "获取其他电脑的专注成果"
              }
              disabled={!canSync || syncBusy}
              onClick={onSync}
            >
              {`手动同步${pendingCount ? ` (${pendingCount})` : ""}`}
            </button>}
            {/* 「导出」按用户要求隐藏不渲染；导出实现（FocusApp.exportRecords）
                保留，恢复时还原下方按钮即可
            <button className="btn-text" onClick={onExport}>
              导出
            </button>
            */}
          </span>
        </div>
        {queueOpen && hasQueueDetails && <ManualEntryDialog title="同步队列" onClose={() => setQueueOpen(false)}>
          {queueDetails}
        </ManualEntryDialog>}
        {entryOpen && (
          <ManualEntryDialog title="补记专注" onClose={()=>setEntryOpen(false)}>
          <ManualEntry
            tasks={tasks}
            activeStartedAt={activeStartedAt}
            onSave={(record) => {
              onAddManual(record);
              setEntryOpen(false);
            }}
            onCancel={() => setEntryOpen(false)}
          />
          </ManualEntryDialog>
        )}
        {editRecord && onEdit && (
          <ManualEntryDialog title="修改专注" onClose={()=>setEditRecord(null)}>
          <ManualEntry
            key={editRecord.id}
            initial={editRecord}
            tasks={tasks}
            onSave={(record) => {
              onEdit(editRecord, record);
              setEditRecord(null);
            }}
            onCancel={() => setEditRecord(null)}
          />
          </ManualEntryDialog>
        )}
        <div className="card records">
          {groups
            .map((group) => (
              <section
                className={`record-day${
                  group.date === todayKey ? " is-today" : ""
                }${
                  group.date !== todayKey &&
                  !openDays.includes(group.date)
                    ? " is-folded"
                    : ""
                }`}
                key={group.date}
              >
                <h4>
                  <span className="day-date">{group.date}</span>
                  {(() => {
                    const theme =
                      group.date === todayKey ||
                      openDays.includes(group.date)
                        ? dailyFocusTheme(effectiveRecords(group.records, weights))
                        : null;
                    return theme ? (
                      <span
                        className="day-theme"
                        title={`当天主要做的事：${theme}`}
                      >
                        {theme}
                      </span>
                    ) : null;
                  })()}
                  {(() => {
                    const dayCount = effectiveCount(group.records, weights);
                    const tier = harvestTier(dayCount);
                    return (
                      <span
                        className={`day-total${tier ? ` ${tier}` : ""}`}
                      >
                        共 {formatEffective(dayCount)} 个番茄
                      </span>
                    );
                  })()}
                  {group.date !== todayKey &&
                    openDays.includes(group.date) && (
                      <button
                        className="btn-text day-collapse"
                        aria-label={`收起 ${group.date}`}
                        onClick={() =>
                          setOpenDays((days) =>
                            days.filter((d) => d !== group.date)
                          )
                        }
                      >
                        收起
                      </button>
                    )}
                </h4>
                {group.date !== todayKey &&
                !openDays.includes(group.date) ? (
                  <button
                    className="day-glass"
                    aria-label={`展开 ${group.date} 明细`}
                    aria-expanded={false}
                    onClick={() =>
                      setOpenDays((days) => [...days, group.date])
                    }
                  >
                    <span className="day-review-text">
                      {reviewTheme(dayReviews[
                        reviewDayKey(group.records[0].startedAt)
                      ]) ||
                        (reviewState === "loading"
                          ? "正在读取当日主题…"
                          : reviewState === "error"
                          ? "当日主题暂未读取"
                          : "暂无当日主题")}
                    </span>
                    <span className="day-review-footer">
                      {durationText(
                        group.records.reduce(
                          (sum, r) => sum + (r.acceptedSeconds || 0),
                          0
                        )
                      )}
                      <span>查看明细 ›</span>
                    </span>
                  </button>
                ) : group.records.length === 0 ? (
                  <p className="record-invite">{todayInvite()}</p>
                ) : (
                  renderRecords(group.records, true)
                )}
              </section>
            ))}
        </div>
        {colorMenu &&
          menuRecord &&
          onRecolor &&
          createPortal(
            <div
              ref={menuRef}
              className="record-color-menu"
              role="menu"
              aria-label="番茄分类"
              onKeyDown={(e) => {
                if (
                  !["ArrowDown", "ArrowUp", "Home", "End"].includes(
                    e.key
                  )
                )
                  return;
                e.preventDefault();
                const buttons = Array.from(
                  e.currentTarget.querySelectorAll<HTMLButtonElement>(
                    "button:not(:disabled)"
                  )
                );
                const current = buttons.indexOf(
                  document.activeElement as HTMLButtonElement
                );
                const index =
                  e.key === "Home"
                    ? 0
                    : e.key === "End"
                    ? buttons.length - 1
                    : (current +
                        (e.key === "ArrowDown" ? 1 : -1) +
                        buttons.length) %
                      buttons.length;
                buttons[index]?.focus();
              }}
              style={{ left: colorMenu.x, top: colorMenu.y }}
            >
              <span className="color-menu-title">番茄类型</span>
              {PROJECT_TYPES.map((type) => (
                <button
                  key={type}
                  role="menuitemradio"
                  aria-checked={recordCategory(menuRecord) === type}
                  disabled={lockedIds.includes(menuRecord.id)}
                  onClick={() => {
                    try {
                      onRecolor(menuRecord, type);
                      setColorMenu(null);
                    } catch (e: any) {
                      setColorError(e.message || "改色未完成");
                    }
                  }}
                >
                  <i style={{ background: PROJECT_TONES[type] }} />
                  {PROJECT_LABELS[type]}
                  {recordCategory(menuRecord) === type && (
                    <span>✓</span>
                  )}
                </button>
              ))}
              <button
                className="color-reset"
                role="menuitem"
                disabled={
                  !menuRecord.colorOverride ||
                  lockedIds.includes(menuRecord.id)
                }
                onClick={() => {
                  try {
                    onRecolor(menuRecord, undefined);
                    setColorMenu(null);
                  } catch (e: any) {
                    setColorError(e.message || "改色未完成");
                  }
                }}
              >
                恢复项目默认
              </button>
              {colorError && <p role="alert">{colorError}</p>}
            </div>,
            document.body
          )}
      </div>
    </div>
  );
}
