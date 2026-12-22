const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {diskHistoryCheckpoint,readChangedHistory}=require('../app/electron/build/focus/historyCheckpoint');
const {harness,record}=require('./plan-fixture.cjs');

test('restart resumes only unfinished history batches; updates, physical deletes and scope changes use the inventory',async()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'farm-index-test-'));
  try {
    const cache=()=>diskHistoryCheckpoint(path.join(directory,'index'),s=>Buffer.from(s),b=>b.toString());
    let inventory=Array.from({length:67},(_,i)=>({record_id:'r'+i,last_modified_time:1}));
    let requested=[],fail=true;
    const pull=(scope='A',force=false)=>readChangedHistory(scope,cache(),inventory,['history'],async ids=>{
      requested.push(...ids);
      if(fail && ids.includes('r66')) throw Error('read timeout');
      return ids.map(record_id=>({record_id,last_modified_time:inventory.find(r=>r.record_id===record_id).last_modified_time,fields:{history:'note '+record_id,unrelated:'omit'}}));
    },force);
    await assert.rejects(pull(),/timeout/); requested=[];fail=false;
    const all=await pull();assert.deepEqual(requested,['r64','r65','r66']);assert.equal(all.length,67);
    assert.ok(!fs.readFileSync(path.join(directory,'index'),'utf8').includes('unrelated'));
    requested=[];await pull();assert.deepEqual(requested,[]);
    inventory=inventory.slice(1);inventory[1].last_modified_time=2;
    assert.equal((await pull()).some(r=>r.record_id==='r0'),false);assert.deepEqual(requested,['r2']);
    requested=[];await pull('B');assert.equal(requested.length,66);
    requested=[];await pull('B',true);assert.equal(requested.length,66);
    inventory[0].last_modified_time=undefined;requested=[];await pull('B');await pull('B');
    assert.deepEqual(requested,['r1','r1']);
  } finally {fs.rmSync(directory,{recursive:true,force:true});}
});

test('multi-row recovery verifies the original ledger and every checked row using reads only',async()=>{
  const {client,state}=harness(), r={...record(),completedCount:2};
  r.task={...r.task,title:'Synthetic · 第 1 个番茄',planDay:state.plans[0].fields['计划日']};
  await client.sync(r); const before=structuredClone(state.writes);
  const confirmed=await client.sync({...r,verifyCompletionOnly:true});
  assert.equal(confirmed.completion.marked,2);assert.deepEqual(state.writes,before);
  state.plans[1].fields['已完成']=false;
  await assert.rejects(client.sync({...r,verifyCompletionOnly:true}),/第 2 个番茄尚未确认/);
  assert.deepEqual(state.writes,before);
  state.plans[0].fields['番茄']='改名';
  await assert.rejects(client.sync({...r,verifyCompletionOnly:true}),/原行序号/);
  state.plans[0].fields['番茄']='3';
  await assert.rejects(client.sync({...r,verifyCompletionOnly:true}),/日期或序号/);
  state.plans[0].fields['番茄']='1';delete state.plans[0].fields['计划日'];
  await assert.rejects(client.sync({...r,verifyCompletionOnly:true}),/日期或序号/);
  assert.deepEqual(state.writes,before);
});

test('one completed tomato still checks uniqueness without listing unfiltered historical records',async()=>{
  const {client,state}=harness(), r=record(1500,{completedCount:1});
  state.plans[1].fields['番茄']='1';
  const request=client.request,lists=[];
  client.request=async(method,path,...args)=>{
    if(method==='GET' && path.includes('/plans/records?')) lists.push(new URLSearchParams(path.split('?')[1]).get('filter'));
    return request(method,path,...args);
  };
  const result=await client.sync(r);
  assert.equal(result.completion.marked,0);assert.equal(result.completion.failed.length,1);
  assert.ok(lists.length>0 && lists.every(Boolean));
});

test('real history adapter reads only changed detail IDs; a failed or lagging batch cannot acknowledge a new version',async()=>{
  const {client,state}=harness(),raw=client.request,requests=[];
  let entries=[],stale=false, stamp=1;
  const store={load:()=>entries,save:(_,items)=>{entries=structuredClone(items)}};
  client.request=async(method,route,body,token)=>{
    if(method==='POST' && route.endsWith('/records/batch_get')) {
      requests.push(body.record_ids);assert.equal(body.automatic_fields,true);
      return {data:{records:state.plans.filter(r=>body.record_ids.includes(r.record_id)).map(r=>({
        ...r,last_modified_time:r.record_id==='p2' && !stale ? stamp : 1
      }))}};
    }
    if(method==='GET' && route.includes('/plans/records?')) {
      const query=new URLSearchParams(route.split('?')[1]);
      assert.equal(query.get('automatic_fields'),'true');
      assert.deepEqual(JSON.parse(query.get('field_names')),['计划日']);
      return {data:{items:state.plans.map(r=>({record_id:r.record_id,last_modified_time:r.record_id==='p2'?stamp:1})),has_more:false}};
    }
    return raw(method,route,body,token);
  };
  assert.deepEqual((await client.history(store)).planIds,['p1','p2']);
  await client.history(store);assert.deepEqual(requests,[['p1','p2']]);
  stamp=2;stale=true;await assert.rejects(client.history(store),/暂时落后/);
  stale=false;await client.history(store);assert.deepEqual(requests,[['p1','p2'],['p2'],['p2']]);
  state.plans.shift();assert.deepEqual((await client.history(store)).planIds,['p2']);assert.equal(requests.length,3);
});
