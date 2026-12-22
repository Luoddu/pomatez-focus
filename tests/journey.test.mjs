import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newJourney,
  journeyDay,
  journeyKey,
  readJourney,
  writeJourney,
  validateJourney,
  taskRef,
  resolveTask,
  reconcileJourney,
  journeyDisplayPlan,
  completion,
  journeyActualTimes,
  journeyTimeline,
  journeyHour,
  journeySlotTimes,
  occupiedRestStages,
  fitJourneyDay,
  moveSlot,
  resizeStages,
  journeyRoad,
} from "../app/renderer/src/focus/journey.js";
const now = new Date(2026, 9, 8, 12).getTime(),
  day = journeyDay(now);
let seq = 0;
const id = () => `id-${++seq}`;
const plan = () => newJourney("local", day, id);
const record = (count = 1, over = {}) => ({
  id: "session-1",
  status: "saved",
  startedAt: now,
  completedCount: count,
  task: { source: "local", id: "t", title: "研究" },
  ...over,
});
const storage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    m,
  };
};
test("default flexible itinerary 4/3/3/3/3 and local calendar tomorrow", () => {
  const p = plan();
  assert.deepEqual(
    p.stages.map((s) => s.slots.length),
    [4, 3, 3, 3, 3]
  );
  assert.deepEqual(p.stages.at(-1).restActions, ["nap", "night"]);
  assert.equal(
    journeyDay(new Date(2026, 11, 31, 23).getTime(), 1),
    "2027-01-01"
  );
});
test('late day journey hides only unstarted outlines that cannot finish by midnight; source plan remains intact',()=>{
 const at=(h,m=0)=>new Date(2026,9,8,h,m).getTime(),p=plan(),before=JSON.stringify(p);
 const late=fitJourneyDay(p,[],null,[],1500,300,at(23,30));
 assert.equal(late.plan.stages.flatMap(s=>s.slots).length,1);assert.equal(late.hidden.length,15);
 assert.ok(late.timeline.end.at<=at(24));assert.equal(JSON.stringify(p),before);
 const tomorrow={...p,day:journeyDay(at(12),1)};
 assert.equal(fitJourneyDay(tomorrow,[],null,[],1500,300,at(23,30)).hidden.length,0);
 const r=record(5,{startedAt:at(22),endedAt:at(23,40)}),active=record(0,{id:'running',status:'paused',startedAt:at(23,50),plannedSeconds:1500}),
   q=reconcileJourney(p,[r],null),protectedView=fitJourneyDay(q,[r],active,[],1500,300,at(23,55));
 assert.equal(Object.keys(completion(protectedView.plan,[r])).length,5);
 assert.equal(protectedView.plan.stages.flatMap(s=>s.slots).length,6);
 assert.equal(protectedView.hidden.length,10);
 assert.equal(fitJourneyDay(p,[],null,[],1500,300,at(24)).plan.stages.flatMap(s=>s.slots).length,16); // another day's view uses its own date
});
test("actual stage times replace display hours only; edits follow records and future references stay intact", () => {
  const at = new Date(2026, 9, 8, 14, 7).getTime(),
    r = record(5, { startedAt: at, endedAt: at + 7500000 }),
    p = reconcileJourney(plan(), [r], null), before = JSON.stringify(p);
  const times = journeyActualTimes(p, [r]);
  assert.equal(times.starts[p.stages[0].id], at);
  assert.equal(times.starts[p.stages[1].id], at); // same real session, no invented per-unit starts
  assert.equal(times.starts[p.stages[2].id], undefined);
  assert.equal(times.endedAt, null);
  assert.equal(p.stages[0].time, 8);
  assert.equal(p.stages[1].time, 12);
  assert.equal(JSON.stringify(p), before);
  const edited = { ...r, startedAt: at + 600000 };
  assert.equal(journeyActualTimes(p, [edited]).starts[p.stages[0].id], edited.startedAt);
  const all = record(16, { startedAt: at, endedAt: at + 7500000 }), full = reconcileJourney(plan(), [all], null);
  assert.equal(journeyActualTimes(full, [all]).endedAt, all.endedAt);
  assert.equal(journeyActualTimes(full, [{ ...all, endedAt: NaN }]).endedAt, null);
  assert.equal(journeyActualTimes(full, [{ ...all, endedAt: at - 1 }]).endedAt, null);
});
test("native unbound active and reserved active project times without changing bindings; wrong day/source excluded", () => {
  const p = plan(), before = JSON.stringify(p), at = new Date(2026, 9, 8, 14, 3).getTime();
  for (const status of ["active", "paused", "review"]) {
    const active = record(0, { status, startedAt: at });
    assert.equal(journeyActualTimes(p, [], active).starts[p.stages[0].id], at);
    assert.equal(Object.keys(completion(p, [])).length, 0);
    assert.equal(JSON.stringify(p), before);
  }
  p.stages[2].slots[0].binding = { sessionId: "session-1", unit: 0 };
  assert.equal(journeyActualTimes(p, [], record(0, { status: "active", startedAt: at })).starts[p.stages[2].id], at);
  for (const bad of [
    record(0, { status: "active", startedAt: at - 86400000 }),
    record(0, { status: "active", startedAt: NaN }),
    record(0, { status: "active", startedAt: at, task: { source: "feishu", sourceKey: "foreign" } }),
  ]) assert.deepEqual(journeyActualTimes(p, [], bad), { starts: {}, endedAt: null });
  const f = { ...p, scope: "table1" }, active = record(0, { status: "active", startedAt: at, task: { source: "feishu", sourceKey: "table1" } });
  assert.equal(journeyActualTimes(f, [], active).starts[p.stages[2].id], at);
  assert.deepEqual(journeyActualTimes(f, [], { ...active, task: { ...active.task, sourceKey: "foreign" } }), { starts: {}, endedAt: null });
});
test("future markers follow latest actual stage delay, preserve gaps and show hours across midnight", () => {
  const at = (h, m=0) => new Date(2026,9,8,h,m).getTime(), p = plan();
  p.stages.forEach((s,i)=>s.time=[10,14,16,19,21][i]); p.endHour=23;
  const records=[record(4,{id:'morning',startedAt:at(14,10),endedAt:at(15,50)}),
    record(3,{id:'noon',startedAt:at(16,17),endedAt:at(17,47)}),
    record(3,{id:'evening',startedAt:at(19,48),endedAt:at(20,48)})];
  const q=reconcileJourney(p,records,null), before=JSON.stringify({q,records}), times=journeyTimeline(q,records);
  assert.deepEqual(q.stages.map(s=>journeyHour(day,times.starts[s.id].at)),['14','16','19','22','24']);
  assert.equal(times.starts[q.stages[3].id].at,at(22,48));
  assert.equal(times.starts[q.stages[4].id].at,at(24,48));
  assert.equal(journeyHour(day,times.end.at),'次日2');
  assert.equal(times.starts[q.stages[3].id].kind,'estimate');
  assert.equal(times.starts[q.stages[2].id].kind,'actual');
  assert.deepEqual(journeyTimeline(q,records),times);
  assert.equal(JSON.stringify({q,records}),before);
  const extended=records.map(r=>r.id==='evening'?{...r,endedAt:at(23,30)}:r), later=journeyTimeline(q,extended);
  assert.equal(later.starts[q.stages[3].id].at,at(23,30));
  assert.equal(later.starts[q.stages[4].id].at,at(25,30));
  const rested=journeyTimeline(q,records,null,[{startedAt:at(23),endedAt:at(24,15)}]);
  assert.equal(rested.starts[q.stages[3].id].at,at(24,15));
  assert.equal(rested.starts[q.stages[4].id].at,at(26,15));
  assert.equal(journeyHour(day,at(25)),'次日1');
});
test("missing stage reference uses surrounding slot anchors, early progress does not advance future presets", () => {
  const at=(h,m=0)=>new Date(2026,9,8,h,m).getTime(), p=plan();
  const records=[record(4,{id:'a',startedAt:at(12),endedAt:at(14)}),
    record(3,{id:'b',startedAt:at(16),endedAt:at(18)}),
    record(3,{id:'c',startedAt:at(19,48),endedAt:at(21)})];
  const q=reconcileJourney(p,records,null), times=journeyTimeline(q,records);
  assert.equal(times.starts[q.stages[3].id].at,at(23,48)); // unnamed third stage baseline16 between12/20
  assert.equal(q.stages[2].time,null);
  const early=records.map(r=>r.id==='c'?{...r,startedAt:at(15),endedAt:at(16)}:r);
  assert.ok(journeyTimeline(q,early).starts[q.stages[3].id].at>=at(20));
  const empty=journeyTimeline(p,[]);
  assert.equal(empty.starts[p.stages[1].id].at,at(12));
  assert.equal(empty.starts[p.stages[2].id],undefined);
  assert.equal(empty.end.at,at(24));
  assert.equal(empty.end.kind,'reference');
  const unusual=plan(); unusual.stages.at(-1).time=21;
  for (const endHour of [20,0]) {
    unusual.endHour=endHour;
    assert.deepEqual(journeyTimeline(unusual,[]).end,{at:at(endHour),kind:'reference'});
  }
  const wrong=record(10,{startedAt:at(14),task:{source:'feishu',sourceKey:'foreign'}});
  assert.deepEqual(journeyTimeline(p,[wrong]),empty);
  assert.deepEqual(journeyTimeline(p,[],null,[{startedAt:at(14)-86400000,endedAt:at(15)-86400000}]),empty);
});
test("drag preserves outline identity, task and total; supports intra-stage insertion", () => {
  let p = plan();
  const s = p.stages[0].slots[3];
  s.task = taskRef(record().task);
  p = moveSlot(p, s.id, p.stages[1].id, null);
  assert.deepEqual(
    p.stages.map((s) => s.slots.length),
    [3, 4, 3, 3, 3]
  );
  assert.deepEqual(p.stages[1].slots.at(-1), s);
  p = moveSlot(p, s.id, p.stages[1].id, p.stages[1].slots[0].id);
  assert.equal(p.stages[1].slots[0].id, s.id);
});
test("only actual saved count fills; multiple count units allocated once, duplicate history idempotent", () => {
  const p = plan(),
    r = record(3),
    q = reconcileJourney(p, [r, r], null);
  assert.equal(Object.keys(completion(q, [r])).length, 3);
  assert.deepEqual(reconcileJourney(q, [r], null), q);
  assert.deepEqual(
    q.stages[0].slots.slice(0, 3).map((s) => s.binding.unit),
    [0, 1, 2]
  );
  assert.equal(
    Object.keys(
      completion(
        reconcileJourney(
          p,
          [record(0), record(1, { status: "active" })],
          null
        ),
        [r]
      )
    ).length,
    0
  );
});
test("active reserved but unfilled, completed/active drag rejected; discard and zero count release slot", () => {
  let p = plan(),
    slot = p.stages[0].slots[0];
  slot.binding = { sessionId: "session-1", unit: 0 };
  const active = record(1, { status: "active" });
  let q = reconcileJourney(p, [], active);
  assert.equal(Object.keys(completion(q, [])).length, 0);
  assert.throws(() =>
    moveSlot(q, slot.id, q.stages[1].id, null, [], active)
  );
  q = reconcileJourney(p, [record()], null);
  assert.throws(() =>
    moveSlot(q, slot.id, q.stages[1].id, null, [record()])
  );
  assert.equal(
    reconcileJourney(p, [], null).stages[0].slots[0].binding,
    null
  );
  assert.equal(
    reconcileJourney(p, [record(0)], null).stages[0].slots[0].binding,
    null
  );
});
test("wrong source/day and unconfirmed never fill; legitimate same-source still works", () => {
  const p = plan(),
    wrong = [
      record(1, { startedAt: now - 86400000 }),
      record(1, { task: { source: "feishu", sourceKey: "table1" } }),
      record(1, { status: "review" }),
    ];
  assert.equal(
    Object.keys(completion(reconcileJourney(p, wrong, null), wrong))
      .length,
    0
  );
  const f = { ...p, scope: "table1" },
    r = record(2, { task: { source: "feishu", sourceKey: "table1" } });
  assert.equal(
    Object.keys(completion(reconcileJourney(f, [r], null), [r])).length,
    2
  );
  assert.equal(
    Object.keys(
      completion(
        reconcileJourney({ ...f, scope: "table2" }, [r], null),
        [r]
      )
    ).length,
    0
  );
});
test("count correction releases invalid unit; records removed do not remain filled", () => {
  let p = reconcileJourney(plan(), [record(3)], null);
  p = reconcileJourney(p, [record(1)], null);
  assert.equal(Object.keys(completion(p, [record(1)])).length, 1);
  assert.equal(p.stages[0].slots[1].binding, null);
  assert.equal(
    Object.keys(completion(reconcileJourney(p, [], null), [])).length,
    0
  );
});
test("source-scoped tomorrow restart roundtrip; transient day planId is not stored", () => {
  const s = storage(),
    p = plan();
  p.day = journeyDay(now, 1);
  p.stages[0].slots[0].task = taskRef({
    id: "row-today",
    planId: "plan-today",
    taskId: "stable",
    sourceKey: "table",
    title: "实验 · 第1个番茄",
    source: "feishu",
  });
  writeJourney(s, p);
  assert.deepEqual(readJourney(s, "local", p.day), p);
  assert.ok(
    !s.getItem(journeyKey("local", p.day)).includes("plan-today")
  );
  assert.equal(readJourney(s, "local", day).day, day);
});
test("next-day stable task resolves current available row, wrong source/missing/completed rejects", () => {
  const r = taskRef({
      id: "old",
      planId: "old-plan",
      taskId: "stable",
      sourceKey: "table",
      title: "研究",
      source: "feishu",
    }),
    t = {
      id: "new",
      planId: "new-plan",
      taskId: "stable",
      sourceKey: "table",
      source: "feishu",
      title: "研究",
    };
  assert.equal(
    resolveTask(r, [{ ...t, kind: "done" }, t], "table").planId,
    "new-plan"
  );
  assert.equal(resolveTask(r, [t], "other"), null);
  assert.equal(resolveTask(r, [], "table"), null);
  assert.equal(resolveTask(null, [t], "table"), null);
  assert.throws(() => taskRef({ ...t, taskId: undefined }));
});
test("resize/reorder removes uncompleted only; protected slots and total budget enforced", () => {
  let p = reconcileJourney(plan(), [record(2)], null);
  const first = p.stages[0];
  const rows = p.stages.map((s) => ({
    id: s.id,
    count: s.slots.length,
    rest: s.rest,
  }));
  rows[0].count = 2;
  let q = resizeStages(p, rows, [record(2)], null, id);
  assert.equal(Object.keys(completion(q, [record(2)])).length, 2);
  rows[0].count = 1;
  assert.throws(() => resizeStages(p, rows, [record(2)], null, id));
  assert.throws(() =>
    resizeStages(p, rows.slice(1), [record(2)], null, id)
  );
  assert.throws(() =>
    resizeStages(p, [{ count: 101, rest: "睡觉" }], [], null, id)
  );
  assert.throws(() =>
    resizeStages(p, [{ count: 2.5, rest: "睡觉" }], [], null, id)
  );
  const swapped = [rows[1], { ...rows[0], count: 4 }, ...rows.slice(2)];
  q = resizeStages(p, swapped, [record(2)], null, id);
  assert.equal(q.stages[1].id, first.id);
});
test("rest nodes editable and manually persisted, no clock schedule", () => {
  const p = plan();
  p.resting = p.stages[1].id;
  p.passed = [p.stages[0].id];
  const s = storage();
  writeJourney(s, p);
  assert.equal(readJourney(s, "local", day).resting, p.resting);
  const q = resizeStages(
    p,
    [{ id: p.stages[0].id, count: 0, rest: "吃饭" }],
    [],
    null,
    id
  );
  assert.equal(q.resting, null);
  assert.equal(q.stages[0].slots.length, 0);
});
test("bad storage preserved; bounds/duplicates reject; valid storage stays writable after failure", () => {
  const s = storage(),
    k = journeyKey("local", day);
  s.setItem(k, "{bad");
  assert.throws(() => readJourney(s, "local", day));
  assert.equal(s.getItem(k), "{bad");
  const p = plan();
  p.stages[1].slots[0].id = p.stages[0].slots[0].id;
  assert.throws(() => validateJourney(p, "local", day));
  assert.throws(
    () =>
      writeJourney(
        {
          getItem: () => null,
          setItem: () => {
            throw Error("quota");
          },
        },
        plan()
      ),
    /quota/
  );
  const healthy = storage();
  writeJourney(healthy, plan());
  assert.equal(readJourney(healthy, "local", day).stages.length, 5);
  assert.equal(s.getItem(k), "{bad");
});
test("road is 100 tomatoes with independent 25-unit flags", () => {
  assert.deepEqual(journeyRoad(282), { reached: 200, next: 300 });
  assert.deepEqual(journeyRoad(300), { reached: 300, next: 400 });
  assert.deepEqual(journeyRoad(1000), { reached: 1000, next: 1100 });
});

test('connected journey includes seven cloud and four local saved units immediately', () => {
  const p = {...plan(), scope:'table1'}, records = [
    record(7,{id:'cloud',task:{source:'feishu',sourceKey:'table1'}}),
    record(4,{id:'local'})
  ];
  const before = JSON.stringify(p), view = journeyDisplayPlan(p,records);
  assert.equal(Object.keys(completion(view,records)).length,11);
  assert.equal(JSON.stringify(p),before);
  const migrated = records.map(r => ({...r,task:{source:'feishu',sourceKey:'table1'}}));
  assert.equal(Object.keys(completion(journeyDisplayPlan(p,migrated),migrated)).length,11);
  assert.deepEqual(journeyDisplayPlan(p,records),view);
  const wrong = [record(2,{id:'foreign',task:{source:'feishu',sourceKey:'other'}}),
    record(3,{id:'yesterday',startedAt:now-86400000}),record(1,{id:'review',status:'review'})];
  assert.equal(Object.keys(completion(journeyDisplayPlan(p,[...records,...wrong]),[...records,...wrong])).length,11);
});
test('actual overflow is complete, read only, reversible and retained past midnight cutoff', () => {
  const p=plan(); p.stages.forEach(s=>s.slots=[]);
  const records=[record(100),record(12,{id:'second'})], before=JSON.stringify(p);
  const view=journeyDisplayPlan(p,records);
  assert.equal(Object.keys(completion(view,records)).length,112);
  assert.equal(new Set(view.stages.flatMap(s=>s.slots).map(s=>s.id)).size,112);
  assert.equal(JSON.stringify(p),before);
  const fitted=fitJourneyDay(view,records,null,[],1500,300,now+86400000);
  assert.equal(Object.keys(completion(fitted.plan,records)).length,112);
  assert.equal(Object.keys(completion(journeyDisplayPlan(p,[record(2)]),[record(2)])).length,2);
  assert.equal(journeyDisplayPlan(p,[]).stages.flatMap(s=>s.slots).length,0);
  assert.deepEqual(validateJourney(p,p.scope,p.day),p);
});
test('existing planned bindings and extras never count one unit twice', () => {
  const p=reconcileJourney(plan(),[record(20)],null), before=JSON.stringify(p);
  const view=journeyDisplayPlan(p,[record(20),record(20)]);
  assert.equal(Object.keys(completion(view,[record(20)])).length,20);
  assert.equal(JSON.stringify(p),before);
  assert.equal(p.stages.flatMap(s=>s.slots).length,16);
  assert.deepEqual(view.stages.flatMap(s=>s.slots).slice(0,13),p.stages.flatMap(s=>s.slots).slice(0,13));
});

test("actual minute boundaries belong to a session, not invented per-tomato times", () => {
  const start = new Date(2026,9,8,13,32).getTime(), end = new Date(2026,9,8,15,5).getTime();
  const r = record(3,{startedAt:start,endedAt:end});
  const p = reconcileJourney(plan(),[r]);
  const slots = p.stages.flatMap(s=>s.slots), filled = slots.filter(s=>s.binding?.sessionId===r.id);
  const before = JSON.stringify({p,r});
  assert.deepEqual(journeySlotTimes(p,[r]),{[filled[0].id]:{start},[filled[2].id]:{end}});
  // Move the final unit to another stage: still only one start and end.
  p.stages[0].slots = p.stages[0].slots.filter(s=>s.id!==filled[2].id);
  p.stages[1].slots.unshift(filled[2]);
  assert.deepEqual(journeySlotTimes(p,[r]),{[filled[0].id]:{start},[filled[2].id]:{end}});
  const single = record(1,{startedAt:start,endedAt:end});
  assert.deepEqual(journeySlotTimes(p,[single]),{[filled[0].id]:{start,end}});
  assert.deepEqual(journeySlotTimes(p,[{...single,endedAt:start-1}]),{[filled[0].id]:{start}});
  for(const bad of [{...r,completedCount:0},{...r,startedAt:start-86400000},{...r,task:{source:'feishu',sourceKey:'other'}}])
    assert.deepEqual(journeySlotTimes(p,[bad]),{});
  const active = {...single,status:'active',endedAt:null};
  assert.deepEqual(journeySlotTimes(p,[],active),{[filled[0].id]:{start}});
  assert.deepEqual(journeySlotTimes(p,[],{...active,task:{source:'feishu',sourceKey:'other'}}),{});
  assert.equal(JSON.stringify(r),JSON.stringify(JSON.parse(before).r));
});

test("actual focus and rest replace only occupied journey boundaries", () => {
  const p = plan(), snapshot = JSON.stringify(p), [first,second] = p.stages;
  const done = Object.fromEntries(first.slots.map(slot => [slot.id,record()]));
  const used = (active=null, rests=[]) => [...occupiedRestStages(p,done,active,rests)];
  assert.deepEqual(used(), []);
  assert.deepEqual(used(null,[{startedAt:now,afterCount:4}]), [first.id]);
  assert.deepEqual(used(null,[{startedAt:now-86400000,afterCount:7}]), []);
  assert.deepEqual(used(record(0,{status:"active"})), [first.id]);
  done[second.slots[0].id] = record();
  assert.deepEqual(used(), [first.id]);
  delete done[second.slots[0].id];
  assert.deepEqual(used(), []);
  assert.equal(JSON.stringify(p),snapshot);
});
