import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyUsage,dailySessions,localTrendDays} from '../app/renderer/src/focus/dailyUsage.js';
const at=s=>new Date(s).getTime();
test('trend keeps 7/30 calendar days and never doubles a live total or labels unobserved days zero',()=>{
  const t=at('2026-11-07T00:00:00');
  const history={start:at('2026-11-01T00:00:00'),end:t+90000,sessions:[
    {site:'bilibili',start:t-30000,end:t+60000}
  ]};
  const current={day:'2026-11-07',end:t+120000,bilibili:60,xiaohongshu:30,totalSeconds:90};
  const rows=localTrendDays(history,current,t,7);
  assert.equal(rows.length,7);
  assert.equal(rows[4].hasRecords,false);
  assert.equal(rows[5].totalSeconds,30);
  assert.equal(rows[6].totalSeconds,90);
  assert.equal(localTrendDays(history,{...current,end:t+1},t,7)[6].totalSeconds,60);
  const tomorrow=localTrendDays(history,current,at('2026-11-08T00:00:00'),30);
  assert.equal(tomorrow.length,30);assert.equal(tomorrow[29].hasRecords,false);
  const zero=localTrendDays(null,{...current,totalSeconds:0,bilibili:0,xiaohongshu:0},t,7);
  assert.equal(zero[6].hasRecords,true);assert.equal(zero[6].totalSeconds,0);
});
const usage=(sessions,extra={})=>({start:at('2026-11-01T00:00:00'),end:at('2026-11-07T23:59:59'),coverageStart:at('2026-11-03T12:00:00'),sessions,...extra});
test('daily bars split a viewing interval across midnight without losing seconds',()=>{const rows=dailyUsage(usage([{start:at('2026-11-03T23:50:00'),end:at('2026-11-04T00:20:00'),site:'bilibili'}]));assert.equal(rows.length,7);assert.equal(rows[2].bilibili,600);assert.equal(rows[3].bilibili,1200);assert.equal(rows.reduce((sum,r)=>sum+r.totalSeconds,0),1800);});
test('duplicate and overlapping intervals are counted once, ties deterministic across input order',()=>{const a={start:at('2026-11-03T10:00:00'),end:at('2026-11-03T10:30:00'),site:'bilibili'},b={...a,start:at('2026-11-03T10:20:00'),site:'xiaohongshu'};const left=dailyUsage(usage([a,a,b])),right=dailyUsage(usage([b,a,a]));assert.deepEqual(left,right);assert.equal(left[2].totalSeconds,1800);assert.equal(left[2].bilibili,1200);assert.equal(left[2].xiaohongshu,600);});
test('missing and unmonitored days remain unknown instead of claiming zero usage',()=>{const rows=dailyUsage(usage([]));assert.equal(rows[0].coverage,'unknown');assert.equal(rows[2].coverage,'partial');assert.equal(rows.every(r=>!r.hasRecords),true);assert.deepEqual(dailyUsage(null),[]);});
test('30 day range, clipped boundaries and invalid events remain bounded',()=>{const rows=dailyUsage(usage([{site:'bilibili',start:at('2026-10-01T23:00:00'),end:at('2026-10-02T00:05:00')},{site:'bad',start:at('2026-10-02T00:00:00'),end:at('2026-10-30T00:00:00')},{site:'bilibili',start:NaN,end:Infinity}],{start:at('2026-10-02T00:00:00'),end:at('2026-10-31T23:59:59')}));assert.equal(rows.length,30);assert.equal(rows[0].bilibili,300);assert.equal(rows.reduce((sum,r)=>sum+r.totalSeconds,0),300);});

test('shared chart uses authority UTC+8 day boundaries independent of local zone',()=>{
 const start=Date.parse('2026-11-15T15:50:00Z'),end=Date.parse('2026-11-15T16:10:00Z');
 const rows=dailyUsage({start,end,sessions:[{start,end,site:'bilibili'}]},480);
 assert.deepEqual(rows.map(r=>[r.day,r.bilibili]),[['2026-11-15',600],['2026-11-16',600]]);
});

test('selected-day intervals clip midnight while whole-range details preserve original duration',()=>{
 const start=Date.parse('2026-11-03T23:50:00+08:00'),midnight=Date.parse('2026-11-04T00:00:00+08:00'),end=Date.parse('2026-11-04T00:20:00+08:00');
 const intervals=[{start,end,site:'bilibili'}];
 assert.equal((dailySessions(intervals,{start:start-1000,end:midnight})[0].end-start)/60000,10);
 const next=dailySessions(intervals,{start:midnight,end:end+1000})[0];assert.equal(next.start,midnight);assert.equal((next.end-next.start)/60000,20);
 assert.deepEqual(dailySessions(intervals,null),intervals);
});
