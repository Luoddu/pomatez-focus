import type { FocusTask, FocusSession } from "./session";
import {sameTask, slotNumber} from "./taskSlots.js";

function recordedOnSlot(record:FocusSession, task:FocusTask) {
  return sameTask(record.task,task) && (record.task.id===task.id ||
    (!!task.planId && task.planId===(record.task.planId || record.syncedPlanId)));
}

function receivesCarry(task:FocusTask, source:FocusSession, records:FocusSession[], slots:FocusTask[]) {
  if (!source.carryOutSeconds || source.status!=="saved" ||
      source.task.source!==task.source || (source.task.sourceKey || "")!==(task.sourceKey || "")) return false;
  const free=source.task.kind==="free";
  if(free ? task.kind!=="free" || task.id!==source.id : task.kind==="free" || !sameTask(source.task,task)) return false;
  const uses=records.filter(r=>r.status==="saved" && r.task.carryFrom===source.id &&
    r.task.source===task.source && (r.task.sourceKey || "")===(task.sourceKey || ""));
  if(uses.some(r=>(r.completedCount || 0)>0)) return false;
  if(free) return true;
  if(uses.length) return uses.some(r=>recordedOnSlot(r,task));

  const sameDay=new Date(source.startedAt).toDateString()===new Date().toDateString();
  const start=slotNumber(source.task);
  const minimum=sameDay && start ? start+(source.completedCount || 0) : 0;
  let next:FocusTask | undefined;
  for(const row of slots) {
    if(row.kind==="done" || row.kind==="pending" || row.kind==="free" || !sameTask(row,task)) continue;
    if((row.planId || row.quickTask) && recordedOnSlot(source,row)) continue;
    if(row.planId && source.completionOwnedPlanIds?.includes(row.planId)) continue;
    const number=slotNumber(row);
    if(number && number<minimum) continue;
    if(!next || number<slotNumber(next)) next=row;
  }
  return next?.id===task.id;
}

// Use the original ledger IDs and confirmed records. A display title is never
// an accounting identity, and a successful sync may precede the task readback.
export function withTaskCredit(task: FocusTask, records: FocusSession[], slots:FocusTask[]=[]): FocusTask {
  const matching = records.filter(r => r.status === "saved" && r.task.source === task.source &&
    (r.task.sourceKey || "") === (task.sourceKey || "") &&
    (task.planId ? (r.task.planId || r.syncedPlanId) === task.planId : r.task.id === task.id));
  const unapplied = matching.filter(r => !task.appliedSessionIds?.includes(r.id));
  const lastDone = !task.planId ? Math.max(0,...matching.filter(r => (r.completedCount || 0)>0).map(r=>r.endedAt || r.startedAt)) : 0;
  const pieces = unapplied.filter(r => !lastDone || r.startedAt>=lastDone);
  const credit = Math.max(0,task.creditedSeconds || 0)+pieces.reduce((n,r)=>n+Math.max(0,r.acceptedSeconds || 0),0);
  const prior = pieces.slice().sort((a,b)=>a.startedAt-b.startedAt)[0];
  const carry = records.find(source=>receivesCarry(task,source,records,slots));
  return {...task,creditedSeconds:credit,carryFrom:carry?.id,carryInSeconds:carry?.carryOutSeconds,
    ...(task.goalSeconds || prior || carry ? {goalSeconds:task.goalSeconds || prior?.plannedSeconds || carry!.plannedSeconds}: {})};
}

export function partialProgress(task: FocusTask, fallbackSeconds=1500) {
  const goal=task.goalSeconds || fallbackSeconds,credit=task.creditedSeconds || 0;
  const progress=(credit>0&&credit<goal?credit:0)+(task.carryInSeconds || 0);
  return {goal,credit:progress,remaining:Math.max(0,goal-progress)};
}

export function resumableFreeTasks(records:FocusSession[],scope:string) {
  const groups=new Map<string,FocusSession[]>();
  for(const r of records){if(r.status!=="saved"||r.task.kind!=="free"||(r.task.sourceKey||"local")!==scope)continue;const key=r.task.source+":"+r.task.id;groups.set(key,[...(groups.get(key)||[]),r]);}
  const partials=Array.from(groups.values()).flatMap(rows=>{
    if(rows.some(r=>(r.completedCount||0)>0))return [];
    const first=rows.slice().sort((a,b)=>a.startedAt-b.startedAt)[0],planId=rows.find(r=>r.task.planId||r.syncedPlanId);
    const task=withTaskCredit({...first.task,creditedSeconds:0,appliedSessionIds:[],goalSeconds:first.task.goalSeconds||first.plannedSeconds,...(planId?{planId:planId.task.planId||planId.syncedPlanId}: {})},records);
    return partialProgress(task).credit>0?[task]:[];
  });
  const pending = records.filter(r=>r.status==="saved" && r.carryOutSeconds && r.task.kind==="free" &&
    (r.task.sourceKey||"local")===scope && !groups.has(r.task.source+":"+r.id)).map(r=>withTaskCredit({
      id:r.id,title:r.task.title,kind:"free",source:r.task.source,sourceKey:r.task.sourceKey,
      projectType:r.task.projectType,goalSeconds:r.task.goalSeconds||r.plannedSeconds
    },records));
  return partials.concat(pending.filter(t=>!!t.carryInSeconds));
}
