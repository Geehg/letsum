import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {amount,buildRevenue,costIndex,revenueRange,sliceReport,withCosts} from '../html/js/ad-revenue.js';
import {shiftDay,fetchReport} from '../html/js/adsense-report.js';

const range={start:'2026-07-01',end:'2026-12-17'};
const row=(date,earnings=0.1,unitId='a',impressions=10)=>({date,earnings,unitId,impressions,clicks:1});
const report=rows=>({rows,currency:'USD',warnings:[],...range});
const fromEnd=i=>shiftDay(range.end,-i);
const build=rows=>buildRevenue(report(rows),new Map(),range);

test('calendar windows cover six months through yesterday in the AdSense account zone',()=>{
  const now=Date.parse('2024-03-01T00:10:00Z');
  assert.deepEqual(revenueRange('Asia/Seoul',now),{start:'2023-09-01',end:'2024-02-29'});
  assert.equal(revenueRange('America/Los_Angeles',now).end,'2024-02-28');
  const a=build([row('2026-12-13'),row('2026-12-14'),row('2026-12-17')]);
  assert.deepEqual(a.series('week').slice(-2).map(p=>[p.start,p.end,p.reported]),[
    ['2026-12-07','2026-12-13',1],['2026-12-14','2026-12-17',2]]);
  assert.equal(a.series('month').length,6);
  assert.equal(a.series('month').at(-1).earnings,0.3);
  for(const key of ['day','week','month']){
    const series=a.series(key);
    assert.equal(series[0].start,range.start);
    assert.equal(series.at(-1).end,range.end);
    assert.ok(series.slice(1).every((p,i)=>p.start===shiftDay(series[i].end,1)));
  }
});
test('rolling results compare exact adjacent calendar periods, with zero, gaps and corrections distinct',()=>{
  const rows=Array.from({length:60},(_,i)=>row(fromEnd(i),i===0?-0.1:i<7?0.2:0.1));
  assert.deepEqual(build(rows).cards.map(p=>[p.earnings,p.prior.earnings,p.delta]),[[-0.1,0.2,-0.3],[1.1,0.7,0.4],[3.4,3,0.4]]);
  const a=build([row(fromEnd(0),0,undefined,0),row(fromEnd(2))]);
  assert.equal(a.cards[0].earnings,0);
  assert.equal(a.cards[0].delta,null);
  assert.equal(a.cards[1].reported,2);
  assert.equal(a.series('day').at(-2).impressions,null);
  assert.equal(a.positions(a.cards[0])[0].rpm,null);
  assert.equal(build([]).month.earnings,null);
  assert.equal(amount(null,'USD'),'—');
  assert.equal(amount(0.001,'USD'),'0.001');
  assert.equal(amount(0.4,'KRW'),'0.4');
  assert.equal(amount(-0.000001,'USD'),'-0.000001');
});
test('shared and unlinked positions count once, use total RPM, and isolate each selection',()=>{
  const r=report([row(range.end,0.2,'a',10),row(range.end,0.1,'b',90),row(fromEnd(1),2)]);
  const mapping=new Map([['a',{key:'shared:123',label:'공유',slot:'123'}]]);
  const m=buildRevenue(r,mapping,range),[total,shared,unknown]=m.positions(m.cards[0]);
  assert.equal(total.impressions,100);
  assert.equal(total.clicks,2);
  assert.ok(Math.abs(total.rpm-3)<1e-8);
  assert.equal(shared.label,'공유');
  assert.equal(unknown.key,'unmapped:b');
  assert.equal(sliceReport(r,m.cards[0]).rows.length,2);
  assert.equal(sliceReport(r,{...range,start:'2026-06-30'}),null);
  assert.throws(()=>build([row('2026-12-18')]));
});
test('domain and client remain fixed on the full dashboard period including fallback',async()=>{
  let n=0;
  const fetchImpl=async url=>{
    const q=new URL(url).searchParams;
    assert.deepEqual(q.getAll('filters'),['DOMAIN_CODE==letsum.app','AD_CLIENT_ID==ca-pub-7515626837780401']);
    assert.equal(q.get('reportingTimeZone'),'ACCOUNT_TIME_ZONE');
    if(!n++)return Response.json({error:{}},{status:400});
    return Response.json({headers:[...q.getAll('dimensions'),...q.getAll('metrics')].map(name=>({name,currencyCode:'USD'}))});
  };
  const result=await fetchReport(range.start,range.end,'test',{fetchImpl});
  assert.equal(n,2);
  assert.equal(result.currency,'USD');
  assert.equal(result.rows.length,0);
});
test('only matching dated expenses affect net, input missing differs from explicit zero',()=>{
  const a=build([row(range.end,0.2),row(fromEnd(1),0.1)]),item=(i,amount)=>({date:fromEnd(i),updated:1,amount});
  const entries=costIndex([item(0,'0'),item(2,'0.3001'),item(7,'0.1')],range);
  assert.deepEqual(withCosts(a.cards[0],entries),{cost:0,net:0.2});
  assert.deepEqual(withCosts(a.cards[1],entries),{cost:0.3001,net:-0.0001});
  assert.deepEqual(withCosts(a.cards[2],entries),{cost:0.4001,net:-0.1001});
  assert.deepEqual(withCosts(a.month,new Map()),{cost:null,net:null});
  assert.equal(withCosts(build([]).month,entries).net,null);
  for(const items of [[item(1,'NaN')],[item(-1,'1')],[item(2,'1'),item(2,'2')]])assert.throws(()=>costIndex(items,range));
});
test('summary never persists Google data or sends it to the cost service',()=>{
  const code=readFileSync(new URL('../html/js/admin-revenue.js',import.meta.url),'utf8');
  assert.doesNotMatch(code,/localStorage|sessionStorage|indexedDB|access_token|console\.log|\/payments/);
  assert.match(code,/call\('ad-costs',\{currency:model.currency,date,amount,updated:old\?\.updated\|\|0\}\)/);
  assert.match(code,/if\(run!==generation\)return/);
});
