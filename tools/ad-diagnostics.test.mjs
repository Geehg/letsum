import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRecorder} from '../html/js/ad-diagnostics.js';
import {summarize,diagnosticsHTML,unfilledRate,mountAdDiagnostics} from '../html/js/admin-ad-diagnostics.js';

function browser() {
  const sent=[],handlers={},timers=new Set();
  function addEventListener(type,cb){handlers[type]=cb;}
  const scope={location:{origin:'https://letsum.app',search:'?query=test-query'},navigator:{},addEventListener,
    document:{addEventListener},setTimeout(cb,ms){assert.equal(ms,12000);timers.add(cb);return cb;},
    clearTimeout(cb){timers.delete(cb);},async fetch(url,request){sent.push([url,request]);}};
  return {record:makeRecorder(scope),scope,sent,handlers,timers};
}
test('aggregate only known positions, one request, timeout, outcome and eligible fallback per unit',()=>{
  const {record,sent,handlers,timers,scope}=browser();
  const first={id:'never-send'},second={},third={};
  record('feedHome','filled',first);
  record('unknown','request',first);
  for (const unit of [first,second,third]) {
    record('feedHome','request',unit);
    record('feedHome','request',unit);
    record('home','filled',unit);
    record('feedHome','fallback',unit);
  }
  record('feedHome','timeout',first);record('feedHome','timeout',first);
  record('feedHome','filled',first);record('feedHome','unfilled',first);
  record('feedHome','unfilled',second);
  record('feedHome','unfill-optimized',third);
  for (const unit of [first,second,third]) {
    record('feedHome','fallback',unit);record('feedHome','fallback',unit);
    record('feedHome','timeout',unit);
  }
  record('settings','config-timeout');record('settings','config-error');
  assert.equal(timers.size,1);
  handlers.visibilitychange();assert.equal(sent.length,0);
  scope.document.hidden=true;handlers.visibilitychange();handlers.pagehide();
  assert.equal(sent.length,1);assert.equal(timers.size,0);
  const [[url,opt]]=sent;
  assert.equal(url,'/api/e');assert.equal(opt.credentials,'omit');assert.equal(opt.mode,'same-origin');
  assert.equal(opt.referrerPolicy,'origin');assert.equal(opt.keepalive,true);
  assert.deepEqual(JSON.parse(opt.body),[
    {e:'ad1',g:'feedHome',s:'request',n:3},{e:'ad1',g:'feedHome',s:'timeout',n:1},
    {e:'ad1',g:'feedHome',s:'filled',n:1},{e:'ad1',g:'feedHome',s:'unfilled',n:1},
    {e:'ad1',g:'feedHome',s:'unfill-optimized',n:1},{e:'ad1',g:'feedHome',s:'fallback',n:1},
    {e:'ad1',g:'settings',s:'config-timeout',n:1}
  ]);
});
test('disable diagnostics off site, with DNT or GPC and on signal changes before flush',()=>{
  for(const override of [{location:{origin:'http://localhost'}},{doNotTrack:'1'},{navigator:{doNotTrack:'1'}},
     {navigator:{globalPrivacyControl:true}}]){
    const {scope,record,sent,handlers,timers}=browser();
    scope.localStorage={getItem:()=>'1'};Object.assign(scope,override);
    record('home','request',{});record('settings','config-error');
    assert.equal(timers.size,0);assert.equal(handlers.pagehide,undefined);assert.equal(sent.length,0);
  }
  const {scope,record,sent,handlers}=browser();
  record('home','request',{});scope.navigator.doNotTrack='1';handlers.pagehide();
  scope.navigator.doNotTrack='0';handlers.pagehide();assert.equal(sent.length,0);
});
test('cap batches, flush on timer and ignore network failures',()=>{
  const {scope,record,sent,timers,handlers}=browser();
  for(let i=0;i<21;i++)record('home','request',{});
  assert.equal(sent.length,1);assert.equal(JSON.parse(sent[0][1].body)[0].n,20);
  for(const cb of timers)cb();
  assert.equal(sent.length,2);assert.equal(JSON.parse(sent[1][1].body)[0].n,1);
  scope.fetch=()=>{throw Error('offline');};
  record('home','request',{});assert.doesNotThrow(handlers.pagehide);assert.equal(timers.size,0);
});

const data={from:'2026-01-01',to:'2026-01-02',rows:[
  ['home','request',12],['home','timeout',8],['home','script-error',2],['home','filled',4],
  ['home','unfilled',1],['feedLogos','unfill-optimized',3],['settings','config-error',9]
].map(([group,event,n])=>({day:'2026-01-02',group,event,n}))};
test('rate only uses observed outcomes and config failures stay separate',()=>{
  const {total,byPosition,byDay}=summarize(data);
  assert.equal(byPosition.size,2);assert.equal(byDay.size,1);assert.equal(unfilledRate(total),.5);
  assert.equal(unfilledRate(byPosition.get('home')),.2);
  assert.equal(unfilledRate(summarize({...data,rows:[]}).total),null);
  assert.match(diagnosticsHTML(data),/50\.0%/);
  assert.match(diagnosticsHTML({...data,rows:[]}),/기록이 없습니다/);
  for(const bad of [{group:'<img>'},{event:'click'},{day:'2025-01-01'},{n:1.5}])
    assert.throws(()=>diagnosticsHTML({...data,rows:[{...data.rows[0],...bad}]}));
});
test('admin refresh removes stale data and handles API errors',async()=>{
  const els={},root={querySelector:key=>(els[key]={value:'7',addEventListener(type,cb){this[type]=cb;},replaceChildren(){this.innerHTML='';}})};
  const calls=[];
  await mountAdDiagnostics(root,async path=>{calls.push(path);if(calls.length>1)throw Error();return data;});
  assert.match(els['#aaDiagResult'].innerHTML,/50\.0%/);
  const days=els['#aaDiagPeriod'];days.value='28';await days.change();
  assert.deepEqual(calls,['ad-diagnostics?days=7','ad-diagnostics?days=28']);
  assert.match(els['#aaDiagNote'].textContent,/가져오지 못했습니다/);
  assert.equal(els['#aaDiagResult'].innerHTML,'');assert.equal(days.disabled,false);
});

test('one experiment bucket per feed unit, frozen on request and privacy gated',()=>{
  const {record,sent,handlers,scope}=browser();
  const card={dataset:{feedVariant:'display12'}};
  const unit={closest:()=>card,dataset:{adSlot:'never-send'}};
  record('feedHome','request',unit);
  card.dataset.feedVariant='native8';
  record('feedHome','request',unit);
  record('feedHome','unfilled',unit);
  record('feedHome','fallback',unit);
  record('home','request',{closest:()=>card});
  record('feedLogos','request',{closest:()=>({dataset:{feedVariant:'unknown'}})});
  handlers.pagehide();
  assert.deepEqual(JSON.parse(sent[0][1].body),[
    ...['request','unfilled','fallback'].map(s=>({e:'ad1',g:'feedHome-display12',s,n:1})),
    {e:'ad1',g:'home',s:'request',n:1},{e:'ad1',g:'feedLogos',s:'request',n:1}
  ]);
  scope.navigator.doNotTrack='1';
  record('feedHome','request',{closest:()=>card});
  handlers.pagehide();assert.equal(sent.length,1);
});

test('experiment outcomes are a subset of page totals, not extra requests',()=>{
  const report={...data,variantRows:[['filled',4],['unfilled',1],['unfill-optimized',3],['timeout',8]]
    .map(([event,n])=>({variant:'native8',event,n}))};
  const result=summarize(report);
  assert.deepEqual(result.total,summarize(data).total);
  assert.equal(result.byVariant.get('native8').filled,4);
  const html=diagnosticsHTML(report).split('피드 실험 브라우저 진단')[2].split('</table>')[0];
  assert.equal(html.match(/<th scope="row">/g).length,6);
  assert.match(html,/50\.0%/);assert.match(html,/—/);
  for(const bad of [{variant:'unknown'},{event:'click'},{n:-1},{event:'config-error'}])
    assert.throws(()=>summarize({...data,variantRows:[{...report.variantRows[0],...bad}]}));
});
