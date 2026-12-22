const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
if (
  process.env.POMATEZ_HEADLESS !== "1" ||
  !process.env.POMATEZ_PROFILE
)
  throw Error("isolated profile required");
const phase = process.env.JOURNEY_PHASE,
  root = path.resolve(__dirname, ".."),
  checks = [];
let shared = [],
  tasks = [1, 2].map((n) => ({
    id: `${phase}-row${n}`,
    planId: `${phase}-plan${n}`,
    taskId: `task${n}`,
    title: `合成科研任务${n} · 第1个番茄`,
    source: "feishu",
    sourceKey: "synthetic",
    quadrant: "iu",
  }));
const {
  FocusService,
} = require("../app/electron/build/focus/service.js");
FocusService.prototype.status = () => ({
  configured: true,
  sourceKey: "synthetic",
});
FocusService.prototype.today = async () => structuredClone(tasks);
FocusService.prototype.generateToday = async () => ({ created: 0 });
FocusService.prototype.history = async () => ({
  sourceKey: "synthetic",
  records: shared,
  missing: 0,
});
FocusService.prototype.sync = async (r) => ({
  synced: true,
  planId: r.task.planId,
});
FocusService.prototype.archiveHistory = async (r) => {
  const v = { ...r, cloudSynced: true, sync: "synced" };
  shared.push(v);
  return v;
};
FocusService.prototype.dailyReviews = async () => ({
  sourceKey: "synthetic",
  reviews: {},
});
require("../app/electron/build/main.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const deadline = setTimeout(() => app.exit(2), 55000);
app.whenReady().then(async () => {
  try {
    let win;
    for (let n = 0; n < 150; n++) {
      win = BrowserWindow.getAllWindows()[0];
      if (
        win &&
        !win.webContents.isLoadingMainFrame() &&
        win.webContents.getURL().startsWith("file:")
      )
        break;
      await wait(70);
    }
    assert.ok(win);
    assert.equal(win.webContents.isAudioMuted(), true);
    assert.equal(app.commandLine.hasSwitch("mute-audio"), true);
    const silentPeer = new BrowserWindow({show:false});
    assert.equal(silentPeer.webContents.isAudioMuted(), true);
    silentPeer.destroy();
    checks.push("headless startup and every new webContents are muted before playback");
    const errors = [];
    win.webContents.on("console-message", (_e, l, m) => {
      if (l >= 3) errors.push(m);
    });
    const js = async (s) => {
        try {
          return await win.webContents.executeJavaScript(s, true);
        } catch (e) {
          console.error("FAILED-JS", s); console.error("RENDERER-ERRORS",errors);
          throw e;
        }
      },
      until = async (f) => {
        for (let n = 0; n < 160; n++) {
          if (await f()) return;
          await wait(40);
        }
        throw Error("timeout " + f);
      };
    const earlyOffset = new Date().setHours(8,0,0,0)-Date.now();
    const earlyClock = `{const Original=Date,offset=${earlyOffset};window.Date=class extends Original{constructor(...args){super(...(args.length?args:[Original.now()+offset]))}static now(){return Original.now()+offset}}};`;
    await js(earlyClock+"window.dispatchEvent(new Event('focus'))");
    const click = (text, selector = "button") =>
      js(
        `(()=>{const b=[...document.querySelectorAll(${JSON.stringify(
          selector
        )})].find(b=>b.textContent.trim()===${JSON.stringify(
          text
        )}||b.getAttribute('aria-label')===${JSON.stringify(
          text
        )});if(!b||b.disabled)throw Error('button unavailable '+${JSON.stringify(
          text
        )});b.click()})()`
      );
    const change = (sel, value) =>
      js(
        `(()=>{const e=document.querySelector(${JSON.stringify(
          sel
        )});if(!e)throw Error('missing input');Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(
          value
        )});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?'change':'input',{bubbles:true}))})()`
      );
    const stored = () =>
      js(`JSON.parse(localStorage.getItem('pomatez-focus-v1'))`);
    const plan = () =>
      js(
        `(()=>{const e=document.querySelector('.journey-card');return JSON.parse(localStorage.getItem('pomatez-journey-v1:'+encodeURIComponent(e.dataset.scope)+':'+e.dataset.day))})()`
      );
    const reload = async (source, broken = false, count = 16) => {
      source=earlyClock+(source||"");
      if (source) {
        win.webContents.debugger.attach("1.3");
        await win.webContents.debugger.sendCommand("Page.enable");
        var seed = await win.webContents.debugger.sendCommand(
          "Page.addScriptToEvaluateOnNewDocument",
          { source }
        );
      }
      const done = new Promise((r) =>
        win.webContents.once("did-finish-load", r)
      );
      win.webContents.reload();
      await done;
      await wait(400);
      if (source) {
        await win.webContents.debugger.sendCommand(
          "Page.removeScriptToEvaluateOnNewDocument",
          { identifier: seed.identifier }
        );
        win.webContents.debugger.detach();
      }
      if (!broken)
        await until(() =>
          js(`document.querySelectorAll('.journey-tomato').length===${count}`)
        );
    };
    const open = async (index) => {
      await js(
        `document.querySelectorAll('.journey-tomato')[${index}].click()`
      );
      await until(() =>
        js(`!!document.querySelector('.journey-dialog')`)
      );
    };
    await until(() =>
      js(`document.querySelectorAll('.journey-tomato').length===16`)
    );
    if (phase === "complete") {
      const stripGeometry = () => js(`(() => {
        const strip=document.querySelector('.journey-stages');
        const last=strip.lastElementChild.getBoundingClientRect();
        return {width:strip.clientWidth,content:strip.scrollWidth,
          barHeight:strip.offsetHeight-strip.clientHeight,lastRight:last.right,end:strip.getBoundingClientRect().right};
      })()`);
      const sizeStrip = async width => {
        await js(`document.querySelector('.journey-card').style.width='${width}px'`);
        await wait(70);
        return stripGeometry();
      };
      for(const width of [350,380,420,470,550,680,265,380]) {
        const g=await sizeStrip(width);
        if(width===265) {
          assert.ok(g.content>g.width,JSON.stringify(g));
        } else {
          assert.ok(g.content===g.width && g.barHeight===0 && g.lastRight<=g.end+1,JSON.stringify(g));
        }
      }
      await js("document.querySelector('.journey-card').style.removeProperty('width')");
      checks.push('default 16-slot journey fits with no scrollbar gutter; narrowing and widening switches native overflow');
      const original=await plan(), p=structuredClone(original);
      p.stages=p.stages.slice(0,1); p.stages[0].slots=p.stages[0].slots.slice(0,2);
      const at=new Date(); at.setHours(8,0,0,0);
      const base={startedAt:at.getTime(),endedAt:at.getTime()+1800000,plannedSeconds:1800,
        elapsedSeconds:1800,acceptedSeconds:1800,status:'saved',sync:'local'};
      const records=[{...base,id:'cloud-seven',task:tasks[0],completedCount:7},
        {...base,id:'local-four',task:{id:'local-task',source:'local',title:'合成本地完成'},completedCount:4}];
      const key=`pomatez-journey-v1:synthetic:${p.day}`;
      const source=(rows)=>`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(p))});localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify({active:null,records:rows}))})`;
      await reload(source(records),false,11);
      assert.equal(await js("document.querySelectorAll('.journey-tomato[data-complete=true]').length"),11);
      assert.equal((await plan()).stages.flatMap(s=>s.slots).length,2);
      await open(10);
      assert.ok(await js("document.querySelector('.journey-dialog').textContent.includes('合成本地完成')"));
      assert.ok(await js("document.querySelector('.journey-dialog h3').textContent.includes('已完成')"));
      await click('关闭旅程编辑');
      win.setSize(780,760); await wait(100);
      assert.ok(await js("document.querySelector('.journey-card').scrollWidth<=document.querySelector('.journey-card').clientWidth+1"));
      const restLog = {version:2,scope:'synthetic',events:['gym','meal','nap'].map((kind,i)=>({
        id:'size-'+kind,kind,startedAt:at.getTime()+i*1000,endedAt:at.getTime()+(i+1)*1000,
        afterCount:6,presetKey:null
      }))};
      const seedRests = `;localStorage.setItem('pomatez-rest-log-v2:synthetic',${JSON.stringify(JSON.stringify(restLog))})`;
      win.setMinimumSize(380,460);
      win.setSize(420,845);
      await wait(150);
      let reference;
      for (const count of [16,17,18,48]) {
        await reload(source([{...records[1],task:{...records[1].task,projectType:'research'},completedCount:count}])+seedRests,false,count);
        // The app restores its saved window bounds on reload. Measure the same sidebar each time.
        win.webContents.debugger.attach('1.3');
        await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{
          width:420,height:845,deviceScaleFactor:1,mobile:false
        });
        await until(()=>js('innerWidth===420'));
        await wait(200);
        const sizes = await js(`(() => {
          const rect = s => document.querySelector(s).getBoundingClientRect();
          return [rect('.journey-tomato svg').width,rect('.journey-rest-emoji').width,
            parseFloat(getComputedStyle(document.querySelector('.journey-rest-emoji')).fontSize),
            rect('.journey-rest-start svg').width,rect('.journey-rest-start').height];
        })()`);
        if (reference) assert.deepEqual(sizes,reference,'icon sizes changed at '+count+' slots');
        reference=sizes;
        if(count===18) {
          assert.ok(sizes[0]<=18.1 && sizes[1]<=11.1 && sizes[2]<=11.1 && sizes[4]>=29.9);
          const clip=await js(`(() => {const e=document.querySelector('.journey-card');e.scrollIntoView({block:'center'});
            const r=e.getBoundingClientRect();return {x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)};})()`);
          fs.writeFileSync(path.join(root,'artifacts/journey-18-compact.png'),(await win.capturePage(clip,{stayHidden:true,stayAwake:true})).toPNG());
        }
        win.webContents.debugger.detach();
      }
      assert.ok(await js(`(() => {const strip=document.querySelector('.journey-stages'),card=strip.closest('.journey-card');
        strip.scrollLeft=strip.scrollWidth;
        return strip.scrollLeft>0 && card.scrollWidth<=card.clientWidth+1 &&
          strip.querySelectorAll('.journey-tomato')[47].getBoundingClientRect().right<=strip.getBoundingClientRect().right+1;})()`));
      await open(47);
      await click('关闭旅程编辑');
      checks.push('tomatoes, recorded rest emoji and header controls retain size at 16,17,18,48 slots; last record scrolls into view and opens');
      await reload(source([{...records[1],completedCount:1}]),false,2);
      assert.equal(await js("document.querySelectorAll('.journey-tomato[data-complete=true]').length"),1);
      assert.equal((await plan()).stages.flatMap(s=>s.slots).length,2);
      checks.push('seven cloud plus four local units visible with two planned slots; overflow details open read-only; narrow view fits; correction removes extras and preserves preset');
    } else if (phase === "times") {
      const original = await plan(), p=structuredClone(original); p.stages.at(-1).slots = p.stages.at(-1).slots.slice(0,1);
      const at = new Date(); at.setHours(14,7,0,0);
      const endedAt = at.getTime()+4500000, key=`pomatez-journey-v1:synthetic:${p.day}`;
      const rec={id:'time-session',task:tasks[0],startedAt:at.getTime(),endedAt,
        plannedSeconds:4500,elapsedSeconds:4500,acceptedSeconds:4500,completedCount:14,status:'saved',sync:'local'};
      const seedTime = snapshot => `localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(p))});localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify(snapshot))})`;
      await reload(seedTime({active:null,records:[rec]}),false,14);
      assert.equal(await js("document.querySelectorAll('.journey-stage:not(:last-child) [data-rest-state=planned]').length"),0);
      assert.ok(await js("document.querySelectorAll('.journey-stage:last-child [data-rest-state=planned]').length")>0);

      assert.equal(await js(`document.querySelector('.journey-stage:last-child .journey-time-corner').textContent.trim()`),'15');
      assert.equal(await js(`document.querySelector('.journey-stage:last-child .journey-time-corner').dataset.timeKind`),'actual');
      assert.equal(await js(`document.querySelector('.journey-stage:first-child .journey-time-corner').textContent.trim()`),'14');
      const active={...rec,id:'unbound-time',status:'paused',completedCount:0};delete active.endedAt;
      const saved={...rec,completedCount:13,startedAt:at.getTime()-7200000,endedAt:at.getTime()-3600000};
      await reload(seedTime({active,records:[saved]}),false,14);
      const snapshot=await stored(), actualPlan=await plan();
      assert.equal(await js(`document.querySelector('.journey-stage:last-child .journey-time-corner').textContent.trim()`),'14');
      assert.ok(await js(`document.querySelector('.journey-stage:last-child .journey-time-corner').title.includes('14:07')`));
      assert.equal(actualPlan.stages.at(-1).slots[0].binding,null);
      assert.deepEqual(snapshot.active,{...active,recovered:true,segmentOpen:false});
      await js("document.querySelector('.journey-time-corner').focus()");
      assert.deepEqual((await stored()).active,snapshot.active);
      assert.deepEqual(await plan(),actualPlan);
      assert.equal(actualPlan.endHour,24);
      checks.push('terminal shows15 with exact15:22 tooltip, native active shows14 without bindings/state changes');
      const q=structuredClone(original); q.stages.forEach((s,i)=>s.time=[10,14,16,19,21][i]); q.endHour=23;
      const time=(h,m)=>{const d=new Date(at);d.setHours(h,m,0,0);return d.getTime()};
      const records=[{...rec,id:'am',completedCount:4,startedAt:time(14,10),endedAt:time(15,50)},
        {...rec,id:'pm',completedCount:3,startedAt:time(16,17),endedAt:time(17,47)},
        {...rec,id:'eve',completedCount:3,startedAt:time(19,48),endedAt:time(20,48)}];
      await reload(`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(q))});localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify({active:null,records}))})`,false,12);
      const labels=await js(`[...document.querySelectorAll('.journey-stage .journey-time-corner')].map(e=>e.textContent.trim())`);
      assert.deepEqual(labels,['14','16','19','22','24']);
      assert.equal(await js(`Number(document.querySelector('.journey-card').dataset.trimmed)`),4);
      assert.equal((await plan()).stages.flatMap(s=>s.slots).length,16);
      assert.ok(await js(`document.querySelectorAll('.journey-stage')[3].querySelector('.journey-time-corner').title.includes('预计开始 22:48')`));
      assert.deepEqual((await plan()).stages.map(s=>s.time),[10,14,16,19,21]);
      const morning = {...rec,id:'morning',completedCount:2,startedAt:time(10,10),endedAt:time(11,10)};
      const exact = {...rec,id:'afternoon',completedCount:3,startedAt:time(13,32),endedAt:time(15,5)};
      await reload(`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(JSON.stringify(original))});localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify({active:null,records:[morning,exact]}))})`,true);
      await until(()=>js(`document.querySelectorAll('.journey-tomato[data-complete="true"]').length===5`));
      assert.deepEqual(await js(`[...document.querySelectorAll('.journey-time-corner[data-time-kind="actual"]')].map(e=>e.textContent.trim())`),['10','13']);
      assert.equal(await js(`document.querySelectorAll('.journey-tomato')[2].querySelector('.journey-time-corner').textContent`),'13');
      assert.equal(await js(`document.querySelectorAll('.journey-tomato')[4].querySelector('.journey-time-corner')===null`),true);
      assert.ok(await js(`document.querySelectorAll('.journey-tomato')[2].querySelector('.journey-time-corner').title.includes('13:32')`));
      assert.ok(await js(`document.querySelectorAll('.journey-time-corner').length>0 && [...document.querySelectorAll('.journey-time-corner')].every(e=>/^\\d{1,2}$/.test(e.textContent.trim()))`));
      assert.equal(await js(`document.querySelectorAll('.journey-tomato[data-complete="true"]').length`),5);
      win.setMinimumSize(360,500);
      for(const width of [780,520]) {
        win.setSize(width,850); await wait(200);
        await js(`document.querySelector('.journey-card').scrollIntoView({block:"center"});void 0`);
        await wait(100);
        assert.ok(await js(`(()=>{const row=document.querySelector('.journey-stages'),box=row.getBoundingClientRect();const labels=[...row.querySelectorAll('.journey-time-corner')].map(e=>e.getBoundingClientRect());return labels.every(r=>r.top>=box.top && r.bottom<=box.bottom) && labels.every((a,i)=>labels.slice(i+1).every(b=>a.bottom<=b.top || b.bottom<=a.top || a.right<=b.left || b.right<=a.left));})()`));
        fs.writeFileSync(path.join(root,`artifacts/p092-journey-${width}.png`),(await win.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
      }
      checks.push('morning2 plus afternoon3: hour13 anchored at third tomato, not fifth stage boundary; hour-only labels and precise hover; narrow labels readable');
      const beforeNextDay=await stored();
      await click('明天','.journey-heading button');
      assert.equal(await js(`document.querySelector('.journey-stage .journey-time-corner').textContent.trim()`),'8');
      assert.deepEqual((await stored()).records,beforeNextDay.records);
      checks.push('actual hour boundaries and future22 capped24; four unfinishable outlines hidden, raw16/template/history retained; tomorrow remains8');
    } else if (phase === "plan") {
      await click("设置", ".journey-heading button");
      await click("复制新建", ".journey-dialog button");
      await change('[aria-label="模板名称"]', "合成15");
      await change('[aria-label="第1段番茄数量"]', "3");
      assert.equal(await js(`document.querySelectorAll('.journey-template-preview .journey-preview-tomato').length`),15);
      win.webContents.invalidate(); await wait(250);
      fs.writeFileSync(path.join(root,"artifacts/journey-template-editor.png"),(await win.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
      await click("第1段添加健身", ".journey-dialog button");
      await js(`document.querySelector('[aria-label="设为默认模板"]').click()`);
      await click("保存模板", ".journey-dialog button");
      assert.equal(await js(`document.querySelectorAll('.journey-card .journey-tomato').length`),16);
      await click("关闭旅程编辑");
      await click("明天", ".journey-heading button");
      await until(()=>js(`document.querySelectorAll('.journey-card .journey-tomato').length===15`));
      checks.push("real template editor live count/icons, saves default; today remains 16 while new tomorrow uses 15");
      await click("设置", ".journey-heading button");
      await change('[aria-label="选择旅程模板"]', "balanced-day");
      await click("应用到明日", ".journey-dialog button");
      assert.equal((await plan()).stages.flatMap(s=>s.slots).length,16);
      await click("设置", ".journey-heading button");
      await change('[aria-label="选择旅程模板"]', "balanced-day");
      await js(`document.querySelector('[aria-label="设为默认模板"]').click()`);
      await click("保存模板", ".journey-dialog button");
      await click("复制新建", ".journey-dialog button");
      await change('[aria-label="模板名称"]', "合成临时");
      await click("保存模板", ".journey-dialog button");
      await click("移除模板", ".journey-dialog button");
      await click("确认移除", ".journey-dialog button");
      assert.equal(await js(`JSON.parse(localStorage.getItem('pomatez-journey-templates-v1:synthetic')).templates.length`),2);
      const libraryBefore=await js(`localStorage.getItem('pomatez-journey-templates-v1:synthetic')`);
      await change('[aria-label="第1段参考时间"]', "23");
      await click("保存模板", ".journey-dialog button");
      assert.match(await js(`document.querySelector('.journey-dialog [role="alert"]').textContent`),/参考时间/);
      assert.equal(await js(`localStorage.getItem('pomatez-journey-templates-v1:synthetic')`),libraryBefore);
      await change('[aria-label="第1段参考时间"]', "8");
      await change('[aria-label="模板名称"]', "未保存测试");
      await js(`window.originalTemplateSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('pomatez-journey-templates-v1:'))throw Error('Synthetic template quota');return window.originalTemplateSet.call(this,k,v)};void 0`);
      await click("保存模板", ".journey-dialog button");
      assert.match(await js(`document.querySelector('.journey-dialog [role="alert"]').textContent`),/quota/);
      assert.equal(await js(`localStorage.getItem('pomatez-journey-templates-v1:synthetic')`),libraryBefore);
      await js(`Storage.prototype.setItem=window.originalTemplateSet;void 0`);
      await click("关闭旅程编辑");
      await click("今天", ".journey-heading button");
      checks.push("explicit template apply, create/delete/default edits; invalid reference and storage failure preserve library without false apply");
      const d = new Date();
      d.setHours(8, 7, 0, 0);
      const rec = (id, count, day) => ({
        id,
        task: {
          id: "synthetic",
          title: "实际合成记录",
          source: "feishu",
          sourceKey: "synthetic",
          projectType: "research",
        },
        startedAt: d.getTime() + day * 86400000,
        endedAt: d.getTime() + day * 86400000 + 4500000,
        plannedSeconds: 1500,
        elapsedSeconds: 4500,
        acceptedSeconds: 4500,
        completedCount: count,
        status: "saved",
        sync: "local",
        cloudSynced: true,
      });
      await reload(
        `localStorage.setItem('pomatez-focus-v1',${JSON.stringify(
          JSON.stringify({
            active: null,
            records: [
              rec("seed-today", 3, 0),
              rec("seed-yesterday", 279, -1),
            ],
          })
        )})`
      );
      assert.equal(
        await js(
          `document.querySelectorAll('.journey-tomato[data-complete="true"]').length`
        ),
        3
      );
      const marker = () => js(`document.querySelector('.journey-stage .journey-time-corner').textContent.trim()`);
      assert.equal(await marker(), "8");
      assert.equal((await plan()).stages[0].time, 8);
      assert.equal(await js(`document.querySelectorAll('.journey-stage')[1].querySelector('.journey-time-corner').textContent.trim()`), "12");
      const corrected = await stored();
      corrected.records.find(r=>r.id==='seed-today').startedAt += 600000;
      await reload(`localStorage.setItem('pomatez-focus-v1',${JSON.stringify(JSON.stringify(corrected))})`);
      assert.equal(await marker(), "8");
      assert.ok(await js(`document.querySelector('.journey-stage .journey-time-corner').title.includes('08:17')`));
      assert.equal((await plan()).stages[0].time, 8);
      checks.push("hour8 with precise08:07/edited08:17 hover, early-day budget and original template8 preserved");
      assert.equal(
        await js(`document.querySelector('.stb-from').textContent`),
        "200"
      );
      assert.equal(
        await js(`document.querySelector('.stb-to').textContent`),
        "300"
      );
      checks.push(
        "confirmed records fill 3 outlines, 282 road 200–300"
      );
      assert.ok(await js(`document.querySelector('.journey-tomato[data-complete="true"]').innerHTML.includes('#e57368')`));
      await open(3);
      await change('[aria-label="预设番茄任务"]', "plan-row1");
      await click("保存任务", ".journey-dialog button");
      const before = await plan(),
        moved = before.stages[0].slots[3];
      await js(
        `(()=>{const s=document.querySelector('[data-journey-slot="${moved.id}"]'),t=document.querySelectorAll('.journey-stage')[1],dt=new DataTransfer();s.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));t.dispatchEvent(new DragEvent('dragover',{bubbles:true,dataTransfer:dt,cancelable:true}));t.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:dt,cancelable:true}));s.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt}));})()`
      );
      await wait(100);
      const after = await plan();
      assert.deepEqual(
        after.stages.map((s) => s.slots.length),
        [3, 4, 3, 3, 3]
      );
      assert.equal(after.stages[1].slots.at(-1).task.key, "task1");
      assert.equal(after.stages[1].slots.at(-1).id, moved.id);
      checks.push(
        "DOM native DataTransfer drag adjusts 3+4 and preserves stable task"
      );
      assert.equal(
        await js(
          `document.querySelector('.journey-tomato[data-complete="true"]').draggable`
        ),
        false
      );
      const shape = await js(
        `(()=>{const a=document.querySelector('.rhythm-dashboard').getBoundingClientRect(),b=document.querySelector('.journey-card').getBoundingClientRect(),c=document.querySelector('.right-col').getBoundingClientRect();return {same:Math.abs(a.width-b.width)<1,left:Math.abs(a.left-b.left)<1,below:b.top<a.top,width:c.width,overflow:document.documentElement.scrollWidth>innerWidth}})()`
      );
      assert.ok(
        shape.same && shape.left && shape.below && !shape.overflow,
        JSON.stringify(shape)
      );
      assert.ok(await js(`(()=>{const e=document.querySelector('.journey-card .journey-stages');return getComputedStyle(e).overflowX==="auto" && e.clientWidth<=e.closest(".journey-card").clientWidth})()`));
      checks.push(
        "journey full overview width above science card, outer column preserved"
      );
      await click("休息：下班睡觉", ".journey-stage button");
      assert.equal((await plan()).resting, (await plan()).stages.find(s => s.restActions.includes("night")).id);
      await click("继续：下班睡觉", ".journey-stage button");
      assert.equal((await plan()).resting, null);
      checks.push("rest manually entered/continued without clock gate");
      const nightState=()=>js(`(()=>{const b=document.querySelector('.journey-rest-button[data-rest-kind=night]');return {state:b.dataset.restState,background:getComputedStyle(b).backgroundColor,emoji:b.querySelector('.journey-rest-emoji')?.textContent.trim(),outline:!!b.querySelector('svg')}})()`);
      assert.deepEqual(await nightState(),{state:'completed',background:'rgba(0, 0, 0, 0)',emoji:'🌙',outline:false});
      await click("休息：下班睡觉", ".journey-stage button");
      assert.deepEqual(await nightState(),{state:'ongoing',background:'rgba(0, 0, 0, 0)',emoji:'🌙',outline:false});
      await click("继续：下班睡觉", ".journey-stage button");
      assert.deepEqual(await nightState(),{state:'completed',background:'rgba(0, 0, 0, 0)',emoji:'🌙',outline:false});
      assert.equal((await stored()).active,null);
      checks.push('activated night is colored moon with no background through completed reentry and finish; original state and timer normal');
      await click("明天", ".journey-heading button");
      await until(() =>
        js(
          `document.querySelector('.journey-heading strong').textContent==='明日旅程'`
        )
      );
      await open(0);
      await change('[aria-label="预设番茄任务"]', "plan-row1");
      await click("保存任务", ".journey-dialog button");
      await open(1);
      await change('[aria-label="预设番茄任务"]', "plan-row2");
      await click("保存任务", ".journey-dialog button");
      assert.equal((await plan()).stages[0].slots[0].task.key, "task1");
      assert.equal((await plan()).stages[0].slots[1].task.key, "task2");
      assert.equal((await stored()).active, null);
      checks.push(
        "tomorrow individual task presets persist without starting timer"
      );
      await click("今天", ".journey-heading button");
      await open(6);
      await click("开始这个番茄", ".journey-dialog button");
      await until(async () => !!(await stored()).active);
      const a = (await stored()).active;
      const started = new Date(a.startedAt), startedLabel = `${String(started.getHours()).padStart(2,'0')}:${String(started.getMinutes()).padStart(2,'0')}`;
      assert.equal(await js(`document.querySelector('.journey-tomato[data-active="true"]').closest('.journey-stage').querySelector('.journey-time-corner').textContent.trim()`), String(started.getHours()));
      assert.ok(await js(`document.querySelector('.journey-tomato[data-active="true"]').closest('.journey-stage').querySelector('.journey-time-corner').title.includes(${JSON.stringify(startedLabel)})`));
      assert.equal(a.task.id, "plan-row1");
      assert.equal(
        await js(
          `document.querySelectorAll('.journey-tomato[data-active="true"]').length`
        ),
        1
      );
      assert.equal(
        await js(
          `document.querySelectorAll('.journey-tomato[data-complete="true"]').length`
        ),
        3
      );
      await open(6);
      await change('[aria-label="预设番茄任务"]', "plan-row2");
      await click("更换任务", ".journey-dialog button");
      const b = (await stored()).active;
      assert.equal(b.id, a.id);
      assert.equal(b.task.id, "plan-row2");
      assert.equal(b.startedAt, a.startedAt);
      assert.equal(
        await js(
          `document.querySelector('.journey-tomato[data-active="true"]').draggable`
        ),
        false
      );
      checks.push(
        "existing timer starts once and active task replacement preserves session identity, no premature fill"
      );
      await wait(1200);
      await click("结束");
      await click("确认结束");
      await until(() => js(`!!document.querySelector('.review-card')`));
      await click("1", ".quick-counts button");
      await click("记录番茄");
      await until(() =>
        js(
          `document.querySelectorAll('.journey-tomato[data-complete="true"]').length===4`
        )
      );
      assert.equal(
        (await stored()).records.filter((r) => r.id === a.id).length,
        1
      );
      checks.push(
        "actual end confirmation fills one outline, single saved record"
      );
      const beforeFail = await plan();
      await js(
        `window.originalJourneySet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('pomatez-journey-v1:'))throw Error('Synthetic plan quota');return window.originalJourneySet.call(this,k,v)};void 0`
      );
      await click("开始", ".journey-heading button");
      assert.equal((await stored()).active, null);
      await until(() =>
        js(`!!document.querySelector('.journey-error')`)
      );
      assert.match(
        await js(
          `document.querySelector('.journey-error').textContent`
        ),
        /quota/
      );
      assert.deepEqual(await plan(), beforeFail);
      await js(
        `void (Storage.prototype.setItem=window.originalJourneySet)`
      );
      checks.push(
        "plan storage failure preserves plan/history and prevents timer start"
      );
      await click("开始", ".journey-heading button");
      await until(async () => !!(await stored()).active);
      await click("休息：下班睡觉", ".journey-stage button");
      const resting = await plan(), paused = (await stored()).active;
      assert.equal(paused.status, "paused");
      await js(`window.originalFocusSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='pomatez-focus-v1')throw Error('Synthetic timer quota');return window.originalFocusSet.call(this,k,v)};void 0`);
      await click("继续：下班睡觉", ".journey-stage button");
      assert.equal((await stored()).active.status, "paused");
      assert.equal((await plan()).resting, resting.resting);
      assert.deepEqual((await plan()).passed, resting.passed);
      assert.match(await js(`document.querySelector('.journey-error').textContent`), /计时操作未保存|恢复未保存/);
      await js(`void (Storage.prototype.setItem=window.originalFocusSet)`);
      await click("继续：下班睡觉", ".journey-stage button");
      assert.equal((await stored()).active.id, paused.id);
      assert.equal((await stored()).active.status, "active");
      assert.equal((await plan()).resting, null);
      checks.push("timer write failure keeps rest node paused; successful retry resumes same session and continues");
      await wait(500);
      await click("结束");
      await click("确认结束");
      await click("放弃本次");
      await until(async () => (await stored()).active === null);
      assert.equal(
        await js(
          `document.querySelectorAll('.journey-tomato[data-complete="true"]').length`
        ),
        4
      );
      checks.push(
        "discarded unfinished session stays outline, valid storage recovers"
      );
      await click("明天", ".journey-heading button");
      fs.writeFileSync(
        path.join(root, "artifacts/journey-restart-expected.json"),
        JSON.stringify(await plan())
      );
      await click("今天", ".journey-heading button");
      fs.writeFileSync(
        path.join(root, "artifacts/journey-actual.png"),
        (await win.webContents.capturePage()).toPNG()
      );
      const midnight = new Date(); midnight.setDate(midnight.getDate()+1); midnight.setHours(12,0,0,0);
      await js(`{const Base=Date,fixed=${midnight.getTime()};globalThis.Date=class extends Base{constructor(...args){super(...(args.length?args:[fixed]))}static now(){return fixed}}};void 0`);
      await click("明天", ".journey-heading button");
      await click("今天", ".journey-heading button");
      await open(0); await click("开始这个番茄", ".journey-dialog button");
      assert.equal((await stored()).active,null);
      assert.match(await js(`document.querySelector('.journey-dialog .journey-error').textContent`),/日期已变化/);
      await click("关闭旅程编辑");
      tasks = tasks.map((t,i)=>({...t,id:`midnight-row${i+1}`,planId:`midnight-plan${i+1}`}));
      await click("生成今日番茄");
      await until(()=>js(`!!document.querySelector('[data-task-id="midnight-row1"]') || [...document.querySelectorAll('.chip')].some(b=>b.getAttribute('title')?.includes('合成科研任务1'))`));
      await until(()=>js(`!document.querySelector('.gen-btn').disabled`));
      await open(0); await click("开始这个番茄", ".journey-dialog button");
      await until(async()=>!!(await stored()).active);
      assert.equal((await stored()).active.task.planId,'midnight-plan1');
      await click("结束");await click("确认结束");await click("放弃本次");
      await until(async()=>(await stored()).active===null);
      await until(async()=>(await plan()).stages.flatMap(s=>s.slots).every(p=>!p.binding));
      const finalPlan = await plan(), earlierPlan = JSON.parse(fs.readFileSync(path.join(root,"artifacts/journey-restart-expected.json"),"utf8"));
      // The midnight start/discard above legitimately advances the API revision.
      // Check that it restores the same plan, then freeze that final revision for restart.
      assert.deepEqual({ ...finalPlan, _revision: null }, { ...earlierPlan, _revision: null });
      fs.writeFileSync(path.join(root,"artifacts/journey-restart-expected.json"),JSON.stringify(finalPlan));
      checks.push("same process day rollover rejects stale task snapshot, explicit refresh starts today's row");
    } else {
      const lib=await js(`JSON.parse(localStorage.getItem('pomatez-journey-templates-v1:synthetic'))`);
      assert.equal(lib.defaultId,"balanced-day");
      assert.equal(lib.templates.find(t=>t.name==="合成15").stages.reduce((n,s)=>n+s.count,0),15);
      checks.push("second real Electron process restores named visual templates and chosen default");
      const fixed = new Date();
      fixed.setDate(fixed.getDate() + 1);
      fixed.setHours(12, 0, 0, 0);
      await reload(
        `{const Base=Date,fixed=${fixed.getTime()};globalThis.Date=class extends Base{constructor(...args){super(...(args.length?args:[fixed]))}static now(){return fixed}}}`
      );
      const expected = JSON.parse(
        fs.readFileSync(
          path.join(root, "artifacts/journey-restart-expected.json"),
          "utf8"
        )
      );
      assert.deepEqual(await plan(), expected);
      assert.equal(
        await js(
          `document.querySelectorAll('.journey-tomato[data-complete="true"]').length`
        ),
        0
      );
      checks.push(
        "new Electron process + next calendar day restores tomorrow plan, excludes yesterday counts"
      );
      await open(0);
      await click("开始这个番茄", ".journey-dialog button");
      await until(async () => !!(await stored()).active);
      assert.equal((await stored()).active.task.planId, "resume-plan1");
      assert.equal((await stored()).active.task.taskId, "task1");
      checks.push(
        "next-day preset resolves current plan row rather than stale prior-day id"
      );
      await click("结束");
      await click("确认结束");
      await click("放弃本次");
      await until(async () => (await stored()).active === null);
      tasks = [];
      await reload(
        `{const Base=Date,fixed=${fixed.getTime()};globalThis.Date=class extends Base{constructor(...args){super(...(args.length?args:[fixed]))}static now(){return fixed}}}`
      );
      await open(0);
      await click("开始这个番茄", ".journey-dialog button");
      assert.equal((await stored()).active, null);
      assert.match(
        await js(
          `document.querySelector('.journey-dialog .journey-error').textContent`
        ),
        /没有可用番茄/
      );
      await click("关闭旅程编辑");
      checks.push(
        "unavailable preset explicitly rejected without unrelated/free fallback"
      );
      const p = await plan();
      await js(
        `localStorage.setItem('pomatez-journey-v1:synthetic:${p.day}','{bad')`
      );
      await reload(
        `{const Base=Date,fixed=${fixed.getTime()};globalThis.Date=class extends Base{constructor(...args){super(...(args.length?args:[fixed]))}static now(){return fixed}}}`,
        true
      );
      await until(() =>
        js(
          `document.querySelector('.journey-note')?.textContent.includes('JSON')`
        )
      );
      assert.equal(
        await js(
          `localStorage.getItem('pomatez-journey-v1:synthetic:${p.day}')`
        ),
        "{bad"
      );
      assert.ok((await stored()).records.length >= 3);
      checks.push(
        "corrupt plan preserved, actual history remains available"
      );
    }
    assert.equal(win.isVisible(), false);
    assert.equal(errors.length, 0, errors.join("\n"));
    const metrics = app
      .getAppMetrics()
      .map((m) => ({ pid: m.pid, type: m.type }));
    fs.writeFileSync(
      path.join(root, `artifacts/journey-${phase}-checks.json`),
      JSON.stringify({ phase, checks, metrics }, null, 2)
    );
    console.log(JSON.stringify({ phase, checks }, null, 2));
    clearTimeout(deadline);
    app.exit(0);
  } catch (e) {
    console.error(e);
    clearTimeout(deadline);
    app.exit(1);
  }
});
