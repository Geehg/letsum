import test from 'node:test';
import assert from 'node:assert/strict';
import {feedRoute} from '../html/js/feed-ads.js';
import {FEED_UNITS,feedDefaults,normalizeFeed} from '../html/js/feed-settings.js';
import {ACCOUNT,CLIENT,positionMap} from '../html/js/adsense-report.js';
import {copyDefaults} from '../html/js/ad-settings.js';
test('restrict every slot to its catalog and keep searches out of unrelated views',()=>{
  const url=path=>new URL(path,'https://letsum.app');
  for(const [k,{path}] of Object.entries(FEED_UNITS)){
    for(const suffix of ['', 'index.html'])assert(feedRoute(k,url(path+suffix)));
    for(const suffix of ['?project=private','#vault','#/guide','brands/test/','?other=1'])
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
