import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';
import {pruneAdDiagnostics} from '../src/ad-diagnostics.js';
const origin='https://letsum.app',key='test-only-admin-credential';
const path='/api/admin/ad-diagnostics';
function setup(t) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  for(const file of ['0003_events.sql','0009_preview_failures.sql'])
    db.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
  const DB={prepare(sql){return {bind(...args){return {
      all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>db.prepare(sql).run(...args)
    };}};},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
  const request=(url,options={})=>worker.fetch(new Request(origin+url,options),{DB,ADMIN_KEY:key});
  const read=(url=path)=>request(url,{headers:{authorization:'Bearer '+key}});
  const post=(items,headers={})=>request('/api/e',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(items)});
  return {DB,db,request,read,post};
}
const row={e:'ad1',g:'feedHome',s:'request',n:1};
test('KST aggregate counters are private and isolated from activity and preview metrics',async t=>{
  const {db,read,post,request}=setup(t);
  assert.equal((await request(path)).status,401);
  assert.equal((await read(path+'?days=30')).status,400);
  const response=await post([row,row,{...row,s:'unfilled'},{...row,s:'script-error'},
    {...row,g:'settings',s:'config-timeout'},{...row,g:'fonts-side',s:'timeout'},
    {e:'visit'},{e:'pf_ok',n:2}]);
  assert.equal(response.status,204);
  await post({...row,n:20});
  const r=await read(path+'?days=1');
  assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  const {from,to,rows}=await r.json();
  assert.equal(from,to);
  assert.equal(rows.length,5);
  assert.deepEqual(rows.find(r=>r.event==='request'),{day:to,group:'feedHome',event:'request',n:22});
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE name GLOB 'ad1:*' AND font!=''").get().n,0);
  const metrics=await (await read('/api/admin/metrics')).json();
  assert.deepEqual(metrics.rows.map(r=>r.name),['visit']);
  assert.deepEqual(metrics.preview.map(r=>r.name),['pf_ok']);
});
test('ignore privacy signals, invalid hosts, free text, clicks, unexpected positions or excessive counts',async t=>{
  const {db,post}=setup(t);
  for(const headers of [{dnt:'1'},{'sec-gpc':'1'},{origin:''},{origin:'https://example.com'}])await post(row,headers);
  const invalid=[{s:'click'},{s:'config-error'},{g:'settings'},{g:'sensitive-name'},{n:'2'},{n:0},{n:21},{n:1.2},{v:'never-store'},{url:'https://example.com/?q=test'}];
  await post(invalid.map(x=>({...row,...x})));
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n,0);
});
test('report and retention windows leave other daily counters alone',async t=>{
  const {DB,db,read}=setup(t);
  const daysAgo=days=>new Date(Date.now()+9*3600e3-86400e3*days).toISOString().slice(0,10);
  for(const days of [2,10,29,80])for(const name of ['visit','ad1:home:filled'])
    db.prepare('INSERT INTO events(day,name,n) VALUES(?,?,1)').run(daysAgo(days),name);
  assert.equal((await (await read()).json()).rows.length,1);
  assert.equal((await (await read(path+'?days=28')).json()).rows.length,2);
  await pruneAdDiagnostics(DB);
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE name GLOB 'ad1:*'").get().n,2);
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE name='visit'").get().n,4);
});

test('whitelist only exact feed experiments, fold totals for old clients and store each event once',async t=>{
  const {post,read,db}=setup(t);
  const requests=['feedHome-native8','feedEnglish-native8','feedHome-display16','feedHome',
    'feedHome-display11','feedLogos-auto8','home-native8','fonts-side-native8','feedHome-native8:request']
    .map(g=>({...row,g}));
  await post(requests);
  await post(requests,{dnt:'1'});await post(requests,{'sec-gpc':'1'});
  assert.equal(db.prepare("SELECT SUM(n) AS n FROM events WHERE name GLOB 'ad1:*'").get().n,4);
  const {rows,variantRows}=await (await read()).json();
  assert.equal(rows.length,2);
  assert.equal(rows.find(r=>r.group==='feedHome').n,3);
  assert.equal(rows.find(r=>r.group==='feedEnglish').n,1);
  assert.equal(variantRows.length,2);
  assert.equal(variantRows.find(r=>r.variant==='native8'&&r.event==='request').n,2);
  assert.equal(variantRows.find(r=>r.variant==='display16'&&r.event==='request').n,1);
});

test('new rail cohort folds into legacy totals once and isolates attributed failures',async t=>{
  const {post,read}=setup(t);
  const v2={...row,g:'fonts-side-v2'};
  await post([{...row,g:'fonts-side'},v2,{...v2,s:'script-csp'}],{'user-agent':'ExampleBot'});
  await post([v2,{...v2,s:'filled'}]);
  await post({...v2,s:'script-http5'},{dnt:'1'});
  const {rail,railDays,rows}=await (await read()).json();
  assert.equal(railDays.length,7);
  assert.deepEqual(railDays.at(-1).automatic,{requests:1,failures:1,causes:{'script-csp':1}});
  assert.deepEqual(railDays.at(-1).regular,{requests:1,failures:0,causes:{}});
  assert.equal(railDays[0].automatic.requests,0);
  assert.deepEqual(rail,{requests:2,failures:1,crawlerRequests:1,crawlerFailures:1,causes:{'script-csp':1}});
  assert.equal(rows.find(r=>r.group==='fonts-side'&&r.event==='request').n,3);
  assert.equal(rows.find(r=>r.event==='script-error').n,1);
});
