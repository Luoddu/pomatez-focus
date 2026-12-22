import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {sleepDay} from './sleep';

const DAY = 86400000;
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export type Reading = {kind:'body'|'meal'|'exercise'|'goals'; at:string; name?:string;
  weight?:number; fatPercent?:number; kcal?:number; carbs?:number; protein?:number; fat?:number;
  minutes?:number; activity?:string; burned?:number; intensity?:string};
type Fill = {recordId:string; nutrients:Partial<Pick<Reading,'carbs'|'protein'|'fat'|'kcal'>>};
type Journal = {version:1; rows:Record<string,Reading>; fills?:Record<string,Fill>};
function reject():never {throw Error('记录格式无效，请检查时间、单位和数值');}
function isObject(v:any) {return !!v && typeof v==='object' && !Array.isArray(v);}
function isDay(v:any) {
  return typeof v==='string' && /^20\d{2}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
}
function validate(v:any):Reading {
  if(!isObject(v)||!['meal','body','exercise','goals'].includes(v.kind)||typeof v.at!=='string'||
    !isDay(v.at.slice(0,10))||!/^.{10}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?(?:Z|\+08:00)$/.test(v.at)) reject();
  const out:any={kind:v.kind,at:new Date(v.at).toISOString()};
  const fields:Record<string,string[]>={body:['weight','fatPercent'],goals:['weight','kcal'],meal:['name','carbs','protein','fat','kcal'],exercise:['activity','minutes','intensity','burned']};
  const bounds:Record<string,number>={weight:700,fatPercent:100,kcal:30000,carbs:3000,protein:3000,fat:3000,minutes:1440,burned:30000};
  if(Object.keys(v).some(k=>!['kind','at',...fields[v.kind]].includes(k))) reject();
  for(const k of fields[v.kind]){
    if(v[k]===undefined) continue;
    if(k in bounds){
      if(typeof v[k]!=='number'||!Number.isFinite(v[k])||v[k]<0||v[k]>bounds[k]||(!v[k]&&(k==='weight'||k==='minutes'||v.kind==='goals')))reject();
      out[k]=v[k];
    }else{
      if(typeof v[k]!=='string'||!v[k].trim()||v[k].length>200)reject();
      out[k]=v[k].trim();
    }
  }
  if(Object.keys(out).length===2 || (v.kind==='meal'&&!out.name) || (v.kind==='exercise'&&(!out.activity||!out.minutes))) reject();
  const macros=['carbs','protein','fat'].filter(k=>out[k]!==undefined).length;
  if(macros!==0&&macros!==3) reject();
  return out;
}
function validateFill(q:any,rows:Journal['rows']):Fill{
  if(typeof q.recordId!=='string'||!UUID.test(q.recordId)||rows[q.recordId]?.kind!=='meal'||!isObject(q.nutrients))reject();
  if(Object.keys(q.nutrients).some(k=>!['carbs','protein','fat','kcal'].includes(k))||!Object.keys(q.nutrients).length)reject();
  const row=rows[q.recordId];
  const {kind,at,name,...nutrients}=validate({kind:'meal',at:row.at,name:row.name,...q.nutrients});
  return {recordId:q.recordId,nutrients};
}
function applyFill(fill:Fill,rows:Journal['rows']){
  const meal=rows[fill.recordId];
  for(const key of Object.keys(fill.nutrients) as (keyof Fill['nutrients'])[]){
    if(meal[key]!==undefined && meal[key]!==fill.nutrients[key])throw Error('已有营养数值不同，原餐已保留');
  }
  rows[fill.recordId]={...meal,...fill.nutrients};
}
export function healthView(rows:(Reading & {recordId?:string})[],end:string){
  const endMs=Date.parse(end+'T12:00:00+08:00');
  const days=Array.from({length:67},(_,i)=>({day:sleepDay(endMs-(66-i)*DAY),weight:null as number|null,fatPercent:null as number|null,kcal:null as number|null,
    carbs:0,protein:0,fat:0,minutes:0,activities:[] as string[],weekMinutes:null as number|null, meals:0,unknownEnergy:0,unknownMacros:0}));
  const byDay=new Map(days.map(d=>[d.day,d] as const));
  const goals:{weight?:number;kcal?:number}={};
  const entries:(Reading & {recordId?:string})[]=[];
  for(const e of rows.slice().sort((a,b)=>a.at.localeCompare(b.at))){
    const day=sleepDay(Date.parse(e.at));
    if(day>end) continue;
    if(e.kind==='goals'){
      if(e.weight!==undefined)goals.weight=e.weight;
      if(e.kcal!==undefined)goals.kcal=e.kcal;
      continue;
    }
    const d=byDay.get(day);if(!d) continue;
    if(day===end)entries.push(e);
    if(e.kind==='body'){
      if(e.weight!==undefined)d.weight=e.weight;
      if(e.fatPercent!==undefined)d.fatPercent=e.fatPercent;
    }else if(e.kind==='exercise'){
      d.minutes+=e.minutes!;
      if(!d.activities.includes(e.activity!))d.activities.push(e.activity!);
    }else{
      d.meals++;
      let kcal=e.kcal;
      if(e.carbs!==undefined){d.carbs+=e.carbs;d.protein+=e.protein!;d.fat+=e.fat!;
        if(kcal===undefined)kcal=4*e.carbs+4*e.protein!+9*e.fat!;
      }else d.unknownMacros++;
      if(kcal!==undefined)d.kcal=(d.kcal??0)+kcal;else d.unknownEnergy++;
    }
  }
  for(let i=6;i<days.length;i++){
    const week=days.slice(i-6,i+1);
    if(week.some(d=>d.minutes>0))days[i].weekMinutes=week.reduce((a,d)=>a+d.minutes,0);
  }
  return {days:days.slice(6),goals,entries};
}
export class HealthStore {
  private file:string;
  constructor(profile:string){this.file=path.join(profile,'health-journal-v1.json');}
  private load():Journal{
    if(!fs.existsSync(this.file))return {version:1,rows:{}};
    try{
      const stat=fs.lstatSync(this.file);
      if(!stat.isFile()||stat.isSymbolicLink()||stat.size>16*1024*1024)throw Error();
      const j=JSON.parse(fs.readFileSync(this.file,'utf8'));
      if(j.version!==1||!isObject(j.rows))throw Error();
      for(const id of Object.keys(j.rows)){if(!UUID.test(id))throw Error();validate(j.rows[id]);}
      if(j.fills!==undefined&&!isObject(j.fills))throw Error();
      const verified={...j.rows};
      for(const id of Object.keys(j.fills||{})){if(!UUID.test(id)||j.rows[id])throw Error();applyFill(validateFill(j.fills[id],verified),verified);}
      return j;
    }catch{throw Error('健康记录无法校验，原文件已保留');}
  }
  handle(q:any){
    try{
      if(!q||q.protocol!==1||q.scope!=='health'||typeof q.requestId!=='string'||!UUID.test(q.requestId))reject();
      const j=this.load();
      const effective={...j.rows};
      for(const fill of Object.values(j.fills||{}))applyFill(fill,effective);
      if(q.op==='read'){
        const end=q.day===undefined?sleepDay(Date.now()):q.day;
        if(!isDay(end))reject();
        return {ok:true,...healthView(Object.entries(effective).map(([recordId,e])=>({...e,recordId})),end)};
      }
      if(q.op!=='record'&&q.op!=='fill_meal')reject();
      const filling=q.op==='fill_meal';
      const fill=filling?validateFill(q,j.rows):null;
      const entry=fill?j.rows[fill.recordId]:validate(q.entry);
      if(Date.parse(entry.at)>Date.now()+60000)throw Error('记录时间晚于现在');
      const before=j.rows[q.requestId]||j.fills?.[q.requestId];
      if(before){
        if(JSON.stringify(before)!==JSON.stringify(fill??entry))throw Error('同一标识已保存其他内容');
      }else{
        if(fill){applyFill(fill,effective);if(!j.fills)j.fills={};j.fills[q.requestId]=fill;}
        else j.rows[q.requestId]=entry;
        const bytes=JSON.stringify(j);
        if(Buffer.byteLength(bytes)>16*1024*1024)throw Error('健康记录容量已满');
        const tmp=this.file+'.'+crypto.randomUUID()+'.tmp';
        try{
          const fd=fs.openSync(tmp,'wx',0o600);
          try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
          fs.renameSync(tmp,this.file);
        }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
      }
      return {ok:true,recordId:fill?.recordId??q.requestId,day:sleepDay(Date.parse(entry.at))};
    }catch(e:any){return {error:{code:'HEALTH_ERROR',message:e.code?'无法读写本机健康记录':String(e.message)}};}
  }
}
