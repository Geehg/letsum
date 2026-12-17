import test from 'node:test';
import assert from 'node:assert/strict';
import {feedRoute,planRows} from '../html/js/feed-ads.js';
import {FEED_UNITS,feedDefaults,normalizeFeed} from '../html/js/feed-settings.js';
import {ACCOUNT,CLIENT,positionMap} from '../html/js/adsense-report.js';
import {copyDefaults} from '../html/js/ad-settings.js';
test('restrict every slot to its catalog and keep searches out of unrelated views',()=>{
  const url=path=>new URL(path,'https://letsum.app');
  for(const [k,{path}] of Object.entries(FEED_UNITS)){
    for(const suffix of ['', 'index.html', '?utm_source=google&srsltid=example', 'index.html?gclid=x','?ui=en&srsltid=example','?ui=ko'])assert(feedRoute(k,url(path+suffix)));
    for(const suffix of ['?ui=en&project=private','?ui=unknown','?gclid=x&project=private','?project=private','#vault','#/guide','brands/test/','?other=1'])
      assert(!feedRoute(k,url(path+suffix)));
    assert(!feedRoute(k,url('/admin.html')));
  }
  assert(feedRoute('feedLogos',url('/logos/#/?origin=kr')));
  assert(feedRoute('feedHome',url('/?q=school')));
  assert(feedRoute('feedMultilingual',url('/multilingual/?lang=ja')));
});
test('unique reporting units and validation, no arbitrary HTML or slots',()=>{
  const feed=feedDefaults();
  const units=Object.values(FEED_UNITS).map(({slot})=>({name:ACCOUNT+'/adclients/'+CLIENT+'/adunits/'+slot,reportingDimensionId:'id'+slot}));
  const map=positionMap({config:copyDefaults(),feed},units);
  assert.equal(map.size,6);
  for(const [key,{slot}] of Object.entries(FEED_UNITS))assert.equal(map.get('id'+slot).key,key);
  for(const bad of [null,{...feed,enabled:1},{...feed,interval:0},{...feed,interval:5.5},{...feed,interval:101},{...feed,script:'no'}])
    assert.throws(()=>normalizeFeed(bad));
  feed.placements.feedMascots.slot='bad';assert.throws(()=>normalizeFeed(feed));
});

function sequence(n, interval, adWidth, skip=[]) {
  const slots=[];
  for(let i=1;i<=n;i++) {
    slots.push(0);
    if(i%interval===0&&!skip.includes(i))slots.push(adWidth);
  }
  return slots;
}

test('48 results with six 8-card placements leave two real cards to append on desktop',()=>{
  assert.equal(planRows(sequence(48,8,1),4,7).append,2);
  assert.equal(planRows(sequence(48,8,1,[16,32,48]),4,7).append,1);
  assert.equal(planRows(sequence(50,8,1,[16,32,48]),4,5).append,3);
  assert.equal(planRows(sequence(48,8,1),1,7).append,0);
  assert.equal(planRows(sequence(48,8,1),3,7).append,0);
  assert.equal(planRows([],4,3).append,0);
});

test('complete rows without stretching ads, including double units, short searches and the final page',()=>{
  for(let cols=1;cols<=5;cols++)for(const every of [4,7,8,12,16,25,100]){
    for(let n=1;n<=105;n++)for(let w=1;w<=Math.min(2,cols);w++){
      const input=sequence(n,every,w,[every*2,every*5]);
      for(const left of [0,1,cols-1]){
        const {spans,append}=planRows(input,cols,left);
        assert(append>=0&&append<=left);
        let used=0;
        spans.forEach((span,i)=>{
          if(input[i])assert.equal(span,input[i]);
          assert(span>0 && used+span<=cols);
          used=(used+span)%cols;
        });
        assert.equal((used+append)%cols,0);
      }
    }
  }
});

import {FEED_VARIANTS,chooseFeedVariant,normalizeFeedMode} from '../html/js/feed-experiment.js';
import {feedAttributes} from '../html/js/feed-ads.js';
test('one equal-probability bucket per page with only the correct attributes for the chosen format',()=>{
  const {publisher}=copyDefaults(),placement=feedDefaults().placements.feedHome;
  assert.deepEqual(feedAttributes(publisher,placement),{adClient:publisher,adSlot:placement.slot,adFormat:'fluid',adLayoutKey:'-6t+ed+2i-1n-4w'});
  for(const mode of [undefined,'standard','bad'])assert.equal(chooseFeedVariant(mode),undefined);
  for(const [i,v] of FEED_VARIANTS.entries()){
    assert.equal(chooseFeedVariant(normalizeFeedMode(v.id),()=>assert.fail()),v);
    for(const start of [0.001,0.999])assert.equal(chooseFeedVariant('compare',()=>(i+start)/6),v);
    assert.deepEqual(feedAttributes(publisher,placement,v),{
      adClient:publisher,adSlot:v.slot,...(v.format==='display'
        ?{adFormat:'rectangle',fullWidthResponsive:'false'}:{adFormat:'fluid',adLayoutKey:'-6t+ed+2i-1n-4w'})
    });
  }
  for(const bad of [null,0,'native7','constructor',{},'display17'])assert.throws(()=>normalizeFeedMode(bad));
});
