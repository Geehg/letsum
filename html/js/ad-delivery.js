import {record} from './ad-diagnostics.js?v=6feb8c7b82';

// Only known attribution parameters and the two public UI languages are ignored. Private/shared UI parameters still disallow banners.
const attribution=/^(?:utm_(?:source|medium|campaign|content|term|id|source_platform|creative_format|marketing_tactic)|srsltid|gclid|dclid|gbraid|wbraid|gad_source|gad_campaignid|fbclid|msclkid|n_media|n_query|n_rank|n_ad_group|n_ad|n_keyword_id|n_keyword|n_campaign_type|n_ad_group_type|n_match|n_mall_id|n_mall_pid|n_ad_extension|NaPm)$/i;
export function publicQuery(search, keys=[]) {
  // ui-language.js adds this preference to public URLs on every return visit.
  for(const [key,value] of new URLSearchParams(search)){
    if(key==='ui'&&(value==='en'||value==='ko'))continue;
    if(!attribution.test(key)&&!keys.includes(key))return false;
  }
  return true;
}

const picks=[
  ['books','책 본문용 글꼴','긴 문장을 편하게 읽을 수 있는 글꼴을 비교해 보세요.','한 장 더','Fonts for books','Compare fonts for long passages.','One more page'],
  ['posters','포스터용 글꼴','멀리서도 제목이 또렷한 글꼴을 찾아보세요.','여름 축제','Poster fonts','Find bold lettering for your next poster.','Summer fest'],
  ['subtitles','영상 자막용 글꼴','작은 화면에서도 잘 읽히는 글꼴을 골라보세요.','다음 장면','Subtitle fonts','Compare typefaces for small screens.','Next scene'],
  ['menus','메뉴판용 글꼴','음료 이름과 가격이 한눈에 들어오는 글꼴을 찾아보세요.','오늘의 차','Menu fonts','Compare names and prices at a glance.','Tea of the day'],
  ['letters','편지용 글꼴','짧은 인사에 어울리는 손글씨를 골라보세요.','안부를 묻다','Fonts for letters','Explore handwriting for a short note.','Dear friend']
];
function showPick(host, group) {
  const doc=host.ownerDocument, en=doc.documentElement.lang==='en';
  const index=Number(host.dataset.pickIndex||0)+Number(host.classList.contains('ls-ad--bottom'))+group.length;
  const first=picks[index%picks.length];
  const item=doc.location.pathname==='/collections/'+first[0]+'.html'?picks[(index+1)%picks.length]:first;
  const card=doc.createElement('div');
  card.className='ls-pick';
  const append=(tag,text)=>{
    const el=doc.createElement(tag);
    el.textContent=text;card.append(el);
    return el;
  };
  append('span',en?'LETSUM PICKS':'렛섬 추천');
  append('em',item[en?6:3]).setAttribute('aria-hidden','true');
  append('strong',item[en?4:1]);
  append('p',item[en?5:2]);
  const link=append('a',en?'Explore fonts →':'모음 보기 →');
  link.href='/collections/'+item[0]+'.html';
  link.setAttribute('aria-label',item[en?4:1]+(en?' collection':' 모음 보기'));
  host.dataset.pick=item[0];
  host.setAttribute('aria-label',en?'LETSUM picks':'렛섬 추천');
  host.append(card);
  return ()=>{card.remove();delete host.dataset.pick;host.setAttribute('aria-label',en?'Advertisement':'광고');};
}

// Never replace a pending, filled or Google-optimized unit. Keep the original ins in place.
// A late response restores its own slot without a second push or synthetic impression.
export function watchUnit(unit,host,group,change=()=>{}) {
  record(group,'request',unit);
  const view=host.ownerDocument?.defaultView;
  if(!view?.MutationObserver)return ()=>{};
  let removePick,previous;
  function transition(state,diagnostic=state) {
    if(previous===state)return;
    previous=state;
    clearTimeout(timer);
    if(removePick){removePick();removePick=null;}
    delete host.dataset.lsAdFailure;
    record(group,diagnostic,unit);
    if(state==='unfilled'){
      removePick=showPick(host,group);
      record(group,'fallback',unit);
    }else if(state.endsWith('-error')||state==='timeout'){
      host.dataset.lsAdFailure=state;
    }
    change(state);
  }
  function inspect(){
    const state=unit.dataset.adStatus;
    if(['filled','unfill-optimized','unfilled'].includes(state))transition(state);
  }
  const observer=new view.MutationObserver(inspect);
  observer.observe(unit,{attributes:true,attributeFilter:['data-ad-status']});
  const timer=setTimeout(()=>{
    inspect();
    if(!previous)transition('timeout');
  },15000);
  inspect();
  return (reason='script-error',cause='unknown')=>{
    inspect();
    if(!previous||previous==='timeout'){
      transition(reason,group==='fonts-side-v2'&&reason==='script-error'?'script-'+cause:reason);
    }
  };
}
