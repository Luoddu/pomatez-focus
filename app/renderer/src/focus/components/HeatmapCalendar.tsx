import React, { useEffect, useMemo, useRef, useState } from "react";
import { FocusSession } from "../session";
import {
  WEEK_GOAL_DEFAULT,
  goalMet,
  weekKeyOf,
} from "../weekgoal";
import { LogoIcon } from "./shared";
import { holidayDay } from "../wellbeing.js";
import ManualEntryDialog from "./ManualEntryDialog";
import TodayTimeHeatmap from "./TodayTimeHeatmap";

import { effectiveCount, formatEffective } from "../weights";
import type { TomatoWeights } from "../weights";

import { calendarDay, weekActivityMarks } from "../calendarDay.js";
import { recordCategory } from "../classification.js";
import { RESEARCH_GOAL_DEFAULT } from "../research";
import type { CalendarNotes } from "../useCalendarNotes";
const isoDay = (d:Date) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const EMPTY_GOALS: Record<string,number> = {};
const GOLD_TONE = "#e8a917";

// 每列是一周，当前周后预留两个完整自然周。
// 数据来自 saved 记录，按 startedAt 本地日期聚合各类番茄数。
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MIN_WEEKS = 16;
const UPCOMING_WEEKS = 2;

const dayStart = (value: Date) =>
  new Date(value.getFullYear(), value.getMonth(), value.getDate());
const mondayOf = (day: Date) => {
  const d = dayStart(day);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const holidayOf = (d: Date) =>
  holidayDay(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`
  );
// 番茄红色系分档：0/1/2-3/4-5/6-8/9+，不走线性插值
const tier = (count: number) =>
  count <= 0
    ? 0
    : count <= 1
    ? 1
    : count <= 3
    ? 2
    : count <= 5
    ? 3
    : count <= 8
    ? 4
    : 5;

export default function HeatmapCalendar({
  records,
  renderDayRecords,
  notes,
  noteError,
  goals = EMPTY_GOALS,
  weights,
  researchOnly = false,
  now = Date.now(),
}: {
  records: FocusSession[];
  notes: CalendarNotes;
  noteError: boolean;
  renderDayRecords?: (day: Date, researchItems?: FocusSession[]) => React.ReactNode;
  goals?: Record<string, number>;
  weights?: TomatoWeights;
  researchOnly?: boolean;
  now?: number;
}) {
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [tip, setTip] = useState<{
    text: string;
    x: number;
    y: number;
    pinned: boolean;
    below: boolean;
    key: string;
  } | null>(null);
  useEffect(() => {
    if (!tip?.pinned) return;
    const dismiss = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest('.hm-cell[role="button"]'))) setTip(null);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setTip(null); };
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',escape);
    return () => {
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('keydown',escape);
    };
  }, [tip?.pinned]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayTs = dayStart(new Date(now)).getTime();
  const defaultGoal = researchOnly ? RESEARCH_GOAL_DEFAULT : WEEK_GOAL_DEFAULT;
  const cutoff = researchOnly ? now : 0;
  const visibleRecords = useMemo(() => researchOnly
    ? records.filter(r => r.status === "saved" && recordCategory(r) === "research" && r.startedAt <= cutoff)
    : records, [records, researchOnly, cutoff]);
  const { weeks, byDay, byWeek, dayRecords } = useMemo(() => {
    const byDay = new Map<string, number>();
    let earliest: number | null = null;
    for (const r of records) {
      if (r.status === "saved" && (earliest === null || r.startedAt < earliest))
        earliest = dayStart(new Date(r.startedAt)).getTime();
    }
    const saved = visibleRecords.filter((r) => r.status === "saved");
    // Group original records, then apply coefficients once per day/week. This
    // keeps hundredths exact and retains real timestamps and duration fields.
    const dayRecords = new Map<string, FocusSession[]>();
    const weekRecords = new Map<string, FocusSession[]>();
    for (const r of saved) {
      const d = dayStart(new Date(r.startedAt));
      const key = dayKey(d);
      const daily = dayRecords.get(key) || [];
      daily.push(r);
      dayRecords.set(key, daily);
      const weekKey = weekKeyOf(r.startedAt);
      const weekly = weekRecords.get(weekKey) || [];
      weekly.push(r);
      weekRecords.set(weekKey, weekly);
    }
    dayRecords.forEach((daily,key) => {
      byDay.set(key,effectiveCount(daily,weights));
    });
    const byWeek = new Map(
      Array.from(weekRecords, ([key, originals]) => [key, effectiveCount(originals, weights)])
    );
    const today = new Date(todayTs);
    const currentMonday = mondayOf(today);
    const firstNote = Object.keys(notes).sort()[0];
    const firstVisible = Math.min(earliest ?? today.getTime(), firstNote ? new Date(firstNote+"T00:00:00").getTime() : today.getTime());
    const firstMonday = mondayOf(new Date(firstVisible));
    // 至少展示 MIN_WEEKS 周，不足向前补
    const historyStart = new Date(currentMonday);
    historyStart.setDate(historyStart.getDate() - (MIN_WEEKS - 1) * 7);
    const earliestMonday = firstMonday < historyStart ? firstMonday : historyStart;
    const lastMonday = new Date(currentMonday);
    lastMonday.setDate(lastMonday.getDate() + UPCOMING_WEEKS * 7);
    const weeks: { key: string; label: string; days: Date[]; marks:string[]; views:ReturnType<typeof calendarDay>[] }[] = [];
    const cursor = new Date(earliestMonday);
    let previous = '';
    let lastLabelMonth = -1;
    while (cursor <= lastMonday) {
      const monday = new Date(cursor);
      const days: Date[] = [];
      for (let i = 0; i < 7; i++) {
        days.push(new Date(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
      // 列首月份标签：本周含某月 1 日优先显示新月，否则沿用周一所在月
      const firstOfMonth = days.find((d) => d.getDate() === 1);
      const labelMonth = (firstOfMonth || monday).getMonth();
      const label =
        labelMonth !== lastLabelMonth ? `${labelMonth + 1}月` : "";
      lastLabelMonth = labelMonth;
      const marks = weekActivityMarks(days.map(d => ({
        note:researchOnly ? undefined : notes[isoDay(d)], count:byDay.get(dayKey(d)) || 0, future:d > today
      })));
      const wk = weekKeyOf(monday.getTime());
      const met = goalMet(byWeek.get(wk) || 0, goals[wk] ?? defaultGoal);
      const views: ReturnType<typeof calendarDay>[] = [];
      for (const day of days) {
        const key = dayKey(day);
        const view = calendarDay(byDay.get(key) || 0, dayRecords.get(key) || [],
          researchOnly ? undefined : notes[isoDay(day)],day < today,earliest !== null && day.getTime() >= earliest,previous,!researchOnly && met);
        previous = view.lastTone;
        views.push(view);
      }
      weeks.push({ key: dayKey(monday), label, days, marks, views });
    }
    return { weeks, byDay, byWeek, dayRecords };
  }, [records, visibleRecords, weights, notes, goals, todayTs, researchOnly, defaultGoal]);
  // 默认显示当前周与右侧的未来日期。
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [records, weeks.length, todayTs]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY || !event.cancelable) return;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
        event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientWidth : 1;
      const before = el.scrollLeft;
      el.scrollLeft += event.deltaY * unit;
      if (el.scrollLeft !== before) event.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const selectedWeek = selectedDay && weeks.find(week => week.key === dayKey(mondayOf(selectedDay)));
  const selectedView = selectedDay && selectedWeek?.views[(selectedDay.getDay() + 6) % 7];
  const showTip = (
    element: HTMLElement,
    day: Date,
    text: string,
    pinned: boolean
  ) => {
    if (pinned && renderDayRecords) {
      setTip(null);
      element.focus({ preventScroll: true });
      setSelectedDay(day);
      return;
    }
    if (!pinned && tip?.pinned) return;
    const key = isoDay(day);
    if (pinned && tip?.pinned && tip.key === key) { setTip(null); return; }
    const rect = element.getBoundingClientRect();
    const width = Math.min(320,window.innerWidth-16);
    setTip({
      text,
      x: Math.max(8,Math.min(rect.left,window.innerWidth-width-8)),
      y: rect.top < 100 ? rect.bottom+6 : rect.top,
      pinned, key, below:rect.top < 100,
    });
  };
  return (
    <div className="card heatmap">
      {noteError && <small role="alert">日期标注暂未读取，请重新聚焦窗口重试。</small>}
      <div className="heatmap-content">
        <div
          className="hm-scroll"
          ref={scrollRef}
          onScroll={() => setTip(null)}
        >
          <div
            className="hm-grid"
            style={{
              gridTemplateColumns: `var(--hm-dow-w, 16px) repeat(${weeks.length}, var(--hm-column, var(--hm-cell, 13px)))`,
            }}
          >
            <span className="hm-corner" />
            {weeks.map((week) => (
              <span className="hm-month" key={week.key}>
                {week.label}
              </span>
            ))}
            {WEEKDAYS.map((_, dow) => (
              <React.Fragment key={dow}>
                <span className="hm-dow">
                  {dow % 2 === 0 ? WEEKDAYS[dow] : ""}
                </span>
                {weeks.map((week) => {
                  const day = week.days[dow];
                  const count = byDay.get(dayKey(day)) || 0;
                  const future = day.getTime() > todayTs;
                  const note = notes[isoDay(day)];
                  const view = week.views[dow];
                  const cellText = future || (researchOnly && !count) ? "" : week.marks[dow] || view.text;
                  const holiday = holidayOf(day);
                  const detail = [
                    `${day.getFullYear()}年${day.getMonth()+1}月${day.getDate()}日`,
                    holiday?.name,view.breakdown || "0 个番茄"
                  ].filter(Boolean).join(" · ");
                  const wk = weekKeyOf(week.days[0].getTime());
                  const met = goalMet(
                    byWeek.get(wk) || 0,
                    goals[wk] ?? defaultGoal
                  );
                  return (
                    <span
                      key={dayKey(day)}
                      className={`hm-cell hm-t${
                        future ? 0 : tier(count)
                      }${future ? " future" : ""}${
                        day.getTime() === todayTs ? " today" : ""
                      }${!researchOnly && met && !future ? " hm-goal-met" : ""}${
                        !researchOnly && !future && holiday?.rest ? " hm-holiday" : ""
                      }`}
                      data-day={isoDay(day)}
                      data-tone={future ? "neutral" : view.tone}
                      data-long-count={cellText.length > 2 || undefined}
                      style={future ? undefined : {background:view.background,color:view.color}}
                      data-gold-mark={(!researchOnly && !future && note?.tone === "project" && ["班","赛"].includes(note.mark) && !!week.marks[dow]) || undefined}
                      data-light-ink={(!future && view.color === "#fff" && view.tone !== "research") || undefined}
                      role={future ? undefined : "button"}
                      aria-haspopup={!future && renderDayRecords ? "dialog" : undefined}
                      tabIndex={future ? undefined : 0}
                      onClick={future ? undefined : e => showTip(e.currentTarget,day,detail,true)}
                      onKeyDown={future ? undefined : e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          showTip(e.currentTarget,day,detail,true);
                        }
                      }}
                      data-heart={(!future && view.heart) || undefined}
                      aria-label={future ? isoDay(day) : detail}
                      data-holiday={holiday?.name}
                      data-count={future ? "" : count}
                      onMouseEnter={
                        future
                          ? undefined
                          : (e) => showTip(e.currentTarget,day,detail,false)
                      }
                      onMouseLeave={() => setTip(current => current?.pinned ? current : null)}
                    >
                      {!future && view.heart && <span className="hm-heart" aria-hidden="true" />}
                      {cellText}
                    </span>
                  );
                })}
              </React.Fragment>
            ))}
            <span className="hm-corner" />
            {weeks.map((week) => {
              if (week.days[0].getTime() > todayTs)
                return <span className="hm-badge-slot" key={`badge-${week.key}`} />;
              const wk = weekKeyOf(week.days[0].getTime());
              const total = byWeek.get(wk) || 0;
              const met = goalMet(
                total,
                goals[wk] ?? defaultGoal
              );
              return (
                <span
                  className={`hm-badge-slot${met ? " met" : ""}`}
                  key={`badge-${week.key}`}
                >
                  {total > 0 && (
                    <span
                      className="hm-week-total"
                      title={`本周有效 ${formatEffective(total)} 个番茄`}
                    >
                      {Math.round(total)}
                    </span>
                  )}
                  {met && (
                    <span
                      className="hm-badge"
                      title={`本周目标已达成（${formatEffective(total)} 个）`}
                    >
                      <LogoIcon size={12} tone={GOLD_TONE} />
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        </div>
        <TodayTimeHeatmap records={visibleRecords} weights={weights} />
      </div>
      {selectedDay && renderDayRecords && (
        <ManualEntryDialog title={selectedDay.toLocaleDateString("zh-CN", {year:"numeric",month:"long",day:"numeric"}) + " · 专注积累"} onClose={() => setSelectedDay(null)}>
          <div className="calendar-review">
            <p className="calendar-review-summary">{[holidayOf(selectedDay)?.name, selectedView?.breakdown || "0 个番茄"].filter(Boolean).join(" · ")}</p>
            {renderDayRecords(selectedDay, researchOnly ? dayRecords.get(dayKey(selectedDay)) || [] : undefined)}
          </div>
        </ManualEntryDialog>
      )}
      {tip && (
        <div
          className={`heatmap-tip hm-day-detail${tip.below ? " below" : ""}`}
          role="tooltip"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.text}
        </div>
      )}
    </div>
  );
}
