import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ACCOUNT,CLIENT,reportURL,dateRange,validateRange,previousRange,parseReport,positionMap,aggregate,googleJSON,loadMetadata,toCSV} from '../html/js/adsense-report.js';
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
  assert.deepEqual(url.searchParams.getAll('metrics'),['IMPRESSIONS','CLICKS','ESTIMATED_EARNINGS']);
  assert.equal(url.searchParams.get('reportingTimeZone'),'ACCOUNT_TIME_ZONE');assert.equal(url.searchParams.get('startDate.day'),'1');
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
