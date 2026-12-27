import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {Reading,healthView} from '../../../../electron/src/focus/health';

import { meals, observations, readScore, saveScore, satietyColor, satietyLabel, satietyTone, satietyTrack, trendLength, weekend } from '../satiety';
import type { Meal } from '../satiety';

type View=ReturnType<typeof healthView>;
type Day=View['days'][number];
const api=()=> (window as any).focusApi;
const stamp=(ms=Date.now())=>new Date(ms+8*3600000).toISOString().slice(0,16);
const compact=(n:number)=>Number(n.toFixed(1)).toLocaleString('zh-CN');
const kindLabels={body:'称重',meal:'饮食',exercise:'运动',goals:'目标'};
const macroKeys=['carbs','protein','fat'] as const;

function Trend({view,edit}:{view:View;edit:()=>void}){
  const [fat,setFat]=useState(false),[selected,select]=useState<number|null>(null);
  const [range,setRange]=useState('auto');
  const {goals}=view;
  const automatic=trendLength(view.days);
  const long=range==='full';
  const days=long?view.days:view.days.slice(range==='auto'?-automatic:-15);
  const last=days.length-1;
  const ticks=[1,2,3].map(n=>Math.round(n*last/4));
  const graph=useRef<HTMLDivElement>(null);
  const [{width:W,height:H},setSize]=useState({width:240,height:75});
  useEffect(()=>{
    const observer=new ResizeObserver(([{contentRect}])=>setSize({
      width:Math.max(96,Math.round(contentRect.width)),height:Math.max(75,Math.round(contentRect.height))
    }));
    if(graph.current)observer.observe(graph.current);
    return ()=>observer.disconnect();
  },[]);
  const x=(i:number)=>8+i*(W-16)/last;
  const dense=(W-16)/last<12;
  const series:{key:'weight'|'fatPercent'|'kcal'|'weekMinutes'|'minutes'; color:string; y:number; h:number; target?:number; pad:number}[]=[
    {key:fat?'fatPercent':'weight',color:'body',y:4,h:29,target:fat?undefined:goals.weight,pad:fat?.25:.45},
    {key:'kcal',color:'intake',y:38,h:24,target:goals.kcal,pad:80},
    {key:long?'weekMinutes':'minutes',color:'activity',y:69,h:15,pad:12}
  ];
  const samples=series.map(s=>observations(days.map(day=>s.key==='minutes'&&!day.minutes?null:day[s.key])));
  const monthStarts=days.map((d,i)=>d.day.endsWith('-01')?i:-1).filter(i=>i>=0);
  function project(s:typeof series[number]){
    const values=samples[series.indexOf(s)].points.map(p=>p.value);
    if(s.target!==undefined)values.push(s.target);
    const lo=Math.max(0,Math.min(...values)-s.pad),hi=Math.max(...values)+s.pad;
    return (v:number)=>(s.y+(hi-v)/(hi-lo)*s.h)*H/100;
  }
  const d=selected===null?null:days[selected];
  function reading(index:number,unit:string){
    if(selected===null)return '';
    const raw=days[selected][series[index].key];
    const value=series[index].key==='minutes'&&!raw?null:raw;
    if(value!==null)return compact(value)+' '+unit;
    const estimate=samples[index].estimates[selected];
    return estimate===null?'未记':'≈'+compact(estimate)+' '+unit+'（插值）';
  }
  return <section className="hd-trend"><header><h3>身体趋势</h3>
    <select className="hd-range" aria-label="身体趋势时间范围" title="自动从近 15 天随记录延长到近两个月"
      value={range} onChange={e=>{setRange(e.target.value);select(null);}}>
      <option value="auto">自动 · {automatic}天</option>
      <option value="short">近15天</option>
      <option value="full">近两月</option>
    </select>
    <button type="button" className="hd-entry" onClick={edit} title="称重、饮食、运动与目标">记录</button></header>
    <div className="hd-series">
      <button type="button" className="hd-key body" title="切换体重或体脂率" onClick={()=>setFat(!fat)}>{fat?'体脂率':'体重'}⌄</button>
      <span className="hd-key intake">摄入</span><span className="hd-key activity" title={long?'近 7 天累计分钟数':'当日已记录的运动分钟数'}>运动</span>
      <span className="hd-legend"><i/>实测 <i/>插值</span>
    </div>
    <div ref={graph} className={'hd-graph'+(series.some(s=>s.target!==undefined)?' has-goals':'')+(dense?' dense':'')} onPointerLeave={()=>select(null)}>
    <svg viewBox={'0 0 '+W+' '+H} preserveAspectRatio="none" aria-label={long?'近两月身体指标、摄入及七天累计运动时间':'近'+days.length+'天身体指标、摄入及每日运动时间'} role="img">
      {monthStarts.map(i=><line key={i} x1={x(i)} x2={x(i)} y1="0" y2={H*.96} className="hd-guide"/>)}
      {series.map((s,j)=>{
        const {key,color,target}=s;
        const {points}=samples[j];
        if(target===undefined&&!points.length)return null;
        const cy=project(s);
        return <g key={key} className={'hd-stroke '+color}>
          {target!==undefined&&<line className="hd-target" x1={x(0)} x2={x(last)} y1={cy(target)} y2={cy(target)}/>}
          {points.slice(1).map(({index,value},n)=>{
            const prev=points[n];
            return <path key={index} fill="none" className={index-prev.index>1?'hd-gap':'hd-real'}
              d={'M'+x(prev.index)+' '+cy(prev.value)+' L'+x(index)+' '+cy(value)}/>;
          })}
          {points.map(p=>(key!=='weekMinutes'||days[p.index].minutes>0)&&<circle key={p.index} cx={x(p.index)} cy={cy(p.value)} r={2.9-(last-14)/46} fill="currentColor"/>)}
        </g>;
      })}
      {selected!==null&&<line className="hd-cursor" x1={x(selected)} x2={x(selected)} y1="0" y2={H}/>}
    </svg>
    {series.filter(s=>s.target!==undefined).map(s=><small key={s.key} className="hd-goal" style={{top:(s.key==='weight'?17:52)+'%'}} title={'目标 '+compact(s.target!)+(s.key==='weight'?' kg':' 千卡')}>目标<br/>{compact(s.target!)} {s.key==='weight'?'kg':'千卡'}</small>)}
    {days.map((d,i)=>d.activities.length>0&&<span key={d.day} className="hd-icon" style={{left:100*x(i)/W+'%'}}>{dense && selected!==i ? null : d.activities.some(t=>t.includes('羽毛球'))?'🏸':d.activities.some(t=>/力量|器械|哑铃/.test(t))?<Dumbbell/>:'●'}</span>)}
    <input className="hd-probe" type="range" aria-label="查看日期的健康记录" min="0" max={last} value={selected??last}
      onChange={e=>select(Number(e.target.value))} onFocus={()=>select(selected??last)} onBlur={()=>select(null)}
      onPointerMove={e=>{const b=e.currentTarget.getBoundingClientRect(); select(Math.max(0,Math.min(last,Math.round(((e.clientX-b.left)/b.width*W-8)/(W-16)*last))));}}/>
    {d&&<div className={'hd-tip '+(selected!>last/2?'left':'right')}>{d.day} · {fat?'体脂率':'体重'} {reading(0,fat?'%':'kg')} · 摄入 {reading(1,'千卡')}{d.unknownEnergy?'（部分估算缺失）':''}<br/>{d.activities.join('、')||'无运动记录'} · {!long&&<>当日 {reading(2,'分钟')} · </>}近七天已记 {long?reading(2,'分钟'):(d.weekMinutes??0)+' 分钟'}</div>}
    {!days.some(d=>d.weight!==null||d.fatPercent!==null||d.meals||d.minutes)&&selected===null&&<span className="hd-empty">称重、记餐或运动后，在这里看趋势</span>}
    </div><div className="hd-dates"><small>{Number(days[0].day.slice(5,7))}/{Number(days[0].day.slice(-2))}</small>
      {(long?monthStarts.filter(i=>i>6&&i<last-5):ticks).map(i=><small key={i} style={{left:100*x(i)/W+'%'}}>{long?Number(days[i].day.slice(5,7))+'月':days[i].day.slice(5).replace('-','/')}</small>)}
      <small>今天</small></div></section>;
}

function Dumbbell(){return <svg viewBox="0 0 16 16" width="12" height="12" aria-label="力量训练" role="img"><g stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" transform="rotate(-32 8 8)"><path d="M3 8h10 M5 4.5v7 M11 4.5v7 M2.5 6v4 M13.5 6v4"/></g></svg>;}
function Satiety({days}:{days:Day[]}) {
  const today=days[days.length-1].day;
  const [meal,choose]=useState<Meal>(() => {
    const hour=Number(stamp().slice(11,13));
    return hour<11 ? '早餐' : hour<17 ? '午餐' : '晚餐';
  });
  const [draft,change]=useState<number|null>(null);
  const [error,report]=useState('');
  const [hint,showHint]=useState('');
  const [history,setHistory]=useState(()=>{
    const dates=days.slice(-15);
    return dates.map(({day})=>({
      day, scores:meals.map(m=>{
        try { return readScore(window.localStorage,day,m); }
        catch { return undefined; }
      })
    }));
  });
  const scores=history.flatMap(col=>col.scores).filter((n):n is number=>typeof n==='number');
  const [dayIndex,selectDay]=useState(history.length-1);
  const selected=history[dayIndex];
  const past=selected.day!==today;
  const recorded=selected.scores[meals.indexOf(meal)];
  function pick(index:number,name:Meal){
    selectDay(index);choose(name);change(null);report('');showHint('');
  }
  const value=draft??recorded??7;
  const tone=satietyTone(value);
  const warning=tone==='warning';
  const description=value+' 分饱'+(warning?'！':'')+' · '+satietyLabel(value);
  const summary='适中 '+scores.filter(n=>satietyTone(n)==='green').length+' / '+scores.length+' 餐';
  function save(){
    if(stamp().slice(0,10)!==today){report('日期已变，请刷新后重试');return;}
    try{
      saveScore(window.localStorage,selected.day,meal,value);
      setHistory(prev=>prev.map(col=>col.day!==selected.day?col:{
        ...col,scores:col.scores.map((score,i)=>meals[i]===meal?value:score)
      }));
      change(null);report('');
    }catch{report('保存失败，原记录已保留');}
  }
  return <section className="hd-satiety">
    <header><h3>饭后自评</h3>
      <div className="sat-meals">{meals.map(name=><button type="button" key={name} aria-pressed={meal===name}
        onClick={()=>pick(dayIndex,name)}>{name}</button>)}</div>
    </header>
    <div className={'sat-row sat-'+tone} style={{'--sat-color':satietyColor(value),'--sat-track':satietyTrack} as React.CSSProperties}>
      <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21">
        <circle cx="12" cy="12" r="11" fill="var(--sat-color)"/>
        <g stroke={warning?'white':'#30362e'} strokeWidth="1.5" fill="none" strokeLinecap="round">
          <path d={tone==='red'||warning?'M6 8l3 2-3 1m12-3-3 2 3 1':'M8 9v1m8-1v1'}/>
          <path d={tone==='green'?'M7 14q5 7 10 0':tone==='light'||tone==='yellow'?'M9 15h6':'M8 17q4-5 8 0'}/>
        </g>
      </svg>
      <output htmlFor="sat-score">{value} 分饱{warning&&'!'}</output>
      <input id="sat-score" type="range" min="0" max="12" step="0.1" value={value} aria-label={selected.day+' '+meal+'饱腹感，0 到 12 分'}
        title="0 还饿 · 5–7.5 适中 · 7.6–9 有点饱 · 9.1–9.9 过饱 · 10 很撑！ · 12 吃撑了，走动都难！" aria-valuetext={description}
        onChange={e=>{change(e.currentTarget.valueAsNumber);report('');}}/>
      <button type="button" className="sat-record" onClick={save} disabled={recorded===undefined||recorded===value}>
        {recorded===undefined?'异常':recorded===value?'已记':recorded!==null?'更新':past?'补记':'记录'}
      </button>
    </div>
    <div className="sat-info">
      {past?<strong>{selected.day.slice(5).replace('-','/')} {meal}</strong>:<span>近15天</span>}
      <span role={error?'alert':'status'}>{error||hint||(recorded===undefined?'读取异常，原值保留':value===12||draft!==null?satietyLabel(value):summary)}</span>
      {past?<button type="button" onClick={()=>pick(history.length-1,meal)}>回今天</button>:<span>今天</span>}
    </div>
    <div className="sat-days" aria-label="近15天饭后自评，底色标注周末">
      <div>{meals.map(m=><span key={m}>{m[0]}</span>)}</div>
      {history.map(({day,scores},index)=><div key={day} className={weekend(day)?'sat-weekend':''}>
        {scores.map((score,i)=>{
          const mark=typeof score==='number'&&satietyTone(score)==='warning'?'!':'';
          const detail=day.slice(5).replace('-','/')+' '+meals[i]+' '+(score===undefined?'异常':score===null?'未记':score+' 分饱'+mark);
          return <button type="button" key={meals[i]} title={detail} aria-label={detail}
            aria-pressed={dayIndex===index&&meal===meals[i]} onClick={()=>pick(index,meals[i])}
            onPointerEnter={()=>showHint(detail)} onPointerLeave={()=>showHint('')}>
            {score===undefined?'?':score===null?<i className="sat-empty"/>:
              <i className={'sat-'+satietyTone(score)} style={{background:satietyColor(score)}}>{mark}</i>}
          </button>;
        })}
      </div>)}
    </div>
  </section>;
}

const numberFields:Record<Reading['kind'],[keyof Reading,string][]>={
  body:[['weight','体重 kg'],['fatPercent','体脂率 %']], meal:[['carbs','碳水 g'],['protein','蛋白质 g'],['fat','脂肪 g'],['kcal','摄入千卡（可选）']],
  exercise:[['minutes','运动分钟'],['burned','消耗千卡（可选）']],goals:[['weight','目标体重 kg'],['kcal','每日摄入目标 千卡']]
};
function Editor({view,onClose,onSaved}:{view:View;onClose:()=>void;onSaved:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[kind,setKind]=useState<Reading['kind']>('meal'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [mealId,chooseMeal]=useState('');
 const meal=kind==='meal'?view.entries.find(e=>e.recordId===mealId):undefined;
 const pending=useRef({payload:'',id:''});
 useEffect(()=>{dialog.current?.showModal();},[]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return;setError('');const data=new FormData(e.currentTarget);setBusy(true);
   try{
     const entry:any={kind,at:new Date(String(data.get('at'))+':00+08:00').toISOString()};
     numberFields[kind].forEach(([key])=>{const raw=data.get(key);if(raw!==null&&raw!=='')entry[key]=Number(raw);});
     for(const key of ['name','activity','intensity'])if(data.get(key))entry[key]=String(data.get(key)).trim();
     const nutrients=Object.fromEntries([...macroKeys,'kcal'].filter(k=>entry[k]!==undefined).map(k=>[k,entry[k]]));
     const request=meal?{op:'fill_meal',recordId:meal.recordId,nutrients}:{op:'record',entry};
     const payload=JSON.stringify(request);
     if(pending.current.payload!==payload)pending.current={payload,id:crypto.randomUUID()};
     const reply=await api().healthRequest({...request,requestId:pending.current.id});
     if(!reply.ok)throw Error(reply.error?.message||'记录未保存');
     onSaved();onClose();
   }catch(e:any){setError(e.message||'保存失败，可重试');}finally{setBusy(false);}
 }
 return createPortal(<dialog className="hd-dialog" ref={dialog} onCancel={onClose} aria-label="健康记录"><header><h3>健康记录</h3><button type="button" onClick={onClose} aria-label="关闭">×</button></header>
   <div className="hd-tabs">{(Object.keys(kindLabels) as Reading['kind'][]).map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>{setKind(k);setError('');}}>{kindLabels[k]}</button>)}</div>
   {kind==='meal'&&view.entries.some(e=>e.kind==='meal'&&e.carbs===undefined)&&<label>餐次<select value={mealId} onChange={e=>chooseMeal(e.target.value)}><option value="">新记一餐</option>{view.entries.filter(e=>e.kind==='meal'&&e.carbs===undefined).map(e=><option key={e.recordId} value={e.recordId}>补全 {stamp(Date.parse(e.at)).slice(11)} {e.name}</option>)}</select></label>}
   <form key={kind+mealId} onSubmit={submit}><label>记录时间（北京时间）<input name="at" type="datetime-local" required readOnly={!!meal} defaultValue={meal?stamp(Date.parse(meal.at)):stamp()}/></label>
   {kind==='meal'&&<label>吃了什么<input name="name" required readOnly={!!meal} defaultValue={meal?.name} maxLength={200} placeholder="例如：脱脂牛奶和面包"/></label>}
   {kind==='exercise'&&<><label>运动形式<input name="activity" list="hd-types" required maxLength={100}/><datalist id="hd-types"><option>力量训练</option><option>羽毛球</option><option>快走</option></datalist></label><label>强度（可选）<select name="intensity"><option value="">未记录</option><option>低强度</option><option>中等强度</option><option>高强度</option></select></label></>}
   <div className="hd-fields">{numberFields[kind].map(([k,label])=><label key={k}>{label}<input type="number" step="any" min="0" disabled={!!meal&&meal[k]!==undefined} required={k==='minutes'} name={k} defaultValue={kind==='goals'?view.goals[k as 'weight'|'kcal']:meal?.[k]}/></label>)}</div>
   {kind==='meal'&&<small>碳蛋脂可先留空；估算时请填齐三项。未填热量时按三项供能合计。</small>}
   {error&&<p role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy?'正在保存…':'保存'}</button></form>
   {view.entries.length>0&&<details open={kind==='meal'}><summary>今日记录（{view.entries.length}）</summary>{view.entries.map((e,i)=><div key={i}>{stamp(Date.parse(e.at)).slice(11)} · {e.kind==='meal'?[e.name,e.carbs!==undefined?'碳 '+e.carbs+' / 蛋 '+e.protein+' / 脂 '+e.fat+' g':'营养待补',e.kcal!==undefined&&e.kcal+' 千卡'].filter(Boolean).join(' · '):e.kind==='exercise'?[e.activity,e.minutes+' 分钟',e.intensity,e.burned!==undefined&&e.burned+' 千卡'].filter(Boolean).join(' · '):[e.weight&&e.weight+' kg',e.fatPercent!==undefined&&e.fatPercent+'%'].filter(Boolean).join(' / ')}</div>)}</details>}
 </dialog>,document.body);
}
export default function HealthDiary(){
 const [view,setView]=useState<View|null>(null),[edit,setEdit]=useState(false),[error,setError]=useState(''),[reload,refresh]=useState(0);
 useEffect(()=>{
   let live=true,seq=0;const bridge=api();if(!bridge?.healthRequest)return;
   const read=async()=>{const current=++seq;try{const v=await bridge.healthRequest({op:'read',requestId:crypto.randomUUID()});
     if(!live||current!==seq)return;if(v.error)throw Error(v.error.message);setView(v);setError('');
   }catch(e:any){if(live&&current===seq)setError(e.message||'健康记录读取失败');}};
   void read();const stop=bridge.onHealthChanged?.(read);const expiry=setTimeout(()=>refresh(n=>n+1),86400000-(Date.now()+8*3600000)%86400000+100);
   window.addEventListener('focus',read);return()=>{live=false;clearTimeout(expiry);stop?.();window.removeEventListener('focus',read);};
 },[reload]);
 return <div className="card health-diary">{error&&<p role="alert">{error} <button onClick={()=>refresh(n=>n+1)}>重试</button></p>}
 {view&&<><Satiety key={view.days[60].day} days={view.days}/><Trend view={view} edit={()=>setEdit(true)}/>{edit&&<Editor view={view} onClose={()=>setEdit(false)} onSaved={()=>refresh(n=>n+1)}/>}</>}</div>;
}
