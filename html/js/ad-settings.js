// Shared by the public loader, admin form and Worker validation. No credentials.
export const PUBLISHER = 'ca-pub-7515626837780401';
export const GROUPS = ['guide','topics','fonts','logos','mascots'];
export const LISTING_GROUPS = ['home','english','multilingual'];
export const LISTING_PATHS = {home:'/',english:'/en/',multilingual:'/multilingual/'};
export const LISTING_ANCHORS = {home:'.wrap.body',english:'.wrap.body',multilingual:'.ml-directory'};
export const PAGE_GROUPS = [...GROUPS,...LISTING_GROUPS];
export const LABELS = {guide:'가이드 하단',topics:'주제 모음 하단',fonts:'폰트 상세 하단',logos:'로고 상세 하단',mascots:'캐릭터 상세 하단',side:'본문 PC 옆 여백',home:'메인 홈 PC 옆 여백',english:'영문 폰트 PC 옆 여백',multilingual:'다국어 폰트 PC 옆 여백'};
export const SIZES = {mobile:['320x100','320x50'],tablet:['468x60','320x100'],desktop:['728x90','468x60'],side:['160x600','300x250','300x600']};
export const CONTENT_WIDTH = {guide:860,topics:1280,fonts:900,logos:940,mascots:940,home:1280,english:1280,multilingual:1280};
export const DEFAULTS = {
  schema:5, publisher:PUBLISHER, enabled:true, siteApproved:true, cmpPublished:true,
  privacyEffectiveAt:'2026-11-13T00:00:00+09:00', startsAt:null, endsAt:null,
  placements:{
    guide:{enabled:true,slot:'1602264730',desktop:true,mobile:true},
    topics:{enabled:true,slot:'9159031954',desktop:true,mobile:true},
    fonts:{enabled:true,slot:'4846262752',desktop:true,mobile:true},
    logos:{enabled:false,slot:'4846262752',desktop:true,mobile:true},
    mascots:{enabled:false,slot:'4846262752',desktop:true,mobile:true},
    side:{logos:false,mascots:false,logosPosition:'left',mascotsPosition:'left',enabled:true,slot:'5771110425',guide:true,topics:true,fonts:true,fontsPosition:'left',position:'right',size:'160x600',gap:32,top:44,minArticle:1360,minTopics:1760},
    home:{enabled:false,slot:'1031974978',position:'left',size:'160x600',gap:32,top:44,minWidth:1400},
    english:{enabled:false,slot:'3038804174',position:'left',size:'160x600',gap:32,top:44,minWidth:1400},
    multilingual:{enabled:false,slot:'6885890708',position:'left',size:'160x600',gap:32,top:44,minWidth:1400}
  },
  bottom:{mobile:'320x100',tablet:'468x60',desktop:'728x90',marginDesktop:64,marginMobile:48},
  excludedPaths:[]
};
export const copyDefaults = () => JSON.parse(JSON.stringify(DEFAULTS));
const object = value => value && typeof value === 'object' && !Array.isArray(value);
function exact(value, keys, label) {
  if (!object(value) || Object.keys(value).length !== keys.length || keys.some(key=>!Object.hasOwn(value,key))) throw new Error(label+' 항목을 확인해 주세요.');
}
function bool(v, label) { if(typeof v!=='boolean') throw new Error(label+'은 켜기 또는 끄기로 지정해 주세요.'); return v; }
function integer(v,min,max,label) { if(!Number.isInteger(v)||v<min||v>max) throw new Error(`${label}: ${min}~${max} 사이의 정수를 입력해 주세요.`);return v; }
function choice(v,values,label) { if(!values.includes(v)) throw new Error(label+'의 지원 옵션을 선택해 주세요.');return v; }
function timestamp(v,label,nullable=true) {
  if(nullable && v===null) return null;
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?)?(Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v))) throw new Error(label+' 날짜와 시간대를 확인해 주세요.');
  return new Date(v).toISOString();
}
export function pagePath(value) {
  if(typeof value!=='string') throw new Error('제외할 페이지 주소를 확인해 주세요.');
  let p=value.trim();
  if(p.startsWith('https://letsum.app/')) p=p.slice('https://letsum.app'.length);
  for(const path of Object.values(LISTING_PATHS)) if(p===path||p===path+'index.html') return path;
  if(/^\/collections\/(?:[a-z0-9-]+\.html)?$/.test(p)) return p.replace(/index\.html$/, '');
  if(/^\/(?:logos|mascots)\/brands\/[a-z0-9-]+\/(?:index\.html)?$/.test(p)) return p.replace(/index\.html$/, '');
  if(!/^\/(?:guide\.html|(?:font|topics)\/[a-z0-9-]+\.html)$/.test(p)) throw new Error('제외 주소는 메인 홈(/)·영문(/en/)·다국어(/multilingual/)·가이드·주제·제작사·용도별 모음·폰트·로고·캐릭터 상세의 정확한 경로로 입력해 주세요.');
  return p;
}
export function normalize(value) {
  exact(value,Object.keys(DEFAULTS),'광고 설정');
  if(![1,2,3,4,5].includes(value.schema)||value.publisher!==PUBLISHER) throw new Error('현재 사이트에 등록된 광고 계정의 설정만 사용할 수 있습니다.');
  const c=copyDefaults();
  for(const k of ['enabled','siteApproved','cmpPublished']) c[k]=bool(value[k],k);
  c.privacyEffectiveAt=timestamp(value.privacyEffectiveAt,'개인정보 공지 시행',false);
  c.startsAt=timestamp(value.startsAt,'시작');c.endsAt=timestamp(value.endsAt,'종료');
  if(c.startsAt&&c.endsAt&&Date.parse(c.endsAt)<=Date.parse(c.startsAt)) throw new Error('종료는 시작보다 늦어야 합니다.');
  const groups=value.schema>=5?GROUPS:GROUPS.filter(k=>!['logos','mascots'].includes(k));
  exact(value.placements,[...groups,'side',...(value.schema>=3?LISTING_GROUPS:value.schema===2?['home']:[])],'광고 위치');
  for(const k of [...groups,'side']) {
    const p=value.placements[k];exact(p,Object.keys(DEFAULTS.placements[k]).filter(key=>!(key==='fontsPosition'&&value.schema<4)&&!(value.schema<5&&['logos','mascots','logosPosition','mascotsPosition'].includes(key))),LABELS[k]);
    c.placements[k].enabled=bool(p.enabled,LABELS[k]);
    if(typeof p.slot!=='string'||!/^\d{10}$/.test(p.slot)) throw new Error(LABELS[k]+': 광고 단위 ID는 숫자 10자리입니다.');
    c.placements[k].slot=p.slot;
    for(const key of k==='side'?groups:['desktop','mobile']) c.placements[k][key]=bool(p[key],LABELS[k]+' '+key);
  }
  const src=value.placements.side,s=c.placements.side;
  if(value.schema>=5) for(const group of ['logos','mascots']) s[group+'Position']=choice(src[group+'Position'],['left','right'],LABELS[group]+' 측면 위치');
  if(value.schema>=4) s.fontsPosition=choice(src.fontsPosition,['left','right'],'폰트 상세 측면 위치');
  s.position=choice(src.position,['left','right'],'측면 위치');s.size=choice(src.size,SIZES.side,'측면 크기');
  s.gap=integer(src.gap,24,120,'본문과의 간격');s.top=integer(src.top,24,240,'측면 시작 여백');
  s.minArticle=integer(src.minArticle,1024,3000,'가이드·상세 최소 화면 폭');s.minTopics=integer(src.minTopics,1024,3000,'주제 모음 최소 화면 폭');
  // Migrate prior schemas without resetting existing controls or enabling new pages.
  for(const k of value.schema>=3?LISTING_GROUPS:value.schema===2?['home']:[]) {
    const h=value.placements[k],target=c.placements[k],label=LABELS[k];
    exact(h,Object.keys(DEFAULTS.placements[k]),label);
    target.enabled=bool(h.enabled,label);
    if(typeof h.slot!=='string'||!/^\d{10}$/.test(h.slot)) throw new Error(label+': 광고 단위 ID는 숫자 10자리입니다.');
    target.slot=h.slot;target.position=choice(h.position,['left','right'],label+' 위치');
    target.size=choice(h.size,SIZES.side,label+' 크기');
    target.gap=integer(h.gap,24,120,label+' 본문과 간격');target.top=integer(h.top,24,240,label+' 시작 여백');
    target.minWidth=integer(h.minWidth,1280,3000,label+' 최소 화면 폭');
  }
  exact(value.bottom,Object.keys(DEFAULTS.bottom),'하단 크기');
  for(const key of ['mobile','tablet','desktop']) c.bottom[key]=choice(value.bottom[key],SIZES[key],'하단 '+key+' 크기');
  c.bottom.marginDesktop=integer(value.bottom.marginDesktop,32,160,'PC 하단 여백');
  c.bottom.marginMobile=integer(value.bottom.marginMobile,32,160,'모바일 하단 여백');
  if(!Array.isArray(value.excludedPaths)||value.excludedPaths.length>200) throw new Error('제외 페이지는 최대 200개까지 입력할 수 있습니다.');
  c.excludedPaths=[...new Set(value.excludedPaths.map(pagePath))];
  return c;
}
export function servingReason(c, now=Date.now()) {
  if(!c.enabled) return '전체 중지';
  if(!c.siteApproved) return '사이트 승인 확인 필요';
  if(!c.cmpPublished) return '동의 메시지 게시 확인 필요';
  if(now<Date.parse(c.privacyEffectiveAt)) return '개인정보 공지 시행 전';
  if(c.startsAt&&now<Date.parse(c.startsAt)) return '시작 예약 대기';
  if(c.endsAt&&now>=Date.parse(c.endsAt)) return '운영 기간 종료';
  return '';
}
export const dimensions = size => size.split('x').map(Number);
export const sideSettings = (c,group) => ['fonts','logos','mascots'].includes(group)?{...c.placements.side,position:c.placements.side[group+'Position']}:c.placements[LISTING_GROUPS.includes(group)?group:'side'];
// A minimum readable listing width plus dedicated ad gutters, without scaling text.
export const LISTING_MIN_CONTENT = 960;
export const AD_PREFERENCE_KEY = 'letsum.ads.nonPersonalized.v1';
export function readAdPreference(browser) {
  try { return browser?.localStorage?.getItem(AD_PREFERENCE_KEY)==='allowed'; }
  catch (_) { return false; }
}
// Seven-day notice on /privacy.html. Independent of the site-wide consent and serving gates.
export const DNT_NPA_FROM = Date.parse('2026-12-25T00:00:00+09:00');
export const sendsDNT = (navigator,browser) => navigator.doNotTrack==='1'||browser?.doNotTrack==='1';
export function adPrivacy(navigator={},allowNonPersonalized=false,browser=globalThis.window) {
  if(navigator.globalPrivacyControl) return {blocked:true,reason:'GPC 신호로 광고 중지',nonPersonalized:false};
  if(sendsDNT(navigator,browser)) {
    if(Date.now()>=DNT_NPA_FROM) return {blocked:false,reason:'DNT에 따라 비개인화 광고 자동 요청',nonPersonalized:true};
    if(!allowNonPersonalized) return {blocked:true,reason:'사전 공지 기간 중 DNT 신호로 광고 중지',nonPersonalized:false};
  }
  return {blocked:false,reason:allowNonPersonalized?'이 브라우저에서 비개인화 광고만 요청':'브라우저 신호에 의한 광고 중지 없음',nonPersonalized:allowNonPersonalized};
}
export function sideContentWidth(c,group,width) {
  const s=sideSettings(c,group);
  return Math.min(CONTENT_WIDTH[group],width-(LISTING_GROUPS.includes(group)?2*(dimensions(s.size)[0]+s.gap+24):32));
}
const directoryGroup = group => ['logos','mascots'].includes(group);
export function sideMinWidth(c,group) {
  const s=sideSettings(c,group),sw=dimensions(s.size)[0];
  // Ordinary directory details can use one gutter; keep 940px of content and edge clearance.
  if(directoryGroup(group)) return Math.max(s.minArticle,1280,CONTENT_WIDTH[group]+sw+s.gap+72);
  return Math.max(LISTING_GROUPS.includes(group)?s.minWidth:group==='topics'?s.minTopics:s.minArticle,(LISTING_GROUPS.includes(group)?LISTING_MIN_CONTENT:CONTENT_WIDTH[group])+2*(sw+s.gap+24)+24);
}
export function sideContentLeft(c,group,width) {
  const s=sideSettings(c,group),content=sideContentWidth(c,group,width),center=(width-content)/2;
  if(!directoryGroup(group)) return center;
  const shift=Math.max(0,dimensions(s.size)[0]+s.gap+36-center);
  return center+(s.position==='left'?shift:-shift);
}
export function eligible(c,group,type,pathname,width,now=Date.now()) {
  const canonical=pathname==='/collections/index.html'?'/collections/':Object.values(LISTING_PATHS).find(p=>pathname===p+'index.html')||pathname.replace(/(\/(?:logos|mascots)\/brands\/[a-z0-9-]+\/)index\.html$/, '$1');
  if(!PAGE_GROUPS.includes(group)||servingReason(c,now)||c.excludedPaths.includes(canonical)) return false;
  if(LISTING_GROUPS.includes(group)) return type==='side'&&[LISTING_PATHS[group],LISTING_PATHS[group]+'index.html'].includes(pathname)&&c.placements[group].enabled&&width>=sideMinWidth(c,group);
  if(['logos','mascots'].includes(group)&&!new RegExp('^/'+group+'/brands/[a-z0-9-]+/(?:index\\.html)?$').test(pathname)) return false;
  if(type==='side') {const s=c.placements.side;return s.enabled&&s[group]&&width>=sideMinWidth(c,group);}
  const p=c.placements[group];return p.enabled&&(width<800?p.mobile:p.desktop);
}
export function layoutCSS(c,group) {
  const s=sideSettings(c,group),[sw,sh]=dimensions(s.size),anchor=LISTING_ANCHORS[group]||'main.wrap';
  const size=(name,value)=>{const [w,h]=dimensions(value);return `.LETSUM_${name}_banner,.ls-ad--${name==='side'?'rail':'bottom'} .ls-ad-space{width:${w}px;max-width:100%;height:${h}px}`;};
  const directoryMargin=directoryGroup(group)?`margin-${s.position}:max(calc((100% - ${CONTENT_WIDTH[group]}px) / 2),${sw+s.gap+36}px);margin-${s.position==='left'?'right':'left'}:auto;`:'';
  const pos=s.position==='right'?`left:calc(100% + ${s.gap}px);right:auto`:`right:calc(100% + ${s.gap}px);left:auto`;
  return size('bottom',c.bottom.mobile)+`@media(min-width:500px){${size('bottom',c.bottom.tablet)}}@media(min-width:800px){${size('bottom',c.bottom.desktop)}}`+
    size('side',s.size)+`${anchor}{position:relative}.ls-ad--rail{display:none;${pos};top:${s.top}px;width:${sw}px;--ls-height:${sh}px}.ls-ad--bottom{margin-top:${c.bottom.marginDesktop}px}`+
    `@media(max-width:600px){.ls-ad--bottom{margin-top:${c.bottom.marginMobile}px}}`+
    `@media(min-width:${sideMinWidth(c,group)}px){.ls-ad--rail{display:block}${anchor}:has(>.ls-ad--rail:not([hidden])){min-height:${sh+s.top+56}px;${directoryMargin}${LISTING_GROUPS.includes(group)?`width:min(${CONTENT_WIDTH[group]}px,calc(100% - ${2*(sw+s.gap+24)}px))`:''}}`+
    `@media(max-width:799px){.ls-ad--bottom[data-mobile="false"]{display:none}}@media(min-width:800px){.ls-ad--bottom[data-desktop="false"]{display:none}}`+
    '.ls-ad[hidden]{display:none!important}.modal-open .ls-ad{display:none!important}@media print{.ls-ad{display:none!important}}';
}
