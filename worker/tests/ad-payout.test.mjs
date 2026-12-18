import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';

const origin = 'https://letsum.app', path = '/api/admin/ad-payout', DAY = 86400000;
const now = Date.parse('2027-06-12T15:30:00Z'); // June 13, 00:30 KST
const sample = {fetched:now, currency:'USD', date:'2027-06-13', balance:9.99,
  monthToDate:0.03944, rollingTotal:0.58937, reportedDays:28};

function setup(t) {
  let time = now;
  t.mock.method(Date, 'now', () => time);
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0007_settings.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
  const env = {ADMIN_KEY:'unit-test-admin-key', DB:{
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {bind(...args) {return {all:() => ({results:stmt.all(...args)})};}};
    },
    batch(statements) {return statements.map(stmt => stmt.all());}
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
    body:JSON.stringify({...sample, ...patch})
  });
  return {db, send, authorization, get, save, at(ms) {time = ms;}};
}

test('only the letsum.app administrator may read balances or submit same-origin JSON', async t => {
  const {send, save, authorization} = setup(t);
  assert.equal((await send(origin + path)).status, 401);
  assert.equal((await save({}, {authorization:''})).status, 401);
  assert.equal((await send(origin + '/api/ad-payout')).status, 404);
  assert.equal((await send('https://other.example' + path, {headers:{authorization}})).status, 403);
  assert.equal((await send(origin + path, {method:'DELETE', headers:{authorization}})).status, 405);
  for (const origin of ['', 'https://other.example']) assert.equal((await save({}, {origin})).status, 403);
  assert.equal((await save({}, {'content-type':'text/plain'})).status, 415);
  assert.equal((await save({token:'a'.repeat(1025)})).status, 413);
});

test('reject stale dates, inconsistent counts, non-USD amounts, raw response or credentials', async t => {
  const {save, get} = setup(t);
  for (const patch of [{token:''}, {account:'sample'}, {payments:[]}, {currency:'KRW'}, {date:'2027-06-12'},
    {fetched:now-3600000}, {fetched:now-3600000, date:'2027-06-12'}, {fetched:now+300001}, {fetched:1e15},
    {balance:'9.99'}, {balance:null}, {balance:0.001}, {balance:-0.031}, {reportedDays:-1}, {reportedDays:31},
    {reportedDays:1.5}, {reportedDays:0}, {rollingTotal:null}, {rollingTotal:'1'}, {monthToDate:null},
    {monthToDate:'0.37'}, {monthToDate:undefined}, {reportedDays:0, rollingTotal:null}]) {
    assert.equal((await save(patch)).status, 400);
  }
  assert.deepEqual(await (await get()).json(), {snapshots:[]});
});

test('one snapshot per KST date, newer corrections win, zero and signed totals preserved', async t => {
  const {save, get, db} = setup(t);
  assert.deepEqual(await (await save()).json(), {snapshots:[sample]});
  const newer = {...sample, fetched:now+1, balance:-1.01, monthToDate:-0.0002, rollingTotal:0};
  assert.deepEqual(await (await save(newer)).json(), {snapshots:[newer]});
  for (const fetched of [now-1234, now+1]) {
    assert.deepEqual(await (await save({fetched, balance:500})).json(), {snapshots:[newer]});
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM settings').get().n, 1);
  assert.deepEqual(await (await get()).json(), {snapshots:[newer]});
});

test('first day uses zero, unavailable estimates remain null and writes prune only old payout keys', async t => {
  const {save, get, db, at} = setup(t);
  const first = {...sample, fetched:Date.parse('2027-05-31T15:00:00Z'), date:'2027-06-01',
    balance:0, monthToDate:0, rollingTotal:null, reportedDays:0};
  at(first.fetched);
  assert.equal((await save({...first, monthToDate:null})).status, 400);
  assert.deepEqual(await (await save(first)).json(), {snapshots:[first]});
  at(now);
  const next = {...sample, monthToDate:null, rollingTotal:null, reportedDays:0};
  assert.deepEqual(await (await save(next)).json(), {snapshots:[first, next]});
  const last = {...sample, fetched:first.fetched+399*DAY, date:'2028-07-04'};
  at(last.fetched);
  assert.deepEqual(await (await save(last)).json(), {snapshots:[first, next, last]});
  db.exec("INSERT INTO settings VALUES ('ad-outlook:letsum.app:USD:2026-12-05','{}',1)");
  at(last.fetched+DAY);
  assert.deepEqual(await (await get()).json(), {snapshots:[next, last]});
  const today = {...last, date:'2028-07-05', fetched:last.fetched+DAY};
  assert.deepEqual(await (await save(today)).json(), {snapshots:[next, last, today]});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM settings').get().n, 4);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM settings WHERE key LIKE 'ad-outlook:%'").get().n, 1);
  db.exec('DROP TABLE settings');
  assert.equal((await get()).status, 503);
});
