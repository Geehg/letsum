import {copyDefaults, normalize, servingReason} from '../../html/js/ad-settings.js';
import {feedDefaults, normalizeFeed} from '../../html/js/feed-settings.js';
import {normalizeFeedMode,checkReservedUnits} from '../../html/js/feed-experiment.js';
const KEY='ad_settings_v1';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
async function read(env) {
  const row=await env.DB.prepare('SELECT data, updated FROM settings WHERE key = ?').bind(KEY).first();
  const data=row?JSON.parse(row.data):{config:copyDefaults()};
  // Keep the strict legacy banner and feed objects unchanged across deployments.
  return {
    config:normalize(data.config),feed:data.feed===undefined?feedDefaults():normalizeFeed(data.feed),
    feedMode:normalizeFeedMode(data.feedMode??'standard'),feedModeSince:data.feedModeSince??null,
    revision:row?.updated??0,updated:row?.updated??null,
    history:Array.isArray(data.history)?data.history.slice(0,10):[]
  };
}
export async function adSettingsGet(env,admin=false) {
  const data=await read(env);
  return json(admin?{...data,status:servingReason(data.config)||'운영 중'}:{config:data.config,feed:data.feed,feedMode:data.feedMode,revision:data.revision,updated:data.updated});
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
  const old=await read(env);
  if(old.revision!==b.expectedRevision) return json({error:'다른 창에서 설정이 변경되었습니다. 새로 불러온 뒤 다시 저장해 주세요.'},409);
  feed ??= old.feed; // Keep these settings on writes from older admin tabs.
  feedMode ??= old.feedMode;
  try {checkReservedUnits(c,feed);}catch(e){return json({error:e.message},400);}
  const updated=Math.max(Date.now(),old.revision+1);
  const feedModeSince=feedMode===old.feedMode?old.feedModeSince:updated;
  const {history:previous,...snapshot}=old;
  const history=[snapshot,...previous].slice(0,10);
  const data=JSON.stringify({config:c,feed,feedMode,feedModeSince,history});
  const result=old.revision===0
    ? await env.DB.prepare('INSERT INTO settings (key,data,updated) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING').bind(KEY,data,updated).run()
    : await env.DB.prepare('UPDATE settings SET data = ?, updated = ? WHERE key = ? AND updated = ?').bind(data,updated,KEY,old.revision).run();
  if(result.meta.changes!==1) return json({error:'저장 중 다른 변경이 감지되었습니다. 설정을 다시 불러와 주세요.'},409);
  return json({ok:true,config:c,feed,feedMode,feedModeSince,revision:updated,updated,history,status:servingReason(c)||'운영 중'});
}
