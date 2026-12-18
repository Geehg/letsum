import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOutlook} from '../html/js/ad-outlook.js';

const date=i=>new Date(Date.UTC(2026,11,5+i)).toISOString().slice(0,10);
const day=(i,earnings=0.1,visits=20,impressions=50)=>({date:date(i),visits,views:60,earnings,impressions,clicks:1});
const series=(n,amount)=>Array.from({length:n},(_,i)=>day(i,amount));

test('every snapshot uses only data available through its own reporting date',()=>{
  const days=[day(-1,50),...series(14),day(14,98.6)].reverse();
  const atWeek=buildOutlook(days,date(8));
  const later=buildOutlook(days,date(14));
  assert.deepEqual(atWeek.daily,later.daily.slice(0,9));
  assert.deepEqual(atWeek.weekly,later.weekly);
  for(const d of atWeek.daily){
    assert.equal(d.eta,date(999));
    assert.equal(d.forecast30,3);
    assert.equal(d.monthForecast,2.7);
    assert.equal(d.provisional,d.rollingDays<7);
  }
  assert.equal(atWeek.weekly.at(-1).cumulative,0.9);
  assert.equal(later.daily.at(-1).reached,true);
  assert.deepEqual(buildOutlook(days,date(-1)),{daily:[],weekly:[],monthly:[]});
});

test('close only calendar weeks and months, and mark the launch week and month as partial',()=>{
  const days=series(60);
  const a=buildOutlook(days,'2026-12-12');
  assert.equal(a.weekly.length,1);
  assert.equal(a.monthly.length,0);
  const {weekly,monthly}=buildOutlook(days,'2027-01-31');
  assert.deepEqual(weekly.slice(0,2).map(w=>[w.start,w.end,w.days,w.revenueDays,w.partial]),[
    ['2026-11-30','2026-12-06',7,2,true],['2026-12-07','2026-12-13',7,7,false]]);
  assert.deepEqual(monthly.map(m=>[m.start,m.end,m.days,m.visitDays,m.partial,m.earnings,m.monthForecast]),[
    ['2026-12-01','2026-12-31',31,27,true,2.7,2.7],['2027-01-01','2027-01-31',31,31,false,3.1,3.1]]);
  assert.equal(weekly.at(-1).end,'2027-01-31');
  assert.equal(weekly.at(-1).eta,monthly.at(-1).eta);
  const leap=buildOutlook([{...day(0),date:'2028-02-28'}],'2028-02-29').monthly.at(-1);
  assert.equal(leap.days,29);
  assert.equal(leap.monthForecast,0.1);
});

test('period RPM uses totals from matched dates, with missing reports and zeros distinct',()=>{
  const rows=[day(2,0.2,10,100),day(3,0.1,90,50),day(4,1,null,null),
    {date:date(5),visits:200,views:300},day(6,0,0,0)];
  const {daily,weekly}=buildOutlook(rows,date(8));
  const w=weekly.at(-1);
  assert.deepEqual([w.visits,w.views,w.earnings,w.impressions,w.clicks],[300,540,1.3,150,4]);
  assert.deepEqual([w.visitDays,w.revenueDays,w.pairedDays,w.visitRpm,w.impressionRpm],[4,4,3,3,2]);
  assert.deepEqual([w.rollingDays,w.rollingSpan,w.cumulativeDays,w.elapsedDays,w.provisional],[4,9,4,9,true]);
  assert.equal(w.forecast30,9.75);
  assert.equal(w.remaining,98.7);
  assert.equal(w.eta,date(8+304));
  assert.equal(daily[0].cumulative,null);
  assert.equal(daily[0].remaining,null);
  assert.equal(daily[0].eta,null);
  assert.equal(daily[5].earnings,null);
  assert.equal(daily[6].earnings,0);
  assert.equal(daily[6].visitRpm,null);
  assert.equal(daily[6].impressionRpm,null);
});

test('roll over 30 calendar days and project month-end from actual month earnings',()=>{
  const days=[day(0,4),...series(31,1).slice(1)];
  const d=buildOutlook(days,date(30)).daily.at(-1);
  assert.equal(d.rollingSpan,30);
  assert.equal(d.rollingDays,30);
  assert.equal(d.cumulative,34);
  assert.equal(d.forecast30,30);
  assert.equal(d.monthForecast,31);
  assert.equal(d.eta,date(96));
  const mixed=buildOutlook([...series(27,1),day(27,2)],date(27)).daily.at(-1);
  assert.equal(mixed.forecast30,31.071428571);
  assert.equal(mixed.monthForecast,33.071428571);
  const stale=buildOutlook([day(27,1)],'2027-01-31').daily.at(-1);
  assert.equal(stale.monthForecast,1);
  assert.equal(stale.forecast30,null);
  assert.equal(stale.eta,null);
  assert.equal(stale.cumulative,1);
});

test('goal saves the crossing date until an adjustment brings cumulative earnings below target',()=>{
  const d=buildOutlook([day(0,99.99),day(1,0.01),day(2,0),day(3,-1),day(4,2)],date(4)).daily;
  assert.deepEqual(d.map(x=>x.reached),[false,true,true,false,true]);
  assert.deepEqual(d.map(x=>x.remaining),[0.01,0,0,1,0]);
  assert.deepEqual(d.map(x=>x.eta),[date(1),date(1),date(1),date(4),date(4)]);
});

test('zero and negative pace or unrepresentable dates never lead to a false target date',()=>{
  for(const amount of [0,-0.1,0.000001]){
    const d=buildOutlook([day(0,amount)],date(0)).daily[0];
    assert.equal(d.eta,null);
    assert.equal(d.reached,false);
    assert.equal(d.forecast30,amount>0?0.00003:0);
  }
  const missing=buildOutlook([],date(5)).daily.at(-1);
  for(const k of ['earnings','visits','views','pace','monthForecast','forecast30','eta'])assert.equal(missing[k],null);
});

test('invalid and duplicate data cannot silently inflate forecasts',()=>{
  for(const days of [[day(0),day(0)],[day(0,NaN)],[day(0,0,1.1)],[{date:'2027-02-29'}]]){
    assert.throws(()=>buildOutlook(days,date(0)));
  }
  assert.throws(()=>buildOutlook([], '2026-12-32'));
});

import {dailyPayload} from '../html/js/admin-outlook.js';

test('archive carries only closed site totals, never ad units, credentials or empty days',()=>{
  const fetched=Date.parse('2026-12-09T00:15:00+09:00');
  const row=(date,earnings)=>({date,earnings,unitId:'private',name:'internal',impressions:25,clicks:1});
  const view={mapping:new Map(),token:'never-sent',zone:'Asia/Seoul',range:{start:'2026-07-01',end:'2026-12-08'},
    report:{currency:'USD',rows:[row('2026-12-04',1),row('2026-12-05',0),row('2026-12-08',.125),row('2026-12-08',.25),row('2026-12-09',2)]}};
  assert.deepEqual(dailyPayload(view,fetched),{site:'letsum.app',currency:'USD',zone:'Asia/Seoul',fetched,days:[
    {date:'2026-12-05',earnings:0,impressions:25,clicks:1},
    {date:'2026-12-08',earnings:.375,impressions:50,clicks:2}
  ]});
  assert.throws(()=>dailyPayload({...view,zone:'UTC'},fetched));
  assert.throws(()=>dailyPayload({...view,report:{...view.report,currency:'KRW'}},fetched));
  assert.throws(()=>dailyPayload(view,fetched+86400000));
});
