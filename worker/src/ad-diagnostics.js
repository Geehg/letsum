// Only whitelisted KST aggregate counters in the existing events table.
import { GROUPS, LISTING_GROUPS } from '../../html/js/ad-settings.js';
import { FEED_KEYS } from '../../html/js/feed-settings.js';
import { FEED_VARIANTS } from '../../html/js/feed-experiment.js';
const experiments=new Map(FEED_KEYS.flatMap(group=>FEED_VARIANTS.map(({id})=>
  [group+'-'+id,{group,variant:id}])));
const groups=new Set([...GROUPS,...LISTING_GROUPS,...GROUPS.map(k=>k+'-side'),...FEED_KEYS]);
const events=new Set(['request','filled','unfilled','unfill-optimized','timeout','script-error','push-error','fallback']);
const railCauses=new Set(['script-csp','script-offline','script-http4','script-http5','script-unknown']);
const valid=(group,event)=>group==='fonts-side-v2' ? events.has(event)||railCauses.has(event) : group==='settings' ? event==='config-error'||event==='config-timeout'
  : (groups.has(group)||experiments.has(group))&&events.has(event);

export function adEvent(req,x) {
  if(x?.e!=='ad1'||!Number.isInteger(x.n)||x.n<1||x.n>20||Object.keys(x).length!==4||!valid(x.g,x.s))return null;
  if(req.headers.get('origin')!=='https://letsum.app'||new URL(req.url).origin!=='https://letsum.app'||
     req.headers.get('dnt')==='1'||req.headers.get('sec-gpc')==='1')return null;
  // User-agent hints are unverified; persist only the aggregate class, never the header.
  const crawler=x.g==='fonts-side-v2'&&/bot\b|crawler|spider|headlesschrome|google-inspectiontool/i.test(req.headers.get('user-agent')||'');
  return {name:'ad1:'+x.g+(crawler?'-bot':'')+':'+x.s,n:x.n};
}

function dayAgo(offset) {
  return new Date(Date.now()+9*3600e3-offset*86400e3).toISOString().slice(0,10);
}
export async function adDiagnostics(db,days) {
  const from=dayAgo(days-1),to=dayAgo(0);
  const {results}=await db.prepare("SELECT day, name, n FROM events WHERE day BETWEEN ? AND ? AND name GLOB 'ad1:*' AND font='' ORDER BY day DESC")
    .bind(from,to).all();
  // Stored once per event. Preserve the original menu names and daily totals for
  // cached admin clients. The optional breakdown is a second view of those rows.
  const totals=new Map(),variants=new Map(),rail={requests:0,failures:0,crawlerRequests:0,crawlerFailures:0,causes:{}};
  const railDays=new Map();
  for(let offset=days-1;offset>=0;offset--){
    const day=new Date(Date.parse(to+'T00:00:00Z')-offset*86400e3).toISOString().slice(0,10);
    railDays.set(day,{day,regular:{requests:0,failures:0,causes:{}},automatic:{requests:0,failures:0,causes:{}}});
  }
  for(const {day,name,n} of results) {
    const parts=name.split(':');
    let [,bucket,event]=parts;
    const crawler=bucket==='fonts-side-v2-bot';
    if(crawler)bucket='fonts-side-v2';
    if(parts.length!==3||!valid(bucket,event))continue;
    if(bucket==='fonts-side-v2'){
      const cohort=railDays.get(day)[crawler?'automatic':'regular'];
      if(event==='request'){cohort.requests+=n;rail.requests+=n;if(crawler)rail.crawlerRequests+=n;}
      if(railCauses.has(event)||event==='script-error'){
        const cause=railCauses.has(event)?event:'script-unknown';
        cohort.failures+=n;
        cohort.causes[cause]=(cohort.causes[cause]||0)+n;
        rail.causes[cause]=(rail.causes[cause]||0)+n;
        rail.failures+=n;if(crawler)rail.crawlerFailures+=n;
        event='script-error';
      }
      bucket='fonts-side';
    }
    const experiment=experiments.get(bucket);
    const group=experiment?.group||bucket;
    const key=day+':'+group+':'+event;
    if(!totals.has(key))totals.set(key,{day,group,event,n:0});
    totals.get(key).n+=n;
    if(experiment){
      const variant=experiment.variant,id=variant+':'+event;
      if(!variants.has(id))variants.set(id,{variant,event,n:0});
      variants.get(id).n+=n;
    }
  }
  return {from,to,rail,railDays:[...railDays.values()],rows:[...totals.values()],variantRows:[...variants.values()]};
}
export function pruneAdDiagnostics(db) {
  // Drop KST day buckets at the daily job before the oldest sample is 30 days old.
  return db.prepare("DELETE FROM events WHERE day < ? AND name GLOB 'ad1:*'").bind(dayAgo(28)).run();
}
