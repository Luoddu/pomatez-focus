const test=require("node:test"), assert=require("node:assert/strict");
const {harness,config}=require("./plan-fixture.cjs");
const {connectionKey}=require("../app/electron/build/focus/feishu");
test("picker reads original task IDs regardless of plan date, only a manual whole-task check changes completion",async()=>{
  const {client,state}=harness(), day=new Date(2025,10,28).getTime();
  state.tasks.push({record_id:"old",fields:{任务名称:"Same",计划日:day,象限:"重要不紧急"}},{record_id:"other",fields:{任务名称:"Same",完成:true}});
  const {tasks,sourceKey}=await client.homeTaskCatalog();
  assert.equal(sourceKey,connectionKey(config));
  assert.deepEqual(tasks.filter(t=>t.title==="Same"),[{id:"old",title:"Same",day,quadrant:"inu",done:false},{id:"other",title:"Same",day:0,quadrant:undefined,done:true}]);
  assert.equal(state.writes.length,0);
  await client.completeWholeTask("old",sourceKey);
  assert.equal(state.tasks.find(t=>t.record_id==="old").fields.计划日,day);
  assert.equal((await client.homeTaskCatalog()).tasks.find(t=>t.id==="old").done,true);
  assert.equal(state.plans.length,2);
  state.missingCompletion=true;
  await assert.rejects(client.homeTaskCatalog(),/任务表/);
});
