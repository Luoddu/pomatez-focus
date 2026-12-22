import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
register(new URL('./ts-extension-hook.mjs',import.meta.url));
const {observations,readScore,saveScore,satietyTone,satietyLabel,weekend}=await import('../app/renderer/src/focus/satiety.ts');
const {focusStartTask}=await import('../app/renderer/src/focus/focusStart.ts');
const {researchWeeks}=await import('../app/renderer/src/focus/research.ts');

test('only interpolate between genuine observations, including zero',()=>{
  const series=observations([null,0,null,null,6,3,null]);
  assert.deepEqual(series.points.map(p=>p.index),[1,4,5]);
  assert.deepEqual(series.estimates,[null,null,2,4,null,null,null]);
  assert.deepEqual(observations([null,5,null]).estimates,[null,null,null]);
  assert.deepEqual(observations([null,null]).points,[]);
});

test('ratings are separate by day and meal, explicit zero is recorded, edits replace',()=>{
  const data=new Map(),store={getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v)};
  const day='2026-12-22';
  assert.equal(readScore(store,day,'早餐'),null);
  for(const n of [0,6.9,7,12]){
    saveScore(store,day,'早餐',n);
    assert.equal(readScore(store,day,'早餐'),n);
  }
  assert.equal(data.size,1);
  assert.equal(readScore(store,day,'午餐'),null);
  assert.equal(readScore(store,'2026-12-23','早餐'),null);
  for(const v of [-1,12.1,8.57,NaN,Infinity,null,'7'])assert.throws(()=>saveScore(store,day,'早餐',v));
  assert.equal(readScore(store,day,'早餐'),12);
  const key=[...data.keys()][0];data.set(key,'bad');
  assert.throws(()=>saveScore(store,day,'早餐',7));
  assert.equal(data.get(key),'bad');
});

test('weekends and score limits',()=>{
  assert.deepEqual(['2026-12-18','2026-12-19','2026-12-20','2026-12-21'].map(weekend),[false,true,true,false]);
  assert.deepEqual([0,6.4,6.5,7,7.5,7.6,8.9,9,10,12].map(satietyTone),['yellow','yellow','green','green','green','yellow','yellow','red','red','red']);
  assert.match(satietyLabel(12),/吃撑了，走动都难/);
});

test('unselected starts a research session with original binding, selected task wins unchanged',()=>{
  const make=()=>({id:'unique',title:'自由番茄',source:'feishu',sourceKey:'local-test',kind:'free'});
  const task={id:'1',title:'准备出行',projectType:'personal',source:'local'};
  assert.equal(focusStartTask([task],'1',()=>assert.fail()),task);
  const fallback=focusStartTask([task],'',make);
  assert.deepEqual(fallback,{...make(),title:'整理科研上下文',projectType:'research'});
  const now=Date.parse('2026-12-22T12:00:00+08:00');
  const weeks=researchWeeks([{startedAt:now,status:'saved',completedCount:1,acceptedSeconds:1500,task:fallback}],now);
  assert.equal(weeks.at(-1).count,1);
});
