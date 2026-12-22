const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {HealthStore}=require('../app/electron/build/focus/health');
function fixture(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'farm-health-test-'));
 t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const request=(op,data={},requestId=randomUUID())=>({scope:'health',protocol:1,requestId,op,...data});
 const run=q=>new HealthStore(folder).handle(q);
 const at='2026-01-02T08:00:00+08:00',read=()=>run(request('read',{day:'2026-01-02'}));
 return {folder,run,request,read,at};
}
test('empty, real body readings, two independent goals, missing days and seven-day exercise window',t=>{
 const {run,request,read,at}=fixture(t);
 assert.equal(read().days.length,61);assert.deepEqual(read().goals,{});assert.equal(read().days[60].kcal,null);
 const record=entry=>assert.equal(run(request('record',{entry:{at,...entry}})).ok,true);
 record({kind:'body',weight:72.1,fatPercent:20});record({kind:'body',at:'2026-01-02T02:01:00Z',weight:72.2});
 record({kind:'goals',weight:70});record({kind:'goals',kcal:2000});
 record({kind:'exercise',activity:'羽毛球',minutes:72,intensity:'高强度',burned:300});
 record({kind:'exercise',activity:'力量训练',minutes:45,at:'2025-12-27T12:00:00+08:00'});
 record({kind:'exercise',activity:'快走',minutes:80,at:'2025-12-26T12:00:00+08:00'});
 const state=read(),d=state.days[60];assert.deepEqual(state.goals,{weight:70,kcal:2000});
 assert.equal(d.weight,72.2);assert.equal(d.fatPercent,20);assert.equal(d.weekMinutes,117);assert.equal(d.minutes,72);
 assert.equal(state.days[59].weight,null);assert.equal(state.entries.find(e=>e.kind==='exercise').burned,300);
});
test('food note can receive nutrients later without a second meal, including replay and conflicting fills',t=>{
 const {run,request,read,at}=fixture(t);
 const meal=request('record',{entry:{at,kind:'meal',name:'午饭',kcal:400}});
 assert.equal(run(meal).ok,true);assert.equal(run(meal).ok,true);
 const fill=request('fill_meal',{recordId:meal.requestId,nutrients:{carbs:50,protein:23,fat:12}});
 assert.equal(run(fill).ok,true);assert.equal(run(fill).ok,true);assert.equal(run(meal).ok,true);
 assert.ok(run({...fill,requestId:randomUUID(),nutrients:{carbs:99,protein:23,fat:12}}).error);
 const d=read().days[60];assert.equal(d.meals,1);assert.equal(d.kcal,400);assert.equal(d.unknownMacros,0);assert.equal(d.protein,23);
 assert.equal(read().entries[0].recordId,meal.requestId);
});
test('notes without grams stay unknown; complete macros derive energy and explicit zero remains zero',t=>{
 const {run,request,read,at}=fixture(t);
 for(const entry of [{name:'只记菜名'},{name:'面包',carbs:20,protein:6,fat:4},{name:'水',kcal:0}]){
   assert.equal(run(request('record',{entry:{at,kind:'meal',...entry}})).ok,true);
 }
 const d=read().days[60];assert.equal(d.kcal,140);assert.equal(d.unknownEnergy,1);assert.equal(d.unknownMacros,2);
});
test('bad input, unknown replays and corrupt files never overwrite an existing record',t=>{
 const {run,request,read,at,folder}=fixture(t);
 for(const entry of [{kind:'body',weight:-3},{kind:'meal',name:'partial',protein:5},{kind:'exercise',activity:'快走',minutes:0},{kind:'body',at:'2026-02-30T00:00:00Z',weight:80}]){
 assert.ok(run(request('record',{entry:{at,...entry}})).error);}
 assert.equal(read().entries.length,0);
 const q=request('record',{entry:{kind:'body',weight:67,at}});assert.ok(run(q).ok);
 assert.ok(run({...q,entry:{...q.entry,weight:70}}).error);
 const file=path.join(folder,'health-journal-v1.json');fs.writeFileSync(file,'{');
 assert.ok(run(q).error);assert.equal(fs.readFileSync(file,'utf8'),'{');
});
