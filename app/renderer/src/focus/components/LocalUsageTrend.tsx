import React, { useEffect, useMemo, useState } from "react";
import { localTrendDays } from "../dailyUsage";
import { clockText, localUsageClock } from "../restDisplay";
import type { RestState } from "./ScientificRest";
import { api } from "./shared";

type Usage = RestState["usage"];
type Props = { usage: Usage; recording: boolean; now: number };
const dateLabel = (day: string) => day.slice(5).replace("-", "/");

export default function LocalUsageTrend({ usage, recording, now }: Props) {
  const [count, setCount] = useState<7 | 30>(7);
  const [selected, select] = useState<string | null>(null);
  const [history, setHistory] = useState<Usage>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retry, refresh] = useState(0);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  useEffect(() => {
    let active = true;
    setStatus("loading");
    select(null);
    async function load() {
      try {
        const data = await api().restStatistics(count === 7 ? "week" : "month");
        if (!active) return;
        if (!data || !Array.isArray(data.sessions)) throw Error("Missing usage");
        setHistory(data);
        setStatus("ready");
      } catch {
        if (active) setStatus("error");
      }
    }
    void load();
    return () => { active = false; };
  }, [count, midnight, retry]);

  const current = localUsageClock(usage, now) === null ? null : usage;
  const days = useMemo(() => localTrendDays(history, current, midnight, count),
    [history, current, midnight, count]);
  const last = days[days.length - 1];
  const chosen = days.find(d => d.day === selected) || last;
  const peak = Math.max(...days.map(d => d.totalSeconds)) / 60;
  const step = [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480]
    .find(n => n * 3 >= peak) || 480;
  const percent = (seconds: number) => seconds / (step * 180) * 100;
  const dayName = (day: string) => day === last.day ? "今天" : dateLabel(day);
  const available = days.some(d => d.hasRecords);
  return (
    <section className="card stats-card stats-local" aria-label="科学专注，本机每日使用时长">
      <header>
        <h3>科学专注 <small>本机用时</small></h3>
        <div className="local-ranges" role="group" aria-label="本机趋势范围">
          {([7, 30] as const).map(n => <button type="button" key={n}
            aria-pressed={count === n} onClick={() => setCount(n)}>近{n}天</button>)}
        </div>
      </header>
      <div className="local-detail" role="status">
        <span>{dayName(chosen.day)}</span>
        <strong>{chosen.hasRecords ? clockText(chosen.totalSeconds) : "—"}</strong>
        <span><i className="rest-dot bili" />B站 {chosen.hasRecords ? clockText(chosen.bilibili) : "—"}</span>
        <span><i className="rest-dot xhs" />小红书 {chosen.hasRecords ? clockText(chosen.xiaohongshu) : "—"}</span>
      </div>
      <div className="local-plot" aria-busy={status === "loading"}>
        {[3, 2, 1, 0].map(n => <div className="local-grid" key={n} style={{bottom:n * 100 / 3 + "%"}}>
          <small>{n * step}{n === 3 && "分"}</small>
        </div>)}
        <svg viewBox={`0 0 ${count} 100`} preserveAspectRatio="none" aria-hidden="true">
          {days.map((d,i) => d.hasRecords && days[i-1]?.hasRecords &&
            <line key={d.day} x1={i-.5} y1={100-percent(days[i-1].totalSeconds)}
              x2={i+.5} y2={100-percent(d.totalSeconds)} vectorEffect="non-scaling-stroke" />)}
        </svg>
        {days.map((d,i) => {
          const label = d.day + (d.hasRecords
            ? ` 合计 ${clockText(d.totalSeconds)}，B站 ${clockText(d.bilibili)}，小红书 ${clockText(d.xiaohongshu)}`
            : " 暂无使用记录");
          return <button key={d.day} type="button" title={label} aria-label={label}
            aria-pressed={chosen.day === d.day} onClick={() => select(d.day)}>
            {d.hasRecords && <>
              <span className="local-stack" style={{height:percent(d.totalSeconds)+"%"}}>
                <i className="bili" style={{flexGrow:d.bilibili}} />
                <i className="xhs" style={{flexGrow:d.xiaohongshu}} />
              </span>
              <i className="local-point" style={{bottom:percent(d.totalSeconds)+"%"}} />
            </>}
            {(count === 7 || i % 6 === 0 || i === count-1) && <small>{dayName(d.day)}</small>}
          </button>;
        })}
      </div>
      <footer>
        <small>折线为每日合计</small>
        {status === "error" ? <button type="button" onClick={() => refresh(n => n+1)}>历史读取失败，重试</button>
          : <small>{status === "loading" ? "正在读取本机记录" : !available ? "这段时间暂无使用记录"
            : !chosen.hasRecords ? "当天暂无使用记录" : !recording ? "采集暂停" : "空白日无记录"}</small>}
      </footer>
    </section>
  );
}
