import React, { memo, useEffect, useRef, useState } from 'react';
import { HOME_SLEEP_DAYS, sleepClock, sleepMinute, sleepPlot, sleepSegments, sleepHomeRows, sleepGoalMarker, loadSleepRanges, validSleepRanges, sleepRangeKey } from '../sleepChart.js';
import { isHeartDay } from '../calendarDay.js';
import type { CalendarNotes } from '../useCalendarNotes';
import '../sleep.css';

const bridge = () => (window as any).focusApi;
type SleepStats = { rows: any[]; goals: { bedtime: string; wakeBy: string }; summary: any; through: string };

function SleepPanel({ detailed = false, notes }: { detailed?: boolean; notes?: CalendarNotes }) {
  const [range, setRange] = useState<7 | 30>(7);
  const details = detailed;
  const [dayOffset, setDayOffset] = useState(0);
  const [inspectedDay, setInspectedDay] = useState<string | null>(null);
  const historyRequested = useRef(false);
  const historyReadyRef = useRef(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [data, setData] = useState<{ week: SleepStats; month: SleepStats; tonight: any } | null>(null);
  const [error, setError] = useState(''), [loading, setLoading] = useState(true);
  const chartWrap = useRef<HTMLDivElement>(null);
  const [previewWidth, setPreviewWidth] = useState(350);
  useEffect(() => {
    if (details || loading || !chartWrap.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setPreviewWidth(Math.round(width * 164 / height));
    });
    observer.observe(chartWrap.current);
    return () => observer.disconnect();
  }, [details, loading]);
  const [editing, setEditing] = useState(false), [saving, setSaving] = useState(false);
  const [bedtime, setBedtime] = useState('23:30'), [wakeBy, setWakeBy] = useState('08:00');
  const [limits, setLimits] = useState(() => loadSleepRanges(localStorage));
  const [editingLimits, setEditingLimits] = useState(false);
  const [checkInput, setCheckInput] = useState(''), [lateInput, setLateInput] = useState('');
  const [limitError, setLimitError] = useState('');
  useEffect(() => {
    const reload = () => setLimits(loadSleepRanges(localStorage));
    const onStorage = (e: StorageEvent) => { if (e.key === sleepRangeKey || e.key === null) reload(); };
    window.addEventListener(sleepRangeKey, reload);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(sleepRangeKey, reload); window.removeEventListener('storage', onStorage); };
  }, []);
  function saveLimits(e: React.FormEvent) {
    e.preventDefault();
    const check = Number(checkInput), late = Number(lateInput);
    if (!checkInput || !lateInput || !validSleepRanges(check, late)) {
      setLimitError('请输入非负整分钟，圆圈上限须大于对勾上限。'); return;
    }
    try { localStorage.setItem(sleepRangeKey, JSON.stringify({ check, late })); }
    catch { setLimitError('分档未保存，请检查本机存储后重试。'); return; }
    window.dispatchEvent(new Event(sleepRangeKey));
    setEditingLimits(false);
  }
  const mounted = useRef(true), request = useRef(0), inFlight = useRef(false), refreshQueued = useRef(false);
  async function refresh() {
    if (inFlight.current) { refreshQueued.current = true; return; }
    if (!bridge()?.sleepRequest) { setLoading(false); setError('请更新农场后查看作息记录'); return; }
    inFlight.current = true; const id = ++request.current;
    try {
      const tomorrow = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10);
      const [week, month, next] = await Promise.all([bridge().sleepRequest({ op: 'stats', days: details ? 7 : HOME_SLEEP_DAYS - 1 }), details || historyRequested.current ? bridge().sleepRequest({ op: 'stats', days: 30 }) : Promise.resolve(null), bridge().sleepRequest({ op: 'read', day: tomorrow })]);
      if (week.error || month?.error || next.error) throw Error(week.error?.message || month?.error?.message || next.error?.message);
      if (mounted.current && request.current === id) { setData({ week, month: month || week, tonight: next.entry }); setError(''); if (month) { historyReadyRef.current = true; setHistoryReady(true); } }
    } catch (e: any) { if (mounted.current) setError(e.message || '暂未读取到作息记录'); }
    finally {
      inFlight.current = false;
      if (mounted.current) { setLoading(false); if (refreshQueued.current) { refreshQueued.current = false; void refresh(); } }
    }
  }
  useEffect(() => {
    mounted.current = true; void refresh();
    const focus = () => void refresh();
    const interval = window.setInterval(focus, 30000);
    window.addEventListener('focus', focus);
    return () => { mounted.current = false; window.clearInterval(interval); window.removeEventListener('focus', focus); };
    // A single slow refresh loop; no per-second state or persistence reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { setDayOffset(0); }, [data?.week.through]);
  function loadHistory() {
    if (!historyReadyRef.current && (!historyRequested.current || !inFlight.current)) { historyRequested.current = true; setError(''); void refresh(); }
  }
  async function saveGoals(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError('');
    try {
      const result = await bridge().sleepRequest({ op: 'set_goals', bedtime, wakeBy });
      if (result.error) throw Error(result.error.message);
      setEditing(false); await refresh();
    } catch (e: any) { setError(e.message || '目标未保存'); }
    finally { setSaving(false); }
  }
  const selected = data && (range === 7 ? data.week : data.month);
  const plot = sleepPlot(details ? selected?.rows || [] : sleepHomeRows(data?.month.rows || [], data?.tonight, Date.now() + dayOffset * 86400000), selected?.goals || {});
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10);
  const chartWidth = details ? 350 : previewWidth;
  const right = chartWidth - (details ? 30 : 8);
  const x = (i: number) => 43 + (i + .5) * ((right - 48) / Math.max(1, plot.points.length));
  const y = (value: number) => (details ? 20 : 12) + (value - plot.min) / (plot.max - plot.min) * (details ? 150 : 125);
  const last = plot.points.length - 1;
  const tomorrowColumn = !details && plot.points[last]?.day === tomorrow;
  const month = Number(plot.points[0]?.day.slice(5, 7));
  const weekday = (day: string) => '周' + '日一二三四五六'[new Date(day + 'T00:00:00Z').getUTCDay()];
  const inspected = !details && plot.points.find((p: any) => p.day === inspectedDay);
  const hasRecords = plot.points.some((p: any) => p.bed !== null || p.wake !== null);
  const historyPending = !details && dayOffset < 0 && !historyReady;
  const legend = <span className="sleep-legend"><i className="bed"/>就寝 <i className="wake"/>起床</span>;
  return <section className="sleep-section side-section" aria-label="早睡早起">
    <div className="side-title"><span>早睡早起</span>{!details && legend}</div>
    <div className={`sleep-card${details ? ' sleep-full-stats' : ' sleep-preview'}`}>
      {details && <button className="btn-text sleep-goal-link" onClick={() => {
      setEditingLimits(false);
      if (!editing) { setBedtime(selected?.goals.bedtime || '23:30'); setWakeBy(selected?.goals.wakeBy || '08:00'); }
      setEditing(!editing);
    }}>{editing ? '收起目标' : '设定目标'}</button>}
      {details && <button className="btn-text sleep-goal-link" aria-expanded={editingLimits} onClick={() => {
        setCheckInput(String(limits.check)); setLateInput(String(limits.late)); setLimitError('');
        setEditing(false); setEditingLimits(!editingLimits);
      }}>{editingLimits ? '收起分档' : '分档设置'}</button>}
      {editingLimits && <form className="sleep-goals" aria-label="作息分档" onSubmit={saveLimits}>
        <label>✓ 对勾上限（分钟）<input type="number" min="0" step="1" required value={checkInput} onChange={e => setCheckInput(e.target.value)}/></label>
        <label>○ 圆圈上限（分钟）<input type="number" min="1" step="1" required value={lateInput} onChange={e => setLateInput(e.target.value)}/></label>
        <button type="submit" className="btn-small">保存分档</button>
        {limitError && <p role="alert" className="sleep-error">{limitError}</p>}
      </form>}
      {details && <div className="sleep-toolbar"> <div className="sleep-ranges" aria-label="作息日期范围">{([7, 30] as const).map(days => <button key={days} className={range === days ? 'selected' : ''} aria-pressed={range === days} onClick={() => setRange(days)}>{days}天</button>)}</div>{legend}</div>}
      {data?.tonight?.bedtimeAt && <p className="sleep-tonight" role="status">今晚 {sleepClock(sleepMinute(data.tonight.day, data.tonight.bedtimeAt))} 已记 · 待起床</p>}
      {editing && <form className="sleep-goals" onSubmit={saveGoals}>
        <label>就寝目标<input aria-label="就寝目标" type="time" required value={bedtime} onChange={e => setBedtime(e.target.value)}/></label>
        <label>起床目标<input aria-label="起床目标" type="time" required value={wakeBy} onChange={e => setWakeBy(e.target.value)}/></label>
        <button type="submit" className="btn-small" disabled={saving}>{saving ? '保存中…' : '保存目标'}</button>
      </form>}
      {error && <p className="sleep-error" role="alert">{error}</p>}
      {loading && <p className="sleep-empty">正在读取作息…</p>}
      {!loading && <div className="sleep-chart-wrap" ref={chartWrap} onMouseLeave={() => setInspectedDay(null)}>
        <svg className="sleep-chart" viewBox={`0 0 ${chartWidth} ${details ? 204 : 164}`} role={details ? "img" : "group"} aria-label={details ? `近${range}天就寝与起床时间，虚线为目标，缺失日期留空` : dayOffset === 0 ? '十日作息窗口，今天在倒数第二格，虚线为目标，缺失日期留空' : '历史十日作息窗口，虚线为目标，缺失日期留空'}>
          {plot.ticks.map((tick: number) => <g key={tick}><line className="sleep-gridline" x1="40" x2={right} y1={y(tick)} y2={y(tick)}/><text className="sleep-axis" x="33" y={y(tick) + 3} textAnchor="end">{sleepClock(tick)}</text></g>)}
          {([['bed', plot.bedGoal], ['wake', plot.wakeGoal]] as const).map(([name, goal]) => {
            const lineY = y(goal);
            // Leave a reported bedtime marker visible when tomorrow already has a check-in.
            const checkIn = plot.points[last]?.[name];
            const labelY = checkIn != null && Math.abs(y(checkIn) - lineY) < 18
              ? (lineY < 75 ? lineY + 18 : lineY - 23) : Math.max(9, Math.min(124, lineY - 5));
            return <g key={name}>
              <title>{name === 'bed' ? '就寝' : '起床'}目标 {sleepClock(goal)}</title>
              <line className={`sleep-target ${name}`} x1="40" x2={right} y1={lineY} y2={lineY}/>
              {details && <text className={`sleep-target-label ${name}`} x={right} y={lineY - 4} textAnchor="end">{sleepClock(goal)} 目标</text>}
              {tomorrowColumn && <text className={`sleep-target-label ${name}`} x={x(last)} y={labelY} textAnchor="middle">
                <tspan x={x(last)}>目标</tspan><tspan x={x(last)} dy="11">{sleepClock(goal)}</tspan>
              </text>}
            </g>;
          })}
          {!details && <text className="sleep-axis sleep-month" x="33" y="161" textAnchor="end">{month}月</text>}
          {plot.points.map((p: any, i: number) => <g key={p.day} {...(!details && {
            tabIndex: 0, role: 'button',
            'aria-label': `${p.day} ${weekday(p.day)}，就寝 ${sleepClock(p.bed)}，起床 ${sleepClock(p.wake)}`,
            onMouseEnter: () => setInspectedDay(p.day), onFocus: () => setInspectedDay(p.day),
            onBlur: () => setInspectedDay(null), onClick: () => setInspectedDay(p.day),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === 'Escape') setInspectedDay(null);
              if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setInspectedDay(p.day); }
            },
          })}>
            <title>{p.day} {weekday(p.day)} · 就寝 {sleepClock(p.bed)} · 起床 {sleepClock(p.wake)}</title>
            {!details && <rect x={x(i) - (right - 48) / (2 * HOME_SLEEP_DAYS)} y="0" width={(right - 48) / HOME_SLEEP_DAYS} height="164" fill="transparent"/>}
            {p.bed !== null && p.wake !== null && <rect className="sleep-window" x={x(i) - (range === 7 ? 9 : 2.8)} y={y(p.bed)} width={range === 7 ? 18 : 5.6} height={Math.max(1, y(p.wake) - y(p.bed))} rx={range === 7 ? 7 : 2}/>}
            {!details && p.day <= today && isHeartDay(notes?.[p.day]) && <path className="sleep-day-heart" aria-hidden="true"
              transform={`translate(${x(i)} 150) scale(${Math.min(1, (right - 48) / HOME_SLEEP_DAYS / 31)} 1)`}
              d="M0 13 C-3 10 -15 3 -15 -4 C-15 -13 -5 -15 0 -8 C5 -15 15 -13 15 -4 C15 3 3 10 0 13Z"/>}
            {details ? (range === 7 || i % 5 === 0 || i === last) &&
              <text className="sleep-axis" x={x(i)} y="190" textAnchor="middle">{p.day.slice(5).replace('-', '/')}</text> :
              <text className={`sleep-axis sleep-day${p.day === today ? ' sleep-today' : ''}`} x={x(i)} y="148" textAnchor="middle">
                <tspan x={x(i)}>{weekday(p.day)}</tspan>
                <tspan x={x(i)} y="161">{p.day.endsWith('-01') && i > 0 ? Number(p.day.slice(5,7)) + '/1' :
                  (p.day === today ? '今' : p.day === tomorrow ? '明' : '') + Number(p.day.slice(8))}</tspan>
              </text>}
          </g>)}
          {(['bed', 'wake'] as const).map(key => <g key={key}>{sleepSegments(plot.points, key).map((segment: any[], i: number) => <polyline key={i} className={`sleep-trend ${key}`} points={segment.map(p => `${x(p.index)},${y(p.value)}`).join(' ')}/>)}{plot.points.map((p: any, i: number) => {
            const marker = sleepGoalMarker(p[key], key === 'bed' ? plot.bedGoal : plot.wakeGoal, limits);
            if (!marker) return null;
            const label = `${p.day} ${key === 'bed' ? '就寝' : '起床'} ${sleepClock(p[key])} · ${marker === 'check' ? `提前或晚不超过${limits.check}分钟` : marker === 'late' ? `晚超过${limits.check}分钟、不超过${limits.late}分钟` : `晚超过${limits.late}分钟`}`;
            return <g key={p.day} className={`sleep-point ${key} sleep-marker-${marker}`} transform={`translate(${x(i)} ${y(p[key])}) scale(${range === 7 ? 1.1 : .65})`} role="img" aria-label={label}>
              <title>{label}</title><circle className="sleep-marker-bg" r="7"/>
              {marker === 'check' ? <path className="sleep-marker-tick" d="M -5 0 L -1 4 L 6 -5"/> : marker === 'late' ? <circle className="sleep-marker-ring" r="5.5"/> : <text className="sleep-marker-alert" textAnchor="middle" y="6">!</text>}
            </g>;
          })}</g>)}
        </svg>
        {inspected && <div className="sleep-inspect">{inspected.day} {weekday(inspected.day)} · 就寝 {sleepClock(inspected.bed)} · 起床 {sleepClock(inspected.wake)}</div>}
        {historyPending ? <p className="sleep-empty-overlay" role="status">{error ? '历史记录未读取成功' : '正在读取历史记录…'}<br/><small>{error ? '再次拖动可重试' : '日期窗口已选定'}</small></p> : !hasRecords && <p className="sleep-empty-overlay">暂无打卡记录<br/><small>微信说“晚安”或“我起床了”</small></p>}
      </div>}
      {!details && !loading && <input className="sleep-history-slider" type="range" min={HOME_SLEEP_DAYS - 31} max="0" step="1" value={dayOffset}
        aria-label="滑动查看作息日期" aria-valuetext={`${plot.points[0]?.day} 至 ${plot.points[last]?.day}`}
        title="左右拖动查看最近30天，最右侧回到今天" onPointerDown={loadHistory} onFocus={loadHistory}
        onChange={e => { loadHistory(); setInspectedDay(null); setDayOffset(Number(e.target.value)); }}/>}
      {details && <div className="sleep-averages" aria-label="平均就寝起床时间">
        <span/><span>平均就寝</span><span>平均起床</span>
        {(['week', 'month'] as const).map((key, i) => <React.Fragment key={key}><span className="sleep-average-period">近{i === 0 ? 7 : 30}天</span><strong>{sleepClock(data?.[key].summary.meanBedtimeMinutes)}<small>{data?.[key].summary.bedtimeSamples || 0} 次</small></strong><strong>{sleepClock(data?.[key].summary.meanWakeMinutes)}<small>{data?.[key].summary.wakeSamples || 0} 次</small></strong></React.Fragment>)}
      </div>}
      {details && <p className="sleep-footnote">北京时间 · 按起床日归档 · 自报作息</p>}
    </div>
  </section>;
}
export default memo(SleepPanel);
