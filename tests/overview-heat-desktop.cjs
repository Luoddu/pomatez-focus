const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
if (
  process.env.POMATEZ_HEADLESS !== "1" ||
  !process.env.POMATEZ_PROFILE
)
  throw Error("Isolated hidden profile required");
const root = path.resolve(__dirname, "..");
require("../app/electron/build/main.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const geometry = [];
const deadline = setTimeout(() => app.exit(2), 45000);
const record = (
  day,
  hour,
  minute,
  seconds,
  count,
  status = "saved"
) => {
  const now = new Date(),
    start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      hour,
      minute
    ).getTime();
  return {
    id: `synthetic-${day}-${hour}-${minute}`,
    task: {
      id: "synthetic-task",
      title: "合成热力验收",
      source: "local",
    },
    startedAt: start,
    endedAt: start + seconds * 1000,
    plannedSeconds: seconds,
    acceptedSeconds: seconds,
    elapsedSeconds: seconds,
    completedCount: count,
    status,
    sync: "local",
  };
};
const records = [
  record(0, 9, 45, 1800, 1),
  record(-1, 9, 0, 1500, 8),
  record(0, 23, 30, 1500, 1),
];
records[0].task.projectType = "research";
records[1].task.title = "昨日回顾样例";
records[1].colorOverride = "research";
app
  .whenReady()
  .then(async () => {
    let win;
    for (let i = 0; i < 100; i++) {
      win = BrowserWindow.getAllWindows()[0];
      if (
        win &&
        !win.webContents.isLoadingMainFrame() &&
        win.webContents.getURL().startsWith("file:")
      )
        break;
      await wait(100);
    }
    assert.ok(win);
    const errors = [];
    win.webContents.on("console-message", (_event, level, message) => {
      if (level >= 3) errors.push(message);
    });
    const js = (code) => win.webContents.executeJavaScript(code, true);
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Page.enable");
    const seed = await win.webContents.debugger.sendCommand(
      "Page.addScriptToEvaluateOnNewDocument",
      {
        source: `localStorage.setItem('pomatez-focus-v1',${JSON.stringify(
          JSON.stringify({
            active: record(0, 8, 0, 1500, 9, "paused"),
            records,
          })
        )})`,
      }
    );
    const loaded = new Promise((r) =>
      win.webContents.once("did-finish-load", r)
    );
    win.webContents.reload();
    await loaded;
    await wait(500);
    await win.webContents.debugger.sendCommand(
      "Page.removeScriptToEvaluateOnNewDocument",
      { identifier: seed.identifier }
    );
    win.webContents.debugger.detach();
    const data = await js(`(()=>{
    const cells=[...document.querySelectorAll('.today-heatmap-cell')];
    return { stats:[...document.querySelectorAll('.overview-metric')].map(e=>e.dataset.stat),
      legend:!!document.querySelector('.holiday-legend'),
      quotaText:document.querySelector('.rest-card').textContent.includes('今日额度'),
      cells:cells.map(e=>({slot:Number(e.dataset.slot),count:Number(e.dataset.count),title:e.title})),
      calendar:document.querySelectorAll('.hm-grid .hm-cell').length,
      health:!!document.querySelector('.rest-ring .rest-health[role="status"]'),
      hiddenLabel:getComputedStyle(document.querySelector('.rest-health-label')).clipPath };
  })()`);
    assert.deepEqual(data.stats, ["今日番茄", "本周科研番茄", "本月科研番茄", "科研番茄 / 总番茄"]);
    assert.deepEqual(await js("[...document.querySelectorAll('.overview-metric:has(.metric-ratio)')].map(e=>e.title)"),["9 / 10"]);
    const yesterday = new Date(records[1].startedAt).toLocaleDateString('sv-SE');
    await js(`document.querySelector('[data-day="${yesterday}"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
    assert.deepEqual(await js("[...document.querySelectorAll('[role=dialog] .r-task')].map(e=>e.textContent)"),["昨日回顾样例"]);
    assert.match(await js("document.querySelector('.calendar-review-summary').textContent"),/科研 8 个/);
    await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
    assert.equal(await js("document.activeElement.dataset.day"),yesterday);
    await js("document.querySelector('.hm-cell.today').click()");
    assert.deepEqual(await js("[...document.querySelectorAll('[role=dialog] .r-task')].map(e=>e.textContent)"),["合成热力验收","合成热力验收"]);
    await js("document.querySelector('[role=dialog] button').click()");
    assert.equal(data.legend, false);
    assert.equal(data.quotaText, false);
    assert.equal(data.health, true);
    assert.equal(data.hiddenLabel, "inset(50%)");
    assert.ok(data.calendar >= 16 * 7);
    checks.push(
      "today overview remains, total cards/legend/footer removed, accessible ring status retained"
    );
    assert.equal(data.cells.length, 48);
    assert.equal(data.cells[19].count, 0.5);
    assert.equal(data.cells[20].count, 0.5);
    assert.equal(data.cells[47].count, 1);
    assert.equal(
      data.cells.reduce((s, c) => s + c.count, 0),
      2
    );
    assert.equal(data.cells[16].count, 0);
    assert.equal(data.cells[18].count, 0);
    assert.equal(data.cells[19].title, "09:30–10:00 · 0.5 个番茄");
    assert.equal(data.cells[47].title, "23:30–24:00 · 1 个番茄");
    checks.push(
      "48 half-hours use existing weighted counts, yesterday/unfinished excluded, late night and tooltip valid"
    );
    const viewport = await js(
      `(()=>{const v=document.querySelector('.today-heatmap-viewport');const r=v.getBoundingClientRect();const a=document.querySelector('[data-slot="16"]').getBoundingClientRect(),z=document.querySelector('[data-slot="0"]').getBoundingClientRect();return {top:v.scrollTop,height:v.clientHeight,scroll:v.scrollHeight,firstVisible:a.top>=r.top-2,zeroHidden:z.bottom<r.top,allEarlyHidden:[...document.querySelectorAll(".today-heatmap-cell")].slice(0,16).every(e=>e.getBoundingClientRect().bottom<=r.top+0.5),allDayVisible:[...document.querySelectorAll(".today-heatmap-cell")].slice(16).every(e=>{const c=e.getBoundingClientRect();return c.top>=r.top-0.5&&c.bottom<=r.bottom+0.5})}})()`
    );
    assert.ok(
      viewport.top > 40 &&
        viewport.scroll > viewport.height &&
        viewport.firstVisible &&
        viewport.zeroHidden &&
        viewport.allEarlyHidden &&
        viewport.allDayVisible,
      JSON.stringify(viewport)
    );
    assert.equal(
      await js(
        `getComputedStyle(document.querySelector('.today-heatmap-viewport')).overflowY`
      ),
      "auto"
    );
    await js(
      `document.querySelector('.today-heatmap-viewport').scrollTop=0`
    );
    assert.equal(
      await js(
        `document.querySelector('.today-heatmap-viewport').scrollTop`
      ),
      0
    );
    assert.equal(
      await js(
        `document.querySelectorAll('.today-heatmap-cell').length`
      ),
      48
    );
    checks.push(
      "default 8-24 native overflow viewport preserves all midnight cells on scrolling"
    );
    const scroll = await js(`(() => {
      const grid=document.querySelector('.hm-scroll'), heat=document.querySelector('.today-heatmap-viewport');
      const original=grid.style.width, offset=grid.scrollLeft;
      const wheel=(delta,extra={}) => {
        const event=new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:delta,...extra});
        grid.dispatchEvent(event);
        return event.defaultPrevented;
      };
      grid.style.width='100px'; grid.scrollLeft=0;
      const moved=wheel(2,{deltaMode:1}) && grid.scrollLeft===32;
      const movedBack=wheel(-32) && grid.scrollLeft===0;
      const released=!wheel(-24) && !wheel(10,{ctrlKey:true}) && !wheel(10,{deltaX:8});
      grid.style.width=original; grid.scrollLeft=offset;
      return [getComputedStyle(grid).scrollbarWidth,getComputedStyle(heat).scrollbarWidth,moved,movedBack,released];
    })()`);
    assert.deepEqual(scroll,['none','none',true,true,true]);
    assert.equal(await js(`document.querySelector('.today-heatmap-viewport').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:-32}))`),true);
    checks.push('hidden scrollbars; horizontal wheel scrolls and releases at the edge, vertical wheel remains native');
    for (const [width, height] of [
      [1040, 800],
      [1080, 1840],
      [1440, 1000],
    ]) {
      win.setContentSize(width, height);
      // A hidden Windows renderer can retain its previous viewport after a
      // native resize. Reload at the actual new native size before measuring.
      const resized = new Promise((r) =>
        win.webContents.once("did-finish-load", r)
      );
      win.webContents.reload();
      await resized;
      await wait(250);
      const contentSize = win.getContentSize();
      assert.ok(
        Math.abs(contentSize[0] - width) <= 2 &&
          Math.abs(contentSize[1] - height) <= 2,
        JSON.stringify(contentSize)
      );
      const bounds = await js(`(()=>{
      const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
      const side=document.querySelector('.right-col');
      return {width:innerWidth,height:innerHeight,side:rect('.right-col'),layout:getComputedStyle(document.querySelector('.content')).flexDirection,
        records:rect('.records-section'),calendar:rect('.heatmap'),scroll:rect('.hm-scroll'),today:rect('.today-heatmap'),ring:rect('.rest-ring'),dot:rect('.rest-health'),
        overflow:side.scrollWidth>side.clientWidth+2};
    })()`);
      assert.ok(
        Math.abs(bounds.width - width) <= 2 &&
          Math.abs(bounds.height - height) <= 2,
        JSON.stringify({ expected: [width, height], bounds })
      );
      assert.equal(
        bounds.layout,
        width > height ? "row" : "column",
        JSON.stringify(bounds)
      );
      assert.equal(bounds.overflow, false, JSON.stringify(bounds));
      const calendarFit=await js(`(()=>{
        const view=document.querySelector('.hm-scroll'), before=view.scrollLeft;
        const marks=[...view.querySelectorAll('.hm-dow')].filter(n=>n.textContent);
        const visible=()=>{
          const left=view.getBoundingClientRect().left;
          return marks.every(n=>{const ink=document.createRange();ink.selectNodeContents(n);
            const r=ink.getBoundingClientRect();return r.left>=left-.5 && r.right<=left+n.clientWidth+1;});
        };
        const originalWidth=view.style.width;view.style.width="160px";
        view.scrollLeft=0;const start=visible();view.scrollLeft=view.scrollWidth;
        const end=view.scrollLeft>0 && visible();view.style.width=originalWidth;view.scrollLeft=before;
        return [marks.map(n=>n.textContent).join(''),start,end,
          document.querySelector('.today-heatmap-cell').offsetWidth,getComputedStyle(document.querySelector('.heatmap-content')).columnGap];
      })()`);
      assert.deepEqual(calendarFit,['一三五日',true,true,12,'5px']);
      assert.ok(
        bounds.today.right <= bounds.calendar.right - 8,
        JSON.stringify(bounds)
      );
      assert.ok(
        Math.abs(bounds.today.left - bounds.scroll.right - 5) < 0.01,
        JSON.stringify(bounds)
      );
      assert.ok(
        bounds.today.left >= bounds.side.left &&
          bounds.today.right <= bounds.side.right,
        JSON.stringify(bounds)
      );
      assert.ok(
        bounds.dot.left >= bounds.ring.left &&
          bounds.dot.left < bounds.ring.left + 20,
        JSON.stringify(bounds)
      );
      assert.ok(
        bounds.dot.top >= bounds.ring.top &&
          bounds.dot.top < bounds.ring.top + 20,
        JSON.stringify(bounds)
      );
      if (width > height)
        assert.equal(
          Math.round(bounds.side.width),
          380,
          JSON.stringify(bounds)
        );
      if (width > height) {
        assert.ok(bounds.calendar.height < 190, JSON.stringify(bounds));
        assert.ok(
          bounds.records.top >= bounds.calendar.bottom &&
            bounds.records.top - bounds.calendar.bottom < 80,
          JSON.stringify(bounds)
        );
      }
      geometry.push(bounds);
      checks.push(
        `same column proportions, internal calendar/today fit and status top-left at ${width}×${height}`
      );
    }
    assert.equal(win.isVisible(), false);
    fs.writeFileSync(
      path.join(root, "artifacts/overview-heat-preview.png"),
      (await win.capturePage()).toPNG()
    );
    const { restMonitor } = require("../app/electron/build/main.js");
    const snapshot = restMonitor.snapshot();
    for (const [status, message] of [
      ["recording", "本机记录 · 每 30 秒更新"],
      [
        "recording",
        "额度设置读取失败或未保存，请重新保存设置以恢复督促",
      ],
      [
        "interrupted",
        "采集已中断：请确认 ActivityWatch 与 Edge 扩展运行中",
      ],
    ]) {
      win.webContents.send("focus:rest-state", {
        ...snapshot,
        status,
        message,
      });
      await wait(100);
      const health = await js(
        `(()=>{const e=document.querySelector('.rest-health');return {title:e.title,text:e.textContent,interrupted:e.classList.contains('interrupted')}})()`
      );
      assert.ok(health.title.includes(message));
      assert.ok(health.text.includes(message));
      assert.equal(health.interrupted, status !== "recording");
    }
    checks.push(
      "healthy/storage failure/disconnection messages remain available on the compact status point"
    );
    assert.deepEqual(errors, []);
    fs.writeFileSync(
      path.join(root, "artifacts/overview-heat-test.json"),
      JSON.stringify(
        { passed: checks.length, checks, data, geometry },
        null,
        2
      )
    );
    console.log(JSON.stringify({ passed: checks.length, checks }));
    clearTimeout(deadline);
    app.quit();
  })
  .catch((e) => {
    console.error(e.stack);
    clearTimeout(deadline);
    app.exit(1);
  });
