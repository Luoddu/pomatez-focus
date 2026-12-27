import test from 'node:test';
import assert from 'node:assert/strict';
import {readMacTasks,updateMacTasks} from '../app/renderer/src/focus/macLocalTasks.ts';
import {projectLocalCompletion} from '../app/renderer/src/focus/localBoard.ts';
const store=()=>({raw:null,getItem(){return this.raw},setItem(k,v){this.raw=v}});
const plan={title:'阅读',count:2,quadrant:'inu'};
test('Mac board starts empty and preserves distinct local tasks, slots and day boundaries',()=>{
  const s=store();
  assert.deepEqual(readMacTasks(s),[]);
  const tasks=updateMacTasks(s,plan);
  assert.equal(tasks.length,2);
  assert.deepEqual(tasks,readMacTasks(s));
  assert.ok(tasks.every(t=>t.source==='local'&&!t.sourceKey&&!t.planId&&!t.quickTask));
  const today=new Date().setHours(0,0,0,0);
  const saved=[{task:tasks[0],startedAt:today+1000,status:'saved',completedCount:1}];
  const both=updateMacTasks(s,plan);
  assert.equal(projectLocalCompletion(both,saved,today).filter(t=>t.kind==='done').length,1);
  assert.equal(projectLocalCompletion(both,saved,today+86400000).filter(t=>t.kind==='done').length,0);
  const left=updateMacTasks(s,tasks[0].taskId);
  assert.deepEqual(left,both.slice(2));assert.deepEqual(readMacTasks(s),left);
});
test('Mac board preserves malformed, full and unchanged storage on errors',()=>{
  const s=store();
  for(const raw of ['{','null','{}','[{"title":"x"}]']){
    s.raw=raw;assert.throws(()=>updateMacTasks(s,plan));assert.equal(s.raw,raw);
  }
  s.raw=null;
  for(const count of [0,51,1.5])assert.throws(()=>updateMacTasks(s,{...plan,count}));
  assert.equal(s.raw,null);
  s.setItem=()=>{throw Error('full')};
  assert.throws(()=>updateMacTasks(s,plan),/未能保存/);
  assert.deepEqual(readMacTasks(s),[]);
});
