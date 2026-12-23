export const meals = ["早餐", "午餐", "晚餐"] as const;
export type Meal = typeof meals[number];

export function satietyTone(score: number) {
  if (score < 5) return "light";
  if (score <= 7.5) return "green";
  if (score <= 9) return "yellow";
  return score < 10 ? "red" : "warning";
}

// Use the same stops for the slider, its thumb, the face and saved meals.
const pale = "#a0e1bd", green = "#37b77d", yellow = "#faca45";
const blush = "#fa685d", red = "#d8323e", deep = "#790d29";
export function satietyColor(score: number) {
  const tone = satietyTone(score);
  if (tone === "light") return pale;
  if (tone === "green") return green;
  if (tone === "yellow") return yellow;
  const warning = tone === "warning";
  const progress = warning ? (score - 10) / 2 : (score - 9.1) / .9;
  return 'color-mix(in srgb, '+(warning ? deep : red)+' '+Math.round(progress*100)+'%, '+(warning ? red : blush)+')';
}

// Range thumb centres travel from 8px to width - 8px.
const stop = (score: number) => 'calc(8px + (100% - 16px) * '+(score/12)+')';
export const satietyTrack = [
  pale+' '+stop(4.5), green+' '+stop(5), green+' '+stop(7.35),
  yellow+' '+stop(7.75), yellow+' '+stop(8.85),
  blush+' '+stop(9.25), red+' '+stop(10), deep+' '+stop(12)
].join(', ');

type TrendDay = {weight:number|null; fatPercent:number|null; meals:number; minutes:number};
export function trendLength(days: TrendDay[]) {
  const first = days.findIndex(d => d.weight !== null || d.fatPercent !== null || d.meals > 0 || d.minutes > 0);
  return Math.min(days.length, 61, first < 0 ? 15 : Math.max(15, days.length - first));
}

export function satietyLabel(score: number) {
  if (score === 12) return "吃撑了，走动都难";
  if (score >= 10) return "很撑";
  if (score > 9) return "过饱";
  if (score > 7.5) return "有点饱";
  if (score >= 5) return "适中";
  return score < 4 ? "还饿" : "还没吃饱";
}

export function weekend(day: string) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return weekday === 0 || weekday === 6;
}

function key(day: string, meal: Meal) {
  return "pomatez-focus-satiety-v1:" + day + ":" + meal;
}

function check(value: unknown): number {
  if (typeof value !== "number" || value < 0 || value > 12 || !Number.isInteger(value * 10)) {
    throw Error("自评数据异常，已保留原值");
  }
  return value;
}

export function readScore(store: Storage, day: string, meal: Meal) {
  const raw = store.getItem(key(day, meal));
  return raw === null ? null : check(JSON.parse(raw));
}

export function saveScore(store: Storage, day: string, meal: Meal, value: number) {
  readScore(store, day, meal);
  store.setItem(key(day, meal), String(check(value)));
}

// Only bridge adjacent observations. Never synthesize a point beyond either end.
export function observations(values: (number | null)[]) {
  const points: {index: number; value: number}[] = [];
  const estimates: (number | null)[] = values.map(() => null);
  values.forEach((value, index) => {
    if (value === null) return;
    const previous = points[points.length - 1];
    if (previous) {
      for (let i = previous.index + 1; i < index; i++) {
        estimates[i] = previous.value + (value - previous.value) * (i - previous.index) / (index - previous.index);
      }
    }
    points.push({index, value});
  });
  return {points, estimates};
}
