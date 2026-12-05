import test from 'node:test';
import assert from 'node:assert/strict';
import {initAds} from '../html/js/adsense.js';
import {copyDefaults} from '../html/js/ad-settings.js';

async function harness(options={}) {
  const scripts=[],styles=[],callbacks={},units=[],observed=[];
  const viewport={width:options.width||1920};let requests=0,notify;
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
  const document={documentElement:{get clientWidth(){return viewport.width;}},querySelectorAll:()=>units,
    createElement:tag=>({tag}),head:{appendChild:item=>(item.tag==='script'?scripts:styles).push(item)}};
  const window={innerHeight:900,IntersectionObserver,addEventListener:(event,fn)=>callbacks[event]=fn};
  const config=options.config||copyDefaults();
  await initAds({document,window,location:{hostname:'letsum.app',search:'',hash:'',pathname:'/font/noto-serif-kr.html',...options.location},navigator:options.navigator||{},fetch:async()=>{requests++;if(options.offline)throw new Error('offline');return{ok:!options.httpError,json:async()=>({config})};}});
  return {rail,bottom,scripts,styles,callbacks,window,viewport,observed,requests,notify:p=>notify?.([{target:p,isIntersecting:true}])};
}
test('privacy and unsupported URLs do not fetch settings or request ads',async()=>{
  for(const options of [{location:{hostname:'localhost'}},{location:{search:'?q=test'}},{location:{hash:'#test'}},{navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}}]) {
    const h=await harness(options);assert.equal(h.requests,0);assert.equal(h.scripts.length,0);assert(h.rail.hidden);assert(h.bottom.hidden);
  }
});
test('unavailable, corrupt and disabled server settings leave all ads hidden',async()=>{
  for(const options of [{offline:true},{httpError:true},{config:{}},{config:{...copyDefaults(),enabled:false}},{config:{...copyDefaults(),excludedPaths:['/font/noto-serif-kr.html']}}]) {
    const h=await harness(options);h.notify(h.rail);h.notify(h.bottom);assert.equal(h.scripts.length,0);assert(h.rail.hidden);assert(h.bottom.hidden);
  }
});
test('lazy placements use configured slot IDs, one shared script, and never refresh',async()=>{
  const config=copyDefaults();config.placements.fonts.slot='1234567890';const h=await harness({config});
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
  const config=copyDefaults();config.placements.side.position='left';const left=await harness({config});
  left.notify(left.rail);assert.equal(left.rail.inserted,0);
  left.rail.rect={...left.rail.rect,left:318,right:478};left.notify(left.rail);assert.equal(left.rail.inserted,1);
  const edge=await harness({config});edge.rail.rect={...edge.rail.rect,left:12,right:172};edge.notify(edge.rail);assert.equal(edge.rail.inserted,0);
});
