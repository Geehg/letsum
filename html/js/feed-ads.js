import {publicQuery,watchUnit} from './ad-delivery.js?v=ef6ddee8d9';
import {FEED_UNITS,FEED_LAYOUT,normalizeFeed} from './feed-settings.js?v=20d58d1bf3';
import {servingReason,adPrivacy,readAdPreference} from './ad-settings.js?v=cd15372dea';
import {chooseFeedVariant} from './feed-experiment.js?v=693b9176a1';
export function feedRoute(key,location){
  const path=FEED_UNITS[key]?.path;
  if(!path||![path,path+'index.html'].includes(location.pathname))return false;
  const directory=key==='feedLogos'||key==='feedMascots';
  // Only the catalog route, never shared projects, dialogs, guides or detail pages.
  if(location.hash&&!(directory&&/^#\/(?:\?.*)?$/.test(location.hash)))return false;
  const keys=key==='feedMultilingual'?['lang','q']:directory?[]:['view','q','topic'];
  return publicQuery(location.search,keys);
}
// widths: 0 = editorial, 1 = regular unit, 2 = a narrow grid's double-width unit.
// Only editorial cards stretch. The requested Google rectangle is never cropped.
export function planRows(widths, columns, available) {
  const spans = widths.map(w => w || 1);
  let start = 0, used = 0;
  function distribute(end, free) {
    const content = [];
    for (let i = start; i < end; i++) if (!widths[i]) content.push(i);
    for (let n = 0; n < free && content.length; n++) spans[content[n % content.length]]++;
  }
  for (let i = 0; i < widths.length; i++) {
    if (used + spans[i] > columns) {
      distribute(i, columns - used);
      start = i;
      used = 0;
    }
    used += spans[i];
  }
  const free = used ? columns - used : 0;
  const append = Math.min(free, available);
  if (append < free) {
    // An isolated last unit cannot stretch. Bring the preceding real card
    // onto its row, letting another editorial card take its old column.
    if (start === widths.length - 1 && widths[start] && start >= 2 &&
        !widths[start - 1] && !widths[start - 2]) {
      spans[start - 2]++;
      spans[start - 1] = free - append;
    } else distribute(widths.length, free - append);
  }
  return {spans, append};
}
const MARGIN=800;
export function feedAttributes(publisher,placement,variant) {
  const common={adClient:publisher,adSlot:variant?.slot??placement.slot};
  // Confine responsive rectangles to the actual card, including on mobile.
  return variant?.format==='display'
    ?{...common,adFormat:'rectangle',fullWidthResponsive:'false'}
    :{...common,adFormat:'fluid',adLayoutKey:FEED_LAYOUT};
}
export function mountFeed({key,config,feed,feedMode,request}){
  // Layout also runs in the absence of permission or settings, without
  // creating a single ad element in that case.
  let settings;
  try{settings=feed?normalizeFeed(feed):null;}catch{/* Keep the editorial layout if settings are invalid. */}
  const placement=settings?.enabled&&settings.placements[key]?.enabled&&
    !servingReason(config)&&!config.excludedPaths.includes(FEED_UNITS[key].path)
    ?settings.placements[key]:null;
  const variant=placement?chooseFeedVariant(feedMode):null;
  if(variant)settings.interval=variant.interval;
  const directory=key==='feedLogos'||key==='feedMascots', multi=key==='feedMultilingual';
  const root=document.querySelector(directory?'#app':multi?'#ml-grid':'#results');
  if(!root)return;
  const selector=directory?'.brand-card[data-record]':multi?'.ml-card[data-font]':'.ig[data-id]';
  const getGrid=()=>directory?root.querySelector('.results-section > .brand-grid:not(.list-view)'):
    multi?(root.dataset.view==='feed'?root:null):root.querySelector(':scope > .igrid');
  const allowed=()=>placement&&feedRoute(key,location)&&!servingReason(config)&&
    !adPrivacy(navigator,readAdPreference(window)).blocked&&
    (document.documentElement.clientWidth<800?placement.mobile:placement.desktop);
  const busy=()=>document.hidden||document.documentElement.classList.contains('modal-open')||
    !!document.querySelector('dialog[open],#overlay.open');
  let grid, frame=0, sizing='';
  const pending=new Set(), started=new WeakSet(), unsettled=new WeakMap();
  const fitsSpace=box=>box.width>=250&&box.left>=-1&&box.right<=document.documentElement.clientWidth+1;
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(isIntersecting&&target.isConnected&&!target.hidden)pending.add(target);
      else pending.delete(target);
    }
    check();
  },{rootMargin:MARGIN+'px 0px'});
  function start(card,space){
    started.add(card);observer.unobserve(card);pending.delete(card);
    const unit=document.createElement('ins');
    unit.className='adsbygoogle';
    unit.style.display='block';
    Object.assign(unit.dataset,feedAttributes(config.publisher,placement,variant));
    if(variant)card.dataset.feedVariant=variant.id;
    space.append(unit);
    const failure=watchUnit(unit,card,key,state=>{
      delete card.dataset.filled;
      delete card.dataset.optimized;
      delete card.dataset.empty;
      if(state==='filled')card.dataset.filled='true';
      else if(state==='unfill-optimized')card.dataset.optimized='true';
      else if(state!=='unfilled'){
        card.dataset.empty=state;
        card.hidden=true;
      }
      schedule();
    });
    try{request(failure);}catch{failure('push-error');}
  }
  function check(){
    if(!pending.size||busy()||!allowed())return;
    for(const card of pending){
      if(!card.isConnected||card.hidden||card.parentNode!==getGrid()||started.has(card)){pending.delete(card);continue;}
      // Use the observed card, not its inset content, for both thresholds.
      const bounds=card.getBoundingClientRect();
      if(bounds.top>innerHeight+MARGIN||bounds.bottom< -MARGIN)continue;
      const space=card.querySelector('.ls-feed-space'),r=space.getBoundingClientRect();
      if(!fitsSpace(r)){
        // A font swap, toolbar or restored scroll can temporarily make a
        // unit too small. Recheck before giving up, without a network push.
        if(!unsettled.has(card)){
          unsettled.set(card,setTimeout(()=>{
            unsettled.delete(card);
            if(!pending.has(card)||started.has(card)||busy()||!allowed())return;
            const box=space.getBoundingClientRect();
            if(!fitsSpace(box)){
              card.dataset.empty='layout';schedule();
            }else check();
          },1500));
        }
        continue;
      }
      start(card,space);
    }
  }
  let retryFrame=0;
  window.addEventListener('scroll',()=>{
    if(pending.size&&!retryFrame)retryFrame=requestAnimationFrame(()=>{retryFrame=0;check();});
  },{passive:true});
  function block(index){
    const el=document.createElement('aside');
    el.className='ls-feed-card';el.dataset.after=String(index);el.dataset.pickIndex=String(index/settings.interval);el.setAttribute('aria-label','광고');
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
        resize.disconnect();observer.disconnect();pending.clear();
        delete grid.replaceFeedCards;
        for(const el of grid.querySelectorAll('.ls-feed-expanded')){
          el.classList.remove('ls-feed-expanded');el.style.removeProperty('grid-column');
        }
        for(const el of grid.querySelectorAll(':scope > .ls-feed-card'))el.hidden=true;
      }
      grid=next;sizing='';
      if(!grid)return;
      resize.observe(grid);
    }
    if(!grid)return;
    if(!multi&&placement)grid.replaceFeedCards=replaceCards;
    const cards=Array.from(grid.children).filter(el=>el.matches(selector)&&!el.hidden);
    const slots=Array.from(grid.querySelectorAll(':scope > .ls-feed-card'));
    const enabled=allowed();
    const count=enabled?Math.floor(cards.length/settings.interval):0;
    if(count&&slots.some((s,i)=>i<count&&s.previousElementSibling!==cards[(i+1)*settings.interval-1])){
      const ordered=[...cards];
      for(const slot of slots)slot.before(...ordered.splice(0,settings.interval));
      grid.append(...ordered);
    }
    // A stretched last card must not change the measured column width.
    // Old spans would otherwise create implicit tracks when switching to
    // fewer columns. Reset only for a changed container or column setting.
    const signature=[grid.clientWidth,document.documentElement.dataset.cols,grid.style.getPropertyValue('--ml-cols')].join(':');
    if(signature!==sizing){
      for(const card of grid.querySelectorAll('.ls-feed-expanded'))card.style.removeProperty('grid-column');
      for(const slot of slots){
        slot.classList.remove('ls-feed-wide');
        if(slot.dataset.empty==='layout')delete slot.dataset.empty;
      }
      sizing=signature;
    }
    const style=getComputedStyle(grid);
    const tracks=style.gridTemplateColumns.split(/\s+/).map(parseFloat).filter(w=>w>0);
    if(!tracks.length)return;
    const columns=tracks.length, width=tracks[0], gap=parseFloat(style.columnGap)||0;
    const wide=width<250 && columns>1;
    const available=Math.floor(wide?2*width+gap:width);
    const fits=available>=250;
    const inset=Math.max(0,Math.min(12,Math.floor((available-250)/2)));
    const units=new Map();
    for(let i=0;i<Math.max(slots.length,count);i++){
      const after=(i+1)*settings.interval;
      const slot=slots[i]||block(after);
      const show=i<count&&fits&&!slot.dataset.empty;
      if(show){
        const anchor=cards[after-1];
        if(!slot.isConnected)anchor.after(slot);
        slot.classList.toggle('ls-feed-wide',wide);
        slot.style.paddingInline=inset+'px';
        units.set(anchor,wide?2:1);
      }
      slot.hidden=!show;
      if(show&&!started.has(slot))observer.observe(slot);
      if(!show){observer.unobserve(slot);pending.delete(slot);}
    }
    const page=grid.feedPage;
    // Borrow only actual results, never across another ad boundary. Bound
    // growth during repeated resizing independently of the More button.
    let limit=page?Math.min(page.total,page.base+2*columns-1):cards.length;
    if(enabled&&fits)limit=Math.min(limit,(count+1)*settings.interval-1);
    const widths=[],indexes=[];
    for(const card of cards){
      indexes.push(widths.length);
      widths.push(0);
      if(units.has(card))widths.push(units.get(card));
    }
    const {spans,append}=planRows(widths,columns,Math.max(0,limit-cards.length));
    cards.forEach((card,i)=>{
      const span=spans[indexes[i]];
      card.classList.toggle('ls-feed-expanded',span>1);
      if(span>1)card.style.gridColumn='span '+span;
      else card.style.removeProperty('grid-column');
    });
    if(append)page.appendTo(cards.length+append);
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
  for(const event of ['resize','popstate','hashchange'])window.addEventListener(event,schedule);
  const resumeLayout=()=>{
    for(const slot of grid?.querySelectorAll(':scope > [data-empty="layout"]')||[])delete slot.dataset.empty;
    schedule();
  };
  document.fonts?.ready?.then(resumeLayout);
  window.addEventListener('pageshow',resumeLayout);
  document.addEventListener('visibilitychange',resumeLayout);
  document.addEventListener('close',schedule,true);
  sync();
}
