const taskKey = t => t.taskId || (t.quickTask ? `quick-${t.quickTask.id}` : t.id);

export const sameTask = (a, b) => a.source === b.source &&
  (a.sourceKey || "") === (b.sourceKey || "") && taskKey(a) === taskKey(b);

// An appended quick row's sequence is relative to its receipt. The displayed
// suffix is the position within the task's daily plan.
export const slotNumber = t => Number(t.title.match(/第\s*(\d+)\s*个番茄\s*$/)?.[1]) || t.quickTask?.sequence || 0;
