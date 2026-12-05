import {normalize, eligible, layoutCSS} from './ad-settings.js?v=1';

// Only explicit, build-approved editorial pages contain these inert placements.
export async function initAds({document=globalThis.document, window=globalThis.window, location=globalThis.location, navigator=globalThis.navigator, fetch=globalThis.fetch}={}) {
  if (!document || location.hostname !== 'letsum.app' || location.search || location.hash || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  const placements=Array.from(document.querySelectorAll('.ls-ad[data-page-group]'));
  if (!placements.length) return;
  let config;
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),8000);
  try {
    const response=await fetch('/api/ad-settings',{cache:'no-store',credentials:'same-origin',signal:controller.signal});
    if(!response.ok) return;
    config=normalize((await response.json()).config);
  } catch (_) { return; } // Fail closed: an unavailable/invalid setting never enables an ad.
  finally { clearTimeout(timeout); }
  const group=placements[0].dataset.pageGroup;
  if(!['guide','topics','fonts'].includes(group)) return;
  const style=document.createElement('style');
  style.textContent=layoutCSS(config,group);document.head.appendChild(style);
  const started=new Set();let scriptStarted=false;
  const isSide=p=>p.classList.contains('ls-ad--rail');
  function visible(p) {
    return p.dataset.pageGroup===group && eligible(config,group,isSide(p)?'side':'bottom',location.pathname,document.documentElement.clientWidth);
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
    if(!r.width||!r.height||r.left<0||r.right>width) return false;
    if(isSide(p)) {
      const article=p.closest('main').getBoundingClientRect();
      if(r.left<24||r.right>width-24) return false;
      if(config.placements.side.position==='right' ? r.left<article.right+24 : r.right>article.left-24) return false;
    }
    return r.bottom>-300 && r.top<window.innerHeight+300;
  }
  function start(p) {
    if(started.has(p)||!fits(p)) return;
    const template=p.querySelector('template');if(!template)return;
    const unit=template.content.firstElementChild.cloneNode(true);
    unit.dataset.adClient=config.publisher;
    unit.dataset.adSlot=config.placements[isSide(p)?'side':group].slot;
    template.replaceWith(unit);started.add(p);
    if(!scriptStarted) {
      scriptStarted=true;
      const script=document.createElement('script');script.async=true;script.crossOrigin='anonymous';
      script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+config.publisher;
      // Google's published CMP handles applicable consent. No homemade consent bypass.
      document.head.appendChild(script);
    }
    (window.adsbygoogle=window.adsbygoogle||[]).push({});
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
  } else {
    placements.forEach(start);
    window.addEventListener('scroll',()=>placements.forEach(start),{passive:true});
  }
  // Each unit is requested once; resizing never refreshes a previously requested ad.
  window.addEventListener('resize',()=>{visibility();placements.forEach(start);},{passive:true});
}
if(typeof document!=='undefined') initAds();
