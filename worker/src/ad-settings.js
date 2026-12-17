import {copyDefaults, normalize, servingReason} from '../../html/js/ad-settings.js';
import {feedDefaults, normalizeFeed} from '../../html/js/feed-settings.js';
import {FEED_VARIANTS,normalizeFeedMode,checkReservedUnits} from '../../html/js/feed-experiment.js';
const KEY='ad_settings_v1';
const TRIAL_REVISION=1797519366809, TRIAL_START='2026-12-18', APPLY_FROM='2027-01-01';
const WATCH_IDS=FEED_VARIANTS.map(v=>v.id), MAX_AGE_MS=10*60*1000;
const kstDay=ms=>new Date(ms+9*3600e3).toISOString().slice(0,10);
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const adminReply=data=>json({...data,status:servingReason(data.config)||'운영 중'});
async function read(env) {
  const row=await env.DB.prepare('SELECT data, updated FROM settings WHERE key = ?').bind(KEY).first();
  const data=row?JSON.parse(row.data):{config:copyDefaults()};
  // Keep the strict legacy banner and feed objects unchanged across deployments.
  const state={
    config:normalize(data.config),feed:data.feed===undefined?feedDefaults():normalizeFeed(data.feed),
    feedMode:normalizeFeedMode(data.feedMode??'standard'),feedModeSince:data.feedModeSince??null,
    feedWatch:data.feedWatch??null,
    revision:row?.updated??0,updated:row?.updated??null,
    history:Array.isArray(data.history)?data.history.slice(0,10):[]
  };
  return {state,data,raw:row?.data};
}
export async function adSettingsGet(env,admin=false) {
  const {state}=await read(env);
  if(admin) return adminReply(state);
  const {config,feed,feedMode,revision,updated}=state;
  return json({config,feed,feedMode,revision,updated});
}
// A progress check does not advance the public revision. Compare the previous
// JSON too so a concurrent check cannot be overwritten or used for an old winner.
async function commit(env,{state,data,raw},changes,updated) {
  const next=JSON.stringify({...data,...changes});
  const result=raw===undefined
    ? await env.DB.prepare('INSERT INTO settings (key,data,updated) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING').bind(KEY,next,updated).run()
    : await env.DB.prepare('UPDATE settings SET data = ?, updated = ? WHERE key = ? AND updated = ? AND data = ?').bind(next,updated,KEY,state.revision,raw).run();
  if(result.meta.changes!==1) return json({error:'저장 중 다른 변경이 감지되었습니다. 설정을 다시 불러와 주세요.'},409);
  return adminReply({ok:true,...state,...changes,revision:updated,updated});
}
function saveSettings(env,current,changes,updated) {
  const {history,feedWatch,...snapshot}=current.state;
  const feedModeSince=changes.feedMode===snapshot.feedMode?snapshot.feedModeSince:updated;
  return commit(env,current,{...changes,feedModeSince,history:[snapshot,...history].slice(0,10)},updated);
}
export async function adSettingsSave(req,env) {
  // Caller has already checked the existing administrator credential and same-origin JSON rules.
  if(req.headers.get('origin')!==new URL(req.url).origin) return json({error:'사이트 관리자 화면에서 저장해 주세요.'},403);
  const source=await req.text();if(source.length>64000) return json({error:'설정 파일은 64KB 이하여야 합니다.'},413);
  let b,c,feed,feedMode;
  try {
    b=JSON.parse(source);
    if(!b||Object.keys(b).some(k=>!['config','expectedRevision','feed','feedMode'].includes(k))||!Object.hasOwn(b,'config')||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0) throw new Error('저장할 설정과 버전을 확인해 주세요.');
    if(b.config?.schema!==5) throw new Error('관리자 화면을 새로고침해 최신 광고 설정을 불러와 주세요.');
    c=normalize(b.config);
    if(Object.hasOwn(b,'feed')) feed=normalizeFeed(b.feed);
    if(Object.hasOwn(b,'feedMode')) feedMode=normalizeFeedMode(b.feedMode);
  } catch(e) {return json({error:e.message||'설정 형식을 확인해 주세요.'},400);}
  const current=await read(env),old=current.state;
  if(old.revision!==b.expectedRevision) return json({error:'다른 창에서 설정이 변경되었습니다. 새로 불러온 뒤 다시 저장해 주세요.'},409);
  feed ??= old.feed; // Keep these settings on writes from older admin tabs.
  feedMode ??= old.feedMode;
  try {checkReservedUnits(c,feed);}catch(e){return json({error:e.message},400);}
  return saveSettings(env,current,{config:c,feed,feedMode},Math.max(Date.now(),old.revision+1));
}

const exactKeys=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const validProgress=n=>n===null||(Number.isInteger(n)&&n>=0&&n<=1000);
export async function feedWatchSave(req,env) {
  if(req.headers.get('origin')!==new URL(req.url).origin) return json({error:'사이트 관리자 화면에서 저장해 주세요.'},403);
  if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json') return json({error:'JSON만 받습니다.'},415);
  const source=await req.text();
  if(source.length>2048) return json({error:'피드 비교 기록이 너무 큽니다.'},413);
  let b;
  try {b=JSON.parse(source);} catch {return json({error:'피드 비교 기록을 확인해 주세요.'},400);}
  if(!exactKeys(b,['action','expectedRevision','end','progress','leader','ready'])||
     !['record','apply'].includes(b.action)||!Number.isSafeInteger(b.expectedRevision)||
     !exactKeys(b.progress,WATCH_IDS)||!WATCH_IDS.every(id=>validProgress(b.progress[id]))||
     !(b.leader===null||WATCH_IDS.includes(b.leader))||typeof b.ready!=='boolean')
    return json({error:'피드 비교 기록을 확인해 주세요.'},400);

  const current=await read(env),{revision,feedMode,feedModeSince,feedWatch}=current.state;
  if(b.expectedRevision!==TRIAL_REVISION||revision!==TRIAL_REVISION||
     feedMode!=='compare'||feedModeSince!==TRIAL_REVISION||feedWatch?.appliedAt!=null)
    return json({error:'피드 비교가 종료되었거나 설정이 변경되었습니다.'},409);
  const now=Date.now(),today=kstDay(now);
  const {end,progress,leader,ready}=b;
  if(today<TRIAL_START||end!==(today===TRIAL_START?today:kstDay(now-86400e3)))
    return json({error:'한국 시간 기준으로 비교 종료일을 확인해 주세요.'},400);
  const complete=today>=APPLY_FROM&&leader!==null&&WATCH_IDS.every(id=>progress[id]===1000);
  if((ready&&!complete)||(b.action==='apply'&&!ready))
    return json({error:'비교 기간이나 표본이 부족하거나 적용할 조합이 없습니다.'},400);
  if(b.action==='record') {
    return commit(env,current,{feedWatch:{end,progress,leader,ready,checkedAt:now,appliedAt:null}},revision);
  }
  if(!feedWatch?.ready||feedWatch.end!==end||feedWatch.leader!==leader||
     !WATCH_IDS.every(id=>feedWatch.progress?.[id]===progress[id])||
     !Number.isSafeInteger(feedWatch.checkedAt)||feedWatch.checkedAt>now||now-feedWatch.checkedAt>MAX_AGE_MS)
    return json({error:'최근 10분 이내의 비교 기록과 일치하지 않습니다. 다시 확인해 주세요.'},409);
  return saveSettings(env,current,{feedMode:leader,feedWatch:{...feedWatch,appliedAt:now}},now);
}
