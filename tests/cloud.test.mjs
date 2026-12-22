import test from "node:test";
import assert from "node:assert/strict";
import { mergeCloudRecords, historyChanges } from "../app/renderer/src/focus/cloud.ts";
import history from "../app/electron/build/focus/history.js";
import {randomUUID} from "node:crypto";
test("inventory deletion preserves local history, a revision moved to another row wins, in-flight local work survives a stale pull",()=>{
 const old={...r('moving'),syncedPlanId:'A'}, gone={...r('gone'),syncedPlanId:'D'};
 const pending={...r('writing'),sync:'pending',cloudSynced:false};
 const during={...r('late'),syncedPlanId:'E'}, before=new Map([old,gone,pending,during].map(r=>[r.id,r]));
 const moved={...old,revision:1,syncedPlanId:'B',task:{...old.task,planId:'B'},previousTasks:[old.task]};
 const {incoming,missing}=historyChanges(before,[old,gone,pending,{...during}],'base',{
   records:[moved,{...pending,sync:'synced'},during],planIds:['B']});
 assert.deepEqual(incoming,[moved]);assert.deepEqual([...missing],['gone']);
 assert.equal(mergeCloudRecords([old,gone,pending],incoming,'base').find(r=>r.id==='moving').syncedPlanId,'B');
});
test("farm archive readback preserves local carry on source and consuming sessions",()=>{
 const now=Date.now(),record={...r(randomUUID()),startedAt:now-3600000,endedAt:now,elapsedSeconds:3540,acceptedSeconds:3540,completedCount:2,carryOutSeconds:540};
 record.task={...record.task,carryFrom:randomUUID(),carryInSeconds:60};
 for (const revision of [0,1]) {
   const incoming={...history.historyRecord({...record,revision},'base'),cloudSynced:true};
   assert.equal(incoming.carryOutSeconds,undefined);assert.equal(incoming.task.carryFrom,undefined);
   const [merged]=mergeCloudRecords([record],[incoming],'base');
   assert.equal(merged.carryOutSeconds,540);assert.equal(merged.task.carryFrom,record.task.carryFrom);assert.equal(merged.task.carryInSeconds,60);
 }
});
test("explicit correction revision wins, stale reply cannot revert it, equal-version conflicts still fail", () => {
  const old = r("revision"),
    updated = { ...r("revision", 1), revision: 1, acceptedSeconds: 60 };
  assert.equal(
    mergeCloudRecords([old], [updated], "base")[0].completedCount,
    1
  );
  assert.equal(
    mergeCloudRecords([updated], [old], "base")[0].revision,
    1
  );
  assert.throws(
    () =>
      mergeCloudRecords(
        [updated],
        [{ ...updated, completedCount: 9 }],
        "base"
      ),
    /不同/
  );
  assert.throws(
    () =>
      mergeCloudRecords(
        [old],
        [{ ...updated, task: { ...updated.task, planId: "other" } }],
        "base"
      ),
    /关联/
  );
});
const r = (id, count = 3) => ({
  id,
  task: {
    id: "p1",
    title: "Synthetic",
    source: "feishu",
    sourceKey: "base",
  },
  startedAt: 1,
  endedAt: 100,
  elapsedSeconds: 90,
  acceptedSeconds: 90,
  plannedSeconds: 1500,
  completedCount: count,
  status: "saved",
  sync: "synced",
  cloudSynced: true,
});
test("cloud color enrichment is idempotent and a fixed category cannot change", () => {
  const old = r("color");
  const colored = {
    ...old,
    task: { ...old.task, projectType: "research" },
  };
  const first = mergeCloudRecords([old], [colored], "base");
  assert.equal(first.length, 1);
  assert.equal(first[0].task.projectType, "research");
  assert.deepEqual(mergeCloudRecords(first, [old], "base"), first);
  assert.throws(
    () =>
      mergeCloudRecords(
        first,
        [
          {
            ...colored,
            task: { ...colored.task, projectType: "delivery" },
          },
        ],
        "base"
      ),
    /项目类型/
  );
});
test("merge deduplicates exact records, retains local/other-Base data, and has stable totals", () => {
  const local = [
    r("a"),
    {
      ...r("private"),
      task: { ...r("x").task, sourceKey: "elsewhere" },
    },
  ];
  const first = mergeCloudRecords(local, [r("a"), r("b", 2)], "base");
  assert.equal(first.length, 3);
  assert.deepEqual(
    mergeCloudRecords(first, [r("a"), r("b", 2)], "base"),
    first
  );
  assert.equal(
    first.reduce((n, r) => n + r.completedCount, 0),
    8
  );
});
test("conflicting counts and foreign/duplicate responses reject atomically", () => {
  const local = [r("a")],
    copy = structuredClone(local);
  assert.throws(
    () => mergeCloudRecords(local, [r("b"), r("a", 2)], "base"),
    /内容不同/
  );
  assert.deepEqual(local, copy);
  assert.throws(
    () => mergeCloudRecords(local, [r("b"), r("b")], "base"),
    /不完整或重复/
  );
  assert.throws(
    () => mergeCloudRecords(local, [r("b")], "other"),
    /不完整或重复/
  );
});

test("legacy empty association survives download and repeat merge, nonempty changes still reject", () => {
  const old = r("legacy");
  old.task.planId = "p1";
  old.task.taskId = "";
  old.cloudSynced = undefined;
  const incoming = { ...old, cloudSynced: true };
  const merged = mergeCloudRecords([old], [incoming], "base");
  assert.equal(merged[0].task.taskId, "");
  assert.deepEqual(
    mergeCloudRecords(merged, [incoming], "base"),
    merged
  );
  assert.throws(
    () =>
      mergeCloudRecords(
        [old],
        [{ ...incoming, task: { ...incoming.task, taskId: "other" } }],
        "base"
      ),
    /任务关联/
  );
});
