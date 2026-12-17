import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCOUNT,CLIENT} from '../html/js/adsense-report.js';
import {FEED_VARIANTS} from '../html/js/feed-experiment.js';
import {buildTrial,trialPeriods} from '../html/js/feed-watch.js';

const zone='Asia/Seoul',revision=1797519366809;
const settings={feedMode:'compare',feedModeSince:revision,revision};
const units=FEED_VARIANTS.map(({slot,id})=>({
  name:ACCOUNT+'/adclients/'+CLIENT+'/adunits/'+slot,reportingDimensionId:'unit-'+id
}));
const at=day=>Date.parse(day+'T00:00:00+09:00');
const first=at('2026-12-18'),ready=at('2027-01-01'),later=at('2027-03-25');
function reports(now=ready){
  return trialPeriods(now).map(({start,end})=>({start,end,currency:'USD',warnings:[],
    rows:units.map(unit=>({date:end,unitId:unit.reportingDimensionId,name:'same',
      requests:1000,matched:700,earnings:10,impressions:500,clicks:1}))}));
}
const trial=(data,now=ready)=>buildTrial(data,settings,units,zone,now);
function held(model){
  assert.equal(model.leader,null);
  assert.equal(model.ready,false);
}
function empty(model){
  held(model);
  assert.deepEqual(model.rows.map(r=>r.id),FEED_VARIANTS.map(v=>v.id));
  assert.equal(model.rows.length,6);
  for(const {id,...metrics} of model.rows){
    assert.equal(model.progress[id],null);
    assert(Object.values(metrics).every(n=>n===null));
  }
}

test('KST start, provisional first day, yesterday cutoff and 93-day windows',()=>{
  const day={start:'2026-12-18',end:'2026-12-18'};
  assert.deepEqual(trialPeriods(first-1),[]);
  assert.deepEqual(trialPeriods(first),[day]);
  assert.deepEqual(trialPeriods(at('2026-12-19')),[day]);
  assert.deepEqual(trialPeriods(at('2026-12-20')),[{...day,end:'2026-12-19'}]);
  const chunk={...day,end:'2027-03-20'};
  assert.deepEqual(trialPeriods(at('2027-03-21')),[chunk]);
  assert.deepEqual(trialPeriods(later),[chunk,{start:'2027-03-21',end:'2027-03-24'}]);
  assert.deepEqual(trialPeriods(later,'2026-12-17'),[]);
  assert.deepEqual(trialPeriods(later,'2027-03-20'),[chunk]);
  assert.deepEqual(trialPeriods(later,'2027-03-22'),[chunk,{start:'2027-03-21',end:'2027-03-22'}]);
  assert.deepEqual(trialPeriods(later,'2027-03-27'),trialPeriods(later));
  assert.throws(()=>trialPeriods(later,'2027-02-29'));
});

test('leader is provisional until 14 whole KST days and 1,000 requests for every combination',()=>{
  empty(trial([],first-1));
  for(const now of [first,ready-1,ready]){
    const model=trial(reports(now),now);
    assert.equal(model.end,trialPeriods(now)[0].end);
    assert.equal(model.leader,'native16');
    assert.equal(model.ready,now===ready);
  }
  const data=reports();
  data[0].rows[5].requests=999;
  data[0].rows[1].requests=4000;
  const model=trial(data);
  assert.equal(model.progress.display16,999);
  assert.equal(model.progress.native12,1000);
  assert.equal(model.rows[1].requests,4000);
  assert.equal(model.leader,'display16');
  assert.equal(model.ready,false);
});

test('95% of peak is inclusive and evaluated before coverage, then earnings, interval and format',()=>{
  const data=reports(),rows=data[0].rows;
  Object.assign(rows[3],{requests:1500,matched:1350,earnings:9.5});
  Object.assign(rows[1],{matched:955,earnings:9.499999});
  assert.equal(trial(data).leader,'display8');
  rows[1].earnings=11;
  assert.equal(trial(data).leader,'native12');
  const tied=reports();
  assert.equal(trial(tied).leader,'native16');
  tied[0].rows[3].earnings=10.01;
  assert.equal(trial(tied).leader,'display8');
  tied[0].rows[5].earnings=10.01;
  assert.equal(trial(tied).leader,'display16');
  tied[0].rows[2].earnings=10.01;
  assert.equal(trial(tied).leader,'native16');
});

test('coverage uses exact fractions even if the displayed rates coincide',()=>{
  const data=reports(),rows=data[0].rows;
  Object.assign(rows[0],{requests:1e12+1,matched:1e12});
  Object.assign(rows[2],{requests:1e12,matched:1e12-1});
  assert.equal(trial(data).leader,'native8');
});

test('round USD per report at 6 decimal places, then weight coverage and request RPM by requests',()=>{
  const data=reports(later);
  for(const report of data)for(const row of report.rows)row.earnings=0.5;
  Object.assign(data[0].rows[0],{requests:800,matched:650,earnings:0.4749995});
  Object.assign(data[1].rows[0],{requests:200,matched:180,earnings:0.4749995});
  const model=trial(data,later);
  assert.deepEqual(model.rows[0],{id:'native8',requests:1000,matched:830,coverage:0.83,earnings:0.95,requestRpm:0.95});
  assert.equal(model.ready,true);
  assert.equal(model.leader,'native8');
  data[0].rows.shift();
  const partial=trial(data,later);
  held(partial);
  assert.equal(partial.progress.native8,null);
  assert.equal(partial.progress.native12,1000);
});

test('missing and zero requests remain distinct and neither permits a ranking',()=>{
  const data=reports(),rows=data[0].rows;
  rows.pop();
  Object.assign(rows[0],{requests:0,matched:0,earnings:0});
  Object.assign(rows[1],{requests:null,matched:null});
  Object.assign(rows[2],{requests:3,matched:1});
  const model=trial(data);
  held(model);
  assert.deepEqual(model.progress,{native8:0,native12:null,native16:3,display8:1000,display12:1000,display16:null});
  assert.deepEqual(model.rows[0],{id:'native8',requests:0,matched:0,earnings:0,coverage:null,requestRpm:null});
  assert.equal(model.rows[1].earnings,10);
  assert.equal(model.rows[5].earnings,null);
  for(const source of [[],[{...data[0],rows:[]}]]){
    const pending=trial(source);
    empty(pending);
    assert.equal(pending.reason,'집계 대기');
  }
});

test('malformed metrics and a trial with no matched requests cannot produce a winner',()=>{
  for(const change of [{matched:1001},{requests:0,matched:0},{earnings:-1},{earnings:null},{requests:1000.1},{matched:-1}]){
    const data=reports();
    Object.assign(data[0].rows[0],change);
    held(trial(data));
  }
  const data=reports();
  for(const row of data[0].rows)Object.assign(row,{matched:0,earnings:0});
  held(trial(data));
  data[0].rows[3].matched=1;
  assert.equal(trial(data).leader,'display8');
});

test('missing, overlapping, out-of-range, stale and non-USD reports cannot qualify',()=>{
  const data=reports(later);
  for(const source of [data.slice(1),[data[0],data[0]],data.slice().reverse()])empty(trial(source,later));
  for(const change of [{currency:'KRW'},{start:null},{start:'2026-12-17'},{end:'2027-01-01'}]){
    empty(trial([{...reports()[0],...change}]));
  }
  data[0].rows[0].date=data[1].start;
  empty(trial(data,later));
  for(const row of data[0].rows)row.date='2027-03-19';
  held(trial(data,later));
  empty(buildTrial(reports(),settings,units,'UTC',ready));
});

test('manual and restarted modes, shared slots and conflicting metadata never qualify',()=>{
  for(const change of [{feedMode:'standard'},{feedMode:'native8'},{revision:revision+1},{feedModeSince:null}]){
    empty(buildTrial(reports(),{...settings,...change},units,zone,ready));
  }
  const shared={feed:{placements:{feedHome:{slot:FEED_VARIANTS[0].slot}}}};
  held(buildTrial(reports(),{...settings,history:[shared]},units,zone,ready));
  for(const changed of [units.slice(1),[...units,{...units[0],reportingDimensionId:'different'}],
    [...units,{...units[1],reportingDimensionId:units[0].reportingDimensionId}]]){
    held(buildTrial(reports(),settings,changed,zone,ready));
  }
});

import {overview} from '../html/js/admin-feed-watch.js';
test('admin distinguishes saved progress, live financial data and pending samples',()=>{
  const sample=reports();
  sample[0].rows[0].requests=999;
  const current=trial(sample);
  const live=overview(settings,{...current,fetched:ready},ready);
  assert.match(live,/99.9%/);assert.match(live,/1건 남음/);
  assert.match(live,/잠정 1위/);assert.match(live,/\$10.00/);
  assert.doesNotMatch(live,/자동 적용 완료/);
  const saved=overview({...settings,feedWatch:{...current,checkedAt:ready}},null,ready);
  assert.match(saved,/99.9%/);assert.match(saved,/마지막 기록/);assert.doesNotMatch(saved,/\$10.00/);
  const empty=overview(settings,null,first);
  assert.match(empty,/1일차/);assert.match(empty,/판단 대기/);assert.doesNotMatch(empty,/0%/);
});
test('manual change is not auto-application and cannot replace recorded result',()=>{
  const held={...settings,revision:ready,feedMode:'native8'};
  assert.match(overview(held,null,ready),/설정 변경으로 중단/);
  assert.doesNotMatch(overview(held,null,ready),/자동 적용 완료/);
  const record={...trial(reports()),checkedAt:ready,appliedAt:ready};
  const applied=overview({...held,feedWatch:record},null,later);
  assert.match(applied,/자동 적용 완료/);assert.match(applied,/인피드 · 16개/);
  assert.match(applied,/현재 인피드 · 8개/);assert.match(applied,/2026.12.31/);
  assert.match(overview(settings,null,ready),/점검 기록 확인 필요/);
});
