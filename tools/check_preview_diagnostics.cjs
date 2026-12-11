// Deterministic checks use the production loader, mock transfers and a real catalogue row.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = require('node:path').resolve(__dirname,'..')+'/';
const source = fs.readFileSync(root+'html/js/main.js','utf8');
const segment = source.slice(source.indexOf('  // One queue entry'),source.indexOf('  // KS X'));
const counts = source.slice(source.indexOf('  const evQ ='),source.indexOf('  try { if (!sessionStorage.getItem("ls_v")'));
const tick = () => new Promise(resolve=>setImmediate(resolve));
const fonts = new Function('const window={};'+['data','data_en','data_db'].map(f=>fs.readFileSync(root+'html/js/'+f+'.js','utf8')).join('\n')+';return [...FONTS,...FONTS_EN,...FONTS_DB]')();
const datatype = fonts.find(f=>f.id==='e-datatype');
const pretendard = fonts.find(f=>f.id==='k-pretendard');
const gulim = fonts.find(f=>f.id==='k-chosun-gulim');
function harness(f,scenario,options={}) {
  const events=[], requests=[], faces=[], listeners={}, timers=new Set(), state={weight:400}, selected={value:400};
  const addEventListener=(name,fn)=>(listeners[name] ||= []).push(fn);
  const fire=name=>(listeners[name] || []).forEach(fn=>fn());
  const navigator={onLine:!options.offline,doNotTrack:options.private?'1':'0',sendBeacon(url,blob){events.push(...JSON.parse(blob.text));return true;}};
  const document={querySelector(){return null;},querySelectorAll(){return [];},hidden:false,addEventListener,fonts:{add(x){faces.push(x)},delete(){}},head:{appendChild(el){el.onload();}},createElement(){return {dataset:{},remove(){}}}};
  const api = vm.runInNewContext(segment+counts+'\n;({ensureFace,faceEntries,reflectFace,alternatePreview,flushEv,visibleFaces,faceKey,faceState,previewCount,ev});',{
    setTimeout(fn,ms){if(ms<1000){queueMicrotask(fn);return;}timers.add(fn);return fn;},clearTimeout(t){timers.delete(t);},
    state,navigator,isGF:f=>!f.webfont&&!f.intro,window:{},location:{origin:'https://letsum.app'},document,addEventListener,AbortController,
    $:s=>s==='#tW'?selected:null,DETAIL_ID:options.background?'':f.id, FONTS:fonts,
    Blob:class {constructor(parts){this.text=parts[0]}},
    fetch:async(url,opts)=>{requests.push({url,opts});return scenario(url,requests.length,opts);},
    FontFace:class {constructor(fam,bytes,desc){this.weight=desc.weight;this.bytes=bytes;}async load(){if(!this.bytes)throw Object.assign(Error('secret'),{name:'SyntaxError'});return this;}}
  });
  const run=(w,manual)=>api.ensureFace(f,true,w,manual);
  return {api,run,selected,requests,faces,fire,navigator,events,document,timers,flush(){api.flushEv();return events;}};
}
const success=()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(10)});
const lost=()=>{throw new TypeError('secret URL and input')};
(async()=>{
  const code=fs.readFileSync(root+'worker/src/preview-diagnostics.js','utf8');
  const {normalizeDiagnostic,previewEvent,failureReport}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const d=normalizeDiagnostic('Mozilla Android Mobile Chrome/130.0 Safari',{version:1,weight:700,reason:'http-4xx',error:'private input https://secret'});
  assert.deepEqual(d,{weight:700,reason:'http-4xx',error:'unknown',browser:'Chrome',device:'mobile',os:'Android'});
  assert.equal(normalizeDiagnostic('Safari',null),null);
  assert.equal(normalizeDiagnostic('Safari',{version:2}),null);
  for(const x of [{e:'detail',n:20},{e:'pf_final',n:5},{e:'pf_retry',n:1.2},{e:'pf_ok',n:101},{e:'pf_ok',n:-1},{e:'ffail',v:'f',diagnostic:{version:1}}])assert.equal(previewEvent(x),null);
  assert.deepEqual(previewEvent({e:'pf_retry',n:2,v:'private'}),{name:'pf_retry',n:2});
  let h=harness(datatype,success);
  const all=fonts.filter(f=>f.webfont && new Set(Object.values(f.webfont)).size<Object.keys(f.webfont).length);
  for (const f of all) assert.equal(new Set(Object.keys(f.webfont).map(w=>h.api.faceKey(f,w))).size,new Set(Object.values(f.webfont)).size);
  await Promise.all([h.run(datatype.weights),h.run(),h.run([100,900])]);
  assert.equal(h.requests.length,1);assert.equal(h.faces.length,1);assert.equal(h.faces[0].weight,'100 900');
  assert.deepEqual(h.flush(),[{e:'pf_ok',n:1}]);
  h=harness(datatype,(_,n)=>n===1?lost():success());
  assert(await h.run());assert.equal(h.requests.length,2);assert.equal(h.requests[1].opts.cache,'reload');
  assert.deepEqual(h.flush(),[{e:'pf_retry',n:1}]);
  h=harness(datatype,lost,{offline:true});
  await h.run(datatype.weights); await h.run();
  assert.equal(h.requests.length,1);assert.equal(h.api.faceState[datatype.id],'offline');assert.deepEqual(h.flush(),[]);
  h.navigator.onLine=true;h.fire('online');await tick();await tick();assert.equal(h.requests.length,3);assert.equal(h.flush().filter(e=>e.e==='ffail').length,1);
  h=harness(datatype,(_,n)=>n===1?lost():success(),{offline:true});
  await h.run();h.navigator.onLine=true;h.fire('online');h.fire('online');await tick();
  assert.equal(h.requests.length,2);assert.deepEqual(h.flush(),[{e:'pf_wait',n:1},{e:'pf_retry',n:1}]);
  h=harness(gulim,(_,n)=>n===1?{ok:false,status:404}:success());
  assert(await h.run());assert.match(h.requests[1].url,/^https:\/\/raw\.githubusercontent\.com\/geehg\/letsum-mirror\/main\/webfonts\//);
  assert.equal(h.api.alternatePreview('https://letsum.app/fonts-hosted/private/400.woff2'),'');
  assert.equal(h.api.alternatePreview('https://geehg.github.io/letsum-mirror/webfonts/../secret.ttf'),'');
  h=harness(pretendard,url=>url===pretendard.webfont[400]?success():{ok:false,status:404});
  await h.run(pretendard.weights);assert.equal(h.requests[0].url,pretendard.webfont[400]);
  assert.deepEqual(h.flush(),[{e:'pf_ok',n:1}]);
  h.selected.value=700;await h.run([700]);assert.equal(h.api.faceState[pretendard.id],'fail');
  assert.equal(h.flush().filter(e=>e.e==='ffail').length,1);
  h=harness(datatype,lost);await h.run(datatype.weights);await h.run();assert.equal(h.requests.length,2);
  const failure=h.flush()[0];assert.equal(failure.diagnostic.reason,'network-or-cors');assert.equal(failure.diagnostic.weight,400);assert(!JSON.stringify(failure).includes('secret'));
  assert.deepEqual(previewEvent(failure),{name:'pf_final',n:1});
  h=harness(datatype,(_,n)=>n===1?{ok:false,status:404}:success());
  assert.equal(await h.run(),false);assert.equal(h.requests.length,1);assert.equal(await h.run([400],true),true);
  assert.deepEqual(h.flush().map(x=>x.e),['ffail','pf_ok']);
  h=harness(datatype,lost,{private:true});await h.run();assert.deepEqual(h.flush(),[]);
  h=harness(datatype,lost,{background:true});await h.api.ensureFace(datatype,false);assert.deepEqual(h.flush(),[]);assert.equal(h.requests.length,1);
  h=harness(datatype,()=>({ok:true,arrayBuffer:async()=>null}));await h.run();assert.equal(h.flush()[0].diagnostic.reason,'load-rejected-url-reachable');
  h=harness(datatype,success);for(let i=0;i<117;i++)h.api.previewCount('pf_ok');assert.deepEqual(h.flush().map(x=>x.n),[100,17]);
  const sql=[];const db={prepare(q){sql.push(q);return{bind(){return {run:async()=>{},all:async()=>({results:[]})}}}}};
  await failureReport(db,'2026-12-11');assert(sql.some(q=>q.includes('GROUP BY reason')&&!q.includes('LIMIT')));
  console.log('PASS: '+all.length+' shared-file families, priority, one download for nine weights, offline/reconnect, retry, mirror, manual, privacy, final-only and grouped metrics');
})().catch(error=>{console.error(error);process.exitCode=1;});
