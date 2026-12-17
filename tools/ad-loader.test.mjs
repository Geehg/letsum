import test from 'node:test';
import assert from 'node:assert/strict';
import {initAds} from '../html/js/adsense.js';
import {copyDefaults, AD_PREFERENCE_KEY, pagePath, eligible} from '../html/js/ad-settings.js';

function rightSideConfig(){const c=copyDefaults();c.placements.side.fontsPosition='right';return c;}
async function harness(options={}) {
  const scripts=[],styles=[],callbacks={},units=[],observed=[];
  const viewport={width:options.width||1920};let requests=0,notify,mutation;
  const listing=['home','english','multilingual'].includes(options.group);
  const dialog={open:!!options.dialog};
  const search={value:options.search||'',addEventListener:(event,fn)=>callbacks.input=fn},overlay={open:!!options.modal};
  const location={hostname:'letsum.app',search:'',hash:'',pathname:({home:'/',english:'/en/',multilingual:'/multilingual/'})[options.group]||'/font/noto-serif-kr.html',...options.location};
  function placement(type,rect,article) {
    const p={rect,article,inserted:0,template:true,hidden:true,dataset:{pageGroup:options.group||'fonts'}};
    p.classList={contains:name=>name==='ls-ad--rail'&&type==='side'};
    p.closest=()=>({getBoundingClientRect:()=>p.article});
    const template={content:{firstElementChild:{cloneNode:()=>({dataset:{}})}},replaceWith:unit=>{p.inserted++;p.template=false;p.unit=unit;}};
    p.querySelector=s=>s==='.ls-ad-space'?{getBoundingClientRect:()=>p.hidden?{width:0,height:0}:p.rect}:p.template?template:null;
    units.push(p);return p;
  }
  const rail=placement('side',{width:160,height:600,left:1442,right:1602,top:180,bottom:780},{left:510,right:1410});
  const bottom=placement('bottom',{width:728,height:90,left:596,right:1324,top:3000,bottom:3090},{left:510,right:1410});
  class IntersectionObserver {
    constructor(callback){notify=callback;}
    observe(p){observed.push(p);}
    unobserve(){}
  }
  if(listing){units.pop();rail.article={left:320,right:1600};rail.rect={...rail.rect,left:128,right:288};}
  class MutationObserver{constructor(fn){mutation=fn;}observe(){}}
  const document={documentElement:{get clientWidth(){return viewport.width;},classList:{contains:()=>overlay.open}},querySelector:s=>({'#qTop':options.group==='multilingual'?null:search,'#ml-search':options.group==='multilingual'?search:null,'#ml-count':{},'dialog[open]':dialog.open?dialog:null,'#overlay':overlay,'#overlay.open':overlay.open?overlay:null,'#results':{},'.wrap.body':{getBoundingClientRect:()=>rail.article},'.ml-directory':{getBoundingClientRect:()=>rail.article},'#bookRail':options.bookRail?{getBoundingClientRect:()=>({width:136,height:530,left:1620,right:1756})}:null}[s]),querySelectorAll:s=>s==='dialog'?[dialog]:units,
    createElement:tag=>({tag}),head:{appendChild:item=>{
      if(item.tag==='script')item.npaAtLoad=window.adsbygoogle?.requestNonPersonalizedAds;
      (item.tag==='script'?scripts:styles).push(item);
    }}};
  const window={doNotTrack:options.windowDNT,localStorage:{getItem:key=>{assert.equal(key,AD_PREFERENCE_KEY);if(options.storageBlocked)throw new Error('blocked');return options.allowNonPersonalized?'allowed':null;}},innerHeight:900,IntersectionObserver,MutationObserver,addEventListener:(event,fn)=>callbacks[event]=fn};
  const config=options.config||rightSideConfig();
  await initAds({document,window,location,navigator:options.navigator||{},fetch:async()=>{requests++;if(options.httpStatuses?.[requests-1])return {ok:false,status:options.httpStatuses[requests-1]};if(options.offline)throw new Error('offline');return{ok:!options.httpError,json:async()=>({config})};}});
  return {rail,bottom,scripts,styles,callbacks,window,viewport,observed,requests,search,overlay,dialog,location,mutate:()=>mutation?.(),notify:p=>notify?.([{target:p,isIntersecting:true}])};
}
test('privacy and unsupported URLs do not fetch settings or request ads',async()=>{
  for(const options of [{location:{hostname:'localhost'}},{location:{search:'?q=test'}},{location:{hash:'#test'}},{navigator:{globalPrivacyControl:true}}]) {
    const h=await harness(options);assert.equal(h.requests,0);assert.equal(h.scripts.length,0);assert(h.rail.hidden);assert(h.bottom.hidden);
  }
});
test('unavailable, corrupt and disabled server settings leave all ads hidden',async()=>{
  for(const options of [{offline:true},{httpError:true},{config:{}},{config:{...rightSideConfig(),enabled:false}},{config:{...rightSideConfig(),excludedPaths:['/font/noto-serif-kr.html']}}]) {
    const h=await harness(options);h.notify(h.rail);h.notify(h.bottom);assert.equal(h.scripts.length,0);assert(h.rail.hidden);assert(h.bottom.hidden);
  }
});
test('lazy placements use configured slot IDs, one shared script, and never refresh',async()=>{
  const config=rightSideConfig();config.placements.fonts.slot='1234567890';const h=await harness({config});
  assert.equal(h.requests,1);assert.equal(h.styles.length,1);h.notify(h.rail);
  assert.equal(h.rail.inserted,1);assert.equal(h.bottom.inserted,0);assert.equal(h.scripts.length,1);
  h.bottom.rect={...h.bottom.rect,top:500,bottom:590};h.notify(h.bottom);
  assert.equal(h.bottom.unit.dataset.adSlot,'1234567890');assert.equal(h.bottom.unit.dataset.adClient,config.publisher);
  assert.equal(h.scripts.length,1);assert.equal(h.window.adsbygoogle.length,2);
  for(let i=0;i<5;i++){h.notify(h.rail);h.callbacks.resize();}
  assert.equal(h.window.adsbygoogle.length,2);assert.equal(h.requests,1);
});
test('mobile rail stays inert; resizing may request it once',async()=>{
  const h=await harness({width:390});h.notify(h.rail);assert(h.rail.hidden);assert(h.rail.template);assert.equal(h.scripts.length,0);
  h.bottom.rect={width:320,height:100,left:35,right:355,top:300,bottom:400};h.notify(h.bottom);assert.equal(h.window.adsbygoogle.length,1);
  h.viewport.width=1920;h.callbacks.resize();assert.equal(h.rail.inserted,1);assert.equal(h.scripts.length,1);assert.equal(h.window.adsbygoogle.length,2);
});
test('actual geometry prevents content/viewport collisions on both sides',async()=>{
  const right=await harness();right.rail.article.right=1430;right.notify(right.rail);assert.equal(right.rail.inserted,0);
  right.rail.article.right=1410;right.viewport.width=1610;right.notify(right.rail);assert.equal(right.rail.inserted,0);
  const config=rightSideConfig();config.placements.side.fontsPosition='left';const left=await harness({config});
  left.notify(left.rail);assert.equal(left.rail.inserted,0);
  left.rail.rect={...left.rail.rect,left:318,right:478};left.notify(left.rail);assert.equal(left.rail.inserted,1);
  const edge=await harness({config});edge.rail.rect={...edge.rail.rect,left:12,right:172};edge.notify(edge.rail);assert.equal(edge.rail.inserted,0);
});

test('home requests only its own side unit; narrow screens and busy interfaces stay inert',async()=>{
  const config=rightSideConfig();config.placements.home.enabled=true;config.placements.side.enabled=false;
  for(const options of [{width:390},{width:1415},{search:'나눔'},{modal:true}]){
    const h=await harness({config,group:'home',...options});h.notify(h.rail);
    assert(h.rail.hidden);assert(h.rail.template);assert.equal(h.scripts.length,0);
  }
  const h=await harness({config,group:'home'});h.notify(h.rail);
  assert.equal(h.rail.unit.dataset.adSlot,'1031974978');assert.equal(h.bottom.inserted,0);assert.equal(h.window.adsbygoogle.length,1);
  h.search.value='나눔';h.callbacks.input();assert(h.rail.hidden);
  h.search.value='';h.callbacks.input();assert(!h.rail.hidden);
  h.overlay.open=true;h.mutate();assert(h.rail.hidden);
  h.overlay.open=false;h.mutate();assert(!h.rail.hidden);
  h.location.search='?topic=book';h.mutate();assert(h.rail.hidden);
  h.location.search='';h.mutate();assert(!h.rail.hidden);
  h.viewport.width=390;h.callbacks.resize();assert(h.rail.hidden);
  h.viewport.width=1920;h.callbacks.resize();assert(!h.rail.hidden);
  assert.equal(h.window.adsbygoogle.length,1);assert.equal(h.rail.inserted,1);assert.equal(h.scripts.length,1);
});
test('home modal close can initialize once and geometry rejects either content collision',async()=>{
  const config=rightSideConfig();config.placements.home.enabled=true;
  const h=await harness({config,group:'home',modal:true});h.notify(h.rail);assert.equal(h.rail.inserted,0);
  h.overlay.open=false;h.mutate();assert.equal(h.rail.inserted,1);
  config.placements.home.position='right';
  const right=await harness({config,group:'home'});right.rail.rect={...right.rail.rect,left:1632,right:1792};right.rail.article.right=1620;right.notify(right.rail);assert.equal(right.rail.inserted,0);
  config.placements.home.position='left';
  const left=await harness({config,group:'home'});left.rail.rect={...left.rail.rect,left:1632,right:1792};left.notify(left.rail);assert.equal(left.rail.inserted,0);
  left.rail.rect={...left.rail.rect,left:128,right:288};left.notify(left.rail);assert.equal(left.rail.inserted,1);
});

test('home reserves the existing book widget corridor instead of covering it',async()=>{
  const config=rightSideConfig();config.placements.home.enabled=true;
  const left=await harness({config,group:'home',bookRail:true});left.notify(left.rail);assert.equal(left.rail.inserted,1);
  config.placements.home.position='right';
  const right=await harness({config,group:'home',bookRail:true});right.rail.rect={...right.rail.rect,left:1632,right:1792};right.mutate();right.notify(right.rail);
  assert(right.rail.hidden);assert.equal(right.rail.inserted,0);assert.equal(right.scripts.length,0);
});

test('English and multilingual rails remain independent and suppress searches and native dialogs',async()=>{
  for(const group of ['english','multilingual']) {
    const config=rightSideConfig();config.placements[group].enabled=true;config.placements.home.enabled=false;config.placements.side.enabled=false;
    for(const options of [{width:390},{width:1415},{search:'font search'},{modal:true},{dialog:true}]) {
      const h=await harness({config,group,...options});h.notify(h.rail);assert(h.rail.hidden);assert.equal(h.rail.inserted,0);assert.equal(h.scripts.length,0);
    }
    const h=await harness({config,group});h.notify(h.rail);assert.equal(h.rail.unit.dataset.adSlot,config.placements[group].slot);
    h.search.value='Noto';h.callbacks.input();assert(h.rail.hidden);
    h.search.value='';h.callbacks.input();assert(!h.rail.hidden);
    h.dialog.open=true;h.mutate();assert(h.rail.hidden);h.dialog.open=false;h.mutate();assert(!h.rail.hidden);
    h.location.search='?lang=ja';h.mutate();assert(h.rail.hidden);h.location.search='';h.mutate();assert(!h.rail.hidden);
    assert.equal(h.rail.inserted,1);assert.equal(h.window.adsbygoogle.length,1);assert.equal(h.bottom.inserted,0);
    config.placements[group].position='right';const busy=await harness({config,group,bookRail:true});busy.notify(busy.rail);assert(busy.rail.hidden);assert.equal(busy.scripts.length,0);
  }
});

const rollout=Date.parse('2026-12-25T00:00:00+09:00');
test('until the announced date DNT still requires a previous local selection',async t=>{
  t.mock.method(Date,'now',()=>rollout-1);
  for(const options of [{},{storageBlocked:true,allowNonPersonalized:true}]) {
    const h=await harness({navigator:{doNotTrack:'1'},...options});
    assert.equal(h.requests,0);assert.equal(h.scripts.length,0);
  }
  const h=await harness({navigator:{doNotTrack:'1'},allowNonPersonalized:true});
  h.notify(h.rail);assert.equal(h.scripts[0].npaAtLoad,1);
});

test('from midnight KST DNT requests NPA automatically, even with no local storage',async t=>{
  t.mock.method(Date,'now',()=>rollout);
  for(const options of [{navigator:{doNotTrack:'1'}},{windowDNT:'1'},
      {navigator:{doNotTrack:'1'},storageBlocked:true},{navigator:{doNotTrack:'1'},allowNonPersonalized:true}]) {
    const h=await harness(options);
    h.notify(h.rail);assert.equal(h.scripts.length,1);assert.equal(h.scripts[0].npaAtLoad,1);
    h.callbacks.resize();assert.equal(h.window.adsbygoogle.length,1);
    h.bottom.rect={...h.bottom.rect,top:300,bottom:390};h.notify(h.bottom);
    assert.equal(h.window.adsbygoogle.length,2);assert.equal(h.window.adsbygoogle.requestNonPersonalizedAds,1);
    assert.equal(h.scripts.length,1);
  }
  const plain=await harness({navigator:{doNotTrack:'0'}});
  plain.notify(plain.rail);assert.equal(plain.window.adsbygoogle.requestNonPersonalizedAds,undefined);
  const manual=await harness({allowNonPersonalized:true});
  manual.notify(manual.rail);assert.equal(manual.scripts[0].npaAtLoad,1);
});

test('DNT does not override GPC, CMP or site gates, including delayed ad requests',async t=>{
  t.mock.method(Date,'now',()=>rollout+1);
  for(const allowNonPersonalized of [false,true]){
    const h=await harness({navigator:{doNotTrack:'1',globalPrivacyControl:true},allowNonPersonalized});
    assert.equal(h.requests,0);assert.equal(h.scripts.length,0);
  }
  for(const gate of ['enabled','siteApproved','cmpPublished']){
    const h=await harness({navigator:{doNotTrack:'1'},config:{...rightSideConfig(),[gate]:false}});
    h.notify(h.rail);assert.equal(h.scripts.length,0);assert(h.rail.hidden);
  }
  const navigator={doNotTrack:'0'};
  const late=await harness({navigator});
  navigator.doNotTrack='1';late.notify(late.rail);assert.equal(late.scripts[0].npaAtLoad,1);
  navigator.globalPrivacyControl=true;
  late.bottom.rect={...late.bottom.rect,top:300,bottom:390};late.notify(late.bottom);
  assert.equal(late.window.adsbygoogle.length,1);
});

test('ordinary detail ads disappear during auxiliary tools and resume without refreshing',async()=>{
 const h=await harness();h.notify(h.rail);assert.equal(h.rail.inserted,1);
 h.overlay.open=true;h.mutate();assert(h.rail.hidden);assert(h.bottom.hidden);
 h.bottom.rect={...h.bottom.rect,top:300,bottom:390};h.notify(h.bottom);assert.equal(h.bottom.inserted,0);
 h.overlay.open=false;h.mutate();assert.equal(h.rail.inserted,1);assert.equal(h.bottom.inserted,1);
});

test('a rail ending a fraction of a pixel past the edge clearance is still requested',async()=>{
  const config=rightSideConfig();config.placements.home.enabled=true;config.placements.home.position='right';
  // 1706px viewport: content 1274px centred, rail 1522.67-1682.67 against a 1682 clearance line.
  const h=await harness({config,group:'home',width:1706});
  h.rail.article={left:216.67,right:1490.67};h.rail.rect={...h.rail.rect,left:1522.67,right:1682.67};
  h.notify(h.rail);assert.equal(h.rail.inserted,1);
  const far=await harness({config,group:'home',width:1706});
  far.rail.article={left:216.67,right:1490.67};far.rail.rect={...far.rail.rect,left:1530,right:1690};
  far.notify(far.rail);assert.equal(far.rail.inserted,0);
});

test('a unit missed when it first intersected is requested on a later scroll',async()=>{
  const h=await harness();h.notify(h.rail);assert.equal(h.rail.inserted,1);
  h.notify(h.bottom);assert.equal(h.bottom.inserted,0); // still below the viewport when reported
  h.bottom.rect={...h.bottom.rect,top:500,bottom:590};
  h.callbacks.scroll();await new Promise(r=>setTimeout(r,40));
  assert.equal(h.bottom.inserted,1);assert.equal(h.window.adsbygoogle.length,2);
  h.callbacks.scroll();await new Promise(r=>setTimeout(r,40));assert.equal(h.window.adsbygoogle.length,2);
});

test('standard referrals remain eligible without allowing private state, fragments or unknown parameters',async()=>{
  for(const search of ['?srsltid=x&utm_source=google','?gclid=x&gad_source=1','?NaPm=ctx','?ui=en','?ui=ko&utm_source=google']){
    const h=await harness({location:{search}});
    h.notify(h.rail);h.callbacks.pageshow();h.callbacks.resize();
    assert.equal(h.requests,1);assert.equal(h.window.adsbygoogle.length,1);
  }
  for(const location of [{search:'?ui=en&ui=private'},{search:'?ui=en&q=test'},{search:'?srsltid=x&q=test'},{search:'?utm_source=google&project=test'},{search:'?gclid=test',hash:'#vault'}]){
    const h=await harness({location});assert.equal(h.requests,0);assert.equal(h.scripts.length,0);
  }
});
test('retry only transient settings failures once and never duplicate the ad request',async()=>{
  const h=await harness({httpStatuses:[503]});
  h.notify(h.rail);h.callbacks.pageshow();assert.equal(h.requests,2);assert.equal(h.window.adsbygoogle.length,1);
  for(const httpStatuses of [[502,504],[403],[404]]){
    const bad=await harness({httpStatuses});
    bad.notify(bad.rail);assert.equal(bad.requests,httpStatuses.length);assert.equal(bad.scripts.length,0);
  }
});
test('collection paths use topic controls and support exact per-page exclusions',()=>{
  const c=rightSideConfig();
  c.placements.topics.enabled=true;c.placements.topics.desktop=true;
  c.excludedPaths=['/collections/','/collections/books.html'].map(pagePath);
  assert.equal(pagePath('https://letsum.app/collections/index.html'),'/collections/');
  for(const p of ['/collections/','/collections/index.html','/collections/books.html']){
    assert(!eligible(c,'topics','bottom',p,1920));assert(!eligible(c,'topics','side',p,1920));
  }
  assert(eligible(c,'topics','bottom','/collections/menus.html',1920));
  assert.throws(()=>pagePath('/collections/../../admin.html'));
});
