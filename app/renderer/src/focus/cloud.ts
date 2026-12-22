import type { FocusSession } from "./session";
import { mergeRecordColor } from "./classification.js";

// A historical pull may finish after a newer local write or after a cloud move.
export function historyChanges(before:Map<string,FocusSession>, currentRows:FocusSession[], source:string,
  remote:{records:FocusSession[];planIds?:string[]}) {
  const current=new Map(currentRows.map(r=>[r.id,r]));
  const unchanged=(id:string)=>before.get(id)===current.get(id);
  const incoming=remote.records.filter(r=>unchanged(r.id) && current.get(r.id)?.sync!=="pending");
  const missing=new Set<string>();
  if(Array.isArray(remote.planIds)) {
    const present=new Set(remote.planIds);
    for(const r of currentRows) {
      const planId=r.syncedPlanId || r.task.planId;
      if(unchanged(r.id) && r.cloudSynced && r.task.sourceKey===source && planId && !present.has(planId))
        missing.add(r.id);
    }
    for(const r of incoming) if((r.revision || 0)>=(current.get(r.id)?.revision || 0)) missing.delete(r.id);
  }
  return {incoming,missing};
}

// Merge by immutable session identity. Never replace the active timer or erase
// local-only/other-Base history because a remote response omitted it.
export function mergeCloudRecords(
  local: FocusSession[],
  incoming: FocusSession[],
  sourceKey: string
): FocusSession[] {
  const byId = new Map(local.map((r) => [r.id, r]));
  const seen = new Set<string>();
  for (let r of incoming) {
    if (
      !r.id ||
      seen.has(r.id) ||
      r.status !== "saved" ||
      r.sync !== "synced" ||
      !r.cloudSynced ||
      r.task.sourceKey !== sourceKey ||
      r.task.source !== "feishu" ||
      !Number.isFinite(r.acceptedSeconds) ||
      !Number.isInteger(r.completedCount)
    )
      throw Error("云端专注数据不完整或重复，未合并");
    seen.add(r.id);
    const old = byId.get(r.id);
    r = mergeRecordColor(old || r, r);
    if (old) {
      if (
        old.task.source === "feishu" &&
        old.task.sourceKey !== sourceKey
      )
        throw Error("相同记录 ID 属于不同飞书表，未合并");
      const oldRevision = old.revision || 0,
        incomingRevision = r.revision || 0;
      if (
        old.task.projectType &&
        r.task.projectType &&
        old.task.projectType !== r.task.projectType
      )
        throw Error("同一条专注的项目类型快照不同，未覆盖");
      if (!Number.isInteger(incomingRevision) || incomingRevision < 0)
        throw Error("云端记录版本无效");
      if (incomingRevision < oldRevision) continue;
      // Carry is a local timer balance. The cloud archive contains actual
      // minutes and counts only, including when we read our own write back.
      if (old.carryOutSeconds && old.acceptedSeconds === r.acceptedSeconds &&
          old.completedCount === r.completedCount && old.task.id === r.task.id)
        r = {...r, carryOutSeconds:old.carryOutSeconds};
      if (old.task.carryFrom)
        r = {...r, task:{...r.task,carryFrom:old.task.carryFrom,carryInSeconds:old.task.carryInSeconds}};
      if (incomingRevision > oldRevision) {
        const matchesTask = (task: FocusSession["task"]) =>
          [
            "id",
            "planId",
            "taskId",
            "title",
            "source",
            "sourceKey",
            "quadrant",
            "kind",
          ].every((k) => (old.task as any)[k] === (task as any)[k]);
        const moved =
          Array.isArray(r.previousTasks) &&
          r.previousTasks.length <= incomingRevision &&
          r.previousTasks.every(
            (t) => t.source === "feishu" && t.sourceKey === sourceKey
          ) &&
          r.previousTasks.some(matchesTask);
        if (
          old.task.source !== "feishu" ||
          (!matchesTask(r.task) && !moved)
        )
          throw Error("修改记录的任务关联不符，未覆盖");
        // 主观感受只存本机、不上云：远端覆盖时保留本地已填的 mood
        const updated =
          old.task.projectType && !r.task.projectType
            ? {
                ...r,
                task: { ...r.task, projectType: old.task.projectType },
              }
            : r;
        byId.set(
          r.id,
          updated.mood === undefined && old.mood !== undefined
            ? { ...updated, mood: old.mood }
            : updated
        );
        continue;
      }
      for (const key of [
        "startedAt",
        "endedAt",
        "elapsedSeconds",
        "acceptedSeconds",
        "plannedSeconds",
        "completedCount",
      ] as const)
        if (old[key] !== r[key])
          throw Error("本机与云端的同一条专注内容不同，请核对；未覆盖");
      if (old.task.title !== r.task.title)
        throw Error("同一条专注的任务名称不同，未覆盖");
      if (
        JSON.stringify(old.segments || []) !==
        JSON.stringify(r.segments || [])
      )
        throw Error("同一条专注的时间段不同，未覆盖");
      if (old.task.source === "feishu")
        for (const key of [
          "id",
          "planId",
          "taskId",
          "quadrant",
          "kind",
        ] as const)
          if (old.task[key] !== r.task[key])
            throw Error("同一条专注的任务关联或象限不同，未覆盖");
    }
    byId.set(
      r.id,
      old && old.task.projectType && !r.task.projectType
        ? {
            ...r,
            task: { ...r.task, projectType: old.task.projectType },
          }
        : r
    );
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.startedAt - a.startedAt || a.id.localeCompare(b.id)
  );
}
