import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ACCOUNT,CLIENT,reportURL,dateRange,validateRange,previousRange,parseReport,positionMap,aggregate,googleJSON,loadMetadata,fetchReport,loadPolicySummary,toCSV} from '../html/js/adsense-report.js';
import {copyDefaults} from '../html/js/ad-settings.js';
import worker from '../worker/src/index.js';
const settings={config:copyDefaults(),history:[]};
const makeUnit=(slot,id='report-'+slot)=>({name:ACCOUNT+'/adclients/'+CLIENT+'/adunits/'+slot,reportingDimensionId:id,displayName:'test ad'});
function fixture(rows=[],overrides={}) {
  const names=['DATE','AD_UNIT_ID','AD_UNIT_NAME','IMPRESSIONS','CLICKS','ESTIMATED_EARNINGS'];
  return {headers:names.map(name=>({name,...(name==='ESTIMATED_EARNINGS'?{currencyCode:'USD'}:{})})),rows:rows.map(v=>({cells:v.map(value=>({value:String(value)}))})),totalMatchedRows:String(rows.length),startDate:{year:2026,month:12,day:1},endDate:{year:2026,month:12,day:2},...overrides};
}
test('date presets follow AdSense timezone, complete days, leap days and comparison length',()=>{
  const now=Date.parse('2026-12-01T00:15:00Z');
  assert.deepEqual(dateRange('today','America/Los_Angeles',now),{start:'2026-11-30',end:'2026-11-30'});
  assert.deepEqual(dateRange('week','Asia/Seoul',now),{start:'2026-11-24',end:'2026-11-30'});
  assert.deepEqual(previousRange('2024-02-28','2024-03-01'),{start:'2024-02-25',end:'2024-02-27'});
  assert.throws(()=>validateRange('2026-02-30','2026-03-01','Asia/Seoul',now));
  assert.throws(()=>validateRange('2026-01-01','2026-12-01','Asia/Seoul',now));
  assert.throws(()=>validateRange('2026-12-01','2026-12-02','Asia/Seoul',now));
});
test('report URL strictly selects LETSUM host, publisher, read-only metrics and account timezone',()=>{
  const url=new URL(reportURL('2026-12-01','2026-12-02'));
  assert.equal(url.origin,'https://adsense.googleapis.com');assert.equal(url.pathname,'/v2/'+ACCOUNT+'/reports:generate');
  assert.deepEqual(url.searchParams.getAll('filters'),['DOMAIN_CODE==letsum.app','AD_CLIENT_ID=='+CLIENT]);
  assert.deepEqual(url.searchParams.getAll('metrics'),['IMPRESSIONS','CLICKS','ESTIMATED_EARNINGS','AD_REQUESTS','MATCHED_AD_REQUESTS']);
  assert.equal(url.searchParams.get('reportingTimeZone'),'ACCOUNT_TIME_ZONE');assert.equal(url.searchParams.get('startDate.day'),'1');
});
function deliveryFixture(rows) {
  const response=fixture(rows);
  response.headers.push({name:'AD_REQUESTS'},{name:'MATCHED_AD_REQUESTS'});
  return response;
}
test('coverage is weighted by requests for units, days and totals even if impressions differ',()=>{
  const unit=makeUnit(settings.config.placements.guide.slot,'u');
  const r=deliveryFixture([['2026-12-01','u','a',12,2,0.13,100,89],['2026-12-02','u','a',0,0,0,1,0],['2026-12-02','v','b',0,0,0,9,1]]);
  r.headers.reverse();for(const row of r.rows)row.cells.reverse();
  const a=aggregate(parseReport(r),positionMap(settings,[unit]));
  const g=a.groups.find(g=>g.key==='guide');
  assert.equal(g.requests,101);assert.equal(g.matched,89);assert.equal(g.coverage,89/101);
  assert.equal(g.unfilled,12);assert.equal(g.unfilledRate,12/101);
  assert.equal(a.days[1].coverage,1/10);assert.equal(a.days[1].unfilled,9);
  assert.equal(a.total.coverage,90/110);assert.equal(a.total.unfilledRate,20/110);
  assert.equal(a.total.impressions,12);assert.equal(a.total.clicks,2);
  assert.equal(a.groups.find(g=>!g.records).requests,null);
});
test('zero requests are distinct from no data, partial data and invalid counts',()=>{
  const zero=aggregate(parseReport(deliveryFixture([['2026-12-01','u','a',0,0,0,0,0]])),new Map());
  assert.equal(zero.total.requests,0);assert.equal(zero.total.unfilled,0);
  assert.equal(zero.total.coverage,null);assert.equal(zero.total.unfilledRate,null);
  for(const invalid of [['',0],['N/A',0],[2,3],[2.5,1],[1,-1],[2]]) {
    const report=parseReport(deliveryFixture([['2026-12-01','u','a',2,1,0,3,2],['2026-12-02','v','b',3,1,0,...invalid]]));
    const a=aggregate(report,new Map());
    assert.equal(a.total.impressions,5);assert.equal(a.total.requests,null);assert.equal(a.total.coverage,null);
    assert.equal(a.days[0].coverage,2/3);assert.equal(a.days[1].matched,null);assert(report.warnings.length);
  }
});
test('metric rejection preserves the scoped legacy report, authorization errors do not trigger a retry',async()=>{
  const q=[],fetchImpl=async url=>{
    q.push(new URL(url).searchParams);
    return q.length===1?Response.json({error:{}},{status:400}):Response.json(fixture([['2026-12-01','u','a',5,1,0.34]]));
  };
  const r=await fetchReport('2026-12-01','2026-12-01','mock',{fetchImpl});
  assert.equal(q.length,2);assert.equal(q[0].getAll('metrics').length,5);assert.equal(q[1].getAll('metrics').length,3);
  assert.deepEqual(q[1].getAll('filters'),q[0].getAll('filters'));
  assert.equal(r.rows[0].requests,null);assert.equal(r.rows[0].earnings,0.34);assert(r.warnings.length);
  let attempts=0;
  await assert.rejects(fetchReport('2026-12-01','2026-12-01','mock',{fetchImpl:async()=>{attempts++;return Response.json({error:{}},{status:403});}}));
  assert.equal(attempts,1);
});
test('policy lookup is read-only, excludes other domains and aggregates only action counts across pages',async()=>{
  const calls=[];
  const summary=await loadPolicySummary('demo-token',{fetchImpl:async(url,options)=>{
    const u=new URL(url);calls.push(u);
    assert.equal(u.origin,'https://adsense.googleapis.com');assert.equal(u.pathname,'/v2/'+ACCOUNT+'/policyIssues');
    assert.equal(u.searchParams.get('fields'),'nextPageToken,policyIssues(site,action)');
    assert(!url.includes('demo-token'));assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');
    return Response.json(calls.length===1?{policyIssues:[{site:'letsum.app',action:'WARNED'},{site:'xletsum.app',action:'AD_SERVING_DISABLED'}],nextPageToken:'cursor'}:
      {policyIssues:[{site:'letsum.app',action:'WARNED'},{site:'letsum.app',action:'AD_SERVING_RESTRICTED'}]});
  }});
  assert.equal(calls.length,2);assert.equal(calls[1].searchParams.get('pageToken'),'cursor');
  assert.deepEqual(summary,{total:3,actions:[['경고',2],['게재 제한',1]]});
  await assert.rejects(loadPolicySummary('demo',{fetchImpl:async()=>Response.json({nextPageToken:'repeated'})}),/중복/);
  await assert.rejects(loadPolicySummary('demo',{fetchImpl:async()=>Response.json({policyIssues:[{}]})}),/사이트/);
  assert.deepEqual(await loadPolicySummary('demo',{fetchImpl:async()=>Response.json({})}),{total:0,actions:[]});
});
test('report parsing handles column order, decimal earnings and rejects partial or invalid results',()=>{
  const r=fixture([['2026-12-01','a','unit',100,2,'0.1234']]);
  r.headers.reverse();r.rows[0].cells.reverse();assert.equal(parseReport(r).rows[0].earnings,0.1234);
  assert.throws(()=>parseReport({...r,totalMatchedRows:'2'}),/일부/);
  assert.throws(()=>parseReport(fixture([['2026-12-01','a','x','N/A',0,0]])),/수치/);
  assert.throws(()=>parseReport(fixture([['2026-12-01','a','x',1,0,'']])),/수치/);
  assert.throws(()=>parseReport({...r,headers:r.headers.map(h=>({...h,currencyCode:undefined}))}),/통화/);
  const no=aggregate(parseReport(fixture()),new Map());assert.equal(no.total.records,0);assert.equal(no.latestDay,null);assert.equal(no.total.ctr,null);
});
test('exact reporting IDs map to positions, duplicates are grouped once and unknown units remain visible',()=>{
  const config=copyDefaults();config.placements.fonts.slot=config.placements.guide.slot;
  const unit=makeUnit(config.placements.guide.slot,'opaque-id');
  const map=positionMap({config,history:[]},[unit]);
  const report=parseReport(fixture([['2026-12-01','opaque-id','guide',100,2,'0.1234'],['2026-12-02','unknown','another',20,1,'0.04']]));
  const a=aggregate(report,map);
  assert.equal(a.total.impressions,120);assert.equal(a.total.clicks,3);assert(Math.abs(a.total.earnings-0.1634)<1e-10);assert.equal(a.total.ctr,3/120);
  assert.equal(a.groups.find(g=>g.key==='guide').records,0);
  assert.equal(a.groups.find(g=>g.key.startsWith('shared:')).impressions,100);
  assert.equal(a.groups.find(g=>g.key==='unmapped:unknown').impressions,20);
  assert.equal(a.latestDay,'2026-12-02');assert.equal(a.days.length,2);
});
test('previous slot IDs remain mapped using settings history without matching display names',()=>{
  const before=copyDefaults(),after=copyDefaults();after.placements.guide.slot='0123456789';
  const units=[makeUnit(before.placements.guide.slot),makeUnit(after.placements.guide.slot)];
  const map=positionMap({config:after,history:[{config:before}]},units);
  const r=parseReport(fixture(units.map(u=>['2026-12-01',u.reportingDimensionId,'same name',5,0,'0.05'])));
  assert.equal(aggregate(r,map).groups.find(g=>g.key==='guide').impressions,10);
});
test('Google transport never forwards token in URL/body and supports pagination and recoverable errors',async()=>{
  const calls=[];let n=0;
  const fetchImpl=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(++n===1?{name:ACCOUNT,timeZone:{id:'Asia/Seoul'}}:n===2?{adUnits:[makeUnit('1602264730')],nextPageToken:'next'}:{adUnits:[makeUnit('5771110425')]}),{status:200});};
  const metadata=await loadMetadata('test-token',{fetchImpl});assert.equal(metadata.units.length,2);assert.equal(calls.length,3);
  for(const c of calls){assert.equal(c.options.headers.authorization,'Bearer test-token');assert.equal(c.options.credentials,'omit');assert(!c.url.includes('test-token'));assert.equal(c.options.body,undefined);}
  await assert.rejects(googleJSON('https://evil.example', 'test-token',{fetchImpl}));
  await assert.rejects(googleJSON(reportURL('2026-12-01','2026-12-02'),'test-token',{fetchImpl:async()=>new Response(JSON.stringify({error:{message:'test-token must never be echoed'}}),{status:401})}),e=>e.expired&&!e.message.includes('test-token'));
  await assert.rejects(googleJSON(reportURL('2026-12-01','2026-12-02'),'test-token',{fetchImpl:async()=>new Response(JSON.stringify({error:{details:[{reason:'SERVICE_DISABLED'}]}}),{status:403})}),/API 사용 설정/);
});
test('report connection config requires administrator authentication and contains no secret',async()=>{
  const env={ADMIN_KEY:'unit-test-only',GOOGLE_CLIENT_ID:'public-client',GOOGLE_CLIENT_SECRET:'never-return'};
  const req=auth=>worker.fetch(new Request('https://letsum.app/api/admin/ad-report-config',{headers:auth?{authorization:'Bearer unit-test-only'}:{}}),env);
  assert.equal((await req(false)).status,401);const r=await req(true);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),{clientId:'public-client'});
  env.ADSENSE_REPORT_CLIENT_ID='dedicated-client';assert.deepEqual(await(await req(true)).json(),{clientId:'dedicated-client'});
});
test('CSV neutralizes spreadsheet formulas and UI keeps authorization in memory with readonly scope',()=>{
  const csv=toCSV([['=HYPERLINK("x")','@x','+1','-4','a,b']]);assert(csv.includes("'=HYPERLINK"));assert(csv.includes("'@x"));assert(csv.includes('"a,b"'));
  const source=readFileSync(new URL('../html/js/admin-ad-reports.js',import.meta.url),'utf8');
  assert(!/localStorage|sessionStorage|indexedDB/.test(source));assert(source.includes('include_granted_scopes:false'));assert(source.includes('hasGrantedAllScopes'));assert(!source.includes('console.log'));
});

test('home and editorial side units stay separate in official reporting',()=>{
  const c=copyDefaults(),units=['home','side','english','multilingual'].map(k=>makeUnit(c.placements[k].slot));
  const map=positionMap({config:c,history:[]},units);
  const a=aggregate(parseReport(fixture(units.map((u,i)=>['2026-12-01',u.reportingDimensionId,'same name',(i+1)*10,i,'0.05']))),map);
  assert.equal(a.groups.find(g=>g.key==='home').impressions,10);
  assert.equal(a.groups.find(g=>g.key==='side').impressions,20);
  assert.equal(a.groups.find(g=>g.key==='english').impressions,30);
  assert.equal(a.groups.find(g=>g.key==='multilingual').impressions,40);
  assert.equal(a.total.impressions,100);
});
