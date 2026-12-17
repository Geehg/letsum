import test from 'node:test';
import assert from 'node:assert/strict';
import {ACCOUNT,CLIENT,positionMap,aggregate,feedComparison,toCSV} from '../html/js/adsense-report.js';
import {comparisonRows,comparisonExport,mountFeedComparison} from '../html/js/feed-comparison.js';
import {copyDefaults} from '../html/js/ad-settings.js';
import {feedDefaults} from '../html/js/feed-settings.js';
import {FEED_VARIANTS} from '../html/js/feed-experiment.js';

const config=copyDefaults(),feed=feedDefaults();
const makeUnit=(slot,id='report-'+slot)=>({name:ACCOUNT+'/adclients/'+CLIENT+'/adunits/'+slot,reportingDimensionId:id,displayName:'same name'});
const units=FEED_VARIANTS.map(v=>makeUnit(v.slot));
const mapping=positionMap({config,feed},units);
const find=(format,n)=>FEED_VARIANTS.find(v=>v.format===format&&v.interval===n);
const first=find('native',8);
const sample=(v,requests,matched,earnings)=>({
  date:'2026-12-18',unitId:'report-'+v.slot,name:'same name',impressions:10,clicks:1,requests,matched,earnings
});
const rows=FEED_VARIANTS.map(v=>v===first?sample(v,90,90,0.25):sample(v,10,0,0));
const model=(data=rows,map=mapping)=>feedComparison(aggregate({rows:data},map),map);
const options={currency:'USD',range:{start:'2026-12-18',end:'2026-12-19'},timeZone:'Asia/Seoul'};

test('dedicated IDs isolate all six variants from legacy menu ads, unknown units and similarly named units',()=>{
  assert.equal(FEED_VARIANTS.length,6);
  assert.equal(new Set(FEED_VARIANTS.map(v=>v.slot)).size,6);
  for(const fmt of ['native','display'])for(const every of [8,12,16]){
    const v=find(fmt,every);
    assert.equal(mapping.get('report-'+v.slot).key,'experiment:'+v.id);
  }
  const menu=feed.placements.feedHome;
  const extended=positionMap({config,feed},[...units,makeUnit(menu.slot)]);
  const current=aggregate({rows:[...rows,sample(menu,100,55,2),{...sample(first,300,200,5),unitId:first.slot}]},extended);
  assert.equal(current.groups.find(g=>g.key==='feedHome').earnings,2);
  assert.equal(current.total.earnings,7.25);
  const groups=feedComparison(current,extended);
  for(const list of Object.values(groups))assert.equal(list.reduce((s,g)=>s+g.metrics.earnings,0),0.25);
});

test('weighted coverage and RPM use the right denominators after summing across days and combinations',()=>{
  const groups=model([...rows,{...sample(first,10,0,0.25),date:'2026-12-19'}]);
  const pair=groups.pair.find(x=>x.slot===first.slot);
  assert.equal(pair.metrics.coverage,0.9);
  assert.equal(pair.metrics.requestRpm,5);
  assert.equal(pair.metrics.rpm,25);
  assert.equal(pair.status,'표본 부족');
  assert.equal(groups.format[0].metrics.coverage,90/120);
  assert.equal(groups.interval[0].metrics.coverage,90/110);
  assert.equal(groups.interval[0].metrics.earnings,0.5);
  assert.equal(groups.interval[0].metrics.requestRpm,500/110);
  assert.equal(groups.format[1].metrics.coverage,0);
  assert.equal(groups.format[1].metrics.earnings,0);
});

test('missing units, shared slots and incomplete groups are not counted as zero',()=>{
  const selected=units.find(u=>u.reportingDimensionId==='report-'+first.slot);
  const other={...selected,name:'accounts/other/adclients/'+CLIENT+'/adunits/'+first.slot};
  const missing=units.filter(u=>u!==selected);
  const modified=feedDefaults();modified.placements.feedHome.slot=first.slot;
  const maps=[
    positionMap({config,feed},[...missing,other]),
    positionMap({config,feed},[...units,makeUnit(feed.placements.feedHome.slot,selected.reportingDimensionId)]),
    positionMap({config,feed},[...units,makeUnit(first.slot,'duplicate-id')]),
    positionMap({config,feed,history:[{config,feed:modified}]},units)
  ];
  for(const m of maps){
    const g=model(rows,m);
    assert.equal(g.pair.find(v=>v.slot===first.slot).metrics,null);
    assert.equal(g.interval[0].metrics,null);
    assert.equal(g.format[0].metrics,null);
    assert.equal(g.format[1].metrics.earnings,0);
  }
  const empty=model([]);
  for(const row of Object.values(empty).flat())assert.equal(row.metrics,null);
  const partial=model([sample(first,100,55,3)]);
  assert.equal(partial.interval[0].metrics,null);
  assert.equal(partial.pair.find(v=>v.slot===first.slot).metrics.earnings,3);
});

test('unavailable request counts leave revenue intact and no denominator produces no rate',()=>{
  const missing=model([...rows,sample(first,null,null,0.125)]);
  assert.equal(missing.format[0].metrics.coverage,null);
  assert.equal(missing.format[0].metrics.requestRpm,null);
  assert.equal(missing.format[0].metrics.requests,null);
  assert.equal(missing.format[0].metrics.earnings,0.375);
  const zero=model([sample(first,0,0,0)]).pair.find(v=>v.slot===first.slot);
  assert.equal(zero.metrics.requests,0);
  assert.equal(zero.metrics.coverage,null);
  assert.equal(zero.metrics.requestRpm,null);
});

test('CSV includes all grouping levels, no synthetic zeroes and HTML escapes labels',()=>{
  const groups=model([]);
  groups.pair[0].label='=<img onerror="bad">';
  const csv=comparisonExport({...options,groups});
  assert.equal(csv.length,12);
  assert(csv.every(row=>row.length===csv[0].length));
  assert(toCSV(csv).includes("'=<img"));
  assert(csv[1].slice(9).every(value=>value==null));
  const html=comparisonRows(groups.pair,'USD');
  assert(!html.includes('<img'));assert(html.includes('&lt;img'));assert(html.includes('—'));
});

test('group selector, export and clearing the active report do not retain stale results',()=>{
  const elements=new Map();
  const root={querySelector(selector){
    if(!elements.has(selector))elements.set(selector,{value:'pair',addEventListener(name,fn){this[name]=fn;}});
    return elements.get(selector);
  }};
  const el=s=>root.querySelector('#fc'+s);
  let downloads=0;
  const ui=mountFeedComparison(root,()=>downloads++);
  assert(el('Results').hidden);
  ui.render({...options,groups:model()});
  assert(!el('Results').hidden);
  assert.equal(el('Rows').innerHTML.match(/<tr>/g).length,6);
  el('Group').value='interval';el('Group').change();
  assert.equal(el('Rows').innerHTML.match(/<tr>/g).length,3);
  el('Export').click();assert.equal(downloads,1);
  ui.clear();assert(el('Results').hidden);assert.equal(el('Rows').textContent,'');
  el('Export').click();assert.equal(downloads,1);
});
