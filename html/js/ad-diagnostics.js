// First-party, best-effort counters. No click, user, URL, slot ID, ad content or free-form error data.
import {FEED_VARIANTS} from './feed-experiment.js?v=693b9176a1';
const variants=new Set(FEED_VARIANTS.map(v=>v.id));
const positions = new Set([
  'home','english','multilingual','guide','topics','fonts','logos','mascots',
  'guide-side','topics-side','fonts-side','logos-side','mascots-side',
  'feedHome','feedEnglish','feedMultilingual','feedDingbat','feedLogos','feedMascots'
]);
const outcomes = new Set(['filled','unfilled','unfill-optimized','script-error','push-error']);
export function isDiagnostic(group,event) {
  if(group==='fonts-side-v2')return isDiagnostic('fonts-side',event)||['script-csp','script-offline','script-http4','script-http5','script-unknown'].includes(event);
  if(group==='settings') return event==='config-error'||event==='config-timeout';
  return positions.has(group)&&(outcomes.has(event)||event==='request'||event==='timeout'||event==='fallback');
}

export function makeRecorder(scope) {
  const queue=new Map(), units=new WeakMap();
  let timer,watching=false,configFailure=false;
  const enabled=()=>scope.location?.origin==='https://letsum.app'&&scope.navigator?.doNotTrack!=='1'&&
    scope.doNotTrack!=='1'&&!scope.navigator?.globalPrivacyControl;
  function flush() {
    try {
      scope.clearTimeout(timer);timer=undefined;
      const items=Array.from(queue.values());
      queue.clear();
      if(!items.length||!enabled())return;
      // Use fetch so neither credentials nor a full Referer leave the page.
      scope.fetch('/api/e',{method:'POST',credentials:'omit',referrerPolicy:'origin',mode:'same-origin',
        keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify(items)}).catch(()=>{});
    } catch (_) { /* Diagnostics never retry or interrupt the page. */ }
  }
  return function record(group,event,unit) {
    try {
      if(!isDiagnostic(group,event)||!enabled())return;
      if(group==='settings'){
        if(configFailure)return;
        configFailure=true;
      } else {
        if(!unit||typeof unit!=='object')return;
        const seen=units.get(unit);
        if(event==='request') {
          if(seen)return;
          // Bind the optional experiment once, even if the DOM changes before an outcome.
          const id=unit.closest?.('.ls-feed-card')?.dataset.feedVariant;
          const bucket=group.startsWith('feed')&&variants.has(id)?group+'-'+id:group;
          units.set(unit,{group,bucket});
          group=bucket;
        } else {
          if(!seen||seen.group!==group)return;
          if(event==='fallback'){
            if(seen.fallback||seen.outcome!=='unfilled')return;
            seen.fallback=true;
          } else if(event==='timeout'){
            if(seen.outcome||seen.timeout)return;
            seen.timeout=true; // A real status can still arrive later.
          } else {
            if(seen.outcome)return;
            seen.outcome=event;
          }
          group=seen.bucket;
        }
      }
      if(!watching){
        scope.addEventListener('pagehide',flush);
        scope.document.addEventListener('visibilitychange',()=>{if(scope.document.hidden)flush();});
        watching=true;
      }
      const key=group+':'+event;
      const row=queue.get(key)||{e:'ad1',g:group,s:event,n:0};
      row.n++;queue.set(key,row);
      if(queue.size>=20||row.n>=20)flush();
      else if(timer===undefined)timer=scope.setTimeout(flush,12000);
    } catch (_) { /* Optional telemetry must not affect ad rendering. */ }
  };
}
export const record = makeRecorder(globalThis);
