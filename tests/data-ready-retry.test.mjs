import test from "node:test";
import assert from "node:assert/strict";
import { EditQueue } from "../app/renderer/src/focus/editQueue.ts";
import { isDataNotReady, isRetryableRead, isRetryableQuickEdit, isRetryableRecordFailure, retryDelay } from "../app/renderer/src/focus/dataReadyRetry.ts";
const busy = "飞书数据暂未就绪（读取，HTTP 400，代码 1254607），云端可能仍在处理前一次修改。";
test("previously persisted read timeout is retried for the original task, ambiguous writes stay held",()=>{
  const read="飞书请求等待超过18秒（读取表格记录，CLIENT_TIMEOUT）。本机记录已保留。可稍后手动同步。";
  assert.equal(isRetryableQuickEdit(read,{kind:"task"}),true);
  assert.equal(isRetryableRecordFailure(read),true);
  assert.equal(isRetryableRead(read.replace("读取","写入")),false);
  assert.equal(isRetryableRead(read.replace("CLIENT_TIMEOUT","CERT_HAS_EXPIRED")),false);
});
test("record retry admits a pre-write plan lock and preserves ambiguous outcomes for reconciliation",()=>{
  assert.equal(isRetryableRecordFailure("共享专注明细失败：Error: 正在写入番茄计划，请稍候"),true);
  assert.equal(isRetryableRecordFailure(busy),true);
  assert.equal(isRetryableRecordFailure("本次写入结果尚未确认，请手动同步核对。"),false);
  assert.equal(isRetryableRecordFailure("原表记账与本机历史不一致，未重复累计；请核对"),false);
});
test("restored queues recheck only matching failed intents with original identities", async () => {
  let raw;
  const store = { getItem: () => raw ?? null, setItem: (_, value) => { raw = value; } };
  let queue = new EditQueue(store);
  for (const [id, sourceKey] of [["slow","A"],["denied","A"],["other","B"]])
    queue.add({ id, sourceKey, kind:"task", payload:{id}, state:"pending" });
  for (const source of ["A","B"]) await queue.drain(source, async item => {
    throw Error(item.id === "denied" ? "permission denied" : busy);
  });
  queue = new EditQueue(store);
  const receipts = [];
  for (let i=0;i<3;i++) {
    queue.retry("A", isDataNotReady);
    await queue.drain("A", async item => {
      assert.equal(item.id, "slow");
      assert.equal(item.payload.id, "slow");
      if (i === 0) throw Error(busy);
      receipts.push(item.id);
    });
  }
  assert.deepEqual(receipts, ["slow"]);
  assert.deepEqual(queue.entries.map(e => [e.id,e.state]), [["denied","failed"],["other","failed"]]);
  assert.deepEqual([0,1,2,3,4,5].map(retryDelay), [30000,60000,120000,240000,300000,300000]);
  assert.equal(isDataNotReady("invalid record 1254607"), false);
});
