// Only whitelisted KST aggregate counters in the existing events table.
import { GROUPS, LISTING_GROUPS } from '../../html/js/ad-settings.js';
import { FEED_KEYS } from '../../html/js/feed-settings.js';
const groups=new Set([...GROUPS,...LISTING_GROUPS,...GROUPS.map(k=>k+'-side'),...FEED_KEYS]);
const events=new Set(['request','filled','unfilled','unfill-optimized','timeout','script-error','push-error','fallback']);
const valid=(group,event)=>group==='settings' ? event==='config-error'||event==='config-timeout'
  : groups.has(group)&&events.has(event);

export function adEvent(req,x) {
  if(x?.e!=='ad1'||!Number.isInteger(x.n)||x.n<1||x.n>20||Object.keys(x).length!==4||!valid(x.g,x.s))return null;
  if(req.headers.get('origin')!=='https://letsum.app'||new URL(req.url).origin!=='https://letsum.app'||
     req.headers.get('dnt')==='1'||req.headers.get('sec-gpc')==='1')return null;
  return {name:'ad1:'+x.g+':'+x.s,n:x.n};
}

function dayAgo(offset) {
  return new Date(Date.now()+9*3600e3-offset*86400e3).toISOString().slice(0,10);
}
export async function adDiagnostics(db,days) {
  const from=dayAgo(days-1),to=dayAgo(0);
  const {results}=await db.prepare("SELECT day, name, n FROM events WHERE day BETWEEN ? AND ? AND name GLOB 'ad1:*' AND font='' ORDER BY day DESC")
    .bind(from,to).all();
  const rows=[];
  for(const {day,name,n} of results) {
    const parts=name.split(':');
    if(parts.length===3&&valid(parts[1],parts[2]))rows.push({day,group:parts[1],event:parts[2],n});
  }
  return {from,to,rows};
}
export function pruneAdDiagnostics(db) {
  // Drop KST day buckets at the daily job before the oldest sample is 30 days old.
  return db.prepare("DELETE FROM events WHERE day < ? AND name GLOB 'ad1:*'").bind(dayAgo(28)).run();
}
