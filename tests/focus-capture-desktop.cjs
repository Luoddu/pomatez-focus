// Actual main/preload/renderer, synthetic service only, hidden and muted.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const evidencePrefix=process.env.POMATEZ_CAPTURE_EVIDENCE_PREFIX||'p068';
process.env.POMATEZ_HEADLESS='1';process.env.POMATEZ_PROFILE=path.join(__dirname,'../artifacts/test-profiles',randomUUID());
const {FocusService}=require('../app/electron/build/focus/service.js');
const tasks=[1,2].map(n=>({id:'p'+n,planId:'p'+n,taskId:'original',title:`Synthetic original · 第 ${n} 个番茄`,source:'feishu',sourceKey:'synthetic',quadrant:'iu'}));
let creates=[],synced=0,shared=[],unavailable=false;
const archivedDay=new Date(2025,8,1).getTime();
const catalog=[{id:'old-a',title:'Old errand',day:archivedDay,quadrant:'uni',done:false},{id:'old-b',title:'Old errand',day:0,done:false},{id:'finished',title:'Already finished',day:0,done:true}];
FocusService.prototype.homeTaskCatalog=()=>{if(unavailable)throw Error('Offline catalog');return {sourceKey:'synthetic',tasks:catalog};};
const completions=[];let failComplete=false,releaseBind;
FocusService.prototype.completeToday=async request=>{completions.push(request);if(failComplete)throw Error('Synthetic completion failure');const row=catalog.find(t=>t.id===request.taskId);if(row)row.done=true;return {completed:true,taskId:request.taskId};};
FocusService.prototype.status=()=>({configured:true,sourceKey:'synthetic'});
FocusService.prototype.today=async()=>structuredClone(tasks);
FocusService.prototype.generateToday=async()=>({created:0});
FocusService.prototype.history=async()=>({sourceKey:'synthetic',records:shared,missing:0});
FocusService.prototype.projects=async()=>({sourceKey:'synthetic',projects:[{id:'project-research',name:'Synthetic research',projectType:'research'}]});
FocusService.prototype.sync=async r=>{synced++;return {synced:true,planId:r.task.planId||'p1'}};
FocusService.prototype.archiveHistory=async r=>{const saved={...r,sync:'synced',cloudSynced:true};shared=[saved,...shared.filter(x=>x.id!==r.id)];return saved};
FocusService.prototype.createQuickTask=async q=>{
  creates.push(structuredClone(q));if(creates.length===1)throw Error('Synthetic offline');
  if(q.title==='During bind')await new Promise(resolve=>{releaseBind=resolve;});
  const rows=Array.from({length:q.count},(_,i)=>({id:`captured-${q.id}-${i+1}`,planId:`captured-${q.id}-${i+1}`,taskId:q.id===creates[0].id?'captured-task':'home-'+q.id,title:`${q.title} · 第 ${i+1} 个番茄`,source:'feishu',sourceKey:q.sourceKey,quadrant:q.quadrant,projectType:q.projectType}));
  tasks.push(...rows);return {created:true,taskId:'captured-task',tasks:rows};
};
require('../app/electron/build/main.js');
const delay=ms=>new Promise(r=>setTimeout(r,ms)),timeout=setTimeout(()=>app.exit(2),60000);
app.whenReady().then(async()=>{try{
  let win;for(let i=0;i<200;i++){win=BrowserWindow.getAllWindows()[0];if(win&&!win.webContents.isLoadingMainFrame()&&win.webContents.getURL().startsWith('file:'))break;await delay(30)}
  const js=async s=>{try{return await win.webContents.executeJavaScript(s,true)}catch(err){throw Error(`Renderer evaluation failed: ${s}`,{cause:err})}};
  const until=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await delay(25)}throw Error('UI timed out '+fn)};
  const click=name=>js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===${JSON.stringify(name)}||b.textContent.trim()===${JSON.stringify(name)});if(!b)throw Error('Missing '+${JSON.stringify(name)});b.click()})()`);
  const set=(selector,value)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing input');Object.getOwnPropertyDescriptor(e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`);
  const data=()=>js("JSON.parse(localStorage.getItem('pomatez-focus-v1'))");
  const queue=()=>js("JSON.parse(localStorage.getItem('pomatez-quick-edit-outbox-v1')||'[]')");
  await until(()=>js("!!document.querySelector('.chip:not(:disabled)')"));
  assert.equal(await js("!!document.querySelector('.capture-input input')||!!document.querySelector('.capture-toggle')"),false);
  assert.ok(await js("!!document.querySelector('.quadrants .add-task-btn')||!!document.querySelector('.quadrants button[aria-label]')"));
  await js("document.querySelector('.chip').click()");await click('开始专注');await until(async()=>!!(await data()).active);
  await click('暂停');const before=(await data()).active;
  assert.equal(await js("!!document.querySelector('.capture-input input')"),false);
  const quietStyle=await js("(()=>{const s=getComputedStyle(document.querySelector('.capture-toggle'));return {background:s.backgroundColor,border:parseFloat(s.borderTopWidth),style:s.borderTopStyle}})()");
  assert.equal(quietStyle.background,'rgba(0, 0, 0, 0)');assert.ok(quietStyle.border>0&&quietStyle.border<=1);assert.equal(quietStyle.style,'solid');
  win.setSize(1600,1000);await delay(80);fs.writeFileSync(path.join(__dirname,'../artifacts/p069-capture-collapsed.png'),(await win.webContents.capturePage()).toPNG());
  await click('随手记');await until(()=>js("document.activeElement===document.querySelector('.capture-input input')"));
  await set('[aria-label="随手记临时事项"]','Retained draft');await click('收起随手记');assert.equal(await js("!!document.querySelector('.capture-input input')"),false);await click('随手记');
  assert.equal(await js("document.querySelector('.capture-input input').value"),'Retained draft');
  await set('[aria-label="随手记临时事项"]','Synthetic interruption');
  await delay(200);
  fs.writeFileSync(path.join(__dirname,'../artifacts/p069-capture-expanded.png'),(await win.webContents.capturePage()).toPNG());
  await js("document.querySelector('[aria-label=\"随手记临时事项\"]').dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));document.querySelector('.capture-input').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))");
  assert.equal((await queue()).length,0);
  await js("document.querySelector('[aria-label=\"随手记临时事项\"]').dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))");
  await click('记下');await until(async()=>(await queue()).length===1);
  const intent=(await queue())[0];assert.equal(intent.payload.capture,true);assert.equal(intent.payload.count,1);assert.equal(creates.length,0);assert.deepEqual((await data()).active,before);assert.equal((await data()).records.length,0);
  assert.equal(await js("!!document.querySelector('.capture-input input')"),false);await click('随手记');
  await set('[aria-label="随手记临时事项"]','Keep on disk failure');
  await js("window.captureOriginalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='pomatez-quick-edit-outbox-v1')throw Error('synthetic full');return window.captureOriginalSet.call(this,k,v)};void 0");
  await click('记下');assert.equal((await queue()).length,1);assert.equal(await js("document.querySelector('[aria-label=\"随手记临时事项\"]').value"),'Keep on disk failure');
  await js("Storage.prototype.setItem=window.captureOriginalSet;void 0");
  await set('[aria-label="随手记临时事项"]','');
  // Simulate a draft captured yesterday, then a normal app reload today.
  await js("(()=>{const q=JSON.parse(localStorage.getItem('pomatez-quick-edit-outbox-v1'));const d=new Date();d.setDate(d.getDate()-1);q[0].payload.day=d.setHours(0,0,0,0);localStorage.setItem('pomatez-quick-edit-outbox-v1',JSON.stringify(q))})()");
  win.reload();await until(()=>js("!!document.querySelector('.timing-center')&&document.body.textContent.includes('待整理 1')"));
  assert.equal((await queue())[0].id,intent.id);assert.equal((await data()).active.id,before.id);assert.equal((await data()).active.status,'paused');assert.equal(creates.length,0);
  assert.equal(await js("!!document.querySelector('.capture-input input')"),false);
  win.setSize(1600,1000);await delay(100);fs.writeFileSync(path.join(__dirname,'../artifacts/p068-capture-timing.png'),(await win.webContents.capturePage()).toPNG());
  await click('结束');await click('确认结束');await until(()=>js("!!document.querySelector('.review-card')"));
  assert.equal(await js("!!document.querySelector('.capture-input input')||!!document.querySelector('.capture-toggle')"),false);
  assert.equal(await js("[...document.querySelectorAll('.capture-item button')].some(b=>!b.disabled)"),true);
  // Saved focus still syncs even while another captured intent awaits classification.
  await click('记录番茄');await until(async()=>!(await data()).active);await click('手动同步');await until(async()=>synced>0);assert.equal(creates.length,0);assert.equal((await queue())[0].id,intent.id);
  assert.equal(await js("!!document.querySelector('.capture-input input')||!!document.querySelector('.capture-toggle')"),false);
  await click('整理');await until(()=>js("!!document.querySelector('[aria-label=\"新增任务所属项目\"] option[value=\"project-research\"]')"));
  await set('[aria-label="新增任务名称"]','Organized interruption');await set('[aria-label="新增任务番茄数"]','2');await set('[aria-label="临时事项象限"]','inu');await set('[aria-label="新增任务所属项目"]','project-research');
  await click('确认整理');await click('手动同步');await until(()=>creates.length===1);await until(async()=>(await queue())[0]?.state==='failed');
  assert.equal(creates[0].id,intent.id);assert.equal(creates[0].day,new Date().setHours(0,0,0,0));assert.equal(creates[0].projectId,'project-research');assert.equal(creates[0].projectType,'research');assert.equal(creates[0].capture,undefined);
  await click('手动同步');await until(async()=>(await queue()).length===0);assert.equal(creates.length,2);assert.equal(creates[1].id,intent.id);assert.equal((await data()).records.length,1);
  await until(()=>js("[...document.querySelectorAll('.task')].some(e=>e.textContent.includes('Organized interruption')&&e.querySelectorAll('.chip').length===2)"));
  const note=title=>js(`[...document.querySelectorAll('.quadrants button.retained-complete')].some(x=>x.getAttribute('aria-label')===${JSON.stringify('完成任务 '+title)})`);
  await until(()=>note('Organized interruption'));
  assert.deepEqual(await js(`(()=>{
    const row=document.querySelector('[data-task-group=captured-task]');
    const action=row.querySelector('.retained-complete'), title=row.querySelector('.task-title-button');
    const label=title.getBoundingClientRect(), button=action.getBoundingClientRect();
    action.focus();
    return {sameLine:button.top<label.bottom && button.left>=label.right,
      keyboardVisible:document.activeElement===action && Number(getComputedStyle(action).opacity)===1,
      squareRemoved:!row.querySelector('input[type=checkbox]')};
  })()`),{sameLine:true,keyboardVisible:true,squareRemoved:true});
  const toolbarLayout=()=>js(`(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect();
    const heading=rect('.farm-heading'), actions=rect('.farm-toolbar .home-notes-heading'), ruler=rect('.farm-total-progress');
    const scene=rect('.farm-scene'), garden=rect('.farm-garden');
    return {grouped:heading.right<=ruler.left+1 && ruler.right<=actions.left+1 && Math.max(actions.bottom,ruler.bottom)<=scene.top+1,
      aligned:Math.abs(actions.top+actions.height/2-heading.top-heading.height/2)<3,
      fits:actions.left>=garden.left && actions.right<=garden.right+1 && actions.right<=innerWidth,
      first:document.querySelector('.left-col').firstElementChild.classList.contains('quadrants')};
  })()`);
  assert.deepEqual(await toolbarLayout(),{grouped:true,aligned:true,fits:true,first:true});
  await click('从飞书选入');await until(()=>js("document.querySelectorAll('.home-note-picker label').length===2"));
  await js("document.querySelector('.home-note-picker label input').click()");await click('加入四象限 (1)');
  assert.equal(await note('Old errand'),true);assert.equal(await note('Already finished'),false);
  assert.equal(await js("document.querySelectorAll('[data-quadrant=uni] [data-task-group=old-a]').length"),1);
  assert.equal(await js("document.querySelector('.home-notes').textContent.includes('Old errand')"),false);
  assert.equal(await js("document.querySelectorAll('[data-task-group=captured-task]').length"),1);
  assert.equal(await js("!!document.querySelector('[data-task-group=old-a] [aria-label^=增加番茄]')"),true);
  tasks.splice(tasks.findIndex(t=>t.taskId==='captured-task'),2,{...tasks.find(t=>t.taskId==='captured-task'),kind:'done',plannedToday:2,doneToday:2});
  win.reload();await until(()=>js("document.querySelector('[data-task-group=captured-task]')?.textContent.includes('2/2')"));
  assert.equal(await note('Organized interruption'),true);
  tasks.splice(tasks.findIndex(t=>t.taskId==='captured-task'),1);
  unavailable=true;win.reload();await until(()=>note('Old errand'));await until(()=>js("document.querySelector('.home-notes [role=alert]')?.textContent.includes('Offline catalog')"));
  assert.equal(await note('Organized interruption'),true);unavailable=false;
  await js("document.querySelector('[aria-label=\"完成任务 Old errand\"]').click()");await until(()=>js("document.querySelector('[aria-label=手动同步]:not(:disabled)')!==null && JSON.parse(localStorage.getItem('pomatez-completion-queue-v1')||'[]').length===1"));await delay(120);await click('手动同步');try{await until(()=>completions.length===1);}catch(e){console.error(await js("JSON.stringify({queue:localStorage.getItem('pomatez-completion-queue-v1'),quiet:localStorage.getItem('pomatez-quiet-sync-v1'),text:document.body.innerText.slice(-600)})"));throw e;}
  assert.equal(completions[0].taskId,'old-a');assert.equal(completions[0].scope,'task');assert.equal(catalog[1].done,false);assert.equal(await note('Old errand'),false);
  await click('随手记');await set('[aria-label="首页随手记内容"]','Fresh home note');await click('记下');
  assert.equal(await js("document.querySelector('.quadrants').textContent.includes('Fresh home note')"),false);
  assert.equal(await note('Fresh home note'),false);
  await click('整理');await until(()=>js("!!document.querySelector('[aria-label=新增任务名称]')"));await click('暂不归属，确认整理');
  await until(()=>note('Fresh home note'));const freshId=(await queue()).find(e=>e.payload.title==='Fresh home note').id;
  await js(`document.querySelector('[aria-label="完成任务 Fresh home note"]').click()`);
  await until(async()=>(await queue()).some(e=>e.id===freshId&&e.payload.finishOnBind));
  failComplete=true;
  const flush=async()=>{await until(()=>js("!!document.querySelector('[aria-label=手动同步]:not(:disabled)')"));await delay(150);await click('手动同步');};
  await flush();try{await until(async()=>(await queue()).length===0);}catch(e){console.error(JSON.stringify(await queue()),await js("document.body.innerText.slice(-750)"));throw e;}
  if(!completions.some(c=>c.taskId==='home-'+freshId))await flush();
  await until(()=>js("document.querySelector('.quadrants')?.textContent.includes('完成同步失败，可重试')"));
  assert.equal(await js(`document.querySelectorAll('[data-task-group="home-${freshId}"] .chip').length`),1);
  failComplete=false;await js(`document.querySelector('[aria-label="完成任务 Fresh home note"]').click()`);await flush();
  await until(()=>completions.filter(c=>c.taskId==='home-'+freshId).length===2);
  assert.equal(await note('Fresh home note'),false);assert.equal(await note('Organized interruption'),true);
  await click('随手记');await set('[aria-label="首页随手记内容"]','During bind');await click('记下');
  const midId=(await queue()).find(e=>e.payload.title==='During bind').id;
  await click('整理');await until(()=>js("!!document.querySelector('[aria-label=新增任务名称]')"));await click('暂不归属，确认整理');await flush();
  await until(()=>!!releaseBind);await js(`document.querySelector('[aria-label="完成任务 During bind"]').click()`);
  await until(async()=>(await queue()).some(e=>e.id===midId&&e.payload.finishOnBind));releaseBind();
  await until(async()=>(await queue()).length===0);
  if(!completions.some(c=>c.taskId==='home-'+midId))await flush();
  await until(()=>completions.some(c=>c.taskId==='home-'+midId));
  assert.equal(creates.filter(q=>q.id===midId).length,1);
  // Legacy 175 selections carried only an ID, title and date.
  await js("localStorage.setItem('pomatez-home-notes-v1:synthetic',JSON.stringify([{id:'old-b',title:'Old errand',day:0}]))");
  catalog[1].quadrant='iu';win.reload();
  await until(()=>js("!!document.querySelector('[data-quadrant=iu] [data-task-group=old-b] [aria-label^=增加番茄]')"));
  await js("document.querySelector('[data-task-group=old-b] [aria-label^=增加番茄]').click()");
  await until(async()=>(await queue()).some(e=>e.payload.append?.taskId==='old-b' && e.payload.append.sequence===1));
  assert.equal(await js("document.querySelectorAll('[data-task-group=old-b]').length"),1);
  assert.equal(await js("document.querySelectorAll('[data-task-group=old-b] .chip').length"),1);
  win.setSize(900,1100);await delay(100);fs.writeFileSync(path.join(__dirname,'../artifacts/p176-quadrant-notes.png'),(await win.webContents.capturePage()).toPNG());
  assert.equal((await toolbarLayout()).fits,true);
  assert.equal(await js("document.querySelector('.home-notes-panel').getBoundingClientRect().height"),0);
  const result={passed:22,checks:['milestone flags between season and actions above the farm','timing capture stays compact; original quadrant add remains','transparent 1px small button opens focused input; close retains draft; save collapses','IME composition does not submit','capture preserves paused active and zero records','storage failure retains input','cross-day reload keeps stable intent and active; entry defaults collapsed','deferred task does not block saved focus sync','explicit title/count/quadrant/project classification schedules untouched item today','network retry reuses original identity and renders two slots','old tasks selected by ID without dates filter','cache and new organized note survive offline reload','manual completion only updates selected original task','homepage note and deferred whole-task completion','failed completion retried with same task ID','finish intent survives a create request in flight','one quadrant row for both captured and planned identity','fully harvested task remains until manually finished','no current plan: retained row survives with append action','175 selection picks up original quadrant and appends to original ID','unorganized draft never displayed as a quadrant task','failed completion restores real selectable tomato slot'],hidden:!win.isVisible(),muted:win.webContents.isAudioMuted(),liveCloudWrites:0};
  assert.ok(result.hidden&&result.muted);fs.writeFileSync(path.join(__dirname,`../artifacts/${evidencePrefix}-capture-desktop.json`),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));clearTimeout(timeout);app.exit(0);
}catch(e){console.error(e.stack);clearTimeout(timeout);app.exit(1)}});
