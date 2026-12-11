(()=>{'use strict';
const data=JSON.parse(document.getElementById('ml-data').textContent),cards=[...document.querySelectorAll('.ml-card')],tabs=[...document.querySelectorAll('[data-lang]')];
const query=document.getElementById('ml-search'),input=document.getElementById('ml-text'),size=document.getElementById('ml-size'),weight=document.getElementById('ml-weight');
const allLanguagesHint = input.placeholder;
const byId=new Map(data.fonts.map(f=>[f.id,f])),styles=new Map();let active='all';
const grid=document.getElementById('ml-grid'),viewButtons=[...document.querySelectorAll('[data-ml-view]')],colButtons=[...document.querySelectorAll('[data-ml-cols]')];
let prefs={view:'feed',cols:'0',context:'poster'};
try{const saved=JSON.parse(localStorage.getItem('letsum-ml-view')||'{}');if(['list','grid','ctx','feed'].includes(saved.view))prefs.view=saved.view;if(['0','2','3','4','5'].includes(saved.cols))prefs.cols=saved.cols;if(['poster','book','subtitle'].includes(saved.context))prefs.context=saved.context}catch(e){}
function applyView(){document.body.classList.toggle('feed-mode',prefs.view==='feed');grid.classList.toggle('igrid',prefs.view==='feed');grid.dataset.view=prefs.view;grid.dataset.context=prefs.context;grid.style.setProperty('--ml-cols',prefs.cols==='0'?'3':prefs.cols);viewButtons.forEach(b=>{const on=b.dataset.mlView===prefs.view;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});colButtons.forEach(b=>{const on=b.dataset.mlCols===prefs.cols;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});document.getElementById('ml-columns').hidden=prefs.view==='list';document.getElementById('ml-context-control').hidden=prefs.view!=='ctx';document.getElementById('ml-context').value=prefs.context;document.getElementById('ml-view-hint').textContent={list:'많은 후보를 빠르게 훑기',grid:'같은 문장으로 여러 폰트 비교',ctx:'쓰임새에 적용해 보기',feed:'적용 예시를 넘겨 보며 발견'}[prefs.view];try{localStorage.setItem('letsum-ml-view',JSON.stringify(prefs))}catch(e){}}
viewButtons.forEach(b=>b.addEventListener('click',()=>{prefs.view=b.dataset.mlView;applyView()}));colButtons.forEach(b=>b.addEventListener('click',()=>{prefs.cols=b.dataset.mlCols;applyView()}));document.getElementById('ml-context').addEventListener('change',e=>{prefs.context=e.target.value;applyView()});
const feed=window.LSMultilingualFeed({cards,data,css,weight});applyView();
function css(f) {
  if (styles.has(f.id)) return styles.get(f.id);
  const promise=new Promise((resolve,reject)=>{
    const link=document.createElement('link');
    link.rel='stylesheet'; link.href=f.css;
    const timer=setTimeout(()=>fail(),12000);
    const fail=()=>{ clearTimeout(timer); link.onload=link.onerror=null; link.remove(); styles.delete(f.id); reject(Error('stylesheet')); };
    link.onload=()=>{clearTimeout(timer); link.onerror=null; resolve();};
    link.onerror=fail; document.head.append(link);
  });
  styles.set(f.id,promise); return promise;
}
async function preview(card) {
  const f=byId.get(card.dataset.font),sample=card.querySelector('.ml-specimen'),state=card.querySelector('.ml-load');
  const stamp=card._stamp=(card._stamp||0)+1, text=sample.textContent,w=weight.value;
  state.textContent='미리보기 불러오는 중'; card.dataset.preview='loading';
  for(let i=0;i<2 && stamp===card._stamp;i++) {
    let timer;
    try {
      await css(f);
      if(stamp!==card._stamp)return;
      const loaded=await Promise.race([document.fonts.load(w+' 36px "'+f.name+'"',text),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),18000);})]);
      if(stamp!==card._stamp)return;
      if(!loaded.length)throw Error('no matching face');
      feed.loaded(card,f); sample.style.fontFamily='"'+f.name+'", sans-serif';
      state.textContent='공식 웹폰트 미리보기'; card.dataset.preview='loaded'; return;
    } catch(e) {
      if(stamp!==card._stamp)return;
      const offline=navigator.onLine===false;
      if(!offline && !i && e.message!=='no matching face') {await new Promise(resolve=>setTimeout(resolve,500)); continue;}
      state.textContent=offline?'연결을 기다리는 중입니다. 연결되면 자동으로 다시 시도합니다.':'미리보기를 불러오지 못했습니다. 공식 배포처에서 확인해 주세요.';
      card.dataset.preview=offline?'offline':'failed'; card.querySelector('.ml-feed-status').textContent=state.textContent;
    } finally {clearTimeout(timer);}
    break;
  }
}
addEventListener('online',()=>cards.forEach(card=>{
  if(!card.hidden && card.dataset.preview==='offline')observer.observe(card);
}));
const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting&&!e.target.hidden){observer.unobserve(e.target);preview(e.target)}}),{rootMargin:'160px'});
function render() {
  const selected = data.tabs.find(tab => tab.id === active);
  const q = query.value.trim().toLowerCase();
  const custom = input.value.trim() ? input.value : '';
  input.placeholder = selected ? selected.sample : allLanguagesHint;
  input.dir = custom || !selected ? 'auto' : selected.dir;
  let count = 0;
  for (const card of cards) {
    const font = byId.get(card.dataset.font);
    card.hidden = (selected && !font.languages.includes(active)) || !font.name.toLowerCase().includes(q);
    card._stamp = (card._stamp || 0) + 1;
    observer.unobserve(card);
    if (card.hidden) continue;
    count++;
    const tab = selected || data.tabs.find(item => item.id === font.languages[0]);
    const text = custom || tab.sample;
    const sample = card.querySelector('.ml-specimen');
    sample.textContent = text;
    sample.lang = tab.id;
    sample.dir = custom ? 'auto' : tab.dir;
    feed.update(card, font, tab, text, sample.dir);
    card.dataset.preview = 'pending';
    observer.observe(card);
  }
tabs.forEach(a=>{if(a.dataset.lang===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});document.getElementById('ml-title').textContent=selected?selected.label+' 폰트':'전체 다국어 폰트';document.getElementById('ml-count').textContent=count+'종';document.getElementById('ml-empty').hidden=!!count;}
function fromURL(){const u=new URL(location.href),lang=u.searchParams.get('lang');active=data.tabs.some(t=>t.id===lang)?lang:'all';query.value=u.searchParams.get('q')||'';input.value='';render();}
tabs.forEach(a=>a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();const u=new URL(location.href);active=a.dataset.lang;if(active==='all')u.searchParams.delete('lang');else u.searchParams.set('lang',active);u.searchParams.delete('q');query.value='';input.value='';history.pushState(null,'',u);render()}));
document.getElementById('ml-search-form').addEventListener('submit',e=>{e.preventDefault();clearTimeout(timer);render()});
let timer;query.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(render,120)});input.addEventListener('input', () => {
  clearTimeout(timer);
  render();
});
input.addEventListener('blur', () => {
  if (input.value && !input.value.trim()) {
    input.value = '';
    render();
  }
});
size.addEventListener('input',()=>{document.documentElement.style.setProperty('--ml-size',size.value+'px');document.documentElement.style.setProperty('--ml-scale',Number(size.value)/36);document.getElementById('ml-size-label').textContent=size.value+'px'});weight.addEventListener('change',()=>{document.documentElement.style.setProperty('--ml-weight',weight.value);render()});document.getElementById('ml-reset').addEventListener('click',()=>{query.value='';input.value='';size.value='36';weight.value='400';size.dispatchEvent(new Event('input'));weight.dispatchEvent(new Event('change'))});window.addEventListener('popstate',fromURL);fromURL();
})();
