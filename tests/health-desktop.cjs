const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
if(!process.versions.electron){
 const profile=path.resolve('artifacts/test-profiles',randomUUID(),'pomatez-focus');
 fs.mkdirSync(profile,{recursive:true});
 const env={...process.env,POMATEZ_HEADLESS:'1',POMATEZ_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;
 const result=require('node:child_process').spawnSync(require('electron'),[__filename,'--mute-audio'],{env,stdio:'inherit',windowsHide:true,timeout:85000});
 if(result.error)throw result.error;process.exit(result.status??1);
}
if(process.env.POMATEZ_HEADLESS!=='1'||!process.env.POMATEZ_PROFILE.includes('test-profiles'))throw Error('isolated profile required');
const {app,BrowserWindow}=require('electron');
const {FocusService}=require('../app/electron/build/focus/service');
FocusService.prototype.status=()=>({configured:false});
FocusService.prototype.today=async()=>[];FocusService.prototype.history=async()=>({records:[],missing:0});
FocusService.prototype.dailyReviews=async()=>({reviews:{}});
const {ActivityWatchRest,dayBounds}=require('../app/electron/build/focus/activitywatch');
const requests=[];
let failOnce=false;
ActivityWatchRest.prototype.statistics=async function(range){
  requests.push(range);
  if(failOnce){failOnce=false;throw Error('synthetic outage');}
  const now=Date.now(),bounds=dayBounds(now,range==='week'?7:30),sessions=[];
  for(let i=1;i<=(range==='week'?6:29);i++){
    if(i===11)continue;
    const base=new Date(now);base.setDate(base.getDate()-i);base.setHours(12,0,0,0);
    const minutes=[0,14,22,9,17,8,24][i%7]+(i>6?5:0);
    sessions.push({site:'bilibili',start:+base,end:+base+minutes*60000});
    sessions.push({site:'xiaohongshu',start:+base+3600000,end:+base+3600000+(i%3+1)*120000});
  }
  return {...bounds,sessions,coverageStart:bounds.start};
};
const {restMonitor}=require('../app/electron/build/main');
const {call}=require('../app/electron/src/assets/journey-client.cjs');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
app.whenReady().then(async()=>{try{
 const win=BrowserWindow.getAllWindows()[0],js=s=>win.webContents.executeJavaScript(s);
 async function until(s){for(let i=0;i<100;i++){if(await js(s))return;await wait(100);}throw Error('timed out: '+s);}
 await until("!!document.querySelector('.hd-trend .hd-entry')");
 const query=(op,fields)=>({protocol:1,scope:'health',op,requestId:randomUUID(),...fields});
 const at=new Date().toISOString();
 const past=n=>new Date(Date.parse(at)-n*86400000).toISOString();
 for(const entry of [{kind:'body',weight:72.4,at:past(5)},{kind:'body',weight:72.8,at:past(4)},{kind:'goals',weight:72,kcal:2000},{kind:'body',weight:73},{kind:'exercise',activity:'力量训练',minutes:40},{kind:'meal',name:'合成食物',carbs:200,protein:80,fat:40}]){
   const reply=await call(query('record',{entry:{at,...entry}}),process.env.POMATEZ_PROFILE);assert.equal(reply.ok,true,JSON.stringify(reply));
 }
 await until("document.querySelectorAll('.hd-target').length===2 && document.querySelectorAll('.hd-stroke.intake circle').length===1");
 assert.equal(await js("document.querySelectorAll('.hd-stroke.body circle').length"),3);
 assert.equal(await js("document.querySelectorAll('.hd-stroke.body .hd-gap').length"),1);
 assert.equal(await js("document.querySelectorAll('.hd-stroke.body .hd-real').length"),1);
 assert.equal(await js("document.querySelectorAll('.sat-days .sat-empty').length"),45);
 assert.ok([4,5].includes(await js("document.querySelectorAll('.sat-weekend').length")));
 assert.equal(await js("document.querySelector('.begin-title').textContent"),'整理科研上下文');
 await js("document.querySelector('.chip:not(:disabled)').click()");
 await until("document.querySelector('.begin-title').textContent==='开始专注' && document.querySelector('.begin-sub').textContent.includes('已选')");
 await js("document.querySelector('.chip:not(:disabled)').click()");
 await until("document.querySelector('.begin-title').textContent==='整理科研上下文'");
 const range=mode=>js("(()=>{const s=document.querySelector('.hd-range');s.value='"+mode+"';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
 assert.equal(await js("document.querySelector('.hd-range').value"),'auto');
 assert.equal(await js("document.querySelector('.hd-probe').max"),'14');
 for(const n of [15,16,31]){
   assert.equal((await call(query('record',{entry:{kind:'body',at:past(n),weight:73+n/25}}),process.env.POMATEZ_PROFILE)).ok,true);
   await until("document.querySelector('.hd-probe').max==='"+n+"'");
 }
 await range('full');
 await until("document.querySelector('.hd-probe').max==='60'");
 await range('short');
 await until("document.querySelector('.hd-probe').max==='14'");
 await range('auto');
 await until("document.querySelector('.hd-probe').max==='31'");
 await js("document.querySelector('.hd-key.body').click()");
 await until("document.querySelector('.hd-key.body').textContent.includes('体脂率')");
 await js("document.querySelector('.hd-key.body').click()");
 const click=s=>js("document.querySelector("+JSON.stringify(s)+").click()");
 const cell=(ago,meal)=>'.sat-days>div:nth-last-child('+(ago+1)+') button:nth-child('+(meal+1)+')';
 async function draft(value){
   await js("(()=>{const el=document.querySelector('#sat-score');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,"+value+");el.dispatchEvent(new Event('input',{bubbles:true}))})()");
   await until("document.querySelector('#sat-score').value==='"+value+"'");
   if(value===12)assert.ok(await js("document.querySelector('.sat-info').textContent.includes('走动都难')"));
 }
 async function score(meal,value){
   await js("document.querySelectorAll('.sat-meals button')["+meal+"].click()");
   await draft(value);
   await js("document.querySelector('.sat-record').click()");
   await until("document.querySelector('.sat-record').textContent==='已记'");
 }
 await score(0,0);await score(1,12);await score(2,7);
 const dots=()=>js("Array.from(document.querySelectorAll('.sat-days>div:last-child i'),i=>i.className)");
 assert.deepEqual(await dots(),['sat-light','sat-warning','sat-green']);
 await score(0,5);await score(2,7.5);
 assert.ok(await js("document.querySelector('.sat-info').textContent.includes('适中 2 / 3 餐')"));
 await score(0,7.6);await score(1,9.9);
 assert.deepEqual(await dots(),['sat-yellow','sat-red','sat-green']);
 await score(0,9);await score(1,9.1);
 assert.deepEqual(await dots(),['sat-yellow','sat-red','sat-green']);
 assert.equal(await js("document.querySelector('.sat-days').textContent.includes('!')"),false);
 const reds=[];
 for(const n of [10,11,12]){
   await score(1,n);
   assert.equal(await js("document.querySelector('.sat-days>div:last-child .sat-warning').textContent"),'!');
   assert.ok(await js("document.querySelector('.sat-row output').textContent.endsWith('!')"));
   reds.push(await js("Number(getComputedStyle(document.querySelector('.sat-warning i, i.sat-warning')).backgroundColor.split(' ')[1])"));
 }
 assert.ok(reds[0]>reds[1]&&reds[1]>reds[2],JSON.stringify(reds));
 await score(0,5);
 assert.equal(await js("document.querySelectorAll('.sat-days .sat-empty').length"),42);
 assert.equal(await js("document.querySelectorAll('.sat-days button').length"),45);
 await click(cell(1,1));
 await until("document.querySelector('.sat-record').textContent==='补记'");
 await score(1,7.6);
 await click(cell(1,0));
 await score(0,5.8);
 await click(cell(1,1));
 await until("document.querySelector('#sat-score').value==='7.6'");
 await draft(6.4);
 assert.equal(await js("document.querySelector('.sat-record').textContent"),'更新');
 await click('.sat-record');
 await until("document.querySelector('.sat-record').textContent==='已记'");
 await draft(11);
 await click(cell(14,2));
 await until("document.querySelector('#sat-score').value==='7'");
 await score(2,0);
 await click(cell(1,1));
 await until("document.querySelector('#sat-score').value==='6.4'");
 await click('.sat-info button');
 await until("document.querySelector('#sat-score').value==='12'");
 assert.equal(await js("document.querySelectorAll('.sat-days .sat-empty').length"),39);
 await js("document.querySelector('.hd-entry').click()");
 await until("!!document.querySelector('.hd-dialog[open]')");
 await js("document.querySelector('.hd-dialog input[name=name]').value='第二餐';document.querySelector('.hd-dialog form').requestSubmit()");
 await until("!document.querySelector('.hd-dialog')");
 await js("document.querySelector('.hd-entry').click()");
 await until("!!document.querySelector('.hd-dialog option[value]:not([value=\"\"])')");
 await js("const sel=document.querySelector('.hd-dialog label select');sel.selectedIndex=1;sel.dispatchEvent(new Event('change',{bubbles:true}));");
 await until("!!document.querySelector('.hd-dialog input[name=name]')?.readOnly");
 await js("for(const [k,v] of Object.entries({carbs:10,protein:5,fat:2}))document.querySelector('.hd-dialog input[name='+k+']').value=v;document.querySelector('.hd-dialog form').requestSubmit()");
 await until("!document.querySelector('.hd-dialog')");
 const state=await call(query('read',{}),process.env.POMATEZ_PROFILE);assert.equal(state.entries.filter(e=>e.kind==='meal').length,2);
 assert.equal(state.days[60].kcal,1558);
 // Populate the previous fortnight only in the disposable fixture.
 if(process.env.FARM_TEST_SCREENSHOT){
   FocusService.prototype.status=()=>({configured:true,sourceKey:'synthetic'});
   FocusService.prototype.generateToday=async()=>({created:0});
   FocusService.prototype.projects=async()=>({sourceKey:'synthetic',projects:[]});
   FocusService.prototype.sync=async()=>({synced:true});
   const sample=(id,count,startedAt)=>({id,task:{id,title:'模拟专注',source:'local',projectType:'research'},startedAt,endedAt:startedAt+count*1500000,
     plannedSeconds:1500,elapsedSeconds:count*1500,acceptedSeconds:count*1500,completedCount:count,status:'saved',sync:'local'});
   const records=[sample('garden-week',39,Date.now()-60000),sample('garden-past',1131,Date.parse(past(50)))];
   FocusService.prototype.history=async()=>({sourceKey:'synthetic',records,missing:0});
   FocusService.prototype.archiveHistory=async r=>({...r,sync:'synced',cloudSynced:true});
   // Seed after the outgoing test window has persisted its previous timer.
   await js("window.addEventListener('beforeunload',()=>localStorage.setItem('pomatez-focus-v1',"+JSON.stringify(JSON.stringify({active:null,records}))+"),{once:true})");
   const marks=[7,5,4.5,8,7,7,6.8,7,10,7,7.5,7,9.4,7];
   for(let i=1;i<=14;i++){
     const entries=[];
     if(![2,6,7,11].includes(i))entries.push({kind:'body',weight:73+Math.sin(i*1.42)*.45+i*.047});
     if(![3,9,10].includes(i))entries.push({kind:'meal',name:'示例',kcal:1750+Math.round(Math.sin(i)*360)});
     if(![1,4,8,9,13].includes(i))entries.push({kind:'exercise',activity:'快走',minutes:20+i*3%23});
     for(const entry of entries){
       const reply=await call(query('record',{entry:{at:past(i),...entry}}),process.env.POMATEZ_PROFILE);
       assert.equal(reply.ok,true);
     }
     for(const [j,meal] of ['早餐','午餐','晚餐'].entries()){
       if((i===1&&j<=1)||(i===14&&j===2))continue;
       const key='pomatez-focus-satiety-v1:'+state.days[60-i].day+':'+meal;
       await js('localStorage.setItem('+JSON.stringify(key)+','+marks[(i+4*j)%14]+')');
     }
   }
 }
 win.webContents.reload();await until("document.querySelectorAll('.sat-days>div:last-child .sat-green').length===2");
 await js("document.querySelectorAll('.sat-meals button')[1].click()");
 await until("document.querySelector('#sat-score').value==='12'");
 assert.equal(await js("document.querySelector('.hd-probe').max"),'31');
 assert.deepEqual(await dots(),['sat-green','sat-warning','sat-green']);
 for(const [ago,meal,value] of [[14,2,0],[1,0,5.8],[1,1,6.4]]){
   await click(cell(ago,meal));
   await until("document.querySelector('#sat-score').value==='"+value+"'");
   assert.ok(await js("document.querySelector('.sat-info strong').textContent.includes('"+state.days[60-ago].day.slice(5).replace('-','/')+"')"));
 }
 await click('.sat-info button');
 await until("document.querySelector('#sat-score').value==='12'");
 if(process.env.FARM_TEST_SCREENSHOT){
   await until("document.querySelector('.farm-pile-text .stb-current')?.textContent==='1170'");
   await score(2,7.6);
   await until("!!document.querySelector('.home-notes-heading') && !!document.querySelector('.sat-row.sat-yellow')");
   assert.ok(await js("getComputedStyle(document.querySelector('.sat-row svg circle')).fill===getComputedStyle(document.querySelector('.sat-days>div:last-child i.sat-yellow')).backgroundColor"));
 }
 await click(cell(1,1));
 // Use the normal renderer event in the isolated window. Shared reservations
 // must not become local time, even when the quota circle is showing them.
 async function sampleUsage(empty=false){
   const end=Date.now(),start=new Date(end).setHours(0,0,0,0);
   const day=[new Date(end).getFullYear(),String(new Date(end).getMonth()+1).padStart(2,'0'),String(new Date(end).getDate()).padStart(2,'0')].join('-');
   win.webContents.send('focus:rest-state',{...restMonitor.snapshot(),status:'recording',updatedAt:end,live:null,
     sharedEntertainment:{enabled:true,connected:true,quotaMs:900000,reservedMs:600000,remainingMs:300000,releaseMs:0,cooldownMs:0,error:''},
     usage:empty?null:{day,start,end,totalSeconds:404,bilibili:300,xiaohongshu:104,sessions:[],hours:[],coverageStart:start}});
   await until("document.querySelector('.stats-local strong')?.textContent==='"+(empty?'—':'0:06:44')+"'");
 }
 for(const [w,h] of [[1460,900],[1350,760],[1100,820],[860,760]]){
   win.setSize(w,h);
   await until(w<=900?"window.innerWidth<=900":"window.innerWidth>900");
   await wait(750);
   // In the narrow single-column layout the action bar sticks to the bottom.
   // Check first-screen access, then scroll the farm into view before testing its entire geometry.
   assert.ok(await js("document.querySelector('.hd-satiety').getBoundingClientRect().bottom<=document.querySelector('.action-bar').getBoundingClientRect().top+1"));
   if(w<=900){await js("document.querySelector('.farm-field').scrollIntoView({block:'center',behavior:'instant'})");await wait(200);}
   assert.ok(await js("document.querySelectorAll('.hd-goal')[0].getBoundingClientRect().bottom<document.querySelectorAll('.hd-goal')[1].getBoundingClientRect().top"));
   const rects=await js("['.farm-garden','.hd-satiety','.hd-trend','.farm-field','.farm-scene','.action-bar','.farm-caption'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})");
   const [garden,meal,trend,field,scene,bar,caption]=rects;
   console.log('layout',w,h,JSON.stringify(rects));
   if(w>900)assert.ok(Math.abs(field[3]-field[1]-308)<3);
   assert.ok(await js("!!document.querySelector('.rest-ring') && !document.querySelector('.rest-local-time,.stats-local')"));
   assert.ok(garden[2]<=meal[0] && garden[2]<=trend[0] && meal[3]<trend[1]);
   assert.ok(caption[3]<=scene[1]+1 && scene[3]<=garden[3]+1 && garden[3]-scene[3]<15 && trend[3]<=field[3]+1 && field[3]<=bar[1]+1);
   assert.ok(await js(`(()=>{
     const rect=s=>document.querySelector(s).getBoundingClientRect();
     const left=rect('.card.farm-garden'),right=rect('.card.health-diary');
     return right.left-left.right>=10 && Math.abs(left.top-right.top)<1 &&
       Math.abs(rect('.farm-heading h3').top-rect('.hd-satiety h3').top)<1 &&
       !document.querySelector('.farm-week') && getComputedStyle(document.querySelector('.farm-field')).backgroundColor==='rgba(0, 0, 0, 0)';
   })()`));
   if(process.env.FARM_TEST_SCREENSHOT&&w>=1350){
     assert.ok(await js(`(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();
       const flag=rect('.farm-total-progress');return rect('.term-pill').right<=flag.left && flag.right<=rect('.home-notes-heading').left})()`));
   }
   assert.ok(await js("['.farm-toolbar','.farm-caption','.sat-days','.sat-row','.hd-satiety header','.hd-trend header','.hd-series'].every(s=>{const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1})"));
   assert.equal(await js("document.querySelectorAll('.farm-caption .ms-flag').length"),4);
   if(process.env.FARM_TEST_SCREENSHOT){
     // Hidden windows throttle animation frames. Capture the settled progress, not an intermediate frame.
     await js(`document.querySelector('[aria-label="收起稻草人气泡"]')?.click();
       document.querySelectorAll('.farm-caption .stb-track i,.farm-tomato-pop').forEach(e=>e.getAnimations().forEach(a=>a.finish()))`);
     await until("(()=>{const track=document.querySelector('.farm-caption .stb-track');return Math.abs(track.firstChild.getBoundingClientRect().width/track.getBoundingClientRect().width-.7)<.005})()");
     assert.equal(await js("document.querySelectorAll('.farm-caption .ms-flag.raised').length"),2);
   }
   assert.ok(await js("document.querySelector('.farm-scarecrow').getBoundingClientRect().width>0 && document.querySelector('.hd-legend').getBoundingClientRect().width>0"));
   if(process.env.FARM_TEST_SCREENSHOT)fs.writeFileSync(path.resolve('artifacts','health-'+w+'.png'),(await win.webContents.capturePage()).toPNG());
   if(process.env.FARM_TEST_SCREENSHOT&&w>=1350){
     const box=await js("(()=>{const r=document.querySelector('.farm-field').getBoundingClientRect(),b=document.querySelector('.action-bar').getBoundingClientRect();return {x:Math.floor(r.x)-5,y:Math.floor(r.y)-5,width:Math.ceil(r.width)+10,height:Math.ceil(b.bottom-r.y)+10}})()");
     fs.writeFileSync(path.resolve('artifacts','farm-193-'+w+'.png'),(await win.webContents.capturePage(box)).resize({width:1100}).toPNG());
   }
 }
 win.setSize(1350,860);
 await wait(400);
 assert.deepEqual(requests,[]);
 await click('button[aria-label="专注统计"]');
 await until("document.querySelectorAll('.local-stack').length===6");
 await sampleUsage(true);
 assert.equal(await js("!!document.querySelector('.local-plot button:last-child .local-point')"),false);
 await sampleUsage();
 assert.ok(await js(`(()=>{
   const el=document.querySelector('.stats-local'),bar=el.querySelector('.local-plot button:last-child .local-stack');
   const ratio=bar.firstChild.getBoundingClientRect().height/bar.getBoundingClientRect().height;
   return el.textContent.includes('B站 0:05:00')&&el.textContent.includes('小红书 0:01:44')&&
     Math.abs(ratio-300/404)<.01&&el.scrollWidth<=el.clientWidth+1&&el.querySelectorAll('line').length===6;
 })()`));
 async function snapshot(name){
   if(!process.env.FARM_TEST_SCREENSHOT)return;
   await until("document.querySelector('.local-plot').getAttribute('aria-busy')==='false'");
   await js("document.querySelector('.stats-local').scrollIntoView({block:'center',behavior:'instant'})");
   await wait(350);
   // A hidden Chromium window can still have the pre-scroll frame in its compositor.
   await win.webContents.capturePage();
   await wait(1050);
   assert.ok(await js("document.querySelector('.local-plot button:last-child small').getBoundingClientRect().height<20"));
   const box=await js("(()=>{const r=document.querySelector('.stats-local').getBoundingClientRect();return {x:Math.floor(r.x)-7,y:Math.floor(r.y)-7,width:Math.ceil(r.width)+14,height:Math.ceil(r.height)+14}})()");
   fs.writeFileSync(path.resolve('artifacts','local-trend-'+name+'.png'),(await win.webContents.capturePage(box)).resize({width:720}).toPNG());
 }
 await snapshot('week');
 await click('.local-plot button:nth-last-child(2)');
 await until("document.querySelector('.local-detail strong').textContent==='0:18:00'");
 failOnce=true;
 await click('.local-ranges button:last-child');
 await until("!!document.querySelector('.stats-local footer button')");
 await click('.stats-local footer button');
 await until("document.querySelectorAll('.local-plot button').length===30&&document.querySelectorAll('.local-stack').length===29");
 assert.equal(await js("document.querySelectorAll('.local-plot line').length"),27);
 await snapshot('month');
 await click('.local-plot button:nth-last-child(12)');
 await until("document.querySelector('.local-detail strong').textContent==='—'");
 win.setSize(660,900);await wait(500);
 assert.ok(await js("document.querySelector('.stats-local').scrollWidth<=document.querySelector('.stats-local').clientWidth+1"));
 await snapshot('narrow');
 await click('.local-ranges button:first-child');
 await until("document.querySelectorAll('.local-plot button').length===7&&document.querySelector('.local-detail strong').textContent==='0:06:44'");
 assert.deepEqual(requests,['week','month','month','week']);
 win.setSize(1350,860);await wait(300);
 await js("Array.from(document.querySelectorAll('.stats-page button')).find(b=>b.textContent==='返回').click()");
 await until("!!document.querySelector('.rest-ring') && !document.querySelector('.rest-local-time,.stats-local')");
 // Between the full-width and portrait breakpoints allow the garden to stack.
 win.setSize(980,720);
 await wait(500);
 const fallback=await js(`(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   const garden=box('.farm-garden'),meal=box('.hd-satiety'),trend=box('.hd-trend'),button=box('.btn-begin');
   return {clear:garden.right<=meal.left||garden.bottom<=meal.top,order:meal.bottom<trend.top,
     reachable:button.bottom<=innerHeight+1&&button.top>=0,buttonBottom:button.bottom,height:innerHeight};
 })()`);
 console.log('fallback',fallback);
 assert.ok(fallback.clear&&fallback.order&&fallback.reachable);
 await js("document.querySelector('.btn-begin').click()");
 await until("document.querySelector('.ct-name')?.textContent==='整理科研上下文'");
 const task=await js("JSON.parse(localStorage.getItem('pomatez-focus-v1')).active.task");
 assert.equal(task.projectType,'research');assert.equal(task.kind,'free');assert.equal(task.title,'整理科研上下文');
 assert.equal(win.isVisible(),false);console.log('PASS real local client, manual meal and enrichment, refresh, reload, targets, satiety edits, days, scores, gaps, wide/narrow geometry, default research timer');app.exit(0);
 }catch(e){console.error(e);app.exit(1);}});

