import React,{useState,useRef} from "react";
import ManualEntryDialog from "./ManualEntryDialog";

const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const loadImage = (src:string) => new Promise<HTMLImageElement>((resolve,reject) => {
  const image = new Image();
  image.onload=()=>resolve(image); image.onerror=()=>reject(Error("图片未能读取")); image.src=src;
});

// Preserve the live dashboard's geometry, including responsive grid placement.
const shareSections = [
  ".overview-section > .side-title", ".stat-grid > .stat", ".journey-card",
  ".scientific-rest", ".sleep-section", ".calendar-section"
];
async function snapshot(panel:HTMLElement) {
  const api = (window as any).focusApi;
  await document.fonts.ready;
  if (!panel.querySelector(".rest-view-quota")) throw Error("请先回到科学专注的额度页再分享");
  const sections = shareSections.flatMap(selector => {
    const nodes = Array.from(panel.querySelectorAll<HTMLElement>(selector));
    if (!nodes.length) throw Error("概览尚未加载完整");
    return nodes.map(node => ({node, rect:node.getBoundingClientRect()}));
  });
  const left = Math.floor(Math.min(...sections.map(s => s.rect.left)));
  const top = Math.floor(Math.min(...sections.map(s => s.rect.top)));
  const width = Math.ceil(Math.max(...sections.map(s => s.rect.right))) - left;
  const height = Math.ceil(Math.max(...sections.map(s => s.rect.bottom))) - top;
  if (height < 100 || height > 4000 || width < 200 || width > window.innerWidth || width > 4096)
    throw Error("窗口尺寸不适合生成分享图");
  const viewport = [window.innerWidth, window.innerHeight, window.devicePixelRatio].join();
  const stage = document.createElement("div");
  stage.id = "farm-share-capture";
  stage.className = panel.closest(".focus-app")?.className || "focus-app";
  stage.style.width = width + "px";
  const paper = document.createElement("div");
  paper.className = "farm-share-paper";
  Object.assign(paper.style,{width:width+"px", height:height+"px"});
  const scrollPositions:{copy:Element,x:number,y:number}[] = [];
  for (const {node,rect} of sections) {
    const copy = node.cloneNode(true) as HTMLElement;
    const originals = [node, ...Array.from(node.querySelectorAll("*"))];
    const copies = [copy, ...Array.from(copy.querySelectorAll("*"))];
    originals.forEach((original,i) => {
      if(original.scrollLeft || original.scrollTop)
        scrollPositions.push({copy:copies[i],x:original.scrollLeft,y:original.scrollTop});
    });
    copy.querySelectorAll(".weekgoal-pop,.journey-note,.journey-error,.journey-rest-menu,.journey-overlay,.rest-health-tooltip,[role=dialog],[role=tooltip],[role=alert],form").forEach(e=>e.remove());
    // Ancestor selectors and inherited calendar grid variables also apply in compact mode.
    let wrapper:HTMLElement = paper;
    const ancestors:HTMLElement[] = [];
    for(let parent=node.parentElement; parent && parent!==panel.parentElement; parent=parent.parentElement)
      ancestors.unshift(parent);
    for(const original of ancestors) {
      const shell = original.cloneNode(false) as HTMLElement;
      shell.removeAttribute("id");
      shell.style.display = "contents";
      wrapper.append(shell);
      wrapper = shell;
    }
    Object.assign(copy.style,{position:"absolute",margin:"0",boxSizing:"border-box",
      left:(rect.left-left)+"px",top:(rect.top-top)+"px",width:rect.width+"px",height:rect.height+"px"});
    wrapper.append(copy);
  }
  stage.append(paper);
  document.body.append(stage);
  try {
    for(const {copy,x,y} of scrollPositions) {copy.scrollLeft=x; copy.scrollTop=y;}
    await frame();
    const tileHeight=Math.min(window.innerHeight,height);
    const canvas=document.createElement("canvas"); let scale=1;
    for(let top=0;top<height;top+=tileHeight){
      const size=Math.min(tileHeight,height-top);
      stage.style.height=size+"px";paper.style.transform=`translateY(-${top}px)`;
      await frame();
      const tile=await loadImage(await api.captureShareTile());
      if(viewport !== [window.innerWidth, window.innerHeight, window.devicePixelRatio].join())throw Error("窗口大小已变化，请重新生成");
      if(!top){scale=tile.naturalWidth/width;canvas.width=tile.naturalWidth;canvas.height=Math.round(height*scale);}
      canvas.getContext("2d")!.drawImage(tile,0,Math.round(top*scale),canvas.width,Math.round((top+size)*scale)-Math.round(top*scale));
    }
    return canvas.toDataURL("image/png");
  } finally {stage.remove();}
}
export default function FarmShare(){
  const [picture,setPicture]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  async function capture(panel:HTMLElement){
    if(inFlight.current)return;inFlight.current=true;setBusy(true);setMessage("");
    try {setPicture(await snapshot(panel));}catch(e:any){setMessage(e.message || "分享图生成失败");}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function output(action:"save"|"copy"){
    setBusy(true);
    try {const done=await (window as any).focusApi.exportShare({action,png:picture});
      setMessage(done?(action==="copy"?"图片已复制":"图片已保存"):"");}
    catch(e:any){setMessage(e.message || "导出失败");}
    finally{setBusy(false);}
  }
  return <><button className="btn-text overview-action" aria-label="分享" disabled={busy} onClick={e=>capture(e.currentTarget.closest(".right-col")!)}>{busy&&!picture?"生成中":"分享"}</button>
    {(picture||message)&&<ManualEntryDialog title="分享番茄近况" onClose={()=>{setPicture("");setMessage("");}}>
      <div className="farm-share-preview">{picture&&<img src={picture} alt="番茄农场近况分享图"/>}
      {message&&<p role="status">{message}</p>}
      {picture&&<div><button className="btn-small outline" disabled={busy} onClick={()=>output("copy")}>复制图片</button>
      <button className="btn-small" disabled={busy} onClick={()=>output("save")}>保存 PNG</button></div>}</div>
    </ManualEntryDialog>}</>;
}
