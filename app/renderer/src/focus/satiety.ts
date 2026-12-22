export const meals = ["早餐", "午餐", "晚餐"] as const;
export type Meal = typeof meals[number];

export function satietyTone(score: number) {
  if (score >= 9) return "red";
  if (score >= 6.5 && score <= 7.5) return "green";
  return "yellow";
}

export function satietyLabel(score: number) {
  if (score === 12) return "吃撑了，走动都难";
  if (score >= 10) return "很撑";
  if (score >= 9) return "过饱";
  if (score > 7.5) return "有点饱";
  if (score >= 6.5) return "适中";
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
