// Real production main/preload/renderer. Service uses synthetic data only.
const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
if(process.env.POMATEZ_HEADLESS!=='1'||!process.env.POMATEZ_PROFILE)throw Error('isolated silent profile required');
const root=path.resolve(__dirname,'..'),old=process.env.POMO_SYNC_EXPECT_OLD==='1',checks=[];
const {FocusService}=require('../app/electron/build/focus/service');
const {FeishuTransportError,FeishuRequestError}=require('../app/electron/build/focus/feishuErrors');
const source='synthetic-recovery',tasks=[{id:'p1',planId:'p1',taskId:'t1',title:'Synthetic sync task · 第 1 个番茄',source:'feishu',sourceKey:source,quadrant:'iu'}];
let busyReads=0;
let holdRead=false,releaseRead;
let holdGeneration=false,releaseGeneration;
let initial=true,readers=[],saved=[],calls=[],archives=[],firstId,failFirst=true,failHistory=false;
FocusService.prototype.status=()=>({configured:true,sourceKey:source});
FocusService.prototype.projects=async()=>({sourceKey:source,projects:[]});
FocusService.prototype.today=async()=>{if(initial)await new Promise(r=>readers.push(r));return tasks};
FocusService.prototype.history=async()=>{if(holdRead){holdRead=false;await new Promise(resolve=>{releaseRead=resolve})}if(busyReads>0){busyReads--;throw new FeishuRequestError(1254607,400,'GET')}if(failHistory)throw new FeishuTransportError({code:'ENOTFOUND',message:'private-host-secret'},'GET','bitable/v1/apps/private/tables/private/records');return {sourceKey:source,records:saved,missing:0}};
FocusService.prototype.generateToday=async()=>{
 if(!holdGeneration)throw Error('unexpected generation');
 await new Promise(resolve=>{releaseGeneration=resolve});
 holdGeneration=false;return {created:0};
};
FocusService.prototype.classifyHistory=async()=>({classified:0});
FocusService.prototype.sync=async r=>{firstId=firstId||r.id;calls.push(r.id);if(failFirst&&r.id===firstId)throw Error('Synthetic original record conflict; untouched');return {synced:true,planId:r.task.planId}};
FocusService.prototype.archiveHistory=async r=>{archives.push(r.id);const record={...r,sync:'synced',cloudSynced:true};saved=saved.filter(s=>s.id!==r.id).concat(record);return record};
require('../app/electron/build/main');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),deadline=setTimeout(()=>app.exit(2),50000);
app.whenReady().then(async()=>{try{
 let win;const until=async f=>{for(let i=0;i<240;i++){if(await f())return;await wait(25)}throw Error('Timeout '+f)};
 await until(()=>{win=BrowserWindow.getAllWindows()[0];return win&&!win.webContents.isLoadingMainFrame()&&readers.length});
 const js=s=>win.webContents.executeJavaScript(s,true),base=new Date().setHours(7,0,0,0);
 await js(`window.__now=${base};{const Original=Date;window.Date=class extends Original{constructor(...a){super(...(a.length?a:[window.__now]))}static now(){return window.__now}}};void 0`);
 initial=false;readers.splice(0).forEach(r=>r());await until(()=>js("!!document.querySelector('.quad-iu .chip')&&!document.querySelector('[aria-label=\"手动同步\"]').disabled"));
 const stored=()=>js("JSON.parse(localStorage.getItem('pomatez-focus-v1'))");
 const click=label=>js(`(()=>{const b=[...document.querySelectorAll('button,summary')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}||e.textContent.trim()===${JSON.stringify(label)});if(!b||b.disabled)throw Error('Missing '+${JSON.stringify(label)});b.click()})()`);
 const set=(selector,value)=>js(`{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))}`);
 const advance=async ms=>{await js(`window.__now=${base+ms};window.dispatchEvent(new Event('focus'))`);await wait(120)};
 const idle=()=>until(()=>js("!document.querySelector('[aria-label=\"手动同步\"]').disabled"));
 const choose=()=>js("{const e=document.querySelector('#manual-task');e.value=[...e.options].find(o=>o.value!=='free').value;e.dispatchEvent(new Event('change',{bubbles:true}))}");
 await js("document.querySelector('.btn-begin').click()");await until(async()=>(await stored()).active?.status==='active');const active=(await stored()).active;
 await click('补记');await choose();await click('保存补记');await until(async()=>(await stored()).records.length===1);const original=(await stored()).records[0];
 await advance(300000);await until(()=>calls.length===1);await idle();
 assert.equal((await stored()).records[0].cloudSynced,undefined);assert.equal((await stored()).active.id,active.id);
 if(old){
  const t0=await js("({badge:document.querySelector('.sync-progress')?.textContent,details:!!document.querySelector('.sync-error-details'),causeVisible:document.body.textContent.includes('Synthetic original record conflict')})");
  assert.equal(t0.badge,'同步未完成');assert.equal(t0.details,false);assert.equal(t0.causeVisible,false);checks.push({oldFailure:t0});
 }else{
  assert.ok(await js("!!document.querySelector('[aria-label=\"查看同步失败原因\"]')"));await click('查看同步失败原因');
  assert.ok(await js("document.querySelector('.sync-error-details').textContent.includes('Synthetic original record conflict')"));
  assert.ok(await js("document.querySelector('.sync-error-details').textContent.includes('写回番茄记录失败')"));
  assert.equal(await js("!!document.querySelector('.toast.error')"),false);checks.push('automatic failure keeps exact record/time/stage/reason in optional quiet details, no toast');
 }
 // A later successful record must not make the skipped original failure disappear.
 await click('补记');await choose();const local=at=>{const d=new Date(at);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,19)};
 await set('#manual-when',local(base-55*60000));await set('#manual-end',local(base-30*60000));await click('保存补记');await until(async()=>(await stored()).records.length===2);
 await advance(600000);await until(()=>calls.length===2&&saved.length===1);await idle();assert.equal(calls.filter(id=>id===firstId).length,1);assert.equal((await stored()).records.filter(r=>!r.cloudSynced).length,1);
 if(old){
  assert.equal(await js("!!document.querySelector('.sync-progress')"),false);checks.push('old read-only/later success clears failure badge while original pending record is still skipped');
 }else{
  assert.ok(await js("!!document.querySelector('.sync-progress.error')"));await click('查看同步失败原因');assert.ok(await js("document.querySelector('.sync-error-details').textContent.includes('Synthetic original record conflict')"));
  checks.push('later success and cloud readback keep original failed revision visible and never auto replay it');
  await click('暂停');await until(async()=>(await stored()).active.status==='paused');const paused=(await stored()).active;
  failFirst=false;await click('手动同步');await until(async()=>saved.length===2&&(await stored()).records.every(r=>r.cloudSynced));await idle();
  assert.equal(calls.filter(id=>id===firstId).length,2);assert.equal(archives.filter(id=>id===firstId).length,1);assert.equal((await stored()).records.length,2);assert.deepEqual((await stored()).active,paused);
  assert.equal(await js("!!document.querySelector('.sync-progress')"),false);checks.push('explicit retry succeeds on same ID once, clears matching error, preserves both records and paused timer/segments');
  const recordsBefore=(await stored()).records;failHistory=true;await click('手动同步');await idle();await until(()=>js("!!document.querySelector('.sync-progress.error')"));await click('查看同步失败原因');
  assert.ok(await js("document.querySelector('.sync-error-details').textContent.includes('回读飞书成果失败：飞书域名解析失败')"));
  assert.ok(await js("document.querySelector('.sync-progress.error').textContent.includes('历史待刷新') && document.querySelector('.sync-error-details').textContent.includes('ENOTFOUND') && !document.body.textContent.includes('private-host-secret')"));
  assert.deepEqual((await stored()).records,recordsBefore);assert.equal(calls.length,3);
  failHistory=false;await click('手动同步');await idle();await until(()=>js("!document.querySelector('.sync-progress')"));assert.equal(calls.length,3);assert.deepEqual((await stored()).active,paused);checks.push('history-read failure names its phase, never undoes cloud receipts or replays already shared records; retry still works');
  // Verify keyboard-accessible details stay inside narrow viewport without floating sync animations.
  failHistory=true;await click('手动同步');await idle();await until(()=>js("!!document.querySelector('.sync-progress.error')"));win.setContentSize(480,900);await click('查看同步失败原因');
  const box=await js("(()=>{const e=document.querySelector('.sync-error-details');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {left:r.left,right:r.right,viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}})()");assert.ok(box.left>=0&&box.right<=box.viewport+1&&!box.overflow,JSON.stringify(box));
  fs.writeFileSync(path.join(root,'artifacts/p077-details-preview.png'),(await win.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
  checks.push('details are opt-in summary control; narrow view fits, no old fixed sync surface');
  // Compress only retry delays in this isolated renderer and count each wake.
  await js(`window.__retryDelays=[];const schedule=window.setTimeout.bind(window);
    window.setTimeout=(fn,delay,...args)=>{
      if([30000,60000].includes(delay)){return schedule(()=>{window.__retryDelays.push(delay);fn(...args)},200)}
      return schedule(fn,delay,...args)
    };void 0`);
  failHistory=false;busyReads=2;
  await click('手动同步');
  await until(async()=>busyReads===0 && await js("window.__retryDelays.includes(60000) && !document.querySelector('.sync-progress')"));
  assert.deepEqual(await js("window.__retryDelays.filter(d=>d===60000)"),[60000]);
  assert.deepEqual((await stored()).records,recordsBefore);
  assert.equal(calls.length,3);
  checks.push('two DataNotReady reads recover on timer without another click or replay of acknowledged writes');

  holdRead=true;await click('手动同步');await until(()=>!!releaseRead);
  await click('补记');await choose();await set('#manual-when',local(base-90*60000));await set('#manual-end',local(base-65*60000));
  await click('保存补记');await until(async()=>(await stored()).records.length===3);
  const late=(await stored()).records.find(r=>!r.cloudSynced);
  await advance(1000000);await until(async()=>(await stored()).records.find(r=>r.id===late.id)?.cloudSynced);
  releaseRead();await until(async()=>(await stored()).records.every(r=>r.cloudSynced));await idle();
  assert.equal(calls.length,4);assert.equal(calls.filter(id=>id===late.id).length,1);
  assert.equal(archives.filter(id=>id===late.id).length,1);assert.deepEqual((await stored()).active,paused);
  checks.push('a new record and its quiet-window wake during readback are drained once after unlock without another click');

  await click('补记');await choose();await set('#manual-when',local(base-125*60000));await set('#manual-end',local(base-100*60000));
  await click('保存补记');await until(async()=>(await stored()).records.length===4);
  holdGeneration=true;await click('生成今日番茄');await until(()=>!!releaseGeneration);
  await advance(1400000);assert.equal(calls.length,4);
  releaseGeneration();await until(async()=>(await stored()).records.every(r=>r.cloudSynced));await idle();
  assert.equal(calls.length,5);assert.equal(archives.length,4);checks.push('plan generation holds back eligible records and releasing it resumes the batch once');

  // Restore an older profile with a failed quick-task intent and three saved dependants.
  const {randomUUID}=require('node:crypto'), q={id:randomUUID(),sourceKey:source,title:'Synthetic queued',count:3,day:new Date().setHours(0,0,0,0),quadrant:'iu'};
  const timeout=new FeishuTransportError({code:'CLIENT_TIMEOUT'},'GET','bitable/v1/apps/private/tables/private/records');
  const queue=[{id:q.id,kind:'task',payload:q,sourceKey:source,state:'failed',error:timeout.message}];
  const previous=await stored(), lateRows=[1,2,3].map(n=>({...original,id:randomUUID(),sync:'pending',cloudSynced:false,
    task:{source:'feishu',sourceKey:source,id:'quick-'+q.id+'-'+n,taskId:'quick-'+q.id,title:q.title+' · 第 '+n+' 个番茄',quadrant:'iu',quickTask:{id:q.id,sequence:n}}}));
  let intentCalls=0;
  FocusService.prototype.createQuickTask=async intent=>{
    assert.equal(intent.id,q.id);intentCalls++;if(intentCalls===1)throw timeout;
    return {tasks:lateRows.map((r,i)=>({...tasks[0],id:'slot'+i,planId:'slot'+i,title:r.task.title}))};
  };
  const boot=`localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify({...previous,records:[...lateRows,...previous.records]}))});
    localStorage.setItem('pomatez-quick-edit-outbox-v1',${JSON.stringify(JSON.stringify(queue))});
    const later=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>later(fn,[30000,60000,120000].includes(ms)?180:ms,...args);`;
  const debug=win.webContents.debugger;debug.attach();await debug.sendCommand('Page.enable');
  const script=await debug.sendCommand('Page.addScriptToEvaluateOnNewDocument',{source:boot});
  const loaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.webContents.reload();await loaded;
  await debug.sendCommand('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier});debug.detach();
  await until(async()=>{const state=await stored();return state.records.length===7&&state.records.every(r=>r.cloudSynced)});
  assert.equal(intentCalls,2);
  for(const r of lateRows){assert.equal(calls.filter(id=>id===r.id).length,1);assert.equal(archives.filter(id=>id===r.id).length,1)}
  const diagnostic=fs.readFileSync(path.join(app.getPath('userData'),'sync-diagnostics.jsonl'),'utf8');
  assert.ok(diagnostic.split('\n').filter(Boolean).map(JSON.parse).some(e=>e.operation==='createQuickTask'&&e.code==='CLIENT_TIMEOUT'&&e.method==='GET'));
  for(const privateText of [q.id,q.title,'private-host-secret',original.id])assert.ok(!diagnostic.includes(privateText));
  checks.push('restored original task retries a second read timeout, binds three original sessions exactly once, and leaves a redacted backend diagnosis');
  const uncertain={...original,id:randomUUID(),completedCount:2,sync:'pending',cloudSynced:false};
  const syncRecord=FocusService.prototype.sync;let uncertainCalls=0, verificationReads=0;
  FocusService.prototype.sync=async r=>{
    if(r.id!==uncertain.id)return syncRecord(r);
    if(r.verifyCompletionOnly) { verificationReads++;throw Error("第 2 个番茄尚未确认完成，请核对原行；未重复写入"); }
    uncertainCalls++;throw Error('已尝试标记后续番茄，最终回读未能确认。请核对对应计划行后再手动同步。');
  };
  const withHold=await stored();withHold.records.push(uncertain);
  const reload=async()=>{const done=new Promise(r=>win.webContents.once('did-finish-load',r));win.webContents.reload();await done};
  debug.attach();await debug.sendCommand('Page.enable');
  const setupHold=await debug.sendCommand('Page.addScriptToEvaluateOnNewDocument',{source:
    `localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify(withHold))});
     localStorage.setItem('pomatez-quiet-sync-v1',${JSON.stringify(JSON.stringify({version:1,entries:[{source,changedAt:base-600000,generation:1}]}))})`});
  await reload();await debug.sendCommand('Page.removeScriptToEvaluateOnNewDocument',{identifier:setupHold.identifier});debug.detach();
  await until(()=>uncertainCalls===1);await idle();
  await reload();await until(()=>js("!!document.querySelector('[aria-label=\"查看同步失败原因\"]')"));await idle();
  assert.equal(uncertainCalls,1);assert.equal(verificationReads,1);assert.equal((await stored()).records.filter(r=>!r.cloudSynced).length,1);
  checks.push('unconfirmed multi-row completion stays local across renderer restart, with no automatic second write');

 }
 assert.equal(win.isVisible(),false);assert.equal(win.webContents.isAudioMuted(),true);
 const result={checks,silent:true,realWrites:0};fs.writeFileSync(path.join(root,`artifacts/p077-${old?'t0':'recovery'}.json`),JSON.stringify(result,null,2));console.log(JSON.stringify(result));clearTimeout(deadline);app.exit(0);
}catch(e){console.error(e.stack);clearTimeout(deadline);app.exit(1)}});
