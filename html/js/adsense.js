import {publicQuery,watchUnit} from './ad-delivery.js?v=a09a5a1327';
import {record} from './ad-diagnostics.js?v=6feb8c7b82';
import {normalize, eligible, layoutCSS, PAGE_GROUPS, LISTING_GROUPS, LISTING_ANCHORS, sideSettings, readAdPreference, adPrivacy} from './ad-settings.js?v=cd15372dea';

const SLOP=1; // CSS px tolerance for subpixel layout

// Only explicit, build-approved pages contain these inert placements.
export async function initAds({document=globalThis.document, window=globalThis.window, location=globalThis.location, navigator=globalThis.navigator, fetch=globalThis.fetch}={}) {
  if (!document || location.hostname !== 'letsum.app') return;
  const key=document.querySelector('script[data-ls-feed]')?.dataset?.lsFeed;
  function mountLayout(options){
    if(!key||!window.IntersectionObserver||!window.ResizeObserver)return;
    import('./feed-ads.js?v=2841d9b15a').then(({mountFeed})=>mountFeed({key,...options}))
      .catch(()=>{/* Feed failures must not disable the existing banners. */});
  }
  const bannerURL=()=>!location.hash&&publicQuery(location.search);
  if(!bannerURL()&&!key)return;
  const privacy=()=>adPrivacy(navigator,readAdPreference(window),window);
  if(privacy().blocked) return mountLayout();
  const placements=Array.from(document.querySelectorAll('.ls-ad[data-page-group]'));
  if (!placements.length&&!key) return;
  let config,feed,feedMode;
  // Retry only the read-only settings endpoint. Never retry an ad request.
  for(let attempt=0;attempt<2;attempt++){
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),5500);
    let retry=false;
    try {
      const response=await fetch('/api/ad-settings',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
      if(response.ok){
        const data=await response.json();
        config=normalize(data.config);
        feed=data.feed;
        feedMode=data.feedMode;
        break;
      }
      retry=[502,503,504].includes(response.status);
    } catch(error) {
      retry=controller.signal.aborted||error instanceof TypeError;
    } finally { clearTimeout(timeout); }
    if(attempt||!retry||navigator.onLine===false){
      record('settings',controller.signal.aborted?'config-timeout':'config-error');
      return mountLayout();
    }
    await new Promise(resolve=>setTimeout(resolve,400));
  }
  let scriptStarted=false,failed=false,loaded=false,npa=false;
  const onFailure=new Set();
  let loadCause='unknown';

  function request(collapse){
    // Recheck at lazy load, including subsequent feed cards. Never downgrade NPA on this page.
    const current=privacy();
    if(current.blocked){collapse?.('privacy');return;}
    if(failed){collapse?.('script-error',loadCause);return;}
    if(collapse&&!loaded)onFailure.add(collapse);
    if(current.nonPersonalized&&!npa) {
      (window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1;
      npa=true;
    }
    if(!scriptStarted) {
      scriptStarted=true;
      const script=document.createElement('script');script.async=true;script.crossOrigin='anonymous';
      script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+config.publisher;
      // Google's published CMP handles applicable consent. No homemade consent bypass.
      let policyBlocked=false;
      const onPolicy=event=>{
        if(event.disposition==='enforce'&&event.effectiveDirective?.startsWith('script-src')&&
          (event.blockedURI===script.src||event.blockedURI==='https://pagead2.googlesyndication.com'||
           event.blockedURI===script.src.split('?')[0]))policyBlocked=true;
      };
      document.addEventListener?.('securitypolicyviolation',onPolicy);
      const stopPolicy=()=>document.removeEventListener?.('securitypolicyviolation',onPolicy);
      script.addEventListener?.('error',()=>{
        failed=true;
        const entries=window.performance?.getEntriesByName?.(script.src)||[];
        const status=entries[entries.length-1]?.responseStatus||0;
        loadCause=policyBlocked?'csp':navigator.onLine===false?'offline':
          status>=500&&status<600?'http5':status>=400&&status<500?'http4':'unknown';
        stopPolicy();
        for(const collapse of onFailure)collapse('script-error',loadCause);
        onFailure.clear();
      });
      script.addEventListener?.('load',()=>{loaded=true;stopPolicy();onFailure.clear();});
      document.head.appendChild(script);
    }
    try { (window.adsbygoogle=window.adsbygoogle||[]).push({}); }
    catch { onFailure.delete(collapse);collapse?.('push-error'); }
  }
  mountLayout({config,feed,feedMode,request});
  if(!placements.length)return;
  const group=placements[0].dataset.pageGroup;
  if(!PAGE_GROUPS.includes(group)) return;
  const style=document.createElement('style');
  style.textContent=layoutCSS(config,group);document.head.appendChild(style);
  const started=new Set();
  const isSide=p=>p.classList.contains('ls-ad--rail');
  const listing=LISTING_GROUPS.includes(group);
  function listingRailOccupied() {
    if(!listing)return false;
    const book=document.querySelector('#bookRail')?.getBoundingClientRect();
    const content=document.querySelector(LISTING_ANCHORS[group])?.getBoundingClientRect();
    if(!book?.width||!book.height||!content)return false;
    const s=sideSettings(config,group),w=Number(s.size.split('x')[0]);
    const left=s.position==='right'?content.right+s.gap:content.left-s.gap-w;
    // Reserve the fixed book widget's horizontal corridor for the whole scroll.
    return left<book.right+24&&left+w>book.left-24;
  }
  const listingBusy=()=>document.documentElement.classList.contains('modal-open')||!!document.querySelector('dialog[open]')||listing&&(listingRailOccupied()||document.querySelector('#overlay.open')||document.querySelector('#qTop')?.value.trim()||document.querySelector('#ml-search')?.value.trim());
  function visible(p) {
    return bannerURL() && !listingBusy() && p.dataset.pageGroup===group && eligible(config,group,isSide(p)?'side':'bottom',location.pathname,document.documentElement.clientWidth);
  }
  function visibility() {
    for(const p of placements) {
      p.hidden=!visible(p);
      if(!isSide(p)) {p.dataset.mobile=String(config.placements[group].mobile);p.dataset.desktop=String(config.placements[group].desktop);}
    }
  }
  function fits(p) {
    if(document.hidden || p.hidden || !visible(p)) return false;
    const space=p.querySelector('.ls-ad-space');if(!space)return false;
    const r=space.getBoundingClientRect(), width=document.documentElement.clientWidth;
    // Layout is computed so a rail ends exactly at the 24px edge clearance; fractional CSS pixels
    // (e.g. 1682.67 vs 1682) must not reject it, or the reserved space stays empty.
    if(!r.width||!r.height||r.left<-SLOP||r.right>width+SLOP) return false;
    if(isSide(p)) {
      const parent=p.closest(LISTING_ANCHORS[group]||'main');if(!parent)return false;
      const article=parent.getBoundingClientRect();
      const review=document.querySelector('#rvSide');
      if(review && !review.hidden) { const box=review.getBoundingClientRect(); if(box.width && r.left<box.right+24-SLOP && r.right>box.left-24+SLOP) return false; }
      if(r.left<24-SLOP||r.right>width-24+SLOP) return false;
      if(sideSettings(config,group).position==='right' ? r.left<article.right+24-SLOP : r.right>article.left-24+SLOP) return false;
    }
    return r.bottom>-300 && r.top<window.innerHeight+300;
  }
  function start(p) {
    if(started.has(p)||!fits(p)) return;
    const tracedRail=group==='fonts'&&isSide(p);
    if(tracedRail&&(navigator.onLine===false||privacy().blocked))return;
    const template=p.querySelector('template');if(!template)return;
    const unit=template.content.firstElementChild.cloneNode(true);
    unit.dataset.adClient=config.publisher;
    unit.dataset.adSlot=config.placements[listing?group:isSide(p)?'side':group].slot;
    template.replaceWith(unit);started.add(p);
    const diagnosticGroup=tracedRail?'fonts-side-v2':isSide(p)&&!listing?group+'-side':group;
    if(isSide(p)&&sideSettings(config,group).size.endsWith('x250'))p.dataset.short='true';
    request(watchUnit(unit,p,diagnosticGroup));
  }
  visibility();
  if('IntersectionObserver' in window) {
    const observer=new window.IntersectionObserver(entries=>{
      for(const entry of entries) {
        if(entry.isIntersecting) start(entry.target);
        if(started.has(entry.target)) observer.unobserve(entry.target);
      }
    },{rootMargin:'300px'});
    placements.forEach(p=>observer.observe(p));
  } else placements.forEach(start);
  // The observer reports entering the viewport only once; if layout was still settling at that
  // moment (late content, restored or instant scroll) the unit would never be requested. Re-check
  // unstarted units on scroll, at most once per frame, until every placement has started.
  let pending=false;
  const retry=()=>{
    if(pending||started.size>=placements.length) return;pending=true;
    (window.requestAnimationFrame||(fn=>setTimeout(fn,16)))(()=>{pending=false;placements.forEach(start);});
  };
  window.addEventListener('scroll',retry,{passive:true});
  window.addEventListener('load',retry);
  // Each unit is requested once; resizing never refreshes a previously requested ad.
  const refresh=()=>{visibility();placements.forEach(start);};
  window.addEventListener('resize',refresh,{passive:true});
  window.addEventListener('pageshow',refresh);
  if(group==='fonts')window.addEventListener('online',refresh);
  document.addEventListener?.('visibilitychange',refresh);
  document.fonts?.ready?.then(refresh);
  // An element can gain its usable width without a window resize or a new intersection.
  if(window.ResizeObserver){
    const sizes=new window.ResizeObserver(retry);
    for(const p of placements){
      const parent=p.closest(LISTING_ANCHORS[group]||'main');
      if(parent)sizes.observe(parent);
      const space=p.querySelector('.ls-ad-space');
      if(space)sizes.observe(space);
    }
  }
  if(listing || ['fonts','logos','mascots'].includes(group)) {
    for(const selector of ['#qTop','#ml-search']) document.querySelector(selector)?.addEventListener('input',refresh);
    window.addEventListener('hashchange',refresh);window.addEventListener('popstate',refresh);
    if(window.MutationObserver) {
      const dialogs=new WeakSet();
      const observer=new window.MutationObserver(()=>{observeDialogs();refresh();});
      function observeDialogs(){for(const dialog of document.querySelectorAll('dialog')) if(!dialogs.has(dialog)){dialogs.add(dialog);observer.observe(dialog,{attributes:true,attributeFilter:['open']});}}
      observeDialogs();
      const overlay=document.querySelector('#overlay'),results=document.querySelector('#results');
      if(document.documentElement)observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
      if(overlay)observer.observe(overlay,{attributes:true,attributeFilter:['class']});
      if(results)observer.observe(results,{childList:true});
      const count=document.querySelector('#ml-count');if(count)observer.observe(count,{childList:true});
      if(document.body)observer.observe(document.body,{childList:true});
    }
  }
}
if(typeof document!=='undefined') initAds();
