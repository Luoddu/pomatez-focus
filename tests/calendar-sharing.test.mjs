import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import notes from '../app/electron/src/assets/calendar-notes.cjs';
import {activityName,calendarDay,weekActivityMarks} from '../app/renderer/src/focus/calendarDay.js';
const rec=(projectType,completedCount)=>({task:{projectType},completedCount});
const project={tone:'project',mark:'班'};
const love={tone:'love',mark:'游',heart:true};
const day=(count,records=[],note=null,previous='')=>calendarDay(count,records,note,true,true,previous);

test('proportional colours follow raw counts and blend symmetrically about the boundary',()=>{
  const records=[rec('research',10),rec('delivery',10)];
  const even=day(18,records);
  assert.equal(even.background,'linear-gradient(to bottom,#c22f1f 0.00%,#c22f1f 11.00%,#ffcc38 89.00%,#ffcc38 100.00%)');
  assert.equal(even.lastTone,'project');
  assert.match(day(18,records,null,even.lastTone).background,/^linear-gradient\(to bottom,#ffcc38/);
  const unequal=day(15,[rec('research',10),rec('misc',5)]);
  assert.match(unequal.background,/40\.67%.*92\.67%/);
  assert.equal(even.breakdown,'科研 10 个 · 项目 10 个');
  assert.equal(day(0).lastTone,'');
});
test('all other activity shares use apricot, unknowns count as miscellaneous and hearts show numbers',()=>{
  const misc=rec('misc',2), long=rec('longterm',2);
  assert.equal(day(4,[misc,long]).background,day(4,[misc]).background);
  assert.equal(day(4,[misc,long]).breakdown,'杂事 2 个 · 长期推进 2 个');
  for (const records of [[misc],[rec('research',4)],[rec('delivery',4)],[misc,rec('research',2)]]) {
    assert.equal(day(4,records,love).background,day(4,records).background);
  }
  assert.equal(day(0,[],love).background,'#eff0f3');
  assert.equal(day(4,[misc],love).lastTone,'');
  assert.deepEqual(weekActivityMarks([{note:love,count:0},{note:love,count:2.8}]),['','']);
  assert.equal(day(0,[],love).text,'0');
  const other=[misc,long,rec('personal',1),rec('software',2),rec(undefined,3)];
  assert.equal(day(10,other).background,day(10,[misc]).background);
  assert.equal(day(10,other).breakdown,'杂事 5 个 · 长期推进 2 个 · 生活 1 个 · 软件 2 个');
  assert.equal(day(0).background,'#eff0f3');
  const mixed=[rec('research',2),rec('personal',3),rec('delivery',2),rec('misc',2)];
  assert.equal(day(6.9,mixed).background,day(6.9,[rec('research',2),rec('misc',5),rec('delivery',2)]).background);
  assert.equal(day(4,[misc],love).heart,true);
  const plainLove = day(4,[misc],{...love,heart:false});
  assert.equal(plainLove.heart,false);
  assert.equal(plainLove.tone,'apricot');
  assert.equal(day(14,[rec(undefined,14)],project).tone,'project');
  assert.equal(day(7,[{...rec('research',7),colorOverride:'delivery'}]).tone,'project');
  assert.equal(day(14,[rec(undefined,2),rec('research',12)],project).tone,'mixed');
  assert.equal(day(0.8,[misc],love).text,'1');
  assert.equal(calendarDay(0,[],null,true,false).text,'');
});
test('competition and duty split low neighbouring days and yield to high numbers',()=>{
  for(const [mark,word] of [['班','值班'],['赛','比赛']]){
    const activity=(count,future=false)=>({note:{tone:'project',mark},count,future});
    assert.deepEqual(weekActivityMarks([activity(0),activity(3)]),[...word]);
    assert.deepEqual(weekActivityMarks([activity(3),activity(3.1)]),[mark,'']);
    assert.deepEqual(weekActivityMarks([activity(8),activity(14)]),['','']);
    assert.deepEqual(weekActivityMarks([activity(1),activity(0,true)]),['','']);
    assert.equal(activityName(activity(0).note),word);
  }
});
test('named trip hearts show their location at any harvest and other hearts stay numeric',()=>{
  const days=[{note:{...love,cellLabel:'踏'},count:0},{note:{...love,cellLabel:'青'},count:2.8}];
  assert.deepEqual(weekActivityMarks(days),['踏','青']);
  assert.deepEqual(weekActivityMarks([{...days[0],count:3.1},{...days[1],future:true}]),['踏','']);
  assert.deepEqual(weekActivityMarks([{note:love,count:9},{note:{...love,mark:'休',cellLabel:'休'},count:2}]),['','']);
  assert.deepEqual(weekActivityMarks([{note:{...project,cellLabel:'春'},count:8}]),['']);
  assert.deepEqual(weekActivityMarks([{note:project,count:0},{note:{...project,cellLabel:'春'},count:1}]),['班','春']);
});

test('calendar range interface validates single glyph and supports correction and clearing',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pomo-calendar-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const note={tone:'project',mark:'赛'};
  notes.update(dir,'2025-01-01','2025-01-02',note);
  assert.equal(Object.keys(notes.read(dir)).length,2);
  notes.update(dir,'2025-01-02','2025-01-02',{...love,cellLabel:'春'});
  assert.equal(notes.read(dir)['2025-01-02'].cellLabel,'春');
  assert.throws(()=>notes.update(dir,'2025-01-02','2025-01-02',{...love,cellLabel:'踏青'}));
  assert.throws(()=>notes.update(dir,'2025-01-01','2025-01-02',{...note,mark:'比赛'}));
  notes.update(dir,'2025-01-02','2025-01-02',null);
  assert.deepEqual(Object.keys(notes.read(dir)),['2025-01-01']);
});

test('trip command writes two calendar days together across a month and week boundary',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pomo-trip-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  notes.update(dir,'2030-06-29','2030-06-29',project);
  const cli=fileURLToPath(new URL('../app/electron/src/assets/calendar-notes.cjs',import.meta.url));
  const trip=place=>spawnSync(process.execPath,[cli,'trip','2030-06-30',place],{
    env:{...process.env,POMATEZ_PROFILE:dir},encoding:'utf8'
  });
  assert.equal(trip('杭州').status,0);
  const expected=notes.read(dir);
  assert.deepEqual(expected['2030-06-30'],{...love,cellLabel:'杭'});
  assert.deepEqual(expected['2030-07-01'],{...love,cellLabel:'州'});
  assert.equal(expected['2030-06-29'].mark,'班');
  assert.equal(trip('杭州').status,0);
  assert.notEqual(trip('三字名').status,0);
  assert.deepEqual(notes.read(dir),expected);
});
