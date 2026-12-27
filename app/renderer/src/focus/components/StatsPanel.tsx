import ResearchProgress from "./ResearchProgress";
import RoutinePanel from "./RoutinePanel";
import SleepPanel from "./SleepPanel";
import { timeZoneKind } from "../wellbeing.js";
import React, { useMemo, useState } from "react";
import { FocusSession } from "../session";
import {
  RANGE_LABELS,
  RangeKey,
  categoryBuckets,
  STAT_CATEGORIES,
  currentStreak,
  focusDurationTrend,
  halfHourMatrix,
  inRange,
  isCurrentRange,
  rangeOf,
  shiftRange,
  summarize,
} from "../stats";
import {
  barTone,
  TOMATO_TONES,
  PROJECT_LABELS,
  mixColor,
} from "../week";
import type { CategoryFilter } from "../classification.js";
import { renderShareCardPng, shareCardModel } from "../shareCard";
import { WindowControls, durationText } from "./shared";
import StatsTrendChart from "./StatsTrendChart";
import { clockText, localUsageClock } from "../restDisplay";
import type { RestState } from "./ScientificRest";
import { effectiveRecords, formatEffective } from "../weights";
import type { TomatoWeights } from "../weights";

const WEEK_CHARS = "一二三四五六日";

// 热力格分档（番茄数，跨格分摊可能带小数）：0 / <0.5 / <1 / <2 / <4 / ≥4，
// 与月历同一番茄红色系
const heatTier = (v: number) => {
  const count = Number(formatEffective(v));
  return count <= 0
    ? 0
    : count < 0.5
    ? 1
    : count < 1
    ? 2
    : count < 2
    ? 3
    : count < 4
    ? 4
    : 5;
};
const countText = formatEffective;
const slotLabel = (col: number) =>
  `${String(Math.floor(col / 2)).padStart(2, "0")}:${
    col % 2 ? "30" : "00"
  }`;

const BAR_TITLE: Record<RangeKey, string> = {
  week: "每日收获",
  month: "每日收获",
  quarter: "每周收获",
  year: "每月收获",
};

export default function StatsPanel({
  records,
  localUsage,
  recording,
  weights,
  onClose,
  settingsOpen,
  onToggleSettings,
  onToggleCompact,
}: {
  records: FocusSession[];
  localUsage: RestState["usage"];
  recording: boolean;
  weights?: TomatoWeights;
  onClose: () => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onToggleCompact: () => void;
}) {
  // Only this boundary applies coefficients; all stats helpers consume this
  // immutable display projection with the original timing fields preserved.
  const displayedRecords = useMemo(
    () => effectiveRecords(records, weights),
    [records, weights]
  );
  const [rangeKey, setRangeKey] = useState<RangeKey>("week");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [harvestView, setHarvestView] = useState<"total" | "category">(
    "total"
  );
  const categoryLabel =
    category === "all"
      ? "全部"
      : category === "unclassified"
      ? "未分类"
      : PROJECT_LABELS[category];
  const categoryTone =
    category === "all" ? undefined : TOMATO_TONES[category];
  // anchor：区间内的任意一天；翻页只动 anchor，tab 切换重置回今天
  const [anchor, setAnchor] = useState(() => Date.now());
  const now = Date.now();
  const localClock = localUsageClock(localUsage, now);
  const range = useMemo(
    () => rangeOf(rangeKey, anchor),
    [rangeKey, anchor]
  );
  const current = isCurrentRange(range, now);
  const scoped = useMemo(
    () => inRange(displayedRecords, range),
    [displayedRecords, range]
  );
  const summary = useMemo(() => {
    const result = summarize(scoped);
    return { ...result, count: Number(formatEffective(result.count)) };
  }, [scoped]);
  // 趋势随区间翻页锚定该区间末日；当前区间锚定今天。
  const trendAnchor = Math.min(now, range.end - 1);
  // 连续天数是全历史口径（不只是当前区间），切换区间不跳动
  const streak = useMemo(
    () => currentStreak(displayedRecords, now),
    [displayedRecords, now]
  );
  const buckets = useMemo(
    () =>
      categoryBuckets(scoped, range, now).map((bucket) => ({
        ...bucket,
        count: Number(formatEffective(bucket.count)),
        categories: bucket.categories.map((item) => ({
          ...item,
          count: Number(formatEffective(item.count)),
        })),
      })),
    [scoped, range, now]
  );
  const trendPoints = useMemo(
    () => focusDurationTrend(displayedRecords, trendAnchor, category),
    [displayedRecords, trendAnchor, category]
  );
  const heat = useMemo(
    () => halfHourMatrix(scoped, range),
    [scoped, range]
  );
  const barMax = Math.max(1, ...buckets.map((b) => b.count));
  const switchRange = (key: RangeKey) => {
    setAnchor(Date.now());
    setRangeKey(key);
  };
  // 分享卡片：离屏渲染当前区间的成就图 PNG 并导出；
  // 测试钩子 __SHARE_CARD_HOOK__ 置位时只记录 dataURL 长度，不触发下载
  const onShare = () => {
    // shareCardModel owns its projection: never pass displayedRecords here.
    const model = shareCardModel(records, range, now, weights);
    const dataUrl = renderShareCardPng(model);
    if ((window as any).__SHARE_CARD_HOOK__) {
      (window as any).__shareCardPng = dataUrl;
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `番茄农场-${
      RANGE_LABELS[rangeKey]
    }-${range.label.replace(/[\\/:*?"<>|]/g, "")}.png`;
    a.click();
  };
  // 「现在」标记：仅当前周视图，在今天这列的当前半小时格上描边
  const nowSlot = (() => {
    if (!current || range.key !== "week") return null;
    const d = new Date(now);
    return {
      row: (d.getDay() + 6) % 7,
      col: Math.min(
        47,
        d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0)
      ),
    };
  })();
  return (
    <main className="content stats-page">
      <div className="side-title">
        专注统计
        <div
          className="stats-tabs"
          role="tablist"
          aria-label="统计区间"
        >
          {(Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={rangeKey === key}
              className={`stats-tab${
                rangeKey === key ? " selected" : ""
              }`}
              onClick={() => switchRange(key)}
            >
              {RANGE_LABELS[key]}
            </button>
          ))}
        </div>
        <span className="stats-pager">
          <button
            className="ghost-btn stats-nav"
            aria-label="上一区间"
            title={`上一${RANGE_LABELS[rangeKey]}`}
            onClick={() => setAnchor(shiftRange(range, -1).start + 1)}
          >
            ‹
          </button>
          <button
            className="stats-range-label"
            title={current ? "当前区间" : "点击回到当前区间"}
            onClick={() => setAnchor(Date.now())}
          >
            {range.label}
            {!current && <em>回到本{RANGE_LABELS[rangeKey]}</em>}
          </button>
          <button
            className="ghost-btn stats-nav"
            aria-label="下一区间"
            title={`下一${RANGE_LABELS[rangeKey]}`}
            disabled={current}
            onClick={() => setAnchor(shiftRange(range, 1).start + 1)}
          >
            ›
          </button>
        </span>
        <span className="side-title-actions">
          <button
            className="btn-text share-btn"
            title="导出当前区间的成就图（不含任何任务名）"
            onClick={onShare}
          >
            分享
          </button>
          <button className="btn-text" onClick={onClose}>
            返回
          </button>
        </span>
        <WindowControls
          settingsOpen={settingsOpen}
          onToggleSettings={onToggleSettings}
          onToggleCompact={onToggleCompact}
        />
      </div>
      <div className="stats-dashboard">
        <div className="stats-primary">
          <ResearchProgress
            records={displayedRecords}
            now={now}
            onTrend={() => {
              setCategory("research");
              setAnchor(Date.now());
              setRangeKey("week");
            }}
          />
          {summary.count > 0 || summary.seconds > 0 ? (
            <>
              <StatsTrendChart
                points={trendPoints}
                categoryLabel={categoryLabel}
                tone={
                  categoryTone &&
                  mixColor(categoryTone, "#675b50", 0.15)
                }
                baselineTone={
                  categoryTone &&
                  mixColor(categoryTone, "#ffffff", 0.35)
                }
                filters={
                  <div
                    className="category-filters"
                    role="group"
                    aria-label="趋势番茄分类"
                  >
                    {(
                      ["all", ...STAT_CATEGORIES] as CategoryFilter[]
                    ).map((type) => (
                      <button
                        key={type}
                        className="category-filter"
                        aria-pressed={category === type}
                        onClick={() => setCategory(type)}
                      >
                        {type !== "all" && (
                          <i
                            style={{ background: TOMATO_TONES[type] }}
                          />
                        )}
                        {type === "all"
                          ? "全部"
                          : type === "unclassified"
                          ? "未分类"
                          : PROJECT_LABELS[type]}
                      </button>
                    ))}
                  </div>
                }
              />
              <section className="card stats-card stats-bars">
                <div className="harvest-heading">
                  <h3>{BAR_TITLE[rangeKey]}</h3>
                  <div
                    className="harvest-switch"
                    role="group"
                    aria-label="收获视图"
                  >
                    <button
                      aria-pressed={harvestView === "total"}
                      onClick={() => setHarvestView("total")}
                    >
                      总量
                    </button>
                    <button
                      aria-pressed={harvestView === "category"}
                      onClick={() => setHarvestView("category")}
                    >
                      分类
                    </button>
                  </div>
                </div>
                <div
                  className={`bars${
                    buckets.length > 14 ? " dense" : ""
                  }`}
                  role="img"
                  aria-label={`${BAR_TITLE[rangeKey]}柱状图`}
                >
                  {buckets.map((b, i) => {
                    const tone = barTone(b.count);
                    return (
                      <div className="bar-col" key={i}>
                        {buckets.length <= 14 && b.count > 0 && (
                          <span className="bar-val">
                            {formatEffective(b.count)}
                          </span>
                        )}
                        <div
                          className={`bar${b.isToday ? " today" : ""}${
                            harvestView === "category" ? " stacked" : ""
                          }`}
                          style={{
                            height: `${(b.count / barMax) * 100}%`,
                            background:
                              harvestView === "total"
                                ? `linear-gradient(180deg, ${tone.top}, ${tone.bottom})`
                                : undefined,
                            boxShadow:
                              harvestView === "total"
                                ? tone.glow || undefined
                                : undefined,
                          }}
                          title={`${b.label} · ${formatEffective(
                            b.count
                          )} 个番茄 · ${durationText(b.seconds)}`}
                        >
                          {harvestView === "category" &&
                            b.categories
                              .filter((c) => c.count > 0)
                              .map((c) => (
                                <span
                                  key={c.category}
                                  className="bar-segment"
                                  data-category={c.category}
                                  style={{
                                    height: `${
                                      (c.count / b.count) * 100
                                    }%`,
                                    background:
                                      TOMATO_TONES[c.category],
                                  }}
                                  title={`${b.label} · ${
                                    c.category === "unclassified"
                                      ? "未分类"
                                      : PROJECT_LABELS[c.category]
                                  } · ${formatEffective(
                                    c.count
                                  )} 个（${Math.round(
                                    (c.count / b.count) * 100
                                  )}%）· ${durationText(c.seconds)}`}
                                />
                              ))}
                        </div>
                        <span className="bar-label">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
                {harvestView === "category" && (
                  <div className="harvest-legend">
                    {STAT_CATEGORIES.map((type) => (
                      <span key={type}>
                        <i style={{ background: TOMATO_TONES[type] }} />
                        {type === "unclassified"
                          ? "未分类"
                          : PROJECT_LABELS[type]}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="card stats-empty">所选区间暂无专注记录</div>
          )}
        </div>
        <div className="stats-secondary">
          <section className="card stats-card stats-summary">
            <h3>区间合计</h3>
            <div className="stats-summary-metrics">
              <div className="st-row">
                <span className="st-label">番茄</span>
                <div className="st-value">
                  <strong>{formatEffective(summary.count)}</strong>
                </div>
              </div>
              <div className="st-row">
                <span className="st-label">专注时长</span>
                <div className="st-value">
                  <strong className="long">
                    {durationText(summary.seconds)}
                  </strong>
                </div>
              </div>
              <div className="st-row">
                <span className="st-label">活跃天数</span>
                <div className="st-value">
                  <strong>{summary.activeDays}</strong>
                </div>
              </div>
              <div className="st-row">
                <span className="st-label">日均番茄</span>
                <div className="st-value">
                  <strong>
                    {formatEffective(
                      summary.activeDays
                        ? summary.count / summary.activeDays
                        : 0
                    )}
                  </strong>
                </div>
              </div>
              <div className="st-row streak">
                <span className="st-label">连续收获</span>
                <div className="st-value">
                  <strong data-tier={streak >= 7 ? "mid" : undefined}>
                    {streak} 天
                  </strong>
                </div>
              </div>
            </div>
          </section>
          <section className="card stats-card stats-local" aria-label="科学专注，本机今日使用时长">
            <header>
              <h3>科学专注 <small>本机今日</small></h3>
              <strong>{localClock ?? "—"}</strong>
            </header>
            {localClock && localUsage ? (
              <>
                <div className="stats-local-bar" aria-hidden="true">
                  <i className="bili" style={{flexGrow:localUsage.bilibili}} />
                  <i className="xhs" style={{flexGrow:localUsage.xiaohongshu}} />
                </div>
                <div className="stats-local-sites">
                  <span><i className="rest-dot bili" />B站 {clockText(localUsage.bilibili)}</span>
                  <span><i className="rest-dot xhs" />小红书 {clockText(localUsage.xiaohongshu)}</span>
                  <small>{!recording && "采集暂停 · "}截至 {new Date(localUsage.end).toLocaleTimeString("zh-CN",{hour:"2-digit",minute:"2-digit",hour12:false})}</small>
                </div>
              </>
            ) : <small>今天还没有本机使用数据</small>}
          </section>
          <SleepPanel detailed />
          <RoutinePanel records={scoped} range={range} now={now} />
          {(summary.count > 0 || summary.seconds > 0) && (
            <section className="card stats-card stats-heat">
              <h3>时段热力</h3>
              <div className="routine-zone-legend">
                <span>08:00–09:30 晨间</span>
                <span>23:30–08:00 休息时段</span>
              </div>
              <div className="sh-grid">
                <span className="sh-corner" />
                {WEEK_CHARS.split("").map((w) => (
                  <span className="sh-weekday" key={w}>
                    {w}
                  </span>
                ))}
                {Array.from({ length: 48 }, (_, col) => (
                  <React.Fragment key={col}>
                    {col % 4 === 0 ? (
                      <span className="sh-hour">{col / 2}</span>
                    ) : (
                      <span className="sh-hour" />
                    )}
                    {heat.rows.map((cols, row) => {
                      const value = cols[col];
                      const tip = `周${WEEK_CHARS[row]} ${slotLabel(
                        col
                      )}–${slotLabel(col + 1)}`;
                      return (
                        <span
                          key={row}
                          data-zone={timeZoneKind(col)}
                          className={`sh-cell zone-${timeZoneKind(
                            col
                          )} hm-t${heatTier(value)}${
                            nowSlot &&
                            nowSlot.row === row &&
                            nowSlot.col === col
                              ? " now"
                              : ""
                          }`}
                          title={
                            value > 0
                              ? `${tip} · ${countText(value)} 个番茄`
                              : `${tip} · ${
                                  timeZoneKind(col) === "rest"
                                    ? "休息时段暂无记录"
                                    : "暂无收获"
                                }`
                          }
                        />
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
