'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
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
const listing={'index.html':['home','1031974978'],'en/index.html':['english','3038804174'],'multilingual/index.html':['multilingual','6885890708']};
const feeds={'index.html':'feedHome','en/index.html':'feedEnglish','multilingual/index.html':'feedMultilingual',
  'dingbat/index.html':'feedDingbat','logos/index.html':'feedLogos','mascots/index.html':'feedMascots'};
const active = [],feedPages=[];
const directoryFiles=new Set(['logos','mascots'].flatMap(k=>JSON.parse(fs.readFileSync(path.join(root,'tools',k==='logos'?'logo-app':'mascot-app','dist/build-report.json'))).html_pages.filter(p=>p.route.startsWith('/brand/')).map(p=>k+'/'+p.file)));
function checkDir(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { checkDir(file); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const name = path.relative(html, file), source = fs.readFileSync(file, 'utf8');
    const slots = [...source.matchAll(/data-ad-slot="(\d+)"/g)].map(m => m[1]);
    const directory=directoryFiles.has(name);
    const expected = directory?['5771110425','4846262752']:[config.sidePlacements?.[name], config.placements[name]].filter(Boolean);
    assert.deepEqual(slots, expected, name);
    const markers=[...source.matchAll(/data-ls-feed="([^"]+)"/g)].map(m=>m[1]);
    assert.deepEqual(markers,feeds[name]?[feeds[name]]:[],name);
    if(feeds[name]){
      feedPages.push(name);
      assert.equal((source.match(/src="\/js\/adsense.js/g)||[]).length,1,name);
      assert(source.includes('/css/feed-ads.css?v='+feedHash+'"'), name+' stale in-feed style');
      if(!expected.length)continue;
    }
    if (!expected.length) {assert(!/\/(?:js|css)\/adsense\.(?:js|css)/.test(source),name+' unexpected ad asset');continue;}
    active.push(name);
    const bottom = source.indexOf('class="ls-ad ls-ad--bottom"');
    if(!listing[name]){
    assert(bottom > source.lastIndexOf('class="disclaimer"'), name);
    assert(bottom > source.lastIndexOf('data-dl='), name);
    assert(bottom < source.indexOf('</main>'), name);
    } else {assert.equal(bottom,-1);assert(source.includes(name==='multilingual/index.html'?'<section class="wrap ml-directory" aria-label="다국어 폰트 찾기"><!--ADSENSE-->':'<div class="wrap body"><!--ADSENSE-->')); }
    assert.equal((source.match(/<script type="module" src="\/js\/adsense.js/g) || []).length, 1, name);
    if (name === 'guide.html') assert.equal(config.placements[name], '1602264730');
    else if (name.startsWith('topics/')) assert.equal(config.placements[name], '9159031954');
    else if (name.startsWith('font/')) assert.equal(config.placements[name], '4846262752');
    if (config.sidePlacements?.[name]) {
      assert.equal(config.sidePlacements[name],listing[name]?.[1]||'5771110425');
      assert(source.includes(`<template><ins class="adsbygoogle LETSUM_side_banner"`), name);
      assert.equal((source.match(/data-page-group="(guide|topics|fonts|logos|mascots|home|english|multilingual)" hidden/g)||[]).length,listing[name]?1:2,name);
    }
  }
}
const feedHash = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(html,'css/feed-ads.css'))).digest('hex').slice(0,10);
checkDir(html);
assert.equal(feedPages.length,6);
assert.equal(active.filter(n=>! /^(logos|mascots)\//.test(n)).length, Object.keys(config.placements).length+3);
for (const name of Object.keys(config.sidePlacements || {})) assert(listing[name]||config.placements[name], name);

// Real generator idempotency and negative scope in an isolated HTML fixture.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'letsum-side-ad-'));
try {
  for (const dir of ['js','css','font','topics','en','multilingual']) fs.mkdirSync(path.join(tmp,dir));
  for (const file of ['js/adsense.js','js/ad-settings.js','css/adsense.css','css/feed-ads.css']) fs.copyFileSync(path.join(html,file),path.join(tmp,file));
  const files = ['guide.html','font/noto-serif-kr.html','topics/commercial-free-korean-fonts.html','font/unlisted-font.html','index.html','admin.html','en.html','multilingual.html','dingbat.html','en/index.html','multilingual/index.html'];
  for (const file of files) fs.writeFileSync(path.join(tmp,file),'<html><head></head><body><main class="wrap"><p>Article</p></main><footer>Footer</footer></body></html>');
  fs.writeFileSync(path.join(tmp,'index.html'),'<html><head></head><body><header>Search</header><div class="wrap body"><main>Fonts</main></div></body></html>');
  fs.writeFileSync(path.join(tmp,'en/index.html'),'<html><head></head><body><div class="wrap body"><main>English</main></div></body></html>');
  fs.writeFileSync(path.join(tmp,'multilingual/index.html'),'<html><head></head><body><main><section class="wrap ml-directory" aria-label="다국어 폰트 찾기">Fonts</section></main></body></html>');
  build(tmp,files);
  const first = files.map(file=>fs.readFileSync(path.join(tmp,file),'utf8'));
  build(tmp,files);
  files.forEach((file,i)=>assert.equal(fs.readFileSync(path.join(tmp,file),'utf8'),first[i],file));
  first.forEach((source,i)=>{if(i>=3&&!listing[files[i]])assert(!source.includes('data-ad-slot='));});
  assert.equal((first[4].match(/data-ad-slot=/g)||[]).length,1);
  for(const [file,[group]] of Object.entries(listing)){const source=first[files.indexOf(file)];assert.equal((source.match(/data-ad-slot=/g)||[]).length,1);assert(source.includes('data-page-group="'+group+'"'));}
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }

// Runtime loader/config behavior is exercised by node --test tools/ad-loader.test.mjs.
console.log(JSON.stringify({status:'passed',approvedPages:active.length,sidePages:Object.keys(config.sidePlacements).length,checks:['build approval/privacy gates','all-page scope and existing slots','generator idempotency','inert hidden placements awaiting server settings']},null,2));
