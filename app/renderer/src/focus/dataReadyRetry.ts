// Electron IPC preserves Error.message, including the Feishu error envelope.
// Match the same envelope persisted by older clients in their failed queues.
export const isDataNotReady = (message?: string) =>
  !!message && /飞书数据暂未就绪（(?:读取|写入)，HTTP [0-9]+，代码 1254607）/.test(message);

// Includes errors saved by earlier versions. Only a confirmed read may match.
export const isRetryableRead = (message?: string) =>
  !!message && /（读取(?:表格记录|字段定义|表格目录|飞书接口)，(?:CLIENT_TIMEOUT|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH|RESPONSE_INTERRUPTED)）。本机记录已保留。(?:可稍后手动同步。)?$/.test(message);

export const isRetryableQuickEdit = (message: string | undefined, item: { kind: string }) =>
  isDataNotReady(message) || (item.kind === "task" && isRetryableRead(message));

// The main process rejects this operation before issuing any Feishu request.
export const isRetryableRecordFailure = (message?: string) =>
  isDataNotReady(message) || isRetryableRead(message) || !!message?.endsWith("正在写入番茄计划，请稍候");

export const retryDelay = (attempt: number) =>
  Math.min(5 * 60_000, 30_000 * 2 ** Math.min(attempt, 4));
