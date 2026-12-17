import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import {copyDefaults,normalize,eligible,sideMinWidth,layoutCSS,sideContentWidth,sideContentLeft} from '../../html/js/ad-settings.js';
function legacyDirectory(c){for(const k of ['logos','mascots']){delete c.placements[k];delete c.placements.side[k];delete c.placements.side[k+'Position'];}return c;}
const origin='https://letsum.app',key='test-only-admin-credential';
function setup(t) {
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY,data TEXT NOT NULL,updated INTEGER NOT NULL)');t.after(()=>db.close());
  const DB={prepare(sql){return{bind(...args){return{first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};}};
  const env={DB,ADMIN_KEY:key};
  const request=(path,init={})=>worker.fetch(new Request(origin+path,init),env);
  const read=()=>request('/api/admin/ad-settings',{headers:{authorization:'Bearer '+key}});
  const post=(config,revision=0,extra={})=>request('/api/admin/ad-settings',{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+key,...extra},body:JSON.stringify({config,expectedRevision:revision})});
  return {env,request,read,post,db};
}
test('public defaults match existing placements; administrator history is private',async t=>{
  const {request,read,post}=setup(t);
  const r=await request('/api/ad-settings');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
  const b=await r.json();assert.deepEqual(b.config,normalize(copyDefaults()));assert.equal(b.revision,0);assert.equal(b.history,undefined);
  assert.equal((await request('/api/admin/ad-settings')).status,401);
  const c=copyDefaults();c.enabled=false;const s=await(await post(c)).json();assert(s.ok);assert(s.revision>0);assert.equal(s.history.length,1);
  assert.equal((await(await request('/api/ad-settings')).json()).config.enabled,false);
  assert.equal((await(await request('/api/ad-settings')).json()).history,undefined);
  assert.equal((await(await read()).json()).history.length,1);
});
test('same-origin, auth and schema validation reject unsafe changes',async t=>{
  const {request,post}=setup(t);
  assert.equal((await post(copyDefaults(),0,{authorization:'Bearer wrong'})).status,401);
  assert.equal((await post(copyDefaults(),0,{origin:'https://evil.example'})).status,403);
  assert.equal((await request('/api/admin/ad-settings',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({config:copyDefaults(),expectedRevision:0})})).status,403);
  const mutations=[c=>c.publisher='ca-pub-0000000000000000',c=>c.enabled='true',c=>c.placements.fonts.slot='<script>',c=>c.placements.side.gap=0,c=>c.placements.side.minArticle=3001,c=>c.placements.side.size='9999x9999',c=>c.bottom.marginDesktop=-1,c=>c.excludedPaths=['https://other.example/font/x.html'],c=>c.excludedPaths=['/admin.html'],c=>c.excludedPaths=Array(201).fill('/guide.html'),c=>c.startsAt='wrong',c=>{c.startsAt='2026-12-08T00:00:00Z';c.endsAt='2026-12-07T00:00:00Z';},c=>c.html='<script>'];
  for(const mutate of mutations){const c=copyDefaults();mutate(c);assert.equal((await post(c)).status,400);}
});
test('compare-and-swap prevents lost concurrent updates and keeps ten restorable versions',async t=>{
  const {read,post}=setup(t);
  const first=await Promise.all([post(copyDefaults()),post({...copyDefaults(),enabled:false})]);
  assert.deepEqual(first.map(r=>r.status).sort(),[200,409]);
  let current=await(await read()).json();
  assert.equal((await post(copyDefaults(),0)).status,409);
  for(let i=0;i<12;i++){const c=copyDefaults();c.bottom.marginDesktop=40+i;current=await(await post(c,current.revision)).json();assert(current.ok);}
  assert.equal(current.history.length,10);
  const restore=current.history[4].config;
  const result=await(await post(restore,current.revision)).json();assert.deepEqual(result.config,restore);assert(result.revision>current.revision);
});
test('database failure fails closed instead of returning enabled defaults',async t=>{
  const {env,request}=setup(t);env.DB.prepare=()=>{throw new Error('offline');};assert.equal((await request('/api/ad-settings')).status,503);
});
test('eligibility honors gates, schedule, exact page exclusions and geometry',()=>{
  const c=normalize(copyDefaults()),now=Date.parse('2026-12-05T06:00:00Z');
  assert(eligible(c,'fonts','side','/font/noto-serif-kr.html',1360,now));assert(!eligible(c,'topics','side','/topics/x.html',1700,now));
  for(const k of ['enabled','siteApproved','cmpPublished'])assert(!eligible({...c,[k]:false},'guide','bottom','/guide.html',390,now));
  assert(!eligible({...c,startsAt:'2099-01-01T00:00:00Z'},'guide','bottom','/guide.html',390,now));
  assert(!eligible({...c,endsAt:'2026-12-01T00:00:00Z'},'guide','bottom','/guide.html',390,now));
  assert(!eligible({...c,excludedPaths:['/guide.html']},'guide','bottom','/guide.html',390,now));
  const custom=copyDefaults();custom.placements.side.size='300x600';custom.placements.side.position='left';custom.placements.side.minArticle=1024;
  assert.equal(sideMinWidth(custom,'fonts'),1636);assert(layoutCSS(custom,'fonts').includes('right:calc(100% + 32px);left:auto'));
  assert(!eligible(custom,'fonts','side','/font/x.html',1600,now));assert(eligible(custom,'fonts','side','/font/x.html',1700,now));
  custom.placements.fonts.mobile=false;assert(!eligible(custom,'fonts','bottom','/font/x.html',799,now));assert(eligible(custom,'fonts','bottom','/font/x.html',800,now));
});

test('legacy saved settings migrate without enabling home or resetting existing controls',async t=>{
  const {db,request,post,read}=setup(t),legacy=copyDefaults();
  legacyDirectory(legacy);legacy.schema=1;delete legacy.placements.side.fontsPosition;for(const k of ['home','english','multilingual'])delete legacy.placements[k];legacy.placements.side.position='left';legacy.placements.guide.enabled=false;
  legacy.excludedPaths=['/guide.html'];legacy.bottom.marginDesktop=96;
  db.prepare('INSERT INTO settings VALUES (?,?,?)').run('ad_settings_v1',JSON.stringify({config:legacy,history:[]}),123);
  const state=await(await request('/api/ad-settings')).json();
  assert.equal(state.config.schema,5);assert.equal(state.config.placements.home.enabled,false);assert.equal(state.revision,123);
  for(const k of ['guide','topics','fonts','side'])assert.deepEqual(state.config.placements[k],k==='side'?{...legacy.placements[k],fontsPosition:'left',logos:false,mascots:false,logosPosition:'left',mascotsPosition:'left'}:legacy.placements[k]);
  assert.deepEqual(state.config.bottom,legacy.bottom);assert.deepEqual(state.config.excludedPaths,legacy.excludedPaths);
  const stale=await post(legacy,123);assert.equal(stale.status,400);assert.match((await stale.json()).error,/새로고침/);
  const next=state.config;next.placements.home.enabled=true;next.placements.home.position='left';
  const saved=await(await post(next,123)).json();assert(saved.ok);assert.deepEqual(saved.config.placements.home,next.placements.home);
  assert.equal(saved.history[0].config.placements.home.enabled,false);
  assert.equal((await(await read()).json()).config.placements.side.position,'left');
});
test('home is an independent, exact-path, PC-only side placement with safe geometry',()=>{
  const c=copyDefaults(),now=Date.parse('2026-12-05T06:00:00Z');
  assert(!eligible(c,'home','side','/',1920,now));
  c.placements.home.enabled=true;c.placements.side.enabled=false;
  for(const p of ['/','/index.html'])assert(eligible(c,'home','side',p,1760,now));
  for(const w of [390,1280,1415])assert(!eligible(c,'home','side','/',w,now));
  for(const p of ['/en.html','/multilingual.html','/font/example.html','/admin.html'])assert(!eligible(c,'home','side',p,1920,now));
  assert(!eligible(c,'home','bottom','/',2560,now));
  for(const p of ['/','/index.html']){
    const excluded=normalize({...c,excludedPaths:[p]});
    for(const alias of ['/','/index.html'])assert(!eligible(excluded,'home','side',alias,2560,now));
  }
  c.placements.home.size='300x600';assert.equal(sideMinWidth(c,'home'),1696);
  assert(!eligible(c,'home','side','/',1695,now));assert(eligible(c,'home','side','/',1920,now));
  assert(layoutCSS(c,'home').includes('.wrap.body{position:relative}'));
  assert(layoutCSS(c,'home').includes('min-height:700px'));
  for(const mutate of [h=>h.slot='x',h=>h.gap=0,h=>h.size='1x1',h=>h.minWidth=1279,h=>h.position='fixed']){
    const invalid=copyDefaults();mutate(invalid.placements.home);assert.throws(()=>normalize(invalid));
  }
});

test('schema 2 migrates home settings; old saves cannot erase language settings',async t=>{
  const {db,request,post}=setup(t),legacy=copyDefaults();legacyDirectory(legacy);legacy.schema=2;delete legacy.placements.side.fontsPosition;delete legacy.placements.english;delete legacy.placements.multilingual;
  legacy.placements.home.enabled=true;legacy.placements.home.gap=60;
  db.prepare('INSERT INTO settings VALUES (?,?,?)').run('ad_settings_v1',JSON.stringify({config:legacy,history:[]}),123);
  const state=await(await request('/api/ad-settings')).json();
  assert.equal(state.config.schema,5);assert.deepEqual(state.config.placements.home,legacy.placements.home);
  for(const g of ['english','multilingual'])assert.equal(state.config.placements[g].enabled,false);
  assert.equal((await post(legacy,123)).status,400);
  state.config.placements.english.enabled=true;
  const saved=await(await post(state.config,123)).json();assert(saved.ok);assert(saved.config.placements.english.enabled);assert(!saved.config.placements.multilingual.enabled);assert(saved.config.placements.home.enabled);
});
test('language rails accept only own canonical routes, never bottoms or narrow screens',()=>{
  for(const [group,path] of [['english','/en/'],['multilingual','/multilingual/']]) {
    const c=copyDefaults();assert(!eligible(c,group,'side',path,1920));c.placements[group].enabled=true;c.placements.side.enabled=false;
    for(const route of [path,path+'index.html'])assert(eligible(c,group,'side',route,1760));
    for(const route of ['/','/en.html','/multilingual.html','/admin.html'])assert(!eligible(c,group,'side',route,1920));
    for(const width of [390,1280,1415])assert(!eligible(c,group,'side',path,width));
    assert(!eligible(c,group,'bottom',path,2560));
    for(const route of [path,path+'index.html']){const excluded=normalize({...c,excludedPaths:[route]});for(const alias of [path,path+'index.html'])assert(!eligible(excluded,group,'side',alias,2560));}
    c.placements[group].size='300x600';assert.equal(sideMinWidth(c,group),1696);assert(!eligible(c,group,'side',path,1695));
    for(const mutate of [p=>p.slot='x',p=>p.enabled='true',p=>p.gap=0,p=>p.minWidth=1]){const invalid=copyDefaults();mutate(invalid.placements[group]);assert.throws(()=>normalize(invalid));}
  }
});

test('listing gutters preserve readable content, ad width and screen-edge clearance at normal desktop zoom',()=>{
  for(const group of ['home','english','multilingual'])for(const size of ['160x600','300x250','300x600']) {
    const c=copyDefaults(),s=c.placements[group];s.enabled=true;s.size=size;
    const adWidth=Number(size.split('x')[0]);
    for(const width of [390,1280,1366,1415,1425,1440,1595,1600,1920,2560]) {
      const route={home:'/',english:'/en/',multilingual:'/multilingual/'}[group];
      if(!eligible(c,group,'side',route,width))continue;
      const content=sideContentWidth(c,group,width),left=(width-content)/2;
      assert(content>=960);assert(content<=1280);
      assert(left-s.gap-adWidth>=24);assert(left+content+s.gap+adWidth<=width-24);
    }
    s.minWidth=2100;assert.equal(sideMinWidth(c,group),2100);
  }
});

test('schema 3 preserves all live placements while giving ordinary font pages a left rail',()=>{
  const old=copyDefaults();legacyDirectory(old);old.schema=3;delete old.placements.side.fontsPosition;
  old.placements.home.enabled=true;old.placements.home.position='right';old.placements.fonts.mobile=false;
  const next=normalize(old);
  assert.equal(next.schema,5);assert.equal(next.placements.side.fontsPosition,'left');
  assert.deepEqual(next.placements.home,old.placements.home);assert.equal(next.placements.fonts.mobile,false);
  assert.match(layoutCSS(next,'fonts'),/right:calc\(100% \+ 32px\);left:auto/);
  assert.match(layoutCSS(next,'guide'),/left:calc\(100% \+ 32px\);right:auto/);
  next.placements.side.fontsPosition='right';assert.match(layoutCSS(normalize(next),'fonts'),/left:calc/);
  next.placements.side.fontsPosition='floating';assert.throws(()=>normalize(next));
});

test('schema 4 preserves existing settings and new directory ads require explicit enablement',()=>{
 const old=legacyDirectory(copyDefaults());old.schema=4;old.placements.side.fontsPosition='right';
 const c=normalize(old);assert.equal(c.schema,5);assert.equal(c.placements.side.fontsPosition,'right');
 for(const g of ['logos','mascots']){
  const p='/'+g+'/brands/test-record/';assert(!eligible(c,g,'bottom',p,390));assert(!eligible(c,g,'side',p,1920));
  c.placements[g].enabled=true;c.placements.side[g]=true;
  assert(eligible(c,g,'bottom',p,390));assert(!eligible(c,g,'side',p,390));assert(eligible(c,g,'side',p,1920));
  assert(!eligible(c,g,'bottom','/'+g+'/',1920));assert.match(layoutCSS(c,g),/right:calc/);
  const excluded=normalize({...c,excludedPaths:[p+'index.html']});assert(!eligible(excluded,g,'bottom',p,390));
  assert(!eligible(excluded,g,'bottom',p+'index.html',1920));
 }
});


test('directory rails use one safe gutter without narrowing content, on either side',()=>{
 for(const group of ['logos','mascots'])for(const size of ['160x600','300x250','300x600'])for(const position of ['left','right']){
  const c=copyDefaults(),s=c.placements.side;s[group]=true;s.size=size;s[group+'Position']=position;s.minArticle=1280;
  const route='/'+group+'/brands/example/',adWidth=Number(size.split('x')[0]);
  for(const width of [390,1024,1265,1279,1280,1343,1344,1351,1366,1395,1396,1425,1920]){
   if(!eligible(c,group,'side',route,width))continue;
   const content=sideContentWidth(c,group,width),left=sideContentLeft(c,group,width);
   const adLeft=position==='left'?left-s.gap-adWidth:left+content+s.gap;
   assert.equal(content,940);assert(left>=24);assert(left+content<=width-24);
   assert(adLeft>=24);assert(adLeft+adWidth<=width-24);
   assert.equal(position==='left'?left-adLeft-adWidth:adLeft-left-content,32);
  }
  assert(!eligible(c,group,'side',route,1279));
  if(adWidth===160){assert(eligible(c,group,'side',route,1351));assert.equal(sideContentLeft(c,group,1920),490);}
  s.minArticle=2100;assert.equal(sideMinWidth(c,group),2100);
 }
});

test('feed controls survive legacy writes and share the banner revision and history',async t=>{
  const {read,request,post}=setup(t);
  const {config,feed}=await(await request('/api/ad-settings')).json();
  assert.equal(feed.interval,8);
  assert.equal(Object.keys(feed.placements).length,6);
  const save=()=>request('/api/admin/ad-settings',{method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({config,feed,expectedRevision:0})});
  feed.interval=2;assert.equal((await save()).status,400);
  feed.interval=12;feed.placements.feedLogos.desktop=1;assert.equal((await save()).status,400);
  feed.placements.feedLogos.desktop=false;
  const saved=await(await save()).json();assert.deepEqual(saved.feed,feed);
  assert.equal(saved.history[0].feed.interval,8);
  assert.equal((await save()).status,409);
  assert.equal((await post(config,saved.revision)).status,200);
  assert.deepEqual((await(await read()).json()).feed,feed);
});

import {FEED_VARIANTS} from '../../html/js/feed-experiment.js';
test('feed comparison is opt-in, validated, revisioned and preserved on old admin writes',async t=>{
  const {request,read,post}=setup(t);
  const base=await(await read()).json();
  assert.equal(base.feedMode,'standard');assert.equal(base.feedModeSince,null);
  const {config,feed}=base;
  const write=(feedMode,expectedRevision=0,extra={})=>request('/api/admin/ad-settings',{
    method:'POST',headers:{origin,'content-type':'application/json',authorization:'Bearer '+key},
    body:JSON.stringify({config,feed,feedMode,expectedRevision,...extra})});
  for(const bad of [null,1,{slot:'0000000000'},'native10','display18','<script>'])assert.equal((await write(bad)).status,400);
  assert.equal((await write('compare',0,{mode:'compare'})).status,400);
  const custom=structuredClone(feed);custom.placements.feedLogos.slot=FEED_VARIANTS[0].slot;
  assert.equal((await write('compare',0,{feed:custom})).status,400);
  const banner=structuredClone(config);banner.placements.guide.slot=FEED_VARIANTS[1].slot;
  assert.equal((await write('standard',0,{config:banner})).status,400);
  const start=await (await write('compare')).json();assert.equal(start.feedModeSince,start.revision);
  assert.equal(start.history[0].feedMode,'standard');
  const publicData=await(await request('/api/ad-settings')).json();
  assert.equal(publicData.feedMode,'compare');assert.equal(publicData.feedModeSince,undefined);
  assert.deepEqual(publicData.feed,feed);assert.deepEqual(publicData.config,config);
  assert.equal((await write('display16')).status,409);
  const legacy=await(await post(config,start.revision)).json();
  assert.equal(legacy.feedMode,'compare');assert.equal(legacy.feedModeSince,start.revision);
  let revision=legacy.revision;
  for(const mode of [...FEED_VARIANTS.map(v=>v.id),'standard']){
    const next=await(await write(mode,revision)).json();
    assert.equal(next.feedMode,mode);assert.equal(next.feedModeSince,next.revision);
    assert.deepEqual(next.feed,feed);revision=next.revision;
  }
});

const trialRevision=1797519366809;
const progressAt=n=>Object.fromEntries(FEED_VARIANTS.map(v=>[v.id,n]));
const complete={action:'record',expectedRevision:trialRevision,end:'2026-12-31',progress:progressAt(1000),leader:'display12',ready:true};
async function trial(t) {
  const api=setup(t);
  let now=trialRevision;
  t.mock.method(Date,'now',()=>now);
  const at=when=>now=Date.parse(when+'+09:00');
  const send=(path,data,extra={})=>api.request('/api/admin/'+path,{
    method:'POST',headers:{origin,authorization:'Bearer '+key,'content-type':'application/json; charset=utf-8',...extra},
    body:JSON.stringify(data)
  });
  const config=copyDefaults();config.bottom.marginDesktop=69;
  const start=await(await send('ad-settings',{config,expectedRevision:0,feedMode:'compare'})).json();
  assert.equal(start.revision,trialRevision);assert.equal(start.feedWatch,null);
  at('2027-01-01T00:00:00');
  return {...api,at,send,watch:(patch={},headers)=>send('feed-watch',{...complete,...patch},headers)};
}
test('feed watch requires authenticated same-origin JSON and only accepts the compact schema',async t=>{
  const {watch,request,read}=await trial(t);
  assert.equal((await watch({},{authorization:''})).status,401);
  assert.equal((await watch({},{authorization:'Bearer wrong'})).status,401);
  assert.equal((await watch({},{origin:'https://other.example'})).status,403);
  assert.equal((await request('/api/admin/feed-watch',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(complete)})).status,403);
  for(const type of ['text/plain','application/jsonp'])assert.equal((await watch({},{'content-type':type})).status,415);
  assert.equal((await watch({extra:'x'.repeat(2048)})).status,413);
  for(const patch of [
    {action:'save'},{leader:'compare'},{leader:'standard'},{ready:1},{end:undefined},{expectedRevision:String(trialRevision)},
    {earnings:1},{requests:3},{accessToken:'invalid'},{config:copyDefaults()},{checkedAt:Date.now()},{appliedAt:Date.now()},
    {progress:null},{progress:[]},{progress:{...complete.progress,requests:1}},
    ...[undefined,'1000',-1,1.5,1001,true,{}].map(native8=>({progress:{...complete.progress,native8}}))
  ])assert.equal((await watch(patch)).status,400,JSON.stringify(patch));
  assert.equal((await(await read()).json()).feedWatch,null);
});
test('record keeps one admin-only check, leaves public revision and history intact, and enforces KST dates',async t=>{
  const {at,watch,read,request,db}=await trial(t);
  const before=await(await read()).json(),publicBefore=await(await request('/api/ad-settings')).json();
  const first={end:'2026-12-18',progress:progressAt(null),leader:null,ready:false};
  at('2026-12-17T23:59:59');assert.equal((await watch(first)).status,400);
  at('2026-12-18T00:00:00');
  assert.equal((await watch({...first,end:'2026-12-17'})).status,400);
  const recorded=await(await watch(first)).json();
  assert.deepEqual(recorded,{ok:true,...before,feedWatch:{...first,checkedAt:Date.now(),appliedAt:null}});
  at('2026-12-19T00:00:00');
  assert.equal((await watch({...first,end:'2026-12-19'})).status,400);
  const next={...first,leader:'native8',progress:{...first.progress,native8:378,display12:0}};
  assert.equal((await watch(next)).status,200);
  assert.deepEqual(await(await read()).json(),{...before,feedWatch:{...next,checkedAt:Date.now(),appliedAt:null}});
  assert.deepEqual(await(await request('/api/ad-settings')).json(),publicBefore);
  assert.equal(JSON.stringify(publicBefore).includes('feedWatch'),false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM settings').get().n,1);
});
test('application requires 14 full days, six complete samples and the same recent ready result',async t=>{
  const {at,watch,read}=await trial(t);
  const apply={action:'apply'};
  at('2026-12-31T23:59:59');
  assert.equal((await watch({end:'2026-12-30',ready:false})).status,200);
  assert.equal((await watch({...apply,end:'2026-12-30'})).status,400);
  at('2027-01-01T00:00:00');
  assert.equal((await watch(apply)).status,409);
  for(const partial of [{leader:null},{progress:{...complete.progress,display16:999}},{progress:{...complete.progress,native8:null}}]) {
    assert.equal((await watch({...partial,ready:false})).status,200);
    assert.equal((await watch({...partial,...apply})).status,400);
  }
  assert.equal((await watch({ready:false})).status,200);
  assert.equal((await watch(apply)).status,409);
  assert.equal((await watch()).status,200);
  assert.equal((await watch({...apply,ready:false})).status,400);
  assert.equal((await watch({...apply,leader:'native12'})).status,409);
  at('2027-01-01T00:10:01');assert.equal((await watch(apply)).status,409);
  at('2027-01-01T23:59:59');assert.equal((await watch()).status,200);
  at('2027-01-02T00:00:00');
  assert.equal((await watch(apply)).status,400);
  assert.equal((await watch({...apply,end:'2027-01-01'})).status,409);
  assert.equal((await(await read()).json()).revision,trialRevision);
});
test('one atomic apply changes only the mode, keeps history and survives later manual saves',async t=>{
  const {at,watch,read,request,send,post}=await trial(t);
  const before=await(await watch()).json();
  const appliedAt=at('2027-01-01T00:02:00');
  const responses=await Promise.all([watch({action:'apply'}),watch({action:'apply'})]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const saved=await responses.find(r=>r.ok).json();
  const {ok,status,history,feedWatch,...snapshot}=before;
  const expected={...before,feedMode:complete.leader,revision:appliedAt,updated:appliedAt,feedModeSince:appliedAt,
    history:[snapshot,...history],feedWatch:{...feedWatch,appliedAt}};
  assert.deepEqual(saved,expected);
  const published=await(await request('/api/ad-settings')).json();
  assert.deepEqual(published,{config:before.config,feed:before.feed,feedMode:complete.leader,revision:appliedAt,updated:appliedAt});
  assert.equal((await watch()).status,409);
  const manual=await(await send('ad-settings',{config:saved.config,feedMode:'standard',expectedRevision:appliedAt})).json();
  assert.deepEqual(manual.feedWatch,saved.feedWatch);
  assert.equal(manual.feedMode,'standard');assert.notEqual(manual.feedModeSince,appliedAt);
  assert.equal((await post({...saved.config,enabled:false},manual.revision)).status,200);
  const current=await(await read()).json();assert.deepEqual(current.feedWatch,saved.feedWatch);
  assert(!JSON.stringify(current.history).includes('feedWatch'));
});
test('a manual change cannot impersonate automatic application or restart the original trial',async t=>{
  const {watch,send,read,db}=await trial(t);
  assert.equal((await watch({expectedRevision:trialRevision-1})).status,409);
  const recorded=await(await watch()).json();
  const write=patch=>send('ad-settings',{config:recorded.config,expectedRevision:trialRevision,...patch});
  assert.equal((await write({feedWatch:{...recorded.feedWatch,appliedAt:Date.now()}})).status,400);
  const manual=await(await write({feedMode:complete.leader})).json();
  assert.equal(manual.feedWatch.appliedAt,null);
  assert.equal((await watch({action:'apply'})).status,409);
  const restarted=await(await write({feedMode:'compare',expectedRevision:manual.revision})).json();
  assert.equal((await watch({expectedRevision:restarted.revision})).status,409);
  db.prepare('UPDATE settings SET updated=?').run(trialRevision);
  assert.equal((await watch()).status,409); // even a matching revision cannot change a later trial
  assert.equal((await(await read()).json()).feedWatch.appliedAt,null);
});
test('a newer check racing with application invalidates the read even at the same public revision',async t=>{
  const {watch,read,db,env}=await trial(t);
  assert.equal((await watch()).status,200);
  const prepare=env.DB.prepare;
  env.DB.prepare=sql=>{
    if(sql.startsWith('UPDATE settings')) {
      db.prepare("UPDATE settings SET data=json_set(data,'$.feedWatch.leader','native16')").run();
    }
    return prepare(sql);
  };
  assert.equal((await watch({action:'apply'})).status,409);
  const latest=await(await read()).json();
  assert.equal(latest.feedMode,'compare');assert.equal(latest.feedWatch.leader,'native16');
  assert.equal(latest.revision,trialRevision);assert.equal(latest.feedWatch.appliedAt,null);
});
