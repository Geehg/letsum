import {normalize, eligible, layoutCSS, PAGE_GROUPS, LISTING_GROUPS, LISTING_ANCHORS, sideSettings, readAdPreference, adPrivacy} from './ad-settings.js?v=7';

const SLOP=1; // CSS px tolerance for subpixel layout

// Only explicit, build-approved pages contain these inert placements.
export async function initAds({document=globalThis.document, window=globalThis.window, location=globalThis.location, navigator=globalThis.navigator, fetch=globalThis.fetch}={}) {
  if (!document || location.hostname !== 'letsum.app') return;
  const key=document.querySelector('script[data-ls-feed]')?.dataset?.lsFeed;
  function mountLayout(options){
    if(!key||!window.IntersectionObserver||!window.ResizeObserver)return;
    import('./feed-ads.js?v=2').then(({mountFeed})=>mountFeed({key,...options}))
      .catch(()=>{/* Feed failures must not disable the existing banners. */});
  }
  const plainURL=!location.search&&!location.hash;
  if(!plainURL&&!key)return;
  const privacy=adPrivacy(navigator,readAdPreference(window));
  if(privacy.blocked) return mountLayout();
  const placements=Array.from(document.querySelectorAll('.ls-ad[data-page-group]'));
  if (!placements.length&&!key) return;
  let config,feed;
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),8000);
  try {
    const response=await fetch('/api/ad-settings',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
    if(!response.ok) return mountLayout();
    const data=await response.json();config=normalize(data.config);feed=data.feed;
  } catch (_) { return mountLayout(); } // Fail closed: an unavailable/invalid setting never enables an ad.
  finally { clearTimeout(timeout); }
  let scriptStarted=false,failed=false,loaded=false;
  const onFailure=new Set();
  function request(collapse){
    if(failed){collapse?.();return;}
    if(collapse&&!loaded)onFailure.add(collapse);
    if(!scriptStarted) {
      scriptStarted=true;
      if(privacy.nonPersonalized) (window.adsbygoogle=window.adsbygoogle||[]).requestNonPersonalizedAds=1;
      const script=document.createElement('script');script.async=true;script.crossOrigin='anonymous';
      script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+config.publisher;
      // Google's published CMP handles applicable consent. No homemade consent bypass.
      script.addEventListener?.('error',()=>{
        failed=true;
        for(const collapse of onFailure)collapse();
        onFailure.clear();
      });
      script.addEventListener?.('load',()=>{loaded=true;onFailure.clear();});
      document.head.appendChild(script);
    }
    (window.adsbygoogle=window.adsbygoogle||[]).push({});
  }
  mountLayout({config,feed,request});
  if(!placements.length||!plainURL)return;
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
  const listingBusy=()=>document.documentElement.classList.contains('modal-open')||!!document.querySelector('dialog[open]')||listing&&(listingRailOccupied()||document.documentElement.classList.contains('modal-open')||document.querySelector('#overlay.open')||document.querySelector('#qTop')?.value.trim()||document.querySelector('#ml-search')?.value.trim()||document.querySelector('dialog[open]')||location.search||location.hash);
  function visible(p) {
    return !listingBusy() && p.dataset.pageGroup===group && eligible(config,group,isSide(p)?'side':'bottom',location.pathname,document.documentElement.clientWidth);
  }
  function visibility() {
    for(const p of placements) {
      p.hidden=!visible(p);
      if(!isSide(p)) {p.dataset.mobile=String(config.placements[group].mobile);p.dataset.desktop=String(config.placements[group].desktop);}
    }
  }
  function fits(p) {
    if(p.hidden || !visible(p)) return false;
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
    const template=p.querySelector('template');if(!template)return;
    const unit=template.content.firstElementChild.cloneNode(true);
    unit.dataset.adClient=config.publisher;
    unit.dataset.adSlot=config.placements[listing?group:isSide(p)?'side':group].slot;
    template.replaceWith(unit);started.add(p);
    request();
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
