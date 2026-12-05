'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), html = path.join(root, 'html');
const config = JSON.parse(fs.readFileSync(path.join(root, 'tools/state/adsense.json')));
const {build, canServe} = require(path.join(root, 'tools/build_adsense.js'));

// Consent/approval/privacy gates remain independent; future dates must never enable serving.
const now = Date.parse('2026-12-05T12:00:00+09:00');
assert(canServe(config, now));
for (const flag of ['adsEnabled', 'siteApproved', 'cmpPublished']) assert(!canServe({...config, [flag]:false}, now));
assert(!canServe({...config, privacyEffectiveAt:'2099-01-01T00:00:00Z'}, now));
assert(!canServe({...config, privacyEffectiveAt:'unknown'}, now));

// Validate every emitted placement, including all unrelated pages, and keep the three bottom slots intact.
const active = [];
function checkDir(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { checkDir(file); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const name = path.relative(html, file), source = fs.readFileSync(file, 'utf8');
    const slots = [...source.matchAll(/data-ad-slot="(\d+)"/g)].map(m => m[1]);
    const expected = [config.sidePlacements?.[name], config.placements[name]].filter(Boolean);
    assert.deepEqual(slots, expected, name);
    if (!expected.length) continue;
    active.push(name);
    const bottom = source.indexOf('class="ls-ad ls-ad--bottom"');
    assert(bottom > source.lastIndexOf('class="disclaimer"'), name);
    assert(bottom > source.lastIndexOf('data-dl='), name);
    assert(bottom < source.indexOf('</main>'), name);
    assert.equal((source.match(/<script defer src="\/js\/adsense.js/g) || []).length, 1, name);
    if (name === 'guide.html') assert.equal(config.placements[name], '1602264730');
    else if (name.startsWith('topics/')) assert.equal(config.placements[name], '9159031954');
    else if (name.startsWith('font/')) assert.equal(config.placements[name], '4846262752');
    if (config.sidePlacements?.[name]) {
      assert.equal(config.sidePlacements[name], '5771110425');
      assert(source.includes(`<template><ins class="adsbygoogle LETSUM_side_banner"`), name);
      assert(source.includes(`@media(min-width:${name.startsWith('topics/') ? 1760 : 1360}px)`), name);
    }
  }
}
checkDir(html);
assert.equal(active.length, Object.keys(config.placements).length);
for (const name of Object.keys(config.sidePlacements || {})) assert(config.placements[name], name);

// Real generator idempotency and negative scope in an isolated HTML fixture.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'letsum-side-ad-'));
try {
  for (const dir of ['js','css','font','topics']) fs.mkdirSync(path.join(tmp,dir));
  for (const file of ['js/adsense.js','css/adsense.css']) fs.copyFileSync(path.join(html,file),path.join(tmp,file));
  const files = ['guide.html','font/noto-serif-kr.html','topics/commercial-free-korean-fonts.html','font/unlisted-font.html','index.html','admin.html'];
  for (const file of files) fs.writeFileSync(path.join(tmp,file),'<html><head></head><body><main class="wrap"><p>Article</p></main><footer>Footer</footer></body></html>');
  build(tmp,files);
  const first = files.map(file=>fs.readFileSync(path.join(tmp,file),'utf8'));
  build(tmp,files);
  files.forEach((file,i)=>assert.equal(fs.readFileSync(path.join(tmp,file),'utf8'),first[i],file));
  first.slice(3).forEach(source=>assert(!source.includes('data-ad-slot=')));
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }

// Drive actual loader events with controlled geometry: no network, impressions or hidden-state browser access.
const loader = fs.readFileSync(path.join(html,'js/adsense.js'),'utf8');
function harness(options={}) {
  const scripts=[], callbacks={}, units=[], observed=[], released=[];
  const viewport={width:options.width || 1920};
  function unit(type, rect, articleRight) {
    const u={type, rect, articleRight, inserted:0, template:true};
    u.classList={contains:name=>name==='ls-ad--rail' && type==='rail'};
    u.closest=()=>({getBoundingClientRect:()=>({right:u.articleRight})});
    const template={content:{firstElementChild:{cloneNode:()=>({dataset:{adClient:config.publisher}})}},replaceWith:()=>{u.inserted++;u.template=false;}};
    u.querySelector=selector=>selector==='.ls-ad-space' ? {getBoundingClientRect:()=>u.rect} : u.template ? template : null;
    units.push(u); return u;
  }
  const rail = unit('rail',{width:160,height:600,left:1442,right:1602,top:180,bottom:780},1410);
  const bottom = unit('bottom',{width:728,height:90,left:596,right:1324,top:3000,bottom:3090},1410);
  if (options.hidden) rail.rect={...rail.rect,width:0,height:0};
  let notify;
  class IntersectionObserver {
    constructor(callback) { notify=callback; }
    observe(value) { observed.push(value); }
    unobserve(value) { released.push(value); }
  }
  const document={
    documentElement:{get clientWidth(){return viewport.width;}},
    querySelectorAll:()=>units,
    createElement:()=>({}),
    head:{appendChild:script=>scripts.push(script)}
  };
  const window={innerHeight:900,IntersectionObserver,addEventListener:(event,callback)=>{callbacks[event]=callback;}};
  vm.runInNewContext(loader,{document,window,IntersectionObserver,location:{hostname:'letsum.app',search:'',hash:'',...options.location},navigator:{...options.navigator}});
  return {rail,bottom,scripts,window,callbacks,observed,released,viewport,notify:u=>notify?.([{target:u,isIntersecting:true}])};
}
for (const opts of [{location:{hostname:'localhost'}},{location:{search:'?q=font'}},{location:{hash:'#test'}},{navigator:{doNotTrack:'1'}},{navigator:{globalPrivacyControl:true}}]) {
  const h=harness(opts); assert.equal(h.observed.length,0); assert.equal(h.scripts.length,0);
}
const wide=harness();
wide.notify(wide.rail);
assert.equal(wide.rail.inserted,1); assert.equal(wide.bottom.inserted,0); assert.equal(wide.scripts.length,1); assert.equal(wide.window.adsbygoogle.length,1);
wide.bottom.rect={...wide.bottom.rect,top:500,bottom:590}; wide.notify(wide.bottom);
assert.equal(wide.bottom.inserted,1); assert.equal(wide.scripts.length,1); assert.equal(wide.window.adsbygoogle.length,2);
for(let i=0;i<5;i++){wide.notify(wide.rail);wide.callbacks.resize();}
assert.equal(wide.window.adsbygoogle.length,2);

const narrow=harness({width:390,hidden:true});
narrow.notify(narrow.rail); assert.equal(narrow.scripts.length,0); assert(narrow.rail.template);
narrow.bottom.rect={width:320,height:100,left:35,right:355,top:350,bottom:450}; narrow.notify(narrow.bottom);
assert.equal(narrow.window.adsbygoogle.length,1); assert.equal(narrow.rail.inserted,0);
narrow.viewport.width=1920;
narrow.rail.rect={width:160,height:600,left:1442,right:1602,top:180,bottom:780}; narrow.callbacks.resize();
assert.equal(narrow.rail.inserted,1); assert.equal(narrow.scripts.length,1); assert.equal(narrow.window.adsbygoogle.length,2);

const collision=harness(); collision.rail.articleRight=1430; collision.notify(collision.rail);
assert.equal(collision.rail.inserted,0); assert.equal(collision.scripts.length,0);
collision.rail.articleRight=1410; collision.viewport.width=1610; collision.notify(collision.rail);
assert.equal(collision.rail.inserted,0);
console.log(JSON.stringify({status:'passed',approvedPages:active.length,sidePages:Object.keys(config.sidePlacements).length,checks:['approval/privacy gates','all-page scope and existing slots','generator idempotency','hidden mobile rail makes no request','independent lazy units share one script','no refresh on resize or repeated intersection','content and viewport collision guards']},null,2));
