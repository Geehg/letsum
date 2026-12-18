import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';

const origin = 'https://letsum.app', path = '/api/admin/ad-costs';
const sample = {date:'2024-02-29', currency:'USD', amount:'12.3400', updated:0};
function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0007_settings.sql', import.meta.url), 'utf8'));
  t.after(()=>db.close());
  const env = {ADMIN_KEY:'unit-test-admin-key', DB:{prepare(sql) {
    const stmt = db.prepare(sql);
    return {bind(...args) {return {
      first:async()=>stmt.get(...args),
      all:async()=>({results:stmt.all(...args)}),
      run:async()=>({meta:{changes:stmt.run(...args).changes}})
    };}};
  }}};
  const authorization = 'Bearer ' + env.ADMIN_KEY;
  async function send(url, init) {
    const r = await worker.fetch(new Request(url, init), env);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    return r;
  }
  const list = (currency='USD', start='2024-01-01', end='2024-12-31') =>
    send(origin + path + '?' + new URLSearchParams({currency,start,end}), {headers:{authorization}});
  const save = (entry, headers={}) => send(origin + path, {
    method:'POST', headers:{origin,'content-type':'application/json',authorization,...headers},
    body:JSON.stringify({...sample,...entry})
  });
  return {save, list, send, env, db, authorization};
}

test('daily costs require an authenticated letsum.app administrator and same-origin JSON writes', async t=>{
  const {send, save, authorization} = setup(t);
  assert.equal((await send(origin + path)).status, 401);
  assert.equal((await save({}, {authorization:'Bearer invalid'})).status, 401);
  assert.equal((await send('https://type.letsum.app' + path, {headers:{authorization}})).status, 403);
  assert.equal((await send(origin + path, {method:'PUT',headers:{authorization}})).status, 405);
  for (const origin of ['', 'https://other.example']) assert.equal((await save({}, {origin})).status, 403);
  assert.equal((await save({}, {'content-type':'text/plain'})).status, 415);
  assert.equal((await save({amount:'1'.repeat(1025)})).status, 413);
});

test('daily amounts are isolated by date, currency and route, including zero and missing days', async t=>{
  const {save, list, env} = setup(t);
  const publicSettings = () => worker.fetch(new Request(origin + '/api/ad-settings'),env).then(r=>r.json());
  const before = await publicSettings();
  const {item} = await (await save()).json();
  assert.deepEqual(item,{date:sample.date, amount:sample.amount, updated:item.updated});
  assert.ok(Number.isSafeInteger(item.updated) && item.updated>0);
  const prior = (await (await save({date:'2024-01-01',amount:'0'})).json()).item;
  const other = (await (await save({currency:'KRW',amount:'999999999.9999'})).json()).item;
  assert.deepEqual(await (await list()).json(), {items:[prior,item]});
  assert.deepEqual(await (await list('KRW')).json(), {items:[other]});
  assert.deepEqual(await (await list('USD','2024-02-29','2024-02-29')).json(), {items:[item]});
  assert.deepEqual(await (await list('USD','2024-03-01','2024-03-31')).json(), {items:[]});
  assert.deepEqual(await publicSettings(), before);
  assert.equal((await worker.fetch(new Request(origin+'/api/ad-costs'),env)).status,404);
});

test('reject invalid dates, periods over 366 days, unknown currencies, non-decimal amounts or extra data', async t=>{
  const {list,save} = setup(t);
  for (const args of [['USD','2024-01-01','2025-01-01'],['USD','2024-01-02','2024-01-01'],
    ['USD','2023-02-29'],['ZZZ'],['krw']]) assert.equal((await list(...args)).status,400);
  for (const amount of [null,0,-1,'-1','1e3','1.00001','1000000000','00.5','NaN','']) {
    assert.equal((await save({amount})).status,400);
  }
  for (const invalid of [{currency:'ZZZ'},{currency:'usd'},{date:'2024-02-30'},{date:'2024-1-01'},
    {date:'2023-02-29'},{updated:'0'},{updated:1.5},{updated:-1},{earnings:1}]) {
    assert.equal((await save(invalid)).status,400);
  }
  assert.deepEqual(await (await list()).json(),{items:[]});
});

test('concurrent creation, updates and deletion use conditional writes', async t=>{
  const {save,list} = setup(t);
  const creates = await Promise.all([save(),save()]);
  assert.deepEqual(creates.map(r=>r.status).sort(),[200,409]);
  const first = (await creates.find(r=>r.ok).json()).item;
  const edits = await Promise.all(['1.01','2.02'].map(amount=>save({amount,updated:first.updated})));
  assert.deepEqual(edits.map(r=>r.status).sort(),[200,409]);
  const edited = (await edits.find(r=>r.ok).json()).item;
  assert.ok(edited.updated > first.updated);
  assert.equal((await save({updated:first.updated,amount:null})).status,409);
  assert.deepEqual(await (await list()).json(),{items:[edited]});
  assert.deepEqual(await (await save({updated:edited.updated,amount:null})).json(),{item:null});
  assert.equal((await save({updated:edited.updated,amount:'2'})).status,409);
  assert.deepEqual(await (await list()).json(),{items:[]});
});

test('storage errors are never returned as empty cost data', async t=>{
  const {db,list,save} = setup(t);
  db.exec('DROP TABLE settings');
  assert.equal((await list()).status,503);
  assert.equal((await save()).status,503);
});
