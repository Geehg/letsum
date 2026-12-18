import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPayout} from '../html/js/ad-payout.js';

const snapshot=(date,patch={})=>({
  date,fetched:Date.parse(date+'T00:00:00+09:00'),currency:'USD',
  balance:80,monthToDate:6,rollingTotal:30,reportedDays:30,...patch
});
const estimate=(date,patch)=>buildPayout(snapshot(date,patch));

test('only the unpaid balance and the unfinalized month contribute to threshold progress',()=>{
  const result=estimate('2026-12-18',{reportedDays:10});
  assert.deepEqual(result,{projected:86,remaining:14,pace:1,forecast30:30,eta:'2026-12-31',
    confirmed:false,reached:false,partial:true,finalizing:false,checkCycle:false,
    paymentStart:'2027-01-21',paymentEnd:'2027-01-26'});
  assert.equal(estimate('2026-12-18').partial,false);
  assert.equal(estimate('2026-12-18',{balance:-1,monthToDate:-0.5}).remaining,101.5);
});

test('estimates include today as the first future day and handle a leap day and cent rounding',()=>{
  const leap=estimate('2028-02-28',{balance:99.7,monthToDate:0.1,rollingTotal:3});
  assert.equal(leap.remaining,0.2);
  assert.equal(leap.eta,'2028-02-29');
  assert.equal(leap.paymentStart,'2028-03-21');
  assert.equal(estimate('2028-02-29',{balance:93.99,rollingTotal:0.3}).eta,'2028-02-29');
  assert.equal(estimate('2028-02-29',{balance:93.98,rollingTotal:0.3}).eta,'2028-03-01');
});

test('unconfirmed threshold is known only through yesterday and is payable next month at earliest',()=>{
  const a=estimate('2026-12-19',{balance:99.99,monthToDate:0.01,rollingTotal:0});
  assert.equal(a.confirmed,false);
  assert.equal(a.reached,true);
  assert.equal(a.remaining,0);
  assert.equal(a.eta,'2026-12-18');
  assert.equal(a.paymentStart,'2027-01-21');
  assert.equal(a.paymentEnd,'2027-01-26');
});

test('confirmed balance takes precedence, including during processing and after the window',()=>{
  for(const d of [20,21,26,27]){
    const a=estimate('2026-12-'+d,{balance:100,monthToDate:null,rollingTotal:null,reportedDays:0});
    const month=d<=26?'2026-12':'2027-01';
    assert.equal(a.reached,true);
    assert.equal(a.confirmed,true);
    assert.equal(a.checkCycle,d===21||d===26);
    assert.equal(a.remaining,0);
    assert.equal(a.eta,null);
    assert.equal(a.paymentStart,month+'-21');
    assert.equal(a.paymentEnd,month+'-26');
  }
});

test('month rollover never adds last month twice and surfaces the finalization warning',()=>{
  const a=estimate('2027-01-01',{monthToDate:null,rollingTotal:30});
  assert.equal(a.projected,80);
  assert.equal(a.eta,'2027-01-20');
  assert.equal(a.finalizing,true);
  assert.equal(estimate('2027-01-01',{monthToDate:0}).projected,80);
  assert.equal(estimate('2027-01-05').finalizing,true);
  assert.equal(estimate('2027-01-06').finalizing,false);
  assert.throws(()=>estimate('2027-01-01',{monthToDate:5}));
});

test('missing reports, zero revenue and negative adjustments are distinct and never fabricate an ETA',()=>{
  const missingMonth=estimate('2026-12-18',{monthToDate:null});
  for(const k of ['projected','remaining','eta','paymentStart','paymentEnd'])assert.equal(missingMonth[k],null);
  for(const rollingTotal of [null,0,-3,0.000001]){
    const p=estimate('2026-12-18',{rollingTotal,reportedDays:rollingTotal===null?0:15});
    assert.equal(p.eta,null);
    assert.equal(p.paymentStart,null);
    assert.equal(p.pace,rollingTotal===null?null:rollingTotal/30);
    assert.equal(p.forecast30,rollingTotal===null?null:Math.max(0,rollingTotal));
  }
});

test('reject inconsistent KST snapshots, non-USD amounts and malformed counts',()=>{
  for(const patch of [{date:'2026-12-17'},{fetched:NaN},{currency:'KRW'},{balance:1.234},
    {balance:null},{monthToDate:'4'},{rollingTotal:null},{reportedDays:0},{reportedDays:-1},
    {reportedDays:31},{reportedDays:1.5},{rollingTotal:Infinity}]){
    assert.throws(()=>estimate('2026-12-18',patch));
  }
});

import {ACCOUNT} from '../html/js/adsense-report.js';
import {unpaidUSD,fetchPayout} from '../html/js/admin-payout.js';

const payment=(amount,id='unpaid')=>({name:ACCOUNT+'/payments/'+id,amount});
const payments=[payment('$760.00','youtube-unpaid'),payment('$212.00','2026-08-21'),payment('$18.42')];
test('only the exact unpaid payments account is eligible, even for zero or negative balances',()=>{
  assert.equal(unpaidUSD({payments},'USD'),18.42);
  for(const [text,amount] of [['$0.00',0],['US$1,234.57',1234.57],['-1.50 USD',-1.5],['$-0.59',-.59]])
    assert.equal(unpaidUSD({payments:[payment(text)]},'USD'),amount);
  for(const rows of [[],payments.slice(0,2),[...payments, payment('$5')],[payment('₩30')],[payment('US$12,34')],[payment('A$22')]])
    assert.throws(()=>unpaidUSD({payments:rows},'USD'));
  assert.throws(()=>unpaidUSD({payments},'CAD'));
});

test('KST through yesterday, current month only for balance, 30 full days for velocity',async()=>{
  const fetched=Date.parse('2026-12-17T15:02:00Z');
  const report={headers:[{name:'DATE'},{name:'ESTIMATED_EARNINGS',currencyCode:'USD'}],
    rows:[['2026-11-18','4.99'],['2026-11-30','6'],['2026-12-01','0.51'],['2026-12-17','0.5']]
      .map(vals=>({cells:vals.map(value=>({value}))}))};
  const fetchImpl=async(url,options)=>{
    assert.equal(options.credentials,'omit');
    const u=new URL(url),q=u.searchParams;
    if(u.pathname==='/v2/'+ACCOUNT+'/payments')return Response.json({payments});
    assert.equal(u.pathname,'/v2/'+ACCOUNT+'/reports:generate');
    assert.deepEqual(['startDate.month','startDate.day','endDate.month','endDate.day'].map(k=>q.get(k)),['11','18','12','17']);
    assert.equal(q.has('filters'),false);
    assert.equal(q.has('currencyCode'),false);
    return Response.json(report);
  };
  const get=()=>fetchPayout('token','Asia/Seoul',fetched,{fetchImpl});
  assert.deepEqual(await get(),{date:'2026-12-18',currency:'USD',fetched,balance:18.42,monthToDate:1.01,rollingTotal:12,reportedDays:4});
  report.totalMatchedRows='6';await assert.rejects(get());
  delete report.totalMatchedRows;
  report.rows.push(report.rows[0]);await assert.rejects(get());
  report.rows=[];
  assert.equal(buildPayout(await get()).eta,null);
  assert.equal((await get()).monthToDate,null);
  await assert.rejects(()=>fetchPayout('token','UTC',fetched,{fetchImpl}));
});
