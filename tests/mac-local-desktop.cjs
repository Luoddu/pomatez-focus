// Uses only an empty, hidden test profile and the compiled production renderer.
const {app,BrowserWindow}=require("electron");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const profile=process.env.POMATEZ_PROFILE;
if(process.env.POMATEZ_HEADLESS!=="1" || !profile || (fs.existsSync(profile)&&fs.readdirSync(profile).length))
  throw Error("An empty isolated profile is required");
fs.mkdirSync(profile,{recursive:true});
require("../app/electron/build/main.js");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const timeout=setTimeout(()=>app.exit(2),55000);
app.whenReady().then(async()=>{
  let w;
  for(let i=0;i<120;i++){
    w=BrowserWindow.getAllWindows()[0];
    if(w&&!w.webContents.isLoadingMainFrame()&&w.webContents.getURL().startsWith("file:"))break;
    await wait(60);
  }
  const js=async s=>{
    try {return await w.webContents.executeJavaScript(s,true);}
    catch(e){console.error("Renderer check failed:",s);throw e;}
  };
  async function until(s){
    for(let i=0;i<100;i++){if(await js(s))return; await wait(70);}
    throw Error("Mac local test timed out: "+s);
  }
  async function reload(){
    const ready=new Promise(r=>w.webContents.once("did-finish-load",r));
    w.webContents.reload();await ready;
    await until("!!document.querySelector('.btn-begin:not(:disabled)')");
  }
  const click=s=>js("document.querySelector("+JSON.stringify(s)+").click()");
  const button=async label=>{
    const key=JSON.stringify(label);
    const find="[...document.querySelectorAll('button')].find(b=>b.textContent==="+key+"||b.getAttribute('aria-label')==="+key+")";
    await until("!!"+find);
    await js(find+".click()");
  };
  await until("!!document.querySelector('.btn-begin:not(:disabled)')");
  assert.equal((await js("window.focusApi.status()")).configured,false);
  assert.equal(await js("document.querySelectorAll('.quad-add').length"),4);
  assert.equal(await js("document.querySelectorAll('.chip').length"),0);
  assert.equal(await js("!!document.querySelector('[aria-label=手动同步]')"),false);
  await click(".quad-add");
  await until("!!document.querySelector('.quick-task-form')");
  assert.equal(await js("!!document.querySelector('.quick-project')"),false);
  await js(`(()=>{
    const form=document.querySelector('.quick-task-form');
    const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));};
    set(form.querySelector('input'),'本地阅读');set(form.querySelector('input[type=number]'),'2');
  })()`);
  await click(".quick-task-form button[type=submit]");
  await until("document.querySelectorAll('.chip').length===2");
  await reload();
  await until("document.querySelectorAll('.chip').length===2");
  await click(".chip");
  await until("!!document.querySelector('.chip.selected')");
  await click(".btn-begin");
  await until("document.querySelector('.ct-name')?.textContent.includes('本地阅读')");
  await wait(2200);
  await button("结束");await wait(180);await button("确认结束");
  await until("!!document.querySelector('.review-card')");
  await button("记录番茄");
  const ledger="JSON.parse(localStorage.getItem('pomatez-focus-v1')).records";
  await until(ledger+".length===1");
  await reload();
  assert.equal(await js(ledger+"[0].task.source"),"local");
  assert.ok(await js(ledger+"[0].acceptedSeconds>=1"));
  await until("!!document.querySelector('.chip')");
  await js("document.querySelector('.chip').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))");
  await until("!!document.querySelector('.ctx-item')");
  await button("从本机任务板移除（保留记录）");
  await until("!document.querySelector('.chip')");
  await reload();
  assert.equal(await js(ledger+".length"),1);
  assert.equal(await js("document.querySelectorAll('.chip').length"),0);
  await click('button[aria-label="设置"]');
  await until("document.querySelector('.s-about .ver')?.textContent==='0.1.0-mac.2'");
  assert.ok(await js("document.querySelector('.s-conn').textContent.includes('飞书连接（可选）')"));
  assert.equal(w.isVisible(),false);assert.ok(w.webContents.isAudioMuted());
  console.log("PASS Mac.2 clean profile, two local slots, reload, real focus save, remove retains history, optional Feishu");
  clearTimeout(timeout);app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});

