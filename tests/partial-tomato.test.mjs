import {test} from 'node:test';import assert from 'node:assert/strict';
import {withTaskCredit,partialProgress,resumableFreeTasks} from '../app/renderer/src/focus/partialTomato.ts';
import {cutSession,timeParts,confirmSession,restoreSession,finishChoices} from '../app/renderer/src/focus/session.ts';
const task={id:'row',planId:'row',taskId:'task',source:'feishu',sourceKey:'base',title:'同名任务',goalSeconds:1500};
const active={id:'a',task,startedAt:1000,endedAt:861000,plannedSeconds:1500,elapsedSeconds:860,status:'review',sync:'local',syncTarget:'plan',segments:[{start:1000,end:861000}]};
test('59 minutes: whole only or same-task carry, once across sync, reload, partial and completion',()=>{
 const long={...active,elapsedSeconds:3540}, next={...task,planId:'next',id:'next'};
 assert.deepEqual(finishChoices(long),{seconds:3540,count:2,remainder:540,wholeSeconds:3000});
 const whole=confirmSession(long,3000,2);
 assert.equal(partialProgress(withTaskCredit(next,[whole])).remaining,1500);
 const saved=confirmSession(long,3540,2,undefined,true);
 const records=JSON.parse(JSON.stringify([{...saved,cloudSynced:true}]));
 for(const other of [{...next,taskId:'unrelated'},{...next,sourceKey:'other'}])
   assert.equal(partialProgress(withTaskCredit(other,records,[other,next])).remaining,1500);
 const resumed={...active,id:'b',task:withTaskCredit(next,records,[next]),elapsedSeconds:960};
 assert.equal(timeParts(resumed).base,960);
 const cut=cutSession({...resumed,elapsedSeconds:240},240);
 const reopened=withTaskCredit(next,[...records,cut]);
 assert.equal(partialProgress(reopened).remaining,720);
 const last=confirmSession({...resumed,id:'c',task:reopened,elapsedSeconds:720},720,1);
 const finished=[...records,cut,last];
 assert.equal(finished.reduce((n,r)=>n+r.acceptedSeconds,0),4500);
 assert.equal(finished.reduce((n,r)=>n+r.completedCount,0),3);
 assert.equal(partialProgress(withTaskCredit({...next,planId:'fourth',id:'fourth'},finished)).remaining,1500);
});
test('free carry has a dedicated resumable identity and expires after use',()=>{
 const free={id:'original-free',source:'local',kind:'free',title:'自由番茄'};
 const first=confirmSession({...active,task:free,elapsedSeconds:3540},3540,2,undefined,true);
 const [next]=resumableFreeTasks([first],'local');
 assert.equal(partialProgress(next).remaining,960);
 const piece=cutSession({...active,id:'piece',task:next,elapsedSeconds:240},240);
 const pending=resumableFreeTasks([first,{...piece,syncedPlanId:'free-next'}],'local');
 assert.equal(pending.length,1);assert.equal(pending[0].planId,'free-next');assert.equal(partialProgress(pending[0]).remaining,720);
 assert.equal(partialProgress(withTaskCredit({...free,id:'unrelated-free'},[first])).remaining,1500);
 const second=confirmSession({...active,id:'b',task:next,elapsedSeconds:960},960,1);
 assert.deepEqual(resumableFreeTasks([first,second],'local'),[]);
});
test('cut14m20 saves zero, another task stays independent, resume10m40 counts one and only new seconds',()=>{
 const first=cutSession(active,860);assert.equal(first.completedCount,0);assert.equal(first.acceptedSeconds,860);
 const resumedTask=withTaskCredit(task,[first]);assert.equal(partialProgress(resumedTask).remaining,640);
 const resumed={...active,id:'b',task:resumedTask,startedAt:2000000,elapsedSeconds:640,segments:[{start:2000000,end:2640000}]};assert.deepEqual(timeParts(resumed),{remaining:0,base:640,overtime:0});
 const second=confirmSession(resumed,640,1);assert.equal(first.acceptedSeconds+second.acceptedSeconds,1500);assert.equal(first.completedCount+second.completedCount,1);assert.equal(withTaskCredit({...task,id:'another',planId:'another'},[first]).creditedSeconds,0);
 assert.deepEqual(restoreSession({...resumed,status:'active'}).segments,resumed.segments);assert.equal(restoreSession({...resumed,status:'active'}).status,'paused');assert.equal(timeParts({...resumed,elapsedSeconds:650}).overtime,10);
});
test('free cut exposes a stable resume target including sync-created plan and retires after completion',()=>{
 const free={...task,id:'free-original',planId:undefined,kind:'free'},first={...cutSession({...active,task:free},860),syncedPlanId:'free-plan',sync:'synced'};
 const targets=resumableFreeTasks([first],'base');assert.equal(targets.length,1);assert.equal(targets[0].id,'free-original');assert.equal(targets[0].planId,'free-plan');assert.equal(partialProgress(targets[0]).remaining,640);assert.deepEqual(resumableFreeTasks([first],'other'),[]);
 const done={...first,id:'free-second',task:targets[0],acceptedSeconds:640,completedCount:1};assert.deepEqual(resumableFreeTasks([first,done],'base'),[]);
});
test('credit reconciles before/after sync and stale readback without replay, same-name/source identities isolated',()=>{
 const first=cutSession(active,860),synced={...first,sync:'synced',cloudSynced:true};
 for(const record of [first,synced])assert.equal(withTaskCredit(task,[record]).creditedSeconds,860);
 assert.equal(withTaskCredit({...task,creditedSeconds:860,appliedSessionIds:['a']},[synced]).creditedSeconds,860);
 assert.equal(withTaskCredit({...task,sourceKey:'other'},[first]).creditedSeconds,0);
 const second=cutSession({...active,id:'b',task:withTaskCredit(task,[first]),elapsedSeconds:100},100);assert.equal(partialProgress(withTaskCredit(task,[first,second])).remaining,540);
 assert.throws(()=>cutSession(active,0));assert.throws(()=>cutSession(active,1500));assert.throws(()=>cutSession({...active,status:'saved'},1));assert.equal(active.status,'review');
});
test('local and quick slots reuse stable identity; completed local cycles do not become another partial',()=>{
 const local={id:'local',source:'local',title:'同名任务'},a={...cutSession(active,860),task:local};assert.equal(withTaskCredit(local,[a]).creditedSeconds,860);
 const done={...a,id:'done',startedAt:1000000,endedAt:1100000,completedCount:1};assert.equal(withTaskCredit(local,[a,done]).creditedSeconds,0);
 const quick={...local,source:'feishu',sourceKey:'base',id:'quick-1',quickTask:{id:'q',sequence:1}},q={...a,task:quick};assert.equal(withTaskCredit(quick,[q]).creditedSeconds,860);assert.equal(withTaskCredit({...quick,id:'quick-2'},[q]).creditedSeconds,0);
});


test('only the next playable number receives overtime, even if a later chip is selected first',()=>{
 const row=n=>({...task,id:'p'+n,planId:'p'+n,title:'Draft · 第 '+n+' 个番茄'});
 const saved=confirmSession({...active,startedAt:new Date().setHours(12,0,0,0),task:row(1),elapsedSeconds:3540},3540,2,undefined,true);
 const slots=[row(8),row(5),{...row(1),kind:'done'},row(3),row(6),row(4),row(7),row(2)];
 const remaining=(n,records,plans=slots)=>partialProgress(withTaskCredit(row(n),records,plans)).remaining;
 for(const n of [1,2,4,5,6,7,8]) assert.equal(remaining(n,[saved]),1500);
 assert.equal(remaining(3,[saved]),960);
 const yesterday={...saved,startedAt:new Date().setHours(-1,0,0,0)};
 const today=[{...row(1),id:'today-1',planId:'today-1'},{...row(2),id:'today-2',planId:'today-2'}];
 assert.equal(partialProgress(withTaskCredit(today[0],[yesterday],today)).remaining,960);
 assert.equal(partialProgress(withTaskCredit(today[1],[yesterday],today)).remaining,1500);
 assert.equal(remaining(3,[saved],[{...row(3),kind:'pending'},row(4)]),1500);
 const partial=cutSession({...active,id:'cut3',task:withTaskCredit(row(3),[saved],slots),elapsedSeconds:240},240);
 assert.equal(remaining(3,[saved,partial],[row(2),row(3)]),720);
 assert.equal(remaining(4,[saved,partial],[row(4)]),1500);
 const own=cutSession({...active,id:'cut5',task:row(5),elapsedSeconds:60},60);
 assert.equal(remaining(5,[saved,own]),1440);
});
