const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module');
const file=require('node:path').resolve(__dirname,'../app/renderer/src/focus/syncFailures.ts');
const moduleUnderTest=new Module(file,module);moduleUnderTest._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file);
const {SyncFailures}=moduleUnderTest.exports;
test('a full local profile prevents sending a multi-plan write, a fresh process holds an in-flight operation',async()=>{
 const row=record({completedCount:2}), map=new Map();
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const full=new SyncFailures({...store,setItem(){throw Error('quota')}});
 let writes=0;await assert.rejects(full.withCompletionCheck('A',row,async()=>++writes),/quota/);assert.equal(writes,0);
 const normal=new SyncFailures(store);
 await normal.withCompletionCheck('A',row,async()=>{
   const restored=new SyncFailures(store); assert.equal(restored.has('A',row),false);
   await assert.rejects(restored.withCompletionCheck('A',row,async verifyOnly=>{assert.equal(verifyOnly,true);throw Error('offline')}),/offline/);writes++;
 });
 assert.equal(new SyncFailures(store).has('A',row),false);assert.equal(writes,1);
});
test('an unconfirmed multi-plan write stays held across cold startup and automatic retries',()=>{
 const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const row=record({completedCount:2}),reason='已尝试标记后续番茄，最终回读未能确认。请核对对应计划行后再手动同步。';
 new SyncFailures(store).add('A',row,'private-title '+reason);
 const fresh=new SyncFailures(store);assert.equal(fresh.has('A',row),false);
 fresh.add('A',row,reason);assert.deepEqual(fresh.messages('A',[row]),[reason]);fresh.retry('A',()=>false);fresh.retry('B');
 assert.equal(fresh.has('A',row),true);assert.equal(map.size,1);
 assert.equal(fresh.has('A',{...row,revision:1}),false);assert.equal(fresh.has('B',row),false);
 fresh.retry('A');assert.equal(fresh.has('A',row),false);assert.equal(map.size,1);
});
const record=(extra={})=>({id:'synthetic',startedAt:1000,endedAt:2000,acceptedSeconds:1,completedCount:0,task:{source:'feishu',sourceKey:'A'},...extra});
test('failed revision stays blocked with exact message until its cloud receipt; read-only checks do not clear it',()=>{
 const f=new SyncFailures(),r=record();f.add('A',r,'写回记录失败：synthetic conflict');
 assert.equal(f.has('A',r),true);assert.deepEqual(f.messages('A',[r]),['写回记录失败：synthetic conflict']);
 assert.deepEqual(f.messages('A',[r]),['写回记录失败：synthetic conflict']);
 assert.deepEqual(f.messages('A',[{...r,sync:'synced'}]),['写回记录失败：synthetic conflict']);
 assert.deepEqual(f.messages('A',[{...r,cloudSynced:true}]),[]);assert.equal(f.has('A',r),false);
});
test('only matching source retries; another source keeps error and pending records are unchanged',()=>{
 const f=new SyncFailures(),a=record(),b=record({task:{source:'feishu',sourceKey:'B'}}),before=structuredClone([a,b]);
 f.add('A',a,'A failed');f.add('B',b,'B failed');f.retry('A');assert.equal(f.has('A',a),false);assert.equal(f.has('B',b),true);
 assert.deepEqual(f.messages('A',[a,b]),[]);assert.deepEqual(f.messages('B',[a,b]),['B failed']);assert.deepEqual([a,b],before);
});
test('new explicit record revision is eligible; stale diagnostics retire without changing or deleting original records',()=>{
 const f=new SyncFailures(),old=record(),edited=record({revision:1,acceptedSeconds:.5});f.add('A',old,'old failure');
 assert.equal(f.has('A',edited),false);assert.deepEqual(f.messages('A',[edited]),[]);assert.equal(f.has('A',old),false);
 const quick=record({task:{source:'feishu',sourceKey:'A',quickTask:{id:'q'}}});f.add('A',quick,'quick');assert.deepEqual(f.messages('A',[quick]),[]);
});
