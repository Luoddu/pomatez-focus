import type {FocusQuadrant, FocusTask} from "./session";

export type HomeNote = { id:string; title:string; day:number; quadrant?:FocusQuadrant };
export type CatalogTask = HomeNote & {done:boolean};
export const HOME_NOTES_CHANGED = "pomatez-home-notes-changed";
// A task with no slots for today remains a task row. Only an explicit addition
// creates a focusable plan slot on the original task.
export function addUnscheduledRows(rows:FocusTask[], scope:string, retained:HomeNote[]):FocusTask[] {
  const ids=new Set(rows.filter(t=>t.sourceKey===scope).map(t=>t.taskId));
  const result=[...rows];
  for (const n of retained) {
    if(ids.has(n.id)) continue;
    ids.add(n.id);
    result.push({source:"feishu",sourceKey:scope,id:n.id,taskId:n.id,title:n.title,
      quadrant:n.quadrant || "unu",kind:"done",plannedToday:0,doneToday:0});
  }
  return result;
}
const key = (scope:string) => "pomatez-home-notes-v1:"+scope;

export function readHomeNotes(scope:string):HomeNote[] {
  const data=JSON.parse(localStorage.getItem(key(scope)) || "[]");
  if (!Array.isArray(data) || data.some(n=>!n || typeof n.id!=="string" || !n.id ||
      typeof n.title!=="string" || !Number.isFinite(n.day)))
    throw Error("无法读取本机随手记清单，请保留本机数据");
  return data;
}

function update(scope:string, change:(notes:HomeNote[])=>HomeNote[]) {
  const before=readHomeNotes(scope), after=change(before);
  if (JSON.stringify(before)===JSON.stringify(after)) return;
  localStorage.setItem(key(scope),JSON.stringify(after));
  window.dispatchEvent(new CustomEvent(HOME_NOTES_CHANGED,{detail:scope}));
}

export function pinHomeNotes(scope:string, added:HomeNote[]) {
  update(scope,notes=>{
    const byId=new Map(notes.map(n=>[n.id,n]));
    for(const {id,title,day,quadrant} of added) byId.set(id,{id,title,day,quadrant:quadrant ?? byId.get(id)?.quadrant});
    return Array.from(byId.values());
  });
}
export function retireHomeNote(scope:string,id:string) {
  update(scope,notes=>notes.filter(n=>n.id!==id));
}
export function reconcileHomeNotes(scope:string,tasks:CatalogTask[]) {
  const byId=new Map(tasks.map(t=>[t.id,t]));
  update(scope,notes=>notes.flatMap(n=>{
    const t=byId.get(n.id);
    if (!t) return [n];
    return t.done ? [] : [{id:t.id,title:t.title,day:t.day,quadrant:t.quadrant ?? n.quadrant}];
  }));
}
