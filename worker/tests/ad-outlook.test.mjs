import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';

const origin = 'https://letsum.app', path = '/api/admin/ad-outlook';
const now = Date.parse('2027-06-12T15:30:00Z'); // 00:30 KST on June 13
const day = {date:'2027-06-12', earnings:0.01567, impressions:100, clicks:2};
const report = {site:'letsum.app', currency:'USD', zone:'Asia/Seoul', fetched:now, days:[day]};

function setup(t) {
  t.mock.method(Date, 'now', () => now);
  const db = new DatabaseSync(':memory:');
  for (const name of ['0006_traffic', '0007_settings']) {
    db.exec(readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'));
  }
  t.after(() => db.close());
  const env = {ADMIN_KEY:'unit-test-admin-key', DB:{
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {bind(...args) {return {all:() => ({results:stmt.all(...args)})};}};
    },
    batch(statements) { return statements.map(stmt => stmt.all()); }
  }};
  const authorization = 'Bearer ' + env.ADMIN_KEY;
  async function send(url, init) {
    const r = await worker.fetch(new Request(url, init), env);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    return r;
  }
  const get = () => send(origin + path, {headers:{authorization}});
  const save = (patch={}, headers={}) => send(origin + path, {
    method:'POST', headers:{origin, 'content-type':'application/json', authorization, ...headers},
    body:JSON.stringify({...report, ...patch})
  });
  return {db, send, authorization, get, save};
}

test('outlook is admin-only, restricted to letsum.app and same-origin JSON writes', async t => {
  const {send, save, authorization} = setup(t);
  assert.equal((await send(origin + path)).status, 401);
  assert.equal((await save({}, {authorization:''})).status, 401);
  assert.equal((await send(origin + '/api/ad-outlook')).status, 404);
  assert.equal((await send('https://other.example' + path, {headers:{authorization}})).status, 403);
  assert.equal((await send(origin + path, {method:'DELETE', headers:{authorization}})).status, 405);
  for (const origin of ['', 'https://other.example']) assert.equal((await save({}, {origin})).status, 403);
  assert.equal((await save({}, {'content-type':'text/plain'})).status, 415);
  assert.equal((await save({zone:'x'.repeat(32769)})).status, 413);
});

test('KST dates start on Dec 5 and exclude today, with missing metrics distinct from real zeros', async t => {
  const {db, get, save} = setup(t);
  db.exec(`INSERT INTO traffic VALUES ('2027-06-12','visit','',21), ('2027-06-12','visit','other',12),
    ('2027-06-12','pv','',62), ('2027-06-12','bot','',5), ('2027-06-13','visit','',20),
    ('2027-06-11','pv','',4), ('2027-06-11','visit','',0);
    INSERT INTO settings VALUES ('ad-cost:letsum.app:USD:2027-06-12','"100"',1)`);
  const initial = await (await get()).json();
  assert.equal(initial.updated, null);
  assert.equal(initial.days.length, 190);
  assert.deepEqual(initial.days[0], {date:'2026-12-05', earnings:null, impressions:null, clicks:null, visits:null, views:null});
  assert.deepEqual(initial.days.at(-2), {date:'2027-06-11', earnings:null, impressions:null, clicks:null, visits:0, views:4});
  const saved = await (await save()).json();
  assert.deepEqual(saved.days.at(-1), {...day, visits:33, views:62});
  assert.equal(saved.updated, now);
  db.exec('DELETE FROM traffic');
  assert.deepEqual((await (await get()).json()).days.at(-1), {...day, visits:null, views:null});
  assert.deepEqual(JSON.parse(db.prepare("SELECT data FROM settings WHERE key LIKE 'ad-outlook:%'").get().data), day);
});

test('Tistory never inherits LETSUM traffic, ad data or its last update, even on the same date', async t => {
  const {save, get, db} = setup(t);
  const site = 'tistory.com', blog = {...day, earnings:0.46, impressions:200, clicks:1};
  db.exec("INSERT INTO traffic VALUES ('2027-06-12','visit','',7), ('2027-06-12','pv','',22)");
  const initial = await (await save()).json();
  assert.equal(initial.tistory.updated, null);
  assert.equal(initial.tistory.days[0].date, '2026-12-05');
  assert.deepEqual(initial.tistory.days.at(-1), {date:day.date, earnings:null, impressions:null, clicks:null, visits:null, views:null});
  const both = await (await save({site, days:[blog], fetched:now-400})).json();
  assert.equal(both.updated, now);
  assert.equal(both.tistory.updated, now-400);
  assert.deepEqual(both.days.at(-1), {...day, visits:7, views:22});
  assert.deepEqual(both.tistory.days.at(-1), {...blog, visits:null, views:null});
  assert.deepEqual(both.days, initial.days);
  assert.deepEqual(await (await get()).json(), both);
  assert.deepEqual(await (await save({site, days:[day], fetched:now-500})).json(), both);
  assert.equal((await save({site, days:[{...blog, views:42}]})).status, 400);
  assert.equal((await save({site:'random.tistory.com'})).status, 400);
  const corrected = await (await save({site, days:[{...blog, earnings:0}]})).json();
  assert.deepEqual(corrected.days, initial.days);
  assert.equal(corrected.tistory.days.at(-1).earnings, 0);
});

test('reject unknown fields, wrong scope, stale or incomplete input and duplicate dates atomically', async t => {
  const {save, get} = setup(t);
  for (const patch of [{token:'secret'}, {site:'another.example'}, {currency:'KRW'}, {zone:'UTC'},
    {fetched:now-86400001}, {fetched:now+300001}, {fetched:now-3600000}, {days:[day, day]}, {days:null}]) {
    assert.equal((await save(patch)).status, 400);
  }
  for (const bad of [{date:'2026-12-04'}, {date:'2027-06-13'}, {date:'2027-02-29'}, {date:'2027-1-01'},
    {clicks:0.5}, {impressions:-1}, {earnings:null}, {earnings:'1.00'}, {token:'secret'}, {visits:200}]) {
    const invalid = {...day, date:'2027-06-11', ...bad};
    assert.equal((await save({days:[day, invalid]})).status, 400);
  }
  assert.equal((await (await get()).json()).updated, null);
});

test('a full report uses one bulk write, stale or partial reports never erase days and negative adjustments survive', async t => {
  const {save, get, db} = setup(t);
  const days = (await (await get()).json()).days.map(({date}) => ({...day, date}));
  const full = await save({days, fetched:now-500});
  assert.equal(full.status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM settings').get().n, 190);
  const zero = {...day, earnings:0, impressions:0, clicks:0};
  const other = {...day, date:'2027-06-11', earnings:-0.005};
  const next = await (await save({days:[other, zero]})).json();
  assert.deepEqual(next.days.at(-1), {...zero, visits:null, views:null});
  assert.equal(next.days.at(-2).earnings, other.earnings);
  assert.equal(next.days[0].earnings, day.earnings);
  for (const patch of [{days:[]}, {days, fetched:now-100}, {days}]) {
    assert.deepEqual(await (await save(patch)).json(), next);
  }
  assert.deepEqual(await (await get()).json(), next);
  db.exec('DROP TABLE settings');
  assert.equal((await get()).status, 503);
});
