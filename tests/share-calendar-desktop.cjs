const { app, BrowserWindow, dialog, clipboard, nativeImage }=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if(process.env.POMATEZ_HEADLESS!=='1'||!process.env.POMATEZ_PROFILE)throw Error('Isolated profile required');
const profile=process.env.POMATEZ_PROFILE, wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
fs.mkdirSync(profile,{recursive:true});
const day=new Date().toLocaleDateString('sv-SE');
require('../app/electron/src/assets/calendar-notes.cjs').update(profile,day,day,{tone:'love',mark:'游',heart:true});
require('../app/electron/src/assets/calendar-notes.cjs').update(profile,'2024-09-01','2024-09-01',{tone:'project',mark:'赛'});
require('../app/electron/src/assets/calendar-notes.cjs').update(profile,'2024-08-30','2024-08-31',{tone:'project',mark:'班'});
const notes=require('../app/electron/src/assets/calendar-notes.cjs');
for(const [date,cellLabel] of [['2024-09-07','踏'],['2024-09-08','青']]){
  notes.update(profile,date,date,{tone:'love',mark:'游',heart:true,cellLabel});
}
const file=path.resolve('artifacts/share-preview-test.png');
dialog.showSaveDialog=async()=>({canceled:false,filePath:file});
let copied=false;clipboard.writeImage=image=>{assert.ok(!image.isEmpty());copied=true;};
require('../app/electron/build/main');
const timeout=setTimeout(()=>app.exit(2),45000);
app.whenReady().then(async()=>{try{
 const win=BrowserWindow.getAllWindows()[0],js=s=>win.webContents.executeJavaScript(s,true);
 const until=async f=>{for(let i=0;i<200;i++){if(await f())return;await wait(60);}throw Error('timeout '+f);};
 await until(()=>js("!!document.querySelector('.hm-cell.today[data-heart=true]')"));
 assert.equal(await js("document.querySelector('.hm-cell.today').textContent"),'0');
 assert.deepEqual(await js("(()=>{const s=getComputedStyle(document.querySelector('.hm-cell.today'));return [s.backgroundColor,s.backgroundImage,s.boxShadow,s.outlineStyle,s.borderBottomWidth]})()"),['rgb(239, 240, 243)','none','none','none','0px']);

 for(const [date,glyph] of [['2024-08-30','值'],['2024-08-31','班'],['2024-09-01','赛']]){
   const cell=await js(`(()=>{const e=document.querySelector('[data-day="${date}"]');return [e.textContent,e.getAttribute('aria-label'),getComputedStyle(e).backgroundColor,getComputedStyle(e).color]})()`);
   assert.equal(cell[0],glyph);assert.match(cell[1],/0 个番茄$/);assert.equal(cell[2],'rgb(255, 249, 222)');assert.equal(cell[3],'rgb(131, 96, 0)');
 }
 assert.equal(await js("getComputedStyle(document.querySelector('.hm-cell.today .hm-heart'),'::before').backgroundColor"),'rgb(245, 214, 227)');
 assert.match(await js("getComputedStyle(document.querySelector('.hm-cell.today .hm-heart')).filter"),/drop-shadow/);
 await js("document.querySelector('.hm-cell.today').click()");
 assert.match(await js("document.querySelector('[role=dialog]').textContent"),/0 个番茄.*当天没有专注记录/);
 await js("document.querySelector('[role=dialog] .manual-dialog-title button').click()");
 assert.deepEqual(await js("[...document.querySelectorAll('.overview-action')].map(e=>getComputedStyle(e.querySelector('.gen-label')||e).fontSize)"),['11px','11px','11px']);
 assert.equal(await js("!!document.querySelector('.sleep-section .side-title .sleep-legend')"),true);
 assert.deepEqual(await js("['.rest-view-quota','.sleep-preview'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().height))"),[128,128]);
 assert.equal(await js(`(() => {
   const control=document.querySelector('.rest-supervise');
   const input=control.querySelector('input');
   const box=control.closest('.rest-view-quota').getBoundingClientRect(), pos=input.getBoundingClientRect();
   return !control.textContent.trim() && input.getAttribute('aria-label')==='开启督促' &&
     pos.top>=box.top && pos.top-box.top<20 && pos.right<=box.right && box.right-pos.right<20;
 })()`),true);
 await js("document.querySelector('.rest-policy-gear').click()");
 assert.equal(await js("!!document.querySelector('.rest-view-settings')"),true);
 await js("document.querySelector('.rest-back').click()");
 for(const [date,label] of [['2024-09-07','踏'],['2024-09-08','青']]){
   const actual=await js(`(()=>{const e=document.querySelector('[data-day="${date}"]');return [e.textContent,e.dataset.heart,getComputedStyle(e).backgroundColor]})()`);
   assert.deepEqual(actual,[label,'true','rgb(239, 240, 243)']);
 }
 const decoration=await js(`(()=>{
   const work=document.querySelector('[data-day="2026-10-10"]');
   const holiday=document.querySelector('[data-day="2026-10-01"]');
   return [work.dataset.holiday,getComputedStyle(work).borderBottomWidth,holiday.classList.contains('hm-holiday')];
 })()`);
 assert.deepEqual(decoration,['调休上班','0px',true]);
 const compact=process.argv.includes('--compact-layout');
 if(compact) win.setMinimumSize(560,460);
 win.setSize(compact ? 680 : 900,560);
 await wait(500);
 win.webContents.setZoomFactor(0.85);
 await wait(1000);
 const geometry=await js(`(()=>{
   const bounds=[...document.querySelectorAll('.overview-section > .side-title,.stat-grid > .stat,.journey-card,.scientific-rest,.sleep-section,.calendar-section')].map(n=>n.getBoundingClientRect());
   const left=Math.floor(Math.min(...bounds.map(r=>r.left))),top=Math.floor(Math.min(...bounds.map(r=>r.top)));
   const card=document.querySelector('.stat-grid > .stat');
   card.style.backgroundColor='#37d9c1';
   const r=card.getBoundingClientRect();
   return {width:Math.ceil(Math.max(...bounds.map(r=>r.right)))-left,height:Math.ceil(Math.max(...bounds.map(r=>r.bottom)))-top,
     x:r.right-left-16,y:r.top-top+12,scale:devicePixelRatio};
 })()`);
 await js("const secret=document.createElement('div');Object.assign(secret.style,{position:'fixed',inset:'0',background:'#ff00ed',zIndex:1000,pointerEvents:'none'});document.body.append(secret);void 0");
 await js("document.querySelector('[aria-label=分享]').click()");
 await until(()=>js("!!document.querySelector('.farm-share-preview img,.farm-share-preview [role=status]')"));
 assert.equal(await js("document.querySelector('.farm-share-preview [role=status]')?.textContent || ''"),'',JSON.stringify(geometry));
 assert.equal(await js("!!document.getElementById('farm-share-capture')"),false);
 const click=label=>js(`Array.from(document.querySelectorAll('.farm-share-preview button')).find(e=>e.textContent==='${label}').click()`);
 await click('复制图片');await until(()=>copied);
 await click('保存 PNG');await until(()=>js("document.querySelector('.farm-share-preview').textContent.includes('图片已保存')"));
 const img=nativeImage.createFromPath(file),size=img.getSize();
 // Electron takes whole DIP capture rectangles, then rasterizes to native pixels.
 const nativeRounding=Math.ceil(geometry.scale/win.webContents.getZoomFactor())+1;
 assert.ok(Math.abs(size.width-geometry.width*geometry.scale)<=nativeRounding,JSON.stringify({size,geometry}));
 const scale=size.width/geometry.width;
 assert.ok(Math.abs(size.height-geometry.height*scale)<=2);
 const probe=img.crop({x:Math.round(geometry.x*scale),y:Math.round(geometry.y*scale),width:1,height:1}).toBitmap();
 assert.deepEqual([...probe.subarray(0,3)],[193,217,55]);
 const pixels=img.toBitmap();let leaked=0,colored=0;
 for(let i=0;i<pixels.length;i+=4){if(pixels[i]===237&&pixels[i+1]===0&&pixels[i+2]===255)leaked++;if(Math.max(...pixels.subarray(i,i+3))-Math.min(...pixels.subarray(i,i+3))>40)colored++;}
 assert.equal(leaked,0);assert.ok(colored>500);
 console.log(JSON.stringify({passed:true,dayNote:true,preview:size,copy:true,save:true}));
 clearTimeout(timeout);app.exit(0);
}catch(e){console.error(e);clearTimeout(timeout);app.exit(1);}});
