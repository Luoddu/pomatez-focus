import React, {useEffect, useRef, useState} from "react";
import {api} from "./shared";
import {CatalogTask, HomeNote, HOME_NOTES_CHANGED, readHomeNotes, pinHomeNotes, reconcileHomeNotes} from "../homeNotes";

type Props = {
  scope:string;
  onCapture:(title:string)=>void;
  children:React.ReactNode;
};
const dateLabel=(day:number)=>day ? new Date(day).toLocaleDateString("zh-CN",{month:"numeric",day:"numeric"}) : "";

export default function HomeNotes({scope,onCapture,children}:Props) {
  const [notes,setNotes]=useState<HomeNote[]>([]);
  const [picker,setPicker]=useState(false), [busy,setBusy]=useState(false);
  const [rows,setRows]=useState<CatalogTask[]>([]), [selected,setSelected]=useState<string[]>([]);
  const [query,setQuery]=useState(""), [error,setError]=useState("");
  const [writing,setWriting]=useState(false),[draft,setDraft]=useState("");
  const composing=useRef(false);
  const sequence=useRef(0);
  const refresh=async()=>{
    const token=++sequence.current;
    setBusy(true);setError("");
    try {
      const reply=await api().homeTaskCatalog();
      if(token!==sequence.current) return;
      if(reply.sourceKey!==scope || !Array.isArray(reply.tasks)) throw Error("任务来源已改变，请重新打开清单");
      reconcileHomeNotes(scope,reply.tasks);
      setRows(reply.tasks.filter((t:CatalogTask)=>!t.done));
    } catch(e:any) { if(token===sequence.current) setError(e.message || "未能读取飞书任务"); }
    finally { if(token===sequence.current) setBusy(false); }
  };
  useEffect(()=>{
    const load=()=>{try {setNotes(readHomeNotes(scope));} catch(e:any){setError(e.message);}};
    const changed=(e:Event)=>{if((e as CustomEvent).detail===scope) load();};
    const focused=()=>{try {if(readHomeNotes(scope).length) void refresh();} catch(e:any){setError(e.message);}};
    load();focused();window.addEventListener(HOME_NOTES_CHANGED,changed);window.addEventListener("focus",focused);
    const cancel=()=>{sequence.current+=1;};
    return ()=>{cancel();window.removeEventListener(HOME_NOTES_CHANGED,changed);window.removeEventListener("focus",focused);};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[scope]);
  const pinned=new Set(notes.map(n=>n.id));
  const candidates=rows.filter(r=>!pinned.has(r.id) && r.title.includes(query.trim()));
  const chosen=rows.filter(r=>!pinned.has(r.id) && selected.includes(r.id));
  return <section className="home-notes" aria-label="任务整理入口">
    <div className="home-notes-heading"><button type="button" className="btn-text" aria-expanded={writing} onClick={()=>setWriting(!writing)}>{writing?"收起输入":"随手记"}</button><button type="button" className="btn-text" aria-expanded={picker}
      onClick={()=>{setPicker(!picker);if(!picker){setSelected([]);setQuery("");setRows([]);void refresh();}}}>{picker?"收起选择":"从飞书选入"}</button></div>
    <div className="home-notes-panel">
    {writing && <form className="capture-input" onSubmit={e=>{
      e.preventDefault();if(composing.current || !draft.trim())return;
      try{onCapture(draft.trim());setDraft("");setWriting(false);}catch(err:any){setError(err.message);}
    }}><input autoFocus aria-label="首页随手记内容" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}
      onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}
      onKeyDown={e=>{if(e.key==="Enter" && (composing.current || e.keyCode===229))e.preventDefault();}}/>
      <button type="submit" className="btn-small" disabled={!draft.trim()}>记下</button></form>}
    {children}
    {picker && <div className="home-note-picker">
      <input aria-label="搜索飞书未完成任务" placeholder="搜索未完成任务" value={query} onChange={e=>setQuery(e.target.value)}/>
      {busy ? <small>正在读取飞书任务…</small> : <div className="home-notes-list">{candidates.map(t=><label key={t.id}>
        <input type="checkbox" checked={selected.includes(t.id)} onChange={e=>setSelected(e.target.checked?[...selected,t.id]:selected.filter(id=>id!==t.id))}/>
        <span>{t.title}</span>{t.day>0 && <small>{dateLabel(t.day)}</small>}</label>)}{!candidates.length && !error && <small>没有匹配的未完成任务</small>}</div>}
      <button className="btn-small" disabled={!chosen.length || busy || !!error} onClick={()=>{try{
        pinHomeNotes(scope,chosen);setPicker(false);
      }catch(e:any){setError(e.message);}}}>加入四象限{chosen.length ? " ("+chosen.length+")":""}</button>
    </div>}
    {error && <div role="alert">{error} <button className="btn-text" onClick={refresh}>重试读取</button></div>}
    </div>
  </section>;
}
