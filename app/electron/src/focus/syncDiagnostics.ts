import fs from "fs";
import path from "path";
import { createHash } from "crypto";
import { FeishuRequestError, FeishuTransportError } from "./feishuErrors";

const observed = new Set(["createQuickTask","sync","archiveHistory","history","today","dailyReviews","classifyHistory",
  "completeToday","removePlan","correctRecord","recolorRecord","backupHistory"]);

function reason(error: unknown) {
  if (error instanceof FeishuRequestError || error instanceof FeishuTransportError)
    return {code:error.code, method:error.method};
  const message = error instanceof Error ? error.message : "";
  if (message === "正在写入番茄计划，请稍候") return {code:"PLAN_BUSY"};
  if (message.startsWith("已尝试标记后续番茄，最终回读未能确认")) return {code:"CHECK_COMPLETION_ROWS"};
  if (/属于另一份|任务来源已变化|飞书连接已变化/.test(message)) return {code:"SOURCE_CHANGED"};
  if (/不一致|重复|关联任务已改变/.test(message)) return {code:"RECONCILIATION_CONFLICT"};
  if (/不存在|无法定位/.test(message)) return {code:"MISSING_ORIGINAL"};
  if (/有任务修改尚未同步完成/.test(message)) return {code:"PENDING_MOVE"};
  return {code:"OTHER"};
}

// Best-effort local troubleshooting only. Never serialize IPC inputs, raw errors,
// task names, URLs or credentials. Diagnostics cannot change operation results.
export function logSyncOperation(directory:string, operation:string, state:"start"|"ok"|"failed", id?:unknown, error?:unknown) {
  if (!observed.has(operation)) return;
  try {
    const file = path.join(directory,"sync-diagnostics.jsonl");
    if (fs.existsSync(file) && fs.statSync(file).size >= 64*1024) fs.renameSync(file,file+".previous");
    const ref = typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)
      ? createHash("sha256").update(id).digest("hex").slice(0,16) : undefined;
    fs.appendFileSync(file,JSON.stringify({at:new Date().toISOString(),operation,state,ref,
      ...(state === "failed" ? reason(error) : {})})+"\n",{mode:0o600});
  } catch { /* A read-only profile must still be able to sync. */ }
}
