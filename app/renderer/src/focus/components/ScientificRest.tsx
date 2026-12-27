import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./shared";
import type { FocusSession } from "../session";
import { dailyRestProgress } from "../restProgress";
import { dailyUsage, dailySessions } from "../dailyUsage";
import { DEFAULT_WEIGHTS, TomatoWeights } from "../weights";
import {
  durationText,
  localUsageClock,
  displayUsage,
  monitorDetail,
  quotaDisplay,
} from "../restDisplay";

type Usage = {
  day: string;
  start: number;
  end: number;
  totalSeconds: number;
  bilibili: number;
  xiaohongshu: number;
  coverageStart: number | null;
  hours: { hour: number; bilibili: number; xiaohongshu: number }[];
  sessions: {
    start: number;
    end: number;
    site: "bilibili" | "xiaohongshu";
  }[];
};
type FocusLock={strict?:boolean;enabled:boolean;plannedEnabled:boolean;goal:number;quotaMinutes:number;releaseMinutes:number;plannedReleaseMinutes:number;day:string;count:number|null;reached:boolean;lockedForChanges:boolean;releasing:boolean;until:number;blocked:boolean;quotaSpent:boolean;error:string};
export type RestState = {
  sharedEntertainment?:{enabled:boolean;connected:boolean;error:string;quotaMs:number;reservedMs:number;remainingMs:number;releaseMs:number;cooldownMs:number};
  strictSupervision?:{enabled:boolean;directories?:number;error:string;games:{running:boolean;checkedAt:number;blocked:number;error:string};bedtimeError:string};
  browserControl?: { policy: { mode: "mirror"|"pause"|"cooldown"|"quota"; cooldownMinutes: number; autoRaise: boolean }; connected:boolean; pausedCount:number; pauseKey:string; checkedAt:number|null; error:string; installed:boolean;gameRulesReady?:boolean;focusLockCapable?:boolean;leaseCapable?:boolean;focusLock?:FocusLock };
  settings: {
    quotaMinutes: number;
    supervise: boolean;
    pomodoroGoal: number;
    reminderMinutes: number;
  };
  progress: { day: string; completedCount: number; effectiveCount?: number; gymAvailable?: boolean } | null;
  usage: Usage | null;
  status: "connecting" | "recording" | "interrupted";
  message: string;
  updatedAt: number | null;
  live?: {
    checkedAt: number;
    startedAt: number;
    site: "bilibili" | "xiaohongshu" | null;
    estimateFrom: number | null;
    expiresAt: number;
    detail: string;
  } | null;
  reminder: {
    key: string;
    excessMinutes: number;
    kind: "focus" | "quota";
    watchedMinutes: number;
    watchedSeconds?:number;
    excessSeconds?:number;
    completedCount: number | null;
  } | null;
};
const initial: RestState = {
  settings: {
    quotaMinutes: 60,
    supervise: true,
    pomodoroGoal: 12,
    reminderMinutes: 5,
  },
  progress: null,
  usage: null,
  status: "connecting",
  message: "正在连接本机 ActivityWatch",
  updatedAt: null,
  reminder: null,
};
export function useScientificRest(
  records: FocusSession[],
  ready: boolean,
  gymAvailable = false,
  weights: TomatoWeights = DEFAULT_WEIGHTS
) {
  const [state, setState] = useState(initial);
  useEffect(() => {
    const bridge = api();
    let mounted = true,
      received = false;
    if (!bridge?.restState) {
      setState({
        ...initial,
        status: "interrupted",
        message: "需要桌面版连接 ActivityWatch",
      });
      return;
    }
    const off = bridge.onRestState((next: RestState) => {
      received = true;
      if (mounted) setState(next);
    });
    bridge
      .restState()
      .then((next: RestState) => {
        if (mounted && !received) setState(next);
      })
      .catch(() => {
        if (mounted)
          setState({
            ...initial,
            status: "interrupted",
            message: "本机统计连接失败",
          });
      });
    return () => {
      mounted = false;
      off();
    };
  }, []);
  const { day: progressDay, completedCount, effectiveCount } = dailyRestProgress(
    records,
    state.updatedAt || Date.now(),
    weights
  );
  const reportedCount = ready ? completedCount : null;
  useEffect(() => {
    const bridge = api();
    if (bridge?.restProgress)
      void bridge
        .restProgress({
          day: progressDay,
          completedCount: reportedCount,
          ...(ready ? { effectiveCount } : {}),
          gymAvailable: ready && gymAvailable,
        })
        .catch(() => {});
    // Progress is a projection of the timer's confirmed records, including edits
    // and cloud merges. No independent daily counter or polling timer is needed.
  }, [progressDay, reportedCount, effectiveCount, ready, gymAvailable]);
  return state;
}
const minutes = (seconds: number) =>
  `${Math.round(seconds / 6) / 10} 分钟`;
const reminderElapsed=(seconds:number|undefined,minutes:number)=>seconds===undefined?`${minutes} 分钟`:seconds<60?`${seconds} 秒`:seconds%60?`${Math.floor(seconds/60)} 分 ${seconds%60} 秒`:`${seconds/60} 分钟`;
const time = (value: number) =>
  new Date(value).toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export default function ScientificRest({
  state,
  compact = false,
}: {
  state: RestState;
  compact?: boolean;
}) {
  const [view, setView] = useState<"quota" | "stats" | "settings">(
    "quota"
  );
  const [range, setRange] = useState<"today" | "week" | "month">("today");
  const [week, setWeek] = useState<Usage | null>(null);
  const [month, setMonth] = useState<Usage | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("60");
  const [draftGoal, setDraftGoal] = useState("12");
  const [draftReminder, setDraftReminder] = useState("5");
  const [reminderUnit,setReminderUnit]=useState<"minutes"|"seconds">("minutes");
  const [draftRelease,setDraftRelease]=useState("15");
  const [busy, setBusy] = useState(false);
  const [setupNote,setSetupNote]=useState("");
  const [sharedUrl,setSharedUrl]=useState(''),[sharedToken,setSharedToken]=useState('');
  const [cloudStats,setCloudStats]=useState<any>(null);
  const sharedSource=state.sharedEntertainment;
  const sharedClock=useRef({value:sharedSource,at:performance.now()});
  if(sharedClock.current.value!==sharedSource)sharedClock.current={value:sharedSource,at:performance.now()};
  const sharedElapsed=Math.max(0,performance.now()-sharedClock.current.at);
  const shared=sharedSource?{...sharedSource,releaseMs:Math.max(0,sharedSource.releaseMs-sharedElapsed),cooldownMs:Math.max(0,sharedSource.cooldownMs-sharedElapsed)}:undefined;
  const cloudDays:ReturnType<typeof dailyUsage>=cloudStats?.daily||[];
  const cloudMax=Math.max(60,...cloudDays.map(d=>d.totalSeconds));
  async function connectShared(){setBusy(true);setError('');try{await api().sharedConfigure({url:sharedUrl,token:sharedToken});setSharedToken('');}catch(e:any){setError(e.message||'共享连接未保存');}finally{setBusy(false);}}
  async function loadShared(){setBusy(true);setError('');try{setCloudStats(await api().sharedStatistics(30));}catch(_){setError('共享统计暂不可达，保留上次显示');}finally{setBusy(false);}}

  const policy=state.browserControl?.policy || {mode:"pause" as const,cooldownMinutes:2,autoRaise:true};
  const lock=state.browserControl?.focusLock;
  const requestId = useRef(0);
  useEffect(
    () => () => {
      requestId.current++;
    },
    []
  );
  const [showHealth, setShowHealth] = useState(false);
  const [, setWallNow] = useState(Date.now());
  useEffect(() => {
    if (
      state.status !== "recording" ||
      (!state.live?.site && !showHealth && !shared?.enabled)
    )
      return;
    setWallNow(Date.now());
    const timer = setInterval(() => setWallNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.status, state.live?.site, showHealth, shared?.enabled]);
  // Read the clock on every render, including new detector snapshots between ticks.
  const displayNow = Date.now();
  const usage = displayUsage(state, displayNow);
  const localClock = localUsageClock(state.usage, displayNow);
  const localDetail = localClock && state.usage
    ? `本机今日实测 · B站 ${durationText(state.usage.bilibili)} · 小红书 ${durationText(state.usage.xiaohongshu)}\n截至 ${time(state.usage.end)}${state.status === "recording" ? "" : " · 采集暂停"}`
    : "暂无本机今日的 B站和小红书使用记录";
  const statusDetail = monitorDetail(state, displayNow)+"\n浏览器控制："+(state.browserControl?.connected?"配套扩展已连接":"未连接，暂停尚未确认")+(lock?.enabled&&!state.browserControl?.focusLockCapable?"\n每日锁尚未确认：请更新并重新加载配套扩展":lock?.enabled&&!state.browserControl?.leaseCapable?"\n专注锁稳定修复待配套更新：更新浏览器配套，在Edge重新加载并刷新网站":"");
  const ring=shared?.enabled?quotaDisplay(shared.reservedMs/1000,shared.quotaMs/60000):usage?quotaDisplay(usage.totalSeconds,lock?.enabled?lock.quotaMinutes:state.settings.quotaMinutes):null;
  const ratio=ring?.ratio||0,over=ring?.over||false;
  const watching=state.status==="recording" && !!state.live?.site && displayNow>=state.live.checkedAt && displayNow<=state.live.expiresAt;
  const chart = range === "month" ? month : range === "week" ? week : usage;
  const days = dailyUsage(chart);
  const dailyMax = Math.max(60, ...days.map(d => d.totalSeconds));
  const selected = days.find(d => d.day === selectedDay);
  const shownSessions = dailySessions(chart?.sessions,selected);
  const max = Math.max(
    60,
    ...(chart?.hours || []).map((h) => h.bilibili + h.xiaohongshu)
  );
  const peak = chart?.hours
    .filter((h) => h.bilibili + h.xiaohongshu > 0)
    .sort(
      (a, b) =>
        b.bilibili + b.xiaohongshu - (a.bilibili + a.xiaohongshu)
    )
    .slice(0, 2);
  async function configure(
    quotaMinutes: number,
    supervise: boolean,
    pomodoroGoal = state.settings.pomodoroGoal,
    reminderMinutes = state.settings.reminderMinutes
  ) {
    setBusy(true);
    setError("");
    try {
      await api().restSettings({
        quotaMinutes,
        supervise,
        pomodoroGoal,
        reminderMinutes,
      });
      return true;
    } catch (e: any) {
      setError(e.message || "设置未保存");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function selectRange(next: "today" | "week" | "month") {
    setRange(next);
    setSelectedDay(null);
    setError("");
    const id = ++requestId.current;
    if (next === "today") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const value = await api().restStatistics(next);
      if (requestId.current === id) { if (next === "month") setMonth(value); else setWeek(value); }
    } catch (_) {
      if (requestId.current === id)
        setError("统计读取失败，请稍后重试");
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }
  async function lockAction(action:"focusLockConfigure"|"focusLockRelease"|"focusLockResume",value?:any){
    setBusy(true);setError("");try{await api()[action](value);}catch(e:any){setError(e.message||"每日锁设置未保存");}finally{setBusy(false);}
  }
  const [refreshing, setRefreshing] = useState(false);
  async function refreshStatus() {
    if (refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      await api().restRefresh();
      if (view === "stats" && range !== "today")
        await selectRange(range);
    } catch (e: any) {
      setError(e.message || "刷新失败，请稍后重试");
    } finally {
      setRefreshing(false);
    }
  }
  return (
    <section
      className={`scientific-rest side-section${compact ? ' rest-compact' : ''}`}
      aria-label="科学专注"
    >
      {shared?.enabled&&(!compact || view !== 'quota')&&<div className="rest-shared-status" role="status">
        <strong>跨电脑共享 · {shared.connected?'已连接':'暂未连接'}</strong>
        <p>今日剩余 {durationText(shared.remainingMs/1000)} / {durationText(shared.quotaMs/1000)}</p>
        <small>按许可预留，实际观看见统计。{shared.error}</small>
        {shared.releaseMs>0&&<p>共享休息剩余 {durationText(shared.releaseMs/1000)}</p>}
        {shared.cooldownMs>0&&<p>冷静剩余 {durationText(shared.cooldownMs/1000)}</p>}
        {!lock?.enabled&&<button className="btn-small" disabled={busy} onClick={async()=>{setBusy(true);try{await api().sharedRelease();}catch(e:any){setError(e.message);}finally{setBusy(false);}}}>开始共享休息</button>}
      </div>}
      <div className="side-title">
        <span className="rest-heading">
          科学专注
          <button
            type="button"
            className="rest-refresh"
            aria-label="刷新采集状态"
            title={
              refreshing ? "正在核对 ActivityWatch…" : "刷新采集状态"
            }
            disabled={refreshing}
            onClick={() => void refreshStatus()}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M16 8a6 6 0 1 0 0 4M16 3v5h-5" />
            </svg>
          </button>
        </span>
        {view === "quota" && (
          <button
                  className="btn-text rest-policy-gear"
                  aria-label="设置策略"
                  title="设置策略"
                  onClick={() => {
                    setDraft(String(state.settings.quotaMinutes));
                    setDraftGoal(String(state.settings.pomodoroGoal));
                    const fractional=!Number.isInteger(state.settings.reminderMinutes);setReminderUnit(fractional?"seconds":"minutes");
                    setDraftReminder(String(fractional?Math.round(state.settings.reminderMinutes*60):state.settings.reminderMinutes));setDraftRelease(String(lock?.plannedReleaseMinutes||15));
                    setError("");
                    setView("settings");
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path strokeLinejoin="round" d="m10 3-.6 2.1-2 .9-2-.6-2 3.3L5 10.3v2.9l-1.6 1.6 2 3.4 2.1-.6 2 .9.5 2.1h4l.6-2.1 2-.9 2 .6 2-3.4-1.6-1.6v-2.9l1.6-1.6-2-3.3-2.1.6-2-.9L14 3z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                  <span className="rest-gear-label">设置策略</span>
                </button>
        )}
        {view !== "quota" && (
          <button
            className="btn-text rest-back"
            onClick={() => {
              requestId.current++;
              setLoading(false);
              setView("quota");
              setError("");
            }}
          >
            返回额度
          </button>
        )}
      </div>
      <div className={`rest-card rest-view-${view}`}>
        {view === "quota" ? (
          <div className="rest-quota">
            <div
              className={`rest-ring${over ? " over" : ""}${watching ? " watching" : ""}`}
              role="group"
              aria-label={
                !ring
                  ? "暂无记录"
                  : `${ring.label} ${ring.clock}${over?`，已超额 ${ring.excess}`:""}`
              }
            >
              <div
                className={`rest-health${
                  state.status !== "recording" ? " interrupted" : ""
                }`}
                role="status"
                aria-live="off"
                tabIndex={0}
                aria-describedby="rest-monitor-detail"
                onMouseEnter={() => setShowHealth(true)}
                onMouseLeave={() => setShowHealth(false)}
                onFocus={() => setShowHealth(true)}
                onBlur={() => setShowHealth(false)}
                title={statusDetail}
              >
                <span aria-hidden="true" />
                <span className="rest-health-label">
                  {statusDetail}
                </span>
                <span
                  id="rest-monitor-detail"
                  className="rest-health-tooltip"
                  role="tooltip"
                >
                  {statusDetail}
                </span>
              </div>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  className="rest-ring-track"
                  cx="60"
                  cy="60"
                  r="51"
                />
                <circle
                  className="rest-ring-value"
                  cx="60"
                  cy="60"
                  r="51"
                  strokeDasharray={`${ratio * 320.442} 320.442`}
                  transform="rotate(-90 60 60)"
                />
              </svg>
              <div className="rest-ring-label rest-clock-label">
                <strong>
                  {ring?.clock || "—"}
                </strong>
                <small>{ring?.label || "剩余额度"}</small>
                {over && <small className="rest-excess">超额 {ring!.excess}</small>}
              </div>
            </div>
            {compact && <div className="rest-local-time" title={localDetail}>
              本机今日 <strong>{localClock ?? "—"}</strong>
            </div>}
            <div className="rest-controls">
              <label className="rest-supervise" title="开启督促">
                {!compact && "开启督促"}
                <input
                  aria-label="开启督促"
                  type="checkbox"
                  checked={lock?.strict?true:lock?.enabled?!lock.releasing:state.settings.supervise}
                  disabled={busy||!!lock?.lockedForChanges}
                  onChange={(e) =>
                    lock?.enabled?void lockAction(e.target.checked?"focusLockResume":"focusLockRelease"):void configure(
                      state.settings.quotaMinutes,
                      e.target.checked
                    )
                  }
                />
              </label>
              {!compact && <div className="rest-links">
                <button
                  className="btn-text rest-stat-link"
                  onClick={() => {
                    setView("stats");
                    void selectRange("today");
                  }}
                >
                  查看统计
                </button>
              </div>}
              {!compact&&lock?.enabled&&<div className="daily-focus-summary" role="status">
                <span>每日锁 · 今日 {lock.count===null?"待确认":lock.count}/{lock.goal}</span>
                <small>{!state.browserControl?.focusLockCapable?"更新配套后生效":lock.quotaSpent?"今日额度已用完":lock.releasing?(lock.strict?"按实际使用累计 · 每天合计15分钟":`放行至 ${time(lock.until)}`):lock.reached?"已达标，可使用剩余额度":"未达标，督促已锁定"}</small>
                {lock.reached&&!lock.releasing&&!lock.quotaSpent&&<button className="btn-text" disabled={busy} onClick={()=>void lockAction("focusLockRelease")}>{lock.strict?'使用今日剩余额度':`临时放行 ${lock.releaseMinutes} 分钟`}</button>}
                {lock.releasing&&<button className="btn-text" disabled={busy} onClick={()=>void lockAction("focusLockResume")}>恢复锁定</button>}
              </div>}
              {!compact && <div className="rest-sites">
                <div>
                  <i className="rest-dot bili" />
                  B站
                  <strong>
                    {usage ? durationText(usage.bilibili) : "—"}
                  </strong>
                </div>
                <div>
                  <i className="rest-dot xhs" />
                  小红书
                  <strong>
                    {usage ? durationText(usage.xiaohongshu) : "—"}
                  </strong>
                </div>
              </div>}
              {!compact && watching && <div className="rest-watching" role="status">正在浏览{state.live!.site==="bilibili"?" B站":"小红书"} · 时间正在流逝</div>}
            </div>
          </div>
        ) : view === "settings" ? (
          <div className="rest-settings">
            {compact && <button className="btn-text rest-stat-link" onClick={() => {setView('stats');void selectRange('today');}}>查看使用统计</button>}
            {compact && lock?.enabled && <div className="daily-focus-summary" role="status">
              <span>每日锁 · 今日 {lock.count === null ? '待确认' : lock.count}/{lock.goal}</span>
              <small>{!state.browserControl?.focusLockCapable ? '更新配套后生效' : lock.quotaSpent ? '今日额度已用完' : lock.releasing ? (lock.strict ? '按实际使用累计 · 每天合计15分钟' : `放行至 ${time(lock.until)}`) : lock.reached ? '已达标，可使用剩余额度' : '未达标，督促已锁定'}</small>
              {lock.reached && !lock.releasing && !lock.quotaSpent && <button className="btn-text" disabled={busy} onClick={() => void lockAction('focusLockRelease')}>{lock.strict ? '使用今日剩余额度' : `临时放行 ${lock.releaseMinutes} 分钟`}</button>}
              {lock.releasing && <button className="btn-text" disabled={busy} onClick={() => void lockAction('focusLockResume')}>恢复锁定</button>}
            </div>}
            <details className="daily-focus-settings"><summary>跨电脑共享连接</summary>
              {shared?.enabled?<p>已绑定统一服务。更换电脑请接入同一服务；不能通过重新绑定重置额度。</p>:<>
                <p>服务部署完成后填写。同一服务统一核准额度，断网不发新额度，原倒计时继续。</p>
                <label>服务地址<input type="url" value={sharedUrl} onChange={e=>setSharedUrl(e.target.value)} placeholder="https://" /></label>
                <label>本设备连接码<input type="password" autoComplete="off" value={sharedToken} onChange={e=>setSharedToken(e.target.value)} /></label>
                <button className="btn-small" disabled={busy||!sharedUrl||!sharedToken} onClick={()=>void connectShared()}>验证并连接</button>
              </>}
            </details>
            <div className="daily-focus-settings">
              <strong>严格督促</strong>
              <p>游戏持续限制；工作日完成12个有效番茄后，B站与小红书每天累计最多15分钟，不能手动关闭督促。每天22:59提醒保存工作。</p>
              {state.strictSupervision?.enabled?<p role="status">已启用 · {state.strictSupervision.games.error||state.strictSupervision.error||(state.strictSupervision.games.running?(state.browserControl?.gameRulesReady?'游戏平台与网站拦截已确认':'程序拦截运行中 · 游戏网站拦截待确认'):'游戏平台拦截待确认')}{state.strictSupervision.bedtimeError?` · ${state.strictSupervision.bedtimeError}`:''}</p>:<button className="btn-small" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await api().strictEnable();setDraft('15');setDraftGoal('12');}catch(e:any){setError(e.message);}finally{setBusy(false);}}}>启用严格督促</button>}
              {state.strictSupervision?.enabled&&<button className="btn-text" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await api().strictAddGame();}catch(e:any){setError(e.message);}finally{setBusy(false);}}}>添加游戏目录（已添加 {state.strictSupervision.directories||0} 个）</button>}
              <small>覆盖已列游戏平台和默认Steam/Epic游戏目录；新增或自定义目录游戏需补充规则。关闭农场会停止程序拦截；浏览器配套继续阻断已列游戏域名。此模式不提供工作日关闭按钮。</small>
            </div>
            <label>
              每日摸鱼额度{" "}
              <input
                type="number"
                aria-label="每日摸鱼额度（分钟）"
                min={5}
                max={480}
                step={5}
                value={draft}
                disabled={!!lock?.strict}
                onChange={(e) => setDraft(e.target.value)}
              />{" "}
              分钟
            </label>
            <label>
              每日番茄目标{" "}
              <input
                type="number"
                aria-label="每日番茄目标（个）"
                min={0}
                max={60}
                step={1}
                value={draftGoal}
                disabled={!!lock?.lockedForChanges}
                onChange={(e) => setDraftGoal(e.target.value)}
              />{" "}
              个
            </label>
            <label>
              每看多久提醒{" "}
              <input
                type="number"
                aria-label="提醒间隔"
                min={reminderUnit==="seconds"?5:5/60}
                max={reminderUnit==="seconds"?3600:60}
                step={reminderUnit==="seconds"?1:1/60}
                value={draftReminder}
                onChange={(e) => setDraftReminder(e.target.value)}
              />{" "}
              <select aria-label="提醒间隔单位" value={reminderUnit} onChange={e=>{const next=e.target.value as "minutes"|"seconds";if(next!==reminderUnit)setDraftReminder(String(next==="seconds"?Math.round(Number(draftReminder)*60):Number(draftReminder)/60));setReminderUnit(next);}}><option value="minutes">分钟</option><option value="seconds">秒</option></select>
            </label>
            <p>提醒最短5秒，约每5秒检查。目标设0仅按额度提醒。</p>
            <div className="daily-focus-settings">
              <label>每日专注锁 <input aria-label="启用每日专注锁" type="checkbox" checked={!!lock?.plannedEnabled} disabled={busy||!!lock?.lockedForChanges} onChange={e=>void lockAction("focusLockConfigure",{enabled:e.target.checked,releaseMinutes:Number(draftRelease)})}/></label>
              <label>临时放行 <input aria-label="每日锁临时放行分钟" type="number" min={1} max={60} step={1} value={draftRelease} disabled={!!lock?.lockedForChanges} onChange={e=>setDraftRelease(e.target.value)}/> 分钟</label>
              <small>{lock?.enabled?`今日承诺 ${lock.count===null?"待确认":lock.count}/${lock.goal}。未达标不能修改；达标后的设置改动次日生效。`:"先保存每日目标，再开启；达标后才能手动临时放行，次日重新锁定。"}</small>
              {!state.browserControl?.focusLockCapable&&<small>每日锁需新版配套连接：更新／重新加载扩展后，打开B站或小红书页面再开启。</small>}
              {lock?.error&&<small role="alert">{lock.error}</small>}
              <button className="btn-text" disabled={busy||!!lock?.lockedForChanges} onClick={()=>void lockAction("focusLockConfigure",{enabled:!!lock?.plannedEnabled,releaseMinutes:Number(draftRelease)})}>保存每日锁设置</button>
            </div>
            <div className="browser-policy">
              <label>干预挡位 <select aria-label="浏览器干预挡位" disabled={busy||!!lock?.lockedForChanges} value={policy.mode} onChange={async e=>{setError("");try{await api().browserConfigure({...policy,mode:e.target.value});}catch(err:any){setError(err.message);}}}>
                <option value="mirror">时间镜子</option><option value="pause">暂停挡</option><option value="cooldown">冷静挡</option><option value="quota">额度锁定挡</option>
              </select></label>
              <label>冷静时间 <input aria-label="冷静时间（分钟）" disabled={busy||!!lock?.lockedForChanges} type="number" min={1} max={30} value={policy.cooldownMinutes} onChange={async e=>{try{await api().browserConfigure({...policy,cooldownMinutes:Number(e.target.value)});}catch(err:any){setError(err.message);}}} /> 分钟</label>
              <label><input type="checkbox" disabled={busy||!!lock?.lockedForChanges} checked={policy.autoRaise} onChange={async e=>{try{await api().browserConfigure({...policy,autoRaise:e.target.checked});}catch(err:any){setError(err.message);}}} />浏览时农场原屏幕置顶</label>
              <small>干预设置即时保存；镜子挡不暂停，冷静挡等待后可续，额度挡用完后至次日限制。</small>
              <p role="status">{state.browserControl?.error || (state.browserControl?.connected ? `配套扩展已连接${state.browserControl.pauseKey?` · 最近确认暂停 ${state.browserControl.pausedCount} 个播放器`:""}` : "配套扩展未连接 · 视频暂停尚未确认")}</p>
              {state.browserControl?.connected && <small>{state.browserControl.leaseCapable?"稳定连接已确认":"请更新浏览器配套，在Edge重新加载扩展，并刷新B站／小红书页面，完成稳定锁定修复。"}</small>}
              <button className="btn-small" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{const result=await api().browserSetup();setSetupNote(state.browserControl?.installed?"已更新配套文件。在Edge扩展页找到番茄农场，点击重新加载，再刷新B站／小红书页面。":`已打开配套文件夹。Edge扩展 → 开发人员模式 → 加载解压缩的扩展，选择该文件夹。扩展ID：${result.extensionId}`);}catch(err:any){setError(err.message);}finally{setBusy(false);}}}>安装／更新浏览器配套</button>
              {setupNote && <small>{setupNote}</small>}
            </div>
            <button
              className="btn-small"
              disabled={busy}
              onClick={async () => {
                if (
                  await configure(
                    Number(draft),
                    lock?.enabled?true:state.settings.supervise,
                    draftGoal.trim() ? Number(draftGoal) : NaN,
                    Number(draftReminder)/(reminderUnit==="seconds"?60:1)
                  )
                )
                  setView("quota");
              }}
            >
              保存策略
            </button>
          </div>
        ) : (
          <div className="rest-stats">
            {shared?.enabled&&<details className="rest-shared-statistics"><summary>跨电脑近30天统计</summary>
              <button className="btn-small" disabled={busy} onClick={()=>void loadShared()}>刷新共享统计</button>
              <small>北京时间 · 只汇总已上报记录，未连接设备可能缺失；同一时间重叠记录去重。</small>
              {cloudStats&&<><p>B站 {minutes(cloudDays.reduce((n,d)=>n+d.bilibili,0))} · 小红书 {minutes(cloudDays.reduce((n,d)=>n+d.xiaohongshu,0))}</p>
                <div className="rest-daily-chart" style={{gridTemplateColumns:`repeat(${cloudDays.length||30},minmax(0,1fr))`}} aria-label="跨电脑每日使用时间">
                {cloudDays.map((d,i)=><div className="rest-daily-bar" key={d.day} title={`${d.day} B站 ${minutes(d.bilibili)} 小红书 ${minutes(d.xiaohongshu)}`}><span className="rest-daily-stack"><i className="bili" style={{height:`${d.bilibili/cloudMax*100}%`}}/><i className="xhs" style={{height:`${d.xiaohongshu/cloudMax*100}%`}}/></span>{(i%5===0||i===cloudDays.length-1)&&<small>{d.day.slice(5)}</small>}</div>)}
                </div>
                <p>已收到 {cloudStats.devices?.length||0} 台设备的记录</p>
              </>}
            </details>}
            <div className="rest-chart-head">
              <span>{range === "today" ? "今日观看时段" : "每日观看用时"}</span>
              <div role="group" aria-label="浏览统计范围">
                {(["today", "week", "month"] as const).map((r) => (
                  <button
                    className={`btn-text${
                      range === r ? " selected" : ""
                    }`}
                    key={r}
                    onClick={() => void selectRange(r)}
                  >
                    {r === "today" ? "今日" : r === "week" ? "近7天" : "近30天"}
                  </button>
                ))}
              </div>
            </div>
            <div className="rest-daily-summary" aria-live="polite">
              <span>{range === "today" ? "今日" : range === "week" ? "近7天" : "近30天"} B站 <strong>{loading ? "读取中" : chart ? minutes(chart.bilibili) : "暂无数据"}</strong></span>
              <small>本机已采集记录 · 非完整屏幕使用时间</small>
            </div>
            {range !== "today" && <>
              <div className="rest-daily-chart" style={{gridTemplateColumns:`repeat(${days.length || 7}, minmax(0, 1fr))`}} aria-label="B站与小红书每日使用时间" aria-busy={loading}>
                {days.map((d,i) => <button type="button" key={d.day} className={`rest-daily-bar${selectedDay===d.day?" selected":""}${d.hasRecords?"":" empty"}`} aria-pressed={selectedDay===d.day} aria-label={`${d.day}，${d.hasRecords?`B站 ${minutes(d.bilibili)}，小红书 ${minutes(d.xiaohongshu)}`:"暂无使用记录，不能推断为零使用"}`} title={`${d.day} · ${d.hasRecords?`B站 ${minutes(d.bilibili)} · 小红书 ${minutes(d.xiaohongshu)}`:"暂无使用记录"}`} onClick={()=>setSelectedDay(selectedDay===d.day?null:d.day)}>
                  <span className="rest-daily-stack"><i className="bili" style={{height:`${d.bilibili/dailyMax*100}%`}}/><i className="xhs" style={{height:`${d.xiaohongshu/dailyMax*100}%`}}/>{!d.hasRecords&&<em>·</em>}</span>
                  {(days.length<=7 || i%5===0 || i===days.length-1)&&<small>{d.day.slice(5).replace('-','/')}</small>}
                </button>)}
              </div>
              <div className="rest-daily-detail" role="status">{selected?`${selected.day} · ${selected.hasRecords?`B站 ${minutes(selected.bilibili)}，小红书 ${minutes(selected.xiaohongshu)}`:"暂无使用记录"}`:"点击日期查看当天用时与浏览时段"}</div>
            </>}
            {range === "today" && <div
              className="rest-chart"
              aria-label="按小时统计 B站与小红书时间"
              aria-busy={loading}
            >
              {(
                chart?.hours ||
                Array.from({ length: 24 }, (_, hour) => ({
                  hour,
                  bilibili: 0,
                  xiaohongshu: 0,
                }))
              ).map((h) => (
                <div
                  className="rest-hour"
                  key={h.hour}
                  title={`${h.hour}:00–${h.hour + 1}:00 · B站 ${minutes(
                    h.bilibili
                  )} · 小红书 ${minutes(h.xiaohongshu)}`}
                >
                  <div className="rest-hour-bars">
                    <span
                      className="bili"
                      style={{ height: `${(h.bilibili / max) * 100}%` }}
                    />
                    <span
                      className="xhs"
                      style={{
                        height: `${(h.xiaohongshu / max) * 100}%`,
                      }}
                    />
                  </div>
                  {h.hour % 6 === 0 && (
                    <small>{String(h.hour).padStart(2, "0")}</small>
                  )}
                </div>
              ))}
            </div>}
            <div className="rest-chart-foot">
              <span>
                <i className="rest-dot bili" />
                B站 <i className="rest-dot xhs" />
                小红书
              </span>
              <span>
                {loading
                  ? "正在读取…"
                  : peak?.length
                  ? `常看 ${peak
                      .map((h) => `${h.hour}–${h.hour + 1}时`)
                      .join("、")}`
                  : "暂无浏览记录"}
              </span>
            </div>
            <p className="rest-coverage-note">只统计已采集的活动。未开机、采集断连或记录缺失的时段不能当作零使用。</p>
            <details className="rest-sessions" open={selectedDay !== null || undefined}>
              <summary>
                查看浏览时段
                {range !== "today" &&
                chart?.coverageStart &&
                chart.coverageStart > chart.start
                  ? `（采集始于 ${new Date(
                      chart.coverageStart
                    ).toLocaleDateString("zh-CN")}）`
                  : ""}
              </summary>
              <div>
                {shownSessions.length
                  ? shownSessions
                      .slice(-80)
                      .reverse()
                      .map((s, i) => (
                        <div key={`${s.start}-${i}`}>
                          <span>
                            {range !== "today"
                              ? `${new Date(s.start).toLocaleDateString(
                                  "zh-CN",
                                  { month: "numeric", day: "numeric" }
                                )} `
                              : ""}
                            {time(s.start)}–{time(s.end)}
                          </span>
                          <span>
                            {s.site === "bilibili" ? "B站" : "小红书"} ·{" "}
                            {minutes((s.end - s.start) / 1000)}
                          </span>
                        </div>
                      ))
                  : "暂无记录"}
              </div>
            </details>
          </div>
        )}
        {error && (
          <div className="rest-error" role="alert">
            {error}
          </div>
        )}
      </div>
    </section>
  );
}

export function ScientificRestReminder({
  state,
  onSleep,
  onFocus,
  onGym,
}: {
  state: RestState;
  onSleep: () => void;
  onFocus: () => void;
  onGym?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const dialog = useRef<HTMLDivElement>(null),
    first = useRef<HTMLButtonElement>(null);
  const reminder =
    state.settings.supervise && state.status === "recording"
      ? state.reminder
      : null;
  const callbacks = useRef({ onSleep, onFocus, onGym, reminder });
  callbacks.current = { onSleep, onFocus, onGym, reminder };
  useEffect(() => {
    const bridge = api();
    if (!bridge?.nativeRestReminder) return;
    return bridge.onRestAction(
      (request: { id: number; key: string; action: string }) => {
        let ok = false;
        try {
          const current = callbacks.current;
          if (request.key !== current.reminder?.key)
            throw Error("Stale reminder");
          if (request.action === "sleep") current.onSleep();
          else if (request.action === "focus") current.onFocus();
          else if (request.action === "gym" && current.onGym) current.onGym();
          else throw Error("Invalid action");
          ok = true;
        } catch (_) {
          /* Native reminder retains its retry affordance. */
        }
        void bridge
          .restActionResult({ id: request.id, key: request.key, ok })
          .catch(() => {});
      }
    );
  }, []);
  useEffect(() => {
    if (!reminder) return;
    const previous = document.activeElement as HTMLElement | null;
    first.current?.focus();
    return () => previous?.focus();
    // Focus once when the dialog opens, not every time the amount changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!reminder]);
  if (!reminder || api()?.nativeRestReminder) return null;
  async function act(action: () => void, hide = false) {
    setBusy(true);
    setError("");
    try {
      action();
      await api().restAcknowledge(reminder!.key);
      if (hide) await api().hide();
    } catch (_) {
      setError("操作未完成，请重试");
    } finally {
      setBusy(false);
    }
  }
  return createPortal(
    <div className="rest-reminder-backdrop">
      <div
        className="rest-reminder"
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rest-reminder-title"
        aria-describedby="rest-reminder-line"
        onKeyDown={(e) => {
          if (e.key === "Tab") {
            const buttons = Array.from(
              dialog.current!.querySelectorAll<HTMLButtonElement>(
                "button"
              )
            );
            const from = buttons.indexOf(
              document.activeElement as HTMLButtonElement
            );
            e.preventDefault();
            buttons[
              (from + (e.shiftKey ? buttons.length - 1 : 1)) %
                buttons.length
            ]?.focus();
          }
        }}
      >
        <h2 id="rest-reminder-title">把时间还给自己</h2>
        <p id="rest-reminder-line">
          {error ||
            (reminder.kind === "focus"
              ? `已看 ${reminderElapsed(reminder.watchedSeconds,reminder.watchedMinutes)}，${state.progress?.effectiveCount !== undefined && state.progress.effectiveCount !== state.progress.completedCount ? "有效番茄" : "番茄"} ${
                  state.progress?.effectiveCount ?? state.progress?.completedCount ??
                  reminder.completedCount
                }/${
                  state.settings.pomodoroGoal
                }：去睡觉，或回到科研主线。`
              : `已超额 ${reminderElapsed(reminder.excessSeconds,reminder.excessMinutes)}：累了去睡觉，或者回到科研主线。`)}
        </p>
        <div>
          <button
            ref={first}
            disabled={busy}
            className="btn-small outline"
            onClick={() => void act(onSleep, true)}
          >
            去睡觉
          </button>
          {onGym && state.progress?.gymAvailable && <button disabled={busy} className="btn-small outline" onClick={() => void act(onGym, true)}>去健身</button>}
          <button
            disabled={busy}
            className="btn-small"
            onClick={() => void act(onFocus)}
          >
            开始下一个番茄
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
