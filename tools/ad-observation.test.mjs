import test from 'node:test';
import assert from 'node:assert/strict';
import {OBSERVATION,observationSchedule,observationRequest,buildObservation} from '../html/js/ad-observation.js';
import {ACCOUNT,CLIENT} from '../html/js/adsense-report.js';
import {copyDefaults} from '../html/js/ad-settings.js';
const at=d=>Date.parse(d+'T09:00:00+09:00');
const config=copyDefaults();config.enabled=true;
for(const p of Object.values(config.placements)){p.enabled=true;p.desktop=true;p.mobile=true;}
config.placements.logos.slot='2222222222';config.placements.mascots.slot='3333333333';
const settings={config,history:[],updated:Date.parse('2026-12-05T19:45:06+09:00')};
const units=Object.entries(config.placements).map(([key,p])=>({name:ACCOUNT+'/adclients/'+CLIENT+'/adunits/'+p.slot,reportingDimensionId:key,displayName:key}));
const row=(date,impressions=200,earnings=1)=>({date,unitId:'home',name:'home',impressions,clicks:0,earnings});
const report=rows=>({rows,currency:'USD',warnings:[],start:'2026-12-06',end:'2026-12-19'});
const fortnight=()=>Array.from({length:14},(_,i)=>row('2026-12-'+String(i+6).padStart(2,'0'),200,i<7?1:0.6));
const home=m=>m.positions.find(g=>g.key==='home');
test('calendar progress counts only completed KST days, independent of report availability',()=>{
  assert.equal(observationSchedule(at('2026-12-05')).completed,0);
  assert.equal(observationSchedule(at('2026-12-05')).phase,'pending');
  assert.equal(observationSchedule(at('2026-12-06')).range,null);
  assert.deepEqual(observationSchedule(at('2026-12-07')).range,{start:'2026-12-06',end:'2026-12-06'});
  assert.equal(observationSchedule(at('2026-12-19')).completed,13);
  assert.equal(observationSchedule(at('2026-12-20')).completed,14);
  assert.equal(observationSchedule(at('2027-01-01')).completed,14);
  assert.equal(observationSchedule(Date.parse('2026-12-06T14:59:59Z')).completed,0);
  assert.equal(observationSchedule(Date.parse('2026-12-06T15:00:00Z')).completed,1);
});
test('setup-day data is reference only and timezone mismatch cannot be silently compared',()=>{
  assert.throws(()=>observationRequest('America/Los_Angeles',at('2026-12-20')),/시간대/);
  const m=buildObservation({...report([row('2026-12-05',2,0)]),start:'2026-12-05',end:'2026-12-05'},settings,units,at('2026-12-05'));
  assert.equal(m.current.total.impressions,2);assert.equal(m.first.total.records,0);assert.equal(m.schedule.completed,0);
  assert.equal(home(m).state,'pending');assert.equal(m.attention.length,0);
});
test('absent rows are not zero records and do not imply an outage',()=>{
  const m=buildObservation(report([]),settings,units,at('2026-12-20'));
  assert.equal(m.reportedDays,0);assert.equal(home(m).records,0);assert.equal(home(m).rpm,null);
  assert.equal(home(m).state,'no_rows');assert.match(home(m).action,/집계 행이 없습니다/);
  const first=buildObservation({...report([]),end:'2026-12-06'},settings,units,at('2026-12-07'));
  assert.equal(home(first).state,'waiting');assert.equal(first.attention.length,0);
});
test('unequal partial weeks and low samples never yield an improvement verdict',()=>{
  const partial=buildObservation({...report(fortnight().slice(0,13)),end:'2026-12-18'},settings,units,at('2026-12-19'));
  assert.equal(home(partial).rpmChange,null);assert.equal(home(partial).state,'collecting');
  const small=buildObservation(report(fortnight().map(r=>({...r,impressions:10}))),settings,units,at('2026-12-20'));
  assert.equal(home(small).state,'sample');assert.equal(home(small).rpmChange,null);
});
test('sufficient equal weeks flag an RPM decline without claiming causal improvement',()=>{
  const g=home(buildObservation(report(fortnight()),settings,units,at('2026-12-20')));
  assert.equal(g.label,'메인 홈 PC 옆 여백');assert.equal(g.statusLabel,'RPM 감소 검토');
  assert.equal(g.firstDays,7);assert.equal(g.secondDays,7);assert.equal(g.state,'review');
  assert(Math.abs(g.rpmChange+0.4)<1e-10);assert.equal(g.first.impressions,1400);
});
test('high impressions on too few days, zero/negative baseline earnings are insufficient',()=>{
  const concentrated=fortnight().filter((_,i)=>i%7<2).map(r=>({...r,impressions:2000}));
  assert.equal(home(buildObservation(report(concentrated),settings,units,at('2026-12-20'))).state,'sample');
  for(const earnings of [0,-0.1]){
    const r=fortnight().map((r,i)=>i<7?{...r,earnings}:r);
    assert.equal(home(buildObservation(report(r),settings,units,at('2026-12-20'))).state,'sample');
  }
});
test('healthy sample without decline is comparable, never labelled as an experiment winner',()=>{
  const rows=fortnight().map(r=>({...r,earnings:1}));
  const g=home(buildObservation(report(rows),settings,units,at('2026-12-20')));
  assert.equal(g.state,'comparable');assert.equal(g.rpmChange,0);
});
test('settings changes inside observation window block automated RPM judgments',()=>{
  const changed={...settings,updated:Date.parse('2026-12-16T23:00:00+09:00')};
  const m=buildObservation(report(fortnight()),changed,units,at('2026-12-20'));
  assert.deepEqual(m.changedDays,['2026-12-16']);assert.equal(home(m).state,'changed');assert.equal(home(m).rpmChange,null);
});
test('shared slots and unknown units remain distinct and totals are not double counted',()=>{
  const c=structuredClone(config);c.placements.english.slot=c.placements.home.slot;
  const r=report([...fortnight(),{...row('2026-12-06'),unitId:'unknown'}]);
  const m=buildObservation(r,{...settings,config:c},units,at('2026-12-20'));
  assert.equal(home(m).state,'mapping');assert.equal(m.current.total.impressions,3000);
  assert(m.positions.some(g=>g.key.startsWith('shared:')&&g.state==='mapping'));
  assert(m.positions.some(g=>g.key==='unmapped:unknown'&&g.state==='mapping'));
});
test('API warnings, mismatched ranges and outside rows hold comparisons; disabled ads are not failures',()=>{
  for(const r of [{...report(fortnight()),warnings:['Delayed']},{...report(fortnight()),end:'2026-12-18'},{...report([...fortnight(),row('2026-12-05')])}]){
    const g=home(buildObservation(r,settings,units,at('2026-12-20')));assert.equal(g.state,'hold');assert.equal(g.rpmChange,null);
  }
  const disabled={...settings,config:{...config,enabled:false}};
  assert.equal(home(buildObservation(report([]),disabled,units,at('2026-12-20'))).state,'paused');
});

test('side ads disabled for every page are paused, not marked as missing delivery',()=>{
  const c=structuredClone(config);c.placements.side.guide=false;c.placements.side.topics=false;c.placements.side.fonts=false;
  const m=buildObservation(report([]),{...settings,config:c},units,at('2026-12-20'));
  assert.equal(m.positions.find(g=>g.key==='side').state,'paused');
});
