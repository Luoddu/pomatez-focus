// Desktop window/tray lifecycle adapted from Pomatez v1.11.0.
import {
  app,
  BrowserWindow,
  ipcMain,
  clipboard,
  nativeImage,
  Menu,
  Tray,
  shell,
  powerMonitor,
  screen,
  dialog,
} from "electron";
import path from "path";
import fs from "fs";
import { FocusService } from "./focus/service";
import { logSyncOperation } from "./focus/syncDiagnostics";
import { FocusUpdater } from "./focus/updater";
import { LocalUpdate } from "./focus/localUpdate";
import { ActivityWatchRest, validSettings } from "./focus/activitywatch";
import { ActivityWatchRuntime } from "./focus/activitywatchRuntime";
import { RestReminderWindow } from "./focus/restReminderWindow";
import {SharedEntertainment} from "./focus/sharedEntertainment";
import { BrowserControl, FarmPresence, validBrowserPolicy } from "./focus/browserControl";
import { JourneyGateway } from "./focus/journeyGateway";
import { SleepStore } from "./focus/sleep";
import { HealthStore } from "./focus/health";
import { StartupSettings, startsInTray } from "./focus/startup";
import {GameGuard,GAME_EXECUTABLES} from './focus/strict-supervision/gameGuard';
import {BedtimeReminder} from './focus/strict-supervision/bedtime';
const startInTray=startsInTray(process.argv);
const startupSettings=new StartupSettings(app,{platform:process.platform,packaged:app.isPackaged,executable:process.execPath,portable:!!process.env.PORTABLE_EXECUTABLE_FILE});
const headless = process.env.POMATEZ_HEADLESS === "1";
// Unattended tests must never play timer/reminder sounds on the user's desktop.
// Set both Chromium's startup switch and the public per-contents audio mute.
if (headless) {
  app.commandLine.appendSwitch("mute-audio");
  app.on("web-contents-created", (_event, contents) => contents.setAudioMuted(true));
}
app.setName("Pomatez Focus");
app.setPath(
  "userData",
  process.env.POMATEZ_PROFILE ||
    path.join(app.getPath("appData"), "pomatez-focus")
);
app.setAppUserModelId("io.github.luoddu.pomatezfocus");
// 合成提示音需在无人值守的到点时刻也能出声（无媒体文件，仅 Web Audio）
app.commandLine.appendSwitch(
  "autoplay-policy",
  "no-user-gesture-required"
);
const journeyArg = process.argv.indexOf('--journey-api');
const journeyRequestId = journeyArg >= 0 ? process.argv[journeyArg+1] : null;
const single = app.requestSingleInstanceLock(journeyArg>=0?{journeyRequestId}:{});
let win: BrowserWindow | null = null,
  tray: Tray | null = null,
  quitting = false,
  farmReady = false;
const service = new FocusService();
export const sleepStore = new SleepStore(app.getPath('userData'));
const healthStore = new HealthStore(app.getPath('userData'));
function healthRequest(q:any) {
  const result=healthStore.handle(q);
  if(result.ok && q.op!=='read' && win && !win.isDestroyed()) win.webContents.send('focus:health-changed');
  return result;
}
export const journeyGateway = new JourneyGateway(app.getPath('userData'), request => {
  if (request.request?.scope === 'health') { journeyGateway.complete({ticket:request.ticket,response:healthRequest(request.request)}); return; }
  if (request.request?.scope === 'sleep') { journeyGateway.complete({ ticket: request.ticket, response: sleepStore.handle(request.request) }); return; }
  if(!win || win.isDestroyed() || !farmReady) throw Error('Farm unavailable');
  win.webContents.send('focus:journey-request',request);
});
// 生成进度：真实阶段事件从 service 转发到渲染层（窗口未就绪时丢弃即可，
// 渲染层的初始「正在连接飞书…」不依赖该通道）
service.onGenerateProgress = (p) =>
  win?.webContents.send("focus:generate-progress", p);
const show = () => {
  if (!headless && win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
};
export const sharedEntertainment=new SharedEntertainment(app.getPath("userData"));
export const browserControl = new BrowserControl(app.getPath("userData"), __dirname);
const gameDirectories=[path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Steam','steamapps','common'),path.join(process.env.ProgramFiles||'C:\\Program Files','Epic Games'),...browserControl.strict.directories];
export const gameGuard=new GameGuard(()=>browserControl.strict.enabled,{executables:GAME_EXECUTABLES,directories:gameDirectories});
export const bedtime=new BedtimeReminder(app.getPath('userData'),()=>browserControl.strict.enabled,async()=>{
  if(headless)return;
  show();shell.beep();
  if(!win||win.isDestroyed())throw Error('Farm unavailable');
  const pinned=win.isAlwaysOnTop();win.setAlwaysOnTop(true);
  try{await dialog.showMessageBox(win,{type:'warning',title:'23:00 收工提醒',message:'请保存所有工作，准备下线',detail:'23:00结束工作，23:30准备睡觉。明早7:30或8:00起床，8:30回到办公室。\n请逐个确认文档已保存；农场不会自动关闭工作软件。',buttons:['已确认，去保存工作'],noLink:true});}
  finally{if(win&&!win.isDestroyed())win.setAlwaysOnTop(pinned);}
});
export const farmPresence = new FarmPresence(() => win, headless);
const publishRest = (state: ReturnType<ActivityWatchRest["snapshot"]>) => {
  const local=browserControl.focusLock.snapshot(state);
  const eligible=!local.enabled||(local.reached&&local.fresh&&!local.quotaSpent&&!local.error);
  void sharedEntertainment.tick(state,eligible,browserControl.policy.mode==='cooldown');
  const shared=sharedEntertainment.snapshot();
  const browser = browserControl.publish(state,shared);
  farmPresence.update(browser.focusLock.enabled?{...state,settings:{...state.settings,supervise:browser.focusLock.blocked}}:state,browser.policy);
  const next={...state,sharedEntertainment:shared,browserControl:browser,strictSupervision:{enabled:browserControl.strict.enabled,directories:browserControl.strict.directories.length,error:browserControl.strict.error,games:{...gameGuard.status},bedtimeError:bedtime.error}};
  if(win && !win.isDestroyed()) win.webContents.send("focus:rest-state",next);
  if(!quitting && farmReady) restPopup.update(browser.focusLock.enabled?{...next,settings:{...next.settings,supervise:false}}:next);
  return next;
};
export const restPopup = new RestReminderWindow(__dirname, headless,
  request => {
    if (!win || win.isDestroyed() || win.webContents.isLoadingMainFrame()) throw Error("Farm unavailable");
    win.webContents.send("focus:rest-action", request);
  },
  (key, action) => {
    restMonitor.acknowledge(key);
    if (action === "sleep" || action === "gym") win?.hide(); else show();
  },
  key => restMonitor.acknowledge(key)
);
export const restMonitor = new ActivityWatchRest(
  app.getPath("userData"),
  (state) => { publishRest(state); }
);
let restRuntimePaused = false;
export const awRuntime = new ActivityWatchRuntime({ allowed: () => !quitting && !restRuntimePaused });
const ensureRestRuntime = async () => {
  if (!headless) await awRuntime.ensure();
};
const handler = (name: string, fn: (value: any) => any) =>
  ipcMain.handle(`focus:${name}`, async (event, value) => {
    if (
      !win ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame
    )
      throw new Error("Untrusted sender");
    const directory = app.getPath("userData");
    logSyncOperation(directory,name,"start",value?.id);
    try {
      const result = await fn(value);
      logSyncOperation(directory,name,"ok",value?.id);
      return { ok: true, value: result };
    } catch (e: any) {
      logSyncOperation(directory,name,"failed",value?.id,e);
      return { ok: false, error: e.message || "操作失败" };
    }
  });
if (!single || journeyArg>=0) app.quit();
else {
  // Native roles preserve Command+C/V/Q on macOS; Windows keeps its existing UI.
  Menu.setApplicationMenu(
    process.platform === "darwin"
      ? Menu.buildFromTemplate([
          { role: "appMenu" },
          { role: "editMenu" },
          { role: "windowMenu" },
        ])
      : null
  );
  app.on("second-instance", (_event, argv, _cwd, data:any) => {
    const at=argv.indexOf('--journey-api');
    if(at>=0 || data?.journeyRequestId!==undefined) { void journeyGateway.dispatch(data?.journeyRequestId ?? argv[at+1]); return; }
    if(!startsInTray(argv))show();
  });
  app
    .whenReady()
    .then(async () => {
      const area = screen.getPrimaryDisplay().workAreaSize;
      const portrait = area.height > area.width;
      // Portrait monitors get a taller, narrower window and lower minimums so
      // half-screen tiling stays usable; landscape behavior is unchanged.
      const expandedMinWidth = portrait ? 600 : 760;
      const expandedMinHeight = portrait ? 520 : 580;
      let compactMode = false;
      let expandedBounds: Electron.Rectangle | null = null;
      let expandedMaximized = false;
      win = new BrowserWindow({
        width: portrait
          ? Math.min(920, area.width)
          : Math.min(1040, area.width),
        height: portrait
          ? Math.min(1500, area.height)
          : Math.min(800, area.height),
        minWidth: expandedMinWidth,
        minHeight: expandedMinHeight,
        resizable: true,
        maximizable: true,
        minimizable: true,
        show: false,
        frame: true,
        alwaysOnTop: false,
        backgroundColor: "#f8faff",
        icon: path.join(
          __dirname,
          process.platform === "darwin"
            ? "assets/logo-dark@2x.png"
            : "assets/logo-dark.ico"
        ),
        webPreferences: {
          preload: path.join(__dirname, "preload.js"),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      win.webContents.session.setPermissionRequestHandler(
        (_web, _permission, callback) => callback(false)
      );
      win.webContents.session.setPermissionCheckHandler(() => false);
      win.webContents.session.on("will-download", (_event, item) => {
        if (!item.getURL().startsWith("blob:file:")) {
          item.cancel();
          return;
        }
        const file = path.join(
          app.getPath("downloads"),
          `focus-records-${Date.now()}.json`
        );
        if (fs.existsSync(file)) {
          item.cancel();
          return;
        }
        item.setSavePath(file);
      });
      handler('calendarNotes', () => require('./assets/calendar-notes.cjs').read(app.getPath('userData')));
      handler('captureShareTile', async () => {
        const contents = win!.webContents;
        const rect = await contents.executeJavaScript(`(()=>{const stage=document.getElementById('farm-share-capture');
          if (!stage || !stage.querySelector('.farm-share-paper')) return null;
          const r=stage.getBoundingClientRect(); if(r.left!==0 || r.top!==0 || r.width>innerWidth || r.height>innerHeight)return null;
          return {x:0,y:0,width:Math.floor(r.width),height:Math.floor(r.height)};})()`);
        if (!rect || rect.width<200 || rect.width>4096 || rect.height<1 || rect.height>4000) throw Error('分享区域不可用');
        const zoom=contents.getZoomFactor();
        const dip={x:0,y:0,width:Math.floor(rect.width*zoom),height:Math.floor(rect.height*zoom)};
        const image=await contents.capturePage(dip,{stayHidden:true,stayAwake:true});
        if(contents.getZoomFactor()!==zoom)throw Error('窗口缩放已变化，请重新生成');
        if(image.isEmpty())throw Error('分享区域截图为空');
        return image.toDataURL();
      });
      handler('exportShare',async value=>{
        if (!value || !['copy','save'].includes(value.action) || typeof value.png!=='string' ||
            value.png.length>20000000 || !value.png.startsWith('data:image/png;base64,'))throw Error('无效分享图');
        const image=nativeImage.createFromDataURL(value.png);
        if(image.isEmpty())throw Error('分享图无法读取');
        if(value.action==='copy'){clipboard.writeImage(image);return true;}
        const result=await dialog.showSaveDialog(win!,{title:'保存番茄近况',defaultPath:'番茄近况-'+new Date().toLocaleDateString('sv-SE')+'.png',filters:[{name:'PNG 图片',extensions:['png']}]});
        if(result.canceled || !result.filePath)return false;
        if(path.extname(result.filePath).toLowerCase()!=='.png')throw Error('请选择 PNG 文件名');
        await fs.promises.writeFile(result.filePath,image.toPNG());return true;
      });
      handler("status", () => service.status());
      handler('healthRequest', value => healthRequest({...value,protocol:1,scope:'health'}));
      handler('sleepRequest', value => {
        if(!value || typeof value!=='object' || !['read','stats','goals','set_goals'].includes(value.op)) throw Error('无效作息请求');
        return sleepStore.handle({...value,protocol:1,scope:'sleep',requestId:require('crypto').randomUUID()});
      });
      handler('journeyResult', value => journeyGateway.complete(value));
      handler("configure", (value) => service.configure(value));
      handler("today", () => service.today());
      handler("generateToday", () => service.generateToday());
      handler("adjustToday", (value) => service.adjustToday(value));
      handler("removePlan", (value) => service.removePlan(value));
      handler("projects", () => service.projects());
      handler("homeTaskCatalog", () => service.homeTaskCatalog());
      handler("taskProjects", (value) => service.taskProjects(value));
      handler("updateTaskProject", (value) => service.updateTaskProject(value));
      handler("createQuickTask", (value) =>
        service.createQuickTask(value)
      );
      handler("correctRecord", (value) => service.correctRecord(value));
      handler("recolorRecord", (value) => service.recolorRecord(value));
      handler("dailyReviews", () => service.dailyReviews());
      handler("completeToday", (value) => service.completeToday(value));
      handler("setup", () => service.setup());
      handler("sync", (value) => service.sync(value));
      handler("history", (force) => service.history(force===true));
      handler("classifyHistory", () => service.classifyHistory());
      handler("archiveHistory", (value) =>
        service.archiveHistory(value)
      );
      handler("journal", () => service.journal());
      handler("startupStatus", () => startupSettings.status());
      handler("startupSet", (value) => startupSettings.configure(value));
      handler("readPreferences", (value) => service.readPreferences(value));
      handler("savePreference", (value) => service.savePreference(value));
      handler("applyDevicePreference", (value) => {
        if (!value || value.sourceKey !== service.status().sourceKey) throw Error("飞书来源已切换");
        const canonical=(v:any)=>JSON.stringify(v,Object.keys(v||{}).sort());
        if(value.key === "rest"){
          if(canonical(restMonitor.snapshot().settings)!==canonical(value.expected))throw Error("本机休息规则已变化");
          const next=validSettings(value.value);browserControl.focusLock.guardSettings(next,restMonitor.snapshot());return restMonitor.configure(next);
        }
        if(value.key === "browser"){
          if(canonical(browserControl.policy)!==canonical(value.expected))throw Error("本机干预规则已变化");
          const reply=browserControl.configure(validBrowserPolicy(value.value),restMonitor.snapshot());publishRest(restMonitor.snapshot());return reply;
        }
        throw Error("不支持的设备偏好");
      });
      handler("sharedConfigure", async value=>{if(!browserControl.snapshot().sharedCapable)throw Error("请先更新浏览器配套并打开B站确认连接，再启用共享");await sharedEntertainment.configure(value);return publishRest(restMonitor.snapshot());});
      handler("sharedStatistics",value=>sharedEntertainment.statistics(value));
      handler("sharedRelease",async()=>{
        const local=browserControl.focusLock.snapshot(restMonitor.snapshot());
        if(local.enabled)browserControl.focusLock.release(restMonitor.snapshot());
        await sharedEntertainment.action('release');return publishRest(restMonitor.snapshot());
      });
      handler("restState", () => publishRest(restMonitor.snapshot()));
      handler('strictEnable',()=>{
        if(process.platform!=='win32')throw Error('严格游戏拦截目前支持Windows');
        if(!browserControl.snapshot().strictCapable)throw Error('请先更新并重新加载浏览器配套，再打开B站或小红书完成严格模式连接');
        browserControl.strict.enable();
        restMonitor.configure({...restMonitor.snapshot().settings,supervise:true,pomodoroGoal:12,quotaMinutes:15});
        if(!headless){gameGuard.start();bedtime.start();}
        return publishRest(restMonitor.snapshot());
      });
      handler('strictAddGame',async()=>{
        if(headless||!win)throw Error('静默测试不得选择个人游戏目录');
        const result=await dialog.showOpenDialog(win,{title:'选择具体游戏目录（目录内程序将被限制）',properties:['openDirectory']});
        if(!result.canceled&&result.filePaths.length===1){
          const selected=browserControl.strict.addDirectory(result.filePaths[0],[process.env.SystemRoot||'C:\\Windows',process.env.ProgramFiles||'C:\\Program Files',process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)',app.getPath('home'),app.getPath('desktop'),app.getPath('documents'),app.getPath('userData')],[process.env.SystemRoot||'C:\\Windows',path.dirname(process.execPath),app.getPath('userData')]);
          if(!gameDirectories.includes(selected))gameDirectories.push(selected);
        }
        return publishRest(restMonitor.snapshot());
      });
      handler("browserConfigure", value => { browserControl.configure(value,restMonitor.snapshot()); return publishRest(restMonitor.snapshot()); });
      handler("focusLockConfigure", value => {
        const current=browserControl.snapshot();
        if(value?.enabled&&!current.focusLock.enabled&&!current.focusLockCapable)throw Error("请先更新并连接浏览器配套，再开启每日专注锁");
        browserControl.focusLock.configure(value,restMonitor.snapshot());return publishRest(restMonitor.snapshot());
      });
      handler("focusLockRelease", async () => {browserControl.focusLock.release(restMonitor.snapshot());if(sharedEntertainment.snapshot().enabled)await sharedEntertainment.action("release");return publishRest(restMonitor.snapshot());});
      handler("focusLockResume", async () => {if(sharedEntertainment.snapshot().enabled)await sharedEntertainment.action("resume");browserControl.focusLock.resume(restMonitor.snapshot());return publishRest(restMonitor.snapshot());});
      handler("browserSetup", async () => {
        if(headless) throw Error("静默测试不得安装真实浏览器配套");
        const result=await browserControl.install(process.execPath);
        await shell.openPath(result.directory);
        return result;
      });
      handler("restRefresh", async () => {
        let failure: Error | null = null;
        try { await ensureRestRuntime(); } catch (error: any) { failure = error; }
        if (quitting || restRuntimePaused) throw Error("检测已暂停，恢复后再刷新");
        const state = await restMonitor.refreshNow();
        if (failure && state.status !== "recording") throw failure;
        return {...state,browserControl:browserControl.snapshot()};
      });
      handler("restSettings", (value) => {const next=validSettings(value);browserControl.focusLock.guardSettings(next,restMonitor.snapshot());return restMonitor.configure(next);});
      handler("restProgress", (value) => restMonitor.reportProgress(value));
      handler("restStatistics", (value) => restMonitor.statistics(value));
      handler("restAcknowledge", (value) => restMonitor.acknowledge(value));
      handler("restActionResult", (value) => restPopup.complete(value));
      ipcMain.handle("rest-reminder:state", event => {
        if (!restPopup.owns(event)) throw Error("Untrusted sender");
        return restPopup.snapshot();
      });
      ipcMain.handle("rest-reminder:act", (event, value) => {
        if (!restPopup.owns(event)) throw Error("Untrusted sender");
        return restPopup.act(value);
      });
      win.webContents.on("render-process-gone", () => { farmReady = false; restPopup.close(); });
      win.webContents.on("did-start-loading", () => { farmReady = false; restPopup.close(); });
      win.webContents.on("did-finish-load", () => {
        farmReady = true;
        if (!quitting) publishRest(restMonitor.snapshot());
      });
      handler("saveJournal", (value) => service.saveJournal(value));
      handler("backupHistory", (value) => service.backupHistory(value));
      const installUpdate = async () => {
        if (updater.status().phase !== "downloaded")
          return updater.status();
        const snapshot = await win!.webContents
          .executeJavaScript(`(() => {
          const value = JSON.parse(localStorage.getItem('pomatez-focus-v1') || '{}');
          if (value.active) return null;
          document.documentElement.inert = true;
          return value;
        })()`);
        if (!snapshot) {
          updater.defer();
          return updater.status();
        }
        try {
          const backups = path.join(app.getPath("userData"), "backups");
          fs.mkdirSync(backups, { recursive: true });
          fs.writeFileSync(
            path.join(backups, `before-update-${Date.now()}.json`),
            JSON.stringify(snapshot),
            { flag: "wx" }
          );
          updater.install();
        } finally {
          if (
            updater.status().phase !== "installing" &&
            win &&
            !win.isDestroyed()
          )
            await win.webContents.executeJavaScript(
              "document.documentElement.inert = false"
            );
        }
        return updater.status();
      };
      const updater = new FocusUpdater(
        (state) => {
          if (win && !win.isDestroyed())
            win.webContents.send("focus:update-state", {...state,localUpdate:localUpdates.snapshot()});
        },
        async () => {
          await installUpdate();
        }
      );
      const localUpdates=new LocalUpdate(app.getPath("userData"),app.getVersion());
      let restarting=false;
      handler("restartApp",async()=>{
        if(restarting)return {restarting:true};
        restarting=true;let served:Awaited<ReturnType<LocalUpdate["serve"]>>|undefined,localPrepared=false;
        const freeze=async()=>win!.webContents.executeJavaScript(`(()=>{const s=JSON.parse(localStorage.getItem('pomatez-focus-v1')||'{"active":null,"records":[]}');if(!Array.isArray(s.records)||s.active&&!['paused','review'].includes(s.active.status))throw Error('请先暂停并保存当前计时');document.documentElement.inert=true;return s;})()`);
        try{
          await freeze();
          if(localUpdates.snapshot().error)throw Error(localUpdates.snapshot().error);
          if(localUpdates.snapshot().available){
            if(process.platform!=="win32")throw Error("本地安装更新仅支持Windows");
            served=await localUpdates.serve();await updater.prepareLocal(served.url,served.version);localPrepared=true;await served.close();served=undefined;
          }
          const snapshot=await freeze(),backups=path.join(app.getPath("userData"),"backups");
          fs.mkdirSync(backups,{recursive:true});fs.writeFileSync(path.join(backups,`before-restart-${Date.now()}.json`),JSON.stringify(snapshot),{flag:"wx",mode:0o600});
          if(localPrepared&&updater.status().local&&updater.status().phase==="downloaded")updater.install();
          else{app.relaunch();app.quit();}
          return {restarting:true};
        }catch(error){
          if(served)await served.close();restarting=false;
          if(win&&!win.isDestroyed())await win.webContents.executeJavaScript("document.documentElement.inert=false");
          throw error;
        }
      });
      handler("updateStatus", () => ({...updater.status(),localUpdate:localUpdates.snapshot()}));
      handler("checkUpdate", async() => {await updater.check();return {...updater.status(),localUpdate:localUpdates.snapshot()};});
      handler("downloadUpdate", async() => {await updater.download();return {...updater.status(),localUpdate:localUpdates.snapshot()};});
      handler("installUpdate", async() => {await installUpdate();return {...updater.status(),localUpdate:localUpdates.snapshot()};});
      handler("windowState", () => ({
        compact: compactMode,
        pinned: win!.isAlwaysOnTop(),
      }));
      handler("windowMode", (value) => {
        if (
          typeof value?.compact !== "boolean" ||
          typeof value?.pinned !== "boolean"
        )
          throw new Error("Invalid window mode");
        // Expanded windows must yield to other applications. On Windows the
        // default floating level is repositioned behind the taskbar on focus;
        // use the documented non-taskbar-relative level for the compact timer.
        const shouldPin = value.compact && value.pinned;
        if (!shouldPin) win!.setAlwaysOnTop(false);
        if (value.compact !== compactMode) {
          if (value.compact) {
            expandedBounds = win!.getNormalBounds();
            expandedMaximized = win!.isMaximized();
            if (expandedMaximized) win!.unmaximize();
            win!.setMinimumSize(360, 220);
            win!.setSize(360, 220);
            win!.setResizable(false);
            win!.setMaximizable(false);
          } else {
            win!.setResizable(true);
            win!.setMaximizable(true);
            win!.setMinimumSize(expandedMinWidth, expandedMinHeight);
            if (expandedBounds) win!.setBounds(expandedBounds);
            if (expandedMaximized) win!.maximize();
          }
          compactMode = value.compact;
        }
        if (shouldPin)
          win!.setAlwaysOnTop(
            true,
            process.platform === "win32" ? "pop-up-menu" : "floating"
          );
        return { compact: value.compact, pinned: win!.isAlwaysOnTop() };
      });
      handler("minimize", () => {
        if (!headless) win?.minimize();
      });
      handler("hide", () => win?.hide());
      handler("remind", () => {
        if (!headless) shell.beep();
      });
      win.on("close", (event) => {
        if (!quitting) {
          event.preventDefault();
          win?.hide();
        }
      });
      win.on("closed", () => {
        win = null;
      });
      let resumeRest = false;
      powerMonitor.on("suspend", () => {
        restRuntimePaused = true;
        resumeRest = restMonitor.isRunning();
        win?.webContents.send("focus:suspend"); restMonitor.suspend();
      });
      powerMonitor.on("resume", () => {
        if(!headless)void bedtime.tick();
        restRuntimePaused = false;
        win?.webContents.send("focus:suspend");
        if (!headless) void ensureRestRuntime().catch(() => {}).finally(() => { if (!quitting && !restRuntimePaused) restMonitor.start(); });
        else if (resumeRest) restMonitor.start();
      });
      if (!headless) {
        tray = new Tray(path.join(__dirname, "assets/tray-dark.png"));
        tray.setToolTip("番茄农场 · 点击恢复");
        tray.setContextMenu(
          Menu.buildFromTemplate([
            { label: "显示番茄小窗", click: show },
            {
              label: "退出（保留专注）",
              click: () => {
                if(browserControl.strict.enabled){show();return;}
                quitting = true;
                app.quit();
              },
            },
          ])
        );
        tray.on("click", () =>
          win?.isVisible() ? win.hide() : show()
        );
      }
      if(!startInTray)win.once("ready-to-show", show);
      await win.loadFile(path.join(__dirname, "index.html"));
      journeyGateway.start(process.execPath,app.isPackaged?undefined:process.argv[1]);
      // Existing hidden regressions stay independent of personal browser data.
      // ActivityWatch desktop tests explicitly start the same monitor with an
      // isolated loopback fixture; normal desktop starts it automatically.
      if (!headless) {
        restMonitor.start();
        if(browserControl.strict.enabled){gameGuard.start();bedtime.start();}
        void ensureRestRuntime().catch(() => {}).finally(() => {
          if (!quitting && !restRuntimePaused && restMonitor.isRunning()) void restMonitor.refreshNow();
        });
      }
      if (headless && process.env.POMATEZ_SMOKE_TEST === "1") {
        if (
          win.isVisible() ||
          !(await win.webContents.executeJavaScript(
            "Boolean(document.querySelector('.focus-app'))"
          ))
        )
          throw new Error("Smoke check failed");
        console.log("Pomatez Focus ready (hidden)");
        quitting = true;
        app.quit();
      }
    })
    .catch(() => {
      console.error(
        "Desktop startup failed. Check the installed application files."
      );
      app.exit(1);
    });
}
app.on("before-quit", () => {
  // Secondary handoff processes never own the running App's monitor/projections.
  if (!single || journeyArg>=0) return;
  journeyGateway.close();
  quitting = true;
  restMonitor.stop();
  gameGuard.close();bedtime.close();
  restPopup.close();
  farmPresence.close();
  browserControl.close();
});
app.on("window-all-closed", () => app.quit());
app.on("activate", show);
