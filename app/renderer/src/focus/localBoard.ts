import type { FocusTask, FocusSession } from "./session";

import {sameTask, slotNumber} from "./taskSlots.js";
export {sameTask} from "./taskSlots.js";

// Project saved local results over the last task snapshot. Never mark the
// underlying plan/cloud receipt as synced merely to update the screen.
export function projectLocalCompletion(tasks: FocusTask[], records: FocusSession[], day: number): FocusTask[] {
  const end = new Date(day); end.setDate(end.getDate() + 1);
  const saved = records.filter(r => r.status === "saved" && r.startedAt >= day && r.startedAt < end.getTime());
  const completed = new Set<string>();

  for (const record of saved) {
    const start = slotNumber(record.task), count = record.completedCount || 0;
    if (start && count > 1) for (const task of tasks) {
      const n=slotNumber(task);
      if (sameTask(task,record.task) && n >= start && n < start+count) completed.add(task.id);
    }
  }
  for (const task of tasks) {
    if (task.kind === "done") continue;
    const matching = saved.filter(r => sameTask(r.task, task) &&
      (r.task.id === task.id || (task.planId && (r.task.planId || r.syncedPlanId) === task.planId)));
    const seconds = (task.creditedSeconds || 0) + matching.filter(r => !task.appliedSessionIds?.includes(r.id))
      .reduce((sum,r) => sum + (r.acceptedSeconds || 0),0);
    if (matching.some(r => (r.completedCount || 0) > 0) ||
      (matching.length > 0 && seconds >= (task.goalSeconds || matching[0].plannedSeconds))) completed.add(task.id);
    if (saved.some(r => sameTask(r.task,task) && task.planId && r.completionOwnedPlanIds?.includes(task.planId))) completed.add(task.id);
  }
  return tasks.map(task => {
    const group = tasks.filter(t => sameTask(t,task));
    const newDone = group.filter(t => t.kind !== "done" && completed.has(t.id)).length;
    const done = Math.max(0,...group.map(t => t.doneToday || 0));
    const planned = Math.max(done, ...group.map(t => t.plannedToday || 0), group.length);
    return {...task, ...(completed.has(task.id) ? {kind:"done" as const} : {}),
      doneToday: Math.min(planned,done + newDone), plannedToday: planned};
  });
}
