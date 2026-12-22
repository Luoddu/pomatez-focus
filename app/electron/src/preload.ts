import { contextBridge, ipcRenderer } from "electron";
const invoke = async (name: string, value?: any) => {
  const reply = await ipcRenderer.invoke(`focus:${name}`, value);
  if (!reply?.ok) throw new Error(reply?.error || "操作失败");
  return reply.value;
};
contextBridge.exposeInMainWorld("focusApi", {
  healthRequest: (value:any) => invoke('healthRequest',value),
  onHealthChanged: (callback:()=>void) => {
    const listener=()=>callback();
    ipcRenderer.on('focus:health-changed',listener);
    return ()=>ipcRenderer.removeListener('focus:health-changed',listener);
  },
  calendarNotes: () => invoke('calendarNotes'),
  captureShareTile: () => invoke('captureShareTile'),
  exportShare: (value:any) => invoke('exportShare',value),
  sleepRequest: (value:any) => invoke('sleepRequest',value),
  journeyResult: (value:any) => invoke('journeyResult',value),
  onJourneyRequest: (callback:(request:any)=>void) => {
    const listener=(_event:any,request:any)=>callback(request);
    ipcRenderer.on('focus:journey-request',listener);
    return ()=>ipcRenderer.removeListener('focus:journey-request',listener);
  },
  nativeRestReminder: true,
  restActionResult: (value: any) => invoke("restActionResult", value),
  onRestAction: (callback: (request: any) => void) => {
    const listener = (_event: any, request: any) => callback(request);
    ipcRenderer.on("focus:rest-action", listener);
    return () => ipcRenderer.removeListener("focus:rest-action", listener);
  },
  status: () => invoke("status"),
  startupStatus: () => invoke("startupStatus"),
  startupSet: (value: boolean) => invoke("startupSet",value),
  readPreferences: (value: any) => invoke("readPreferences",value),
  savePreference: (value: any) => invoke("savePreference",value),
  applyDevicePreference: (value: any) => invoke("applyDevicePreference",value),
  sharedConfigure: (value:any)=>invoke("sharedConfigure",value),
  sharedStatistics: (days:number)=>invoke("sharedStatistics",days),
  sharedRelease: ()=>invoke("sharedRelease"),
  restState: () => invoke("restState"),
  strictEnable: () => invoke('strictEnable'),
  strictAddGame: () => invoke('strictAddGame'),
  restRefresh: () => invoke("restRefresh"),
  restSettings: (value: any) => invoke("restSettings", value),
  browserConfigure: (value: any) => invoke("browserConfigure", value),
  browserSetup: () => invoke("browserSetup"),
  focusLockConfigure: (value:any) => invoke("focusLockConfigure",value),
  focusLockRelease: () => invoke("focusLockRelease"),
  focusLockResume: () => invoke("focusLockResume"),
  restProgress: (value: { day: string; completedCount: number | null; gymAvailable?: boolean }) => invoke("restProgress", value),
  restStatistics: (value: "today" | "week" | "month") => invoke("restStatistics", value),
  restAcknowledge: (value: string) => invoke("restAcknowledge", value),
  onRestState: (callback: (state: any) => void) => {
    const listener = (_event: any, state: any) => callback(state);
    ipcRenderer.on("focus:rest-state", listener);
    return () => ipcRenderer.removeListener("focus:rest-state", listener);
  },
  updateStatus: () => invoke("updateStatus"),
  restartApp: () => invoke("restartApp"),
  checkUpdate: () => invoke("checkUpdate"),
  downloadUpdate: () => invoke("downloadUpdate"),
  installUpdate: () => invoke("installUpdate"),
  onUpdateState: (callback: (state: any) => void) => {
    const listener = (_event: any, state: any) => callback(state);
    ipcRenderer.on("focus:update-state", listener);
    return () =>
      ipcRenderer.removeListener("focus:update-state", listener);
  },
  today: () => invoke("today"),
  generateToday: () => invoke("generateToday"),
  adjustToday: (value: any) => invoke("adjustToday", value),
  removePlan: (value: any) => invoke("removePlan", value),
  projects: () => invoke("projects"),
  homeTaskCatalog: () => invoke("homeTaskCatalog"),
  createQuickTask: (value: any) => invoke("createQuickTask", value),
  taskProjects: (value: any) => invoke("taskProjects", value),
  updateTaskProject: (value: any) => invoke("updateTaskProject", value),
  correctRecord: (value: any) => invoke("correctRecord", value),
  recolorRecord: (value: any) => invoke("recolorRecord", value),
  dailyReviews: () => invoke("dailyReviews"),
  completeToday: (value: any) => invoke("completeToday", value),
  configure: (value: any) => invoke("configure", value),
  setup: () => invoke("setup"),
  sync: (value: any) => invoke("sync", value),
  history: (force=false) => invoke("history",force===true),
  classifyHistory: () => invoke("classifyHistory"),
  archiveHistory: (value: any) => invoke("archiveHistory", value),
  journal: () => invoke("journal"),
  saveJournal: (value: any) => invoke("saveJournal", value),
  backupHistory: (value: any) => invoke("backupHistory", value),
  windowMode: (value: any) => invoke("windowMode", value),
  windowState: () => invoke("windowState"),
  minimize: () => invoke("minimize"),
  hide: () => invoke("hide"),
  remind: () => invoke("remind"),
  onSuspend: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on("focus:suspend", listener);
    return () => ipcRenderer.removeListener("focus:suspend", listener);
  },
  onGenerateProgress: (callback: (progress: any) => void) => {
    const listener = (_event: any, progress: any) => callback(progress);
    ipcRenderer.on("focus:generate-progress", listener);
    return () =>
      ipcRenderer.removeListener("focus:generate-progress", listener);
  },
});
