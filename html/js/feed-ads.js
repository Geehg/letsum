import {FEED_UNITS,FEED_LAYOUT,normalizeFeed} from './feed-settings.js?v=1';
import {servingReason,adPrivacy,readAdPreference} from './ad-settings.js?v=7';

export function feedRoute(key,location){
  const path=FEED_UNITS[key]?.path;
  if(!path||![path,path+'index.html'].includes(location.pathname))return false;
  const directory=key==='feedLogos'||key==='feedMascots';
  // Only the catalog route, never shared projects, dialogs, guides or detail pages.
  if(location.hash&&!(directory&&/^#\/(?:\?.*)?$/.test(location.hash)))return false;
  const keys=key==='feedMultilingual'?['lang','q']:directory?[]:['view','q','topic'];
  return [...new URLSearchParams(location.search).keys()].every(k=>keys.includes(k));
}

export function mountFeed({key,config,feed,request}){
  const settings=normalizeFeed(feed), placement=settings.placements[key];
  if(!settings.enabled||!placement?.enabled||servingReason(config)||config.excludedPaths.includes(FEED_UNITS[key].path))return;
  const directory=key==='feedLogos'||key==='feedMascots', multi=key==='feedMultilingual';
  const root=document.querySelector(directory?'#app':multi?'#ml-grid':'#results');
  if(!root)return;
  const selector=directory?'.brand-card[data-record]':multi?'.ml-card[data-font]':'.ig[data-id]';
  const getGrid=()=>directory?root.querySelector('.results-section > .brand-grid:not(.list-view)'):
    multi?(root.dataset.view==='feed'?root:null):root.querySelector(':scope > .igrid');
  const allowed=()=>feedRoute(key,location)&&!servingReason(config)&&
    !adPrivacy(navigator,readAdPreference(window)).blocked&&
    (document.documentElement.clientWidth<800?placement.mobile:placement.desktop);
  const busy=()=>document.hidden||document.documentElement.classList.contains('modal-open')||
    !!document.querySelector('dialog[open],#overlay.open');
  let grid, frame=0;
  const near=new Set(), started=new WeakSet();
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(isIntersecting&&target.isConnected&&!target.hidden)near.add(target);
      else near.delete(target);
    }
    check();
  },{rootMargin:'300px 0px'});
  function check(){
    if(!near.size||busy()||!allowed())return;
    for(const card of near){
      if(!card.isConnected||card.hidden||card.parentNode!==getGrid()||started.has(card)){near.delete(card);continue;}
      const space=card.querySelector('.ls-feed-space'),r=space.getBoundingClientRect();
      if(r.width<250||r.left<0||r.right>document.documentElement.clientWidth+1||r.top>innerHeight+300||r.bottom< -300)continue;
      started.add(card);observer.unobserve(card);near.delete(card);
      const unit=document.createElement('ins');
      unit.className='adsbygoogle';
      unit.style.display='block';
      Object.assign(unit.dataset,{adFormat:'fluid',adLayoutKey:FEED_LAYOUT,adClient:config.publisher,adSlot:placement.slot});
      const collapse=()=>{card.dataset.empty='true';card.hidden=true;};
      const status=new MutationObserver(()=>{
        if(unit.dataset.adStatus==='unfilled'){status.disconnect();collapse();}
        else if(unit.dataset.adStatus==='filled')card.dataset.filled='true';
      });
      status.observe(unit,{attributes:true,attributeFilter:['data-ad-status']});
      space.append(unit);
      try{request(collapse);}catch{collapse();}
    }
  }
  function block(index){
    const el=document.createElement('aside');
    el.className='ls-feed-card';el.dataset.after=String(index);el.setAttribute('aria-label','광고');
    el.innerHTML='<small>광고</small><div class="ls-feed-space"></div>';
    return el;
  }
  // Replace only editorial children. Detaching live iframes would reload them
  // whenever a user changed the preview sentence, sorting or page length.
  function replaceCards(fresh){
    for(const child of Array.from(grid.children))if(!child.matches('.ls-feed-card'))child.remove();
    const cards=Array.from(fresh.children);
    for(const slot of Array.from(grid.children)){
      if(slot.matches('.ls-feed-card'))slot.before(...cards.splice(0,settings.interval));
    }
    grid.append(...cards);
  }
  const resize=new ResizeObserver(schedule);
  function sync(){
    frame=0;
    const next=getGrid();
    if(next!==grid){
      if(grid){
        resize.disconnect();observer.disconnect();near.clear();
        delete grid.replaceFeedCards;
        for(const el of grid.querySelectorAll(':scope > .ls-feed-card'))el.hidden=true;
      }
      grid=next;
      if(!grid)return;
      if(!multi)grid.replaceFeedCards=replaceCards;
      resize.observe(grid);
    }
    if(!grid)return;
    const cards=Array.from(grid.children).filter(el=>el.matches(selector)&&!el.hidden);
    const slots=Array.from(grid.querySelectorAll(':scope > .ls-feed-card'));
    const count=allowed()?Math.floor(cards.length/settings.interval):0;
    if(count&&slots.some((s,i)=>i<count&&s.previousElementSibling!==cards[(i+1)*settings.interval-1])){
      const pending=[...cards];
      for(const slot of slots)slot.before(...pending.splice(0,settings.interval));
      grid.append(...pending);
    }
    const width=cards[0]?.getBoundingClientRect().width||0;
    const wide=width<250;
    const available=wide?grid.clientWidth:Math.floor(width);
    // Preserve the 250px minimum in narrow single-column feeds by reducing
    // padding first. On multi-column feeds reserve a full row when necessary.
    const fits=available>=250;
    const inset=Math.max(0,Math.min(12,Math.floor((available-250)/2)));
    for(let i=0;i<Math.max(slots.length,count);i++){
      const after=(i+1)*settings.interval;
      const slot=slots[i]||block(after);
      const show=i<count&&fits&&!slot.dataset.empty;
      if(show){
        const anchor=cards[after-1];
        if(!slot.isConnected) anchor.after(slot);
        slot.classList.toggle('ls-feed-wide',wide);
        slot.style.paddingInline=inset+'px';
      }
      slot.hidden=!show;
      if(show&&!started.has(slot))observer.observe(slot);
      if(!show){observer.unobserve(slot);near.delete(slot);}
    }
    check();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(sync);}
  const changes=new MutationObserver(records=>{
    if(records.some(r=>r.type==='attributes'?r.target===root||r.target.matches(selector):
      r.target===root||r.target===grid||directory&&(!grid?.isConnected||Array.from(r.addedNodes).some(el=>el.nodeType===1&&el.matches('.results-section,.brand-grid')))))schedule();
  });
  changes.observe(root,{childList:true,subtree:true,attributes:multi,attributeFilter:multi?['hidden','data-view']:undefined});
  const resume=new MutationObserver(schedule);
  resume.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-cols']});
  const overlay=document.querySelector('#overlay');
  if(overlay)resume.observe(overlay,{attributes:true,attributeFilter:['class']});
  for(const event of ['resize','popstate','hashchange','pageshow'])window.addEventListener(event,schedule);
  document.addEventListener('visibilitychange',schedule);
  document.addEventListener('close',schedule,true);
  sync();
}
