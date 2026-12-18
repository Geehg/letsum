import {mountFeedWatch} from './admin-feed-watch.js?v=73e8fd92b5';
import {mountReports} from './admin-ad-reports.js?v=0f7baf9494';
import {PUBLISHER, GROUPS, LISTING_GROUPS, LABELS, SIZES, copyDefaults, normalize, servingReason, eligible, sideMinWidth, dimensions, CONTENT_WIDTH, sideSettings, sideContentWidth, sideContentLeft, readAdPreference, adPrivacy, sendsDNT, AD_PREFERENCE_KEY} from './ad-settings.js?v=cd15372dea';

import {FEED_KEYS,FEED_UNITS,feedDefaults,normalizeFeed} from './feed-settings.js?v=20d58d1bf3';
import {FEED_VARIANTS,normalizeFeedMode,checkReservedUnits} from './feed-experiment.js?v=693b9176a1';
const modeLabel=mode=>mode==='compare'?'6개 조합 비교':FEED_VARIANTS.find(v=>v.id===mode)?.label||'메뉴별 기본 설정';
function withFeed({feed,feedMode='standard',...config},fallback=feedDefaults()){
  const c={...normalize(config),feed:normalizeFeed(feed===undefined?fallback:feed),feedMode:normalizeFeedMode(feedMode)};
  checkReservedUnits(c,c.feed);
  return c;
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=ms=>ms?new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Seoul'}).format(ms)+' KST':'초기 배포 설정';
const localTime=value=>value?new Date(Date.parse(value)+9*3600e3).toISOString().slice(0,16):'';
const iso=value=>value?new Date(value+':00+09:00').toISOString():null;
const check=(name,label)=>`<label class="aa-check"><input type="checkbox" name="${name}"><span>${label}</span></label>`;
const field=(name,label,type='number',attrs='')=>`<label class="aa-field"><span>${label}</span><input name="${name}" type="${type}" ${attrs}></label>`;
const select=(name,label,options)=>`<label class="aa-field"><span>${label}</span><select name="${name}">${options.map(v=>`<option value="${v}">${v.replace('x',' × ')} px</option>`).join('')}</select></label>`;
const get=(c,path)=>path.split('.').reduce((v,k)=>v[k],c);
const set=(c,path,v)=>{const keys=path.split('.'),last=keys.pop();keys.reduce((o,k)=>o[k],c)[last]=v;};
const account='https://adsense.google.com/adsense/u/0/pub-7515626837780401/';

export async function mount(root, call) {
  if(root.dataset.mounted==='true') return;
  root.dataset.mounted='true';
  root.innerHTML=`
    <div class="aa-heading"><div><h2>광고 배너</h2><p>렛섬의 광고 실적과 운영비를 확인하고 배너를 관리합니다.</p></div><span id="aaStatus" class="aa-status">불러오는 중</span></div>
    <section id="aaRevenue" aria-labelledby="rvTitle"></section>
    <section id="aaFeedWatch" class="aa-card fw-panel" aria-labelledby="fwTitle"></section>
    <p class="aa-intro">저장한 설정은 방문자가 페이지를 새로 열거나 새로고침할 때 적용됩니다. 이미 열린 페이지의 광고는 자동으로 새로고침하지 않습니다.</p>
    <div class="aa-toolbar"><button type="button" class="btn sm" id="aaReload">저장 설정 불러오기</button><button type="button" class="btn sm aa-danger" id="aaStop" disabled>광고 전체 즉시 중지</button><button type="button" class="btn sm" id="aaFeedJump">피드 운영 설정</button><span id="aaUpdated" class="note"></span></div>
    <p id="aaMessage" class="aa-message" role="status" aria-live="polite"></p>
    <section id="adDiagnosticPanel" class="aa-card"></section>
    <section id="adReportsPanel" class="aa-card"></section>
    <details class="aa-card"><summary>광고가 보이지 않을 때</summary>
      <p class="note">배치 미리보기의 ‘요청 가능’은 공간과 설정 조건을 뜻하며 실제 광고 노출을 보장하지 않습니다. 아래에서 이 브라우저의 표시 폭과 개인정보 신호를 먼저 확인하세요.</p>
      <p class="note">공개 페이지의 광고 요소에 <code>data-ad-status="unfilled"</code>가 있으면 Google이 해당 요청에 광고를 배정하지 않은 상태입니다. <code>filled</code>는 광고가 채워진 상태이며, <code>data-adsbygoogle-status="done"</code>만으로 노출 성공을 판단하지 않습니다. 상태가 없으면 화면 폭·운영 설정·화면 밖 지연 로딩·브라우저 차단 등 요청 전 조건을 확인해야 합니다.</p>
      <p class="note">미충전을 설정 오류로 간주해 반복 새로고침하거나 광고를 클릭하지 마세요. <a href="https://support.google.com/adsense/answer/10762946?hl=ko" target="_blank" rel="noopener noreferrer">Google 광고 상태 안내</a></p>
    </details>
    <details class="aa-card"><summary>이 브라우저의 광고 표시 조건</summary>
      <p id="aaBrowserStatus" class="aa-hint" role="status"></p>
      <p class="note">DNT가 켜진 브라우저에서는 별도 선택 없이 비개인화 광고만 요청합니다.</p>
      <label class="aa-check"><input id="aaLocalAdConsent" type="checkbox"><span>DNT가 꺼져 있어도 이 브라우저에서 비개인화 광고만 요청</span></label>
      <p class="note">이 선택은 이 브라우저의 렛섬에만 저장됩니다. 해제하거나 사이트 데이터를 지우면 기본 설정으로 돌아갑니다. 변경 후 공개 페이지를 새로고침하세요.</p>
      <p class="note">GPC가 켜지면 광고를 요청하지 않습니다. Google 동의 절차는 유지되며, 비개인화 광고도 횟수 제한과 집계에 쿠키를 사용할 수 있습니다. DNT 또는 GPC가 켜지면 렛섬 광고 진단 기록을 보내지 않습니다.</p>
    </details>
    <form id="aaForm"><fieldset id="aaFields" disabled>
      <section class="aa-card"><h3>전체 운영</h3><div class="aa-checks">${check('enabled','광고 사용')}${check('siteApproved','AdSense 사이트 승인 확인')}${check('cmpPublished','Google 동의 메시지 게시 확인')}</div>
        <p class="note">승인·동의 메시지는 AdSense에서 확인한 사실을 기록하는 항목입니다. 여기서 체크해도 Google의 승인이나 동의 설정이 바뀌지는 않습니다.</p>
        <div class="aa-grid aa-three">${field('privacyEffectiveAt','개인정보 공지 시행 (한국 시간)','datetime-local','required')}${field('startsAt','시작 예약 (한국 시간, 비우면 즉시)','datetime-local')}${field('endsAt','종료 예약 (한국 시간, 비우면 계속)','datetime-local')}</div>
      </section>
      <section class="aa-card" id="aaFeeds" tabindex="-1"><div class="aa-preview-heading"><h3>피드 광고 운영</h3><span class="aa-status" id="aaModeStatus"></span></div>
        <p class="note">한글·영문·다국어·딩벳은 피드 보기, 로고·캐릭터는 카드 보기에 표시합니다. 검색과 필터를 적용한 뒤 보이는 콘텐츠만 셉니다. 한 칸이 250px보다 좁으면 두 칸을 사용하고 공간이 부족하면 광고를 요청하지 않습니다.</p>
        <div class="aa-grid aa-three">
          ${check('feed.enabled','피드 광고 전체 사용')}
          <label class="aa-field"><span>피드 운영 방식</span><select name="feedMode" id="aaFeedMode">
            <option value="standard">메뉴별 기본 설정</option>
            <option value="compare">6개 조합 균등 비교</option>
            <optgroup label="한 조합으로 고정">${FEED_VARIANTS.map(v=>`<option value="${v.id}">${v.label} 간격 고정</option>`).join('')}</optgroup>
          </select></label>
          ${field('feed.interval','기본 설정에서 광고 사이 콘텐츠 수','number','min="4" max="100" required')}
        </div>
        <p id="aaFeedExample" class="aa-hint" role="status"></p>
        <p class="note">균등 비교는 페이지를 열 때마다 여섯 조합 중 하나를 같은 확률로 선택합니다. 스크롤하거나 필터를 바꿔도 해당 조합을 유지합니다. 비교와 고정은 전용 광고 단위를 사용하며 메뉴별 사용 여부와 기기 설정은 그대로 적용됩니다.</p>
        <p class="note">전용 단위 수익은 메뉴를 합쳐 위의 피드 광고 비교에서 확인하세요. 고정 운영 기간도 같은 단위에 집계되므로 비교할 때는 균등 비교 기간만 선택하세요. 기본 설정으로 돌아가면 아래 ID와 기존 간격을 사용합니다.</p>
        <div class="aa-placement-grid">${FEED_KEYS.map(k=>`<div class="aa-placement"><h4>${FEED_UNITS[k].label}</h4>
          <div class="aa-checks">${check('feed.placements.'+k+'.enabled','사용')}${check('feed.placements.'+k+'.desktop','PC')}${check('feed.placements.'+k+'.mobile','모바일')}</div>
          ${field('feed.placements.'+k+'.slot','기본 인피드 광고 단위 ID','text','inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required')}
        </div>`).join('')}</div>
        <p class="note">상단 이미지 템플릿과 동일한 레이아웃 키로 발급된 인피드 단위만 사용하세요. 여러 메뉴가 ID를 공유하면 실적이 합산됩니다. 전체 광고 중지와 기기별 개인정보 설정이 우선합니다.</p>
      </section>
      <section class="aa-card"><h3>위치별 광고</h3><p class="note">가이드·주제별 모음·폰트·로고·캐릭터 상세에는 하단 1개와 PC 측면 1개, 한글·영문·다국어 목록에는 페이지별로 PC 측면 1개를 추가할 수 있습니다. 검색·미리보기 영역과 분리됩니다. 폰트·로고·캐릭터 하단은 같은 광고 단위를 공유하며, 성과 화면에는 합산값으로 표시됩니다.</p>
        <div class="aa-placement-grid">${GROUPS.map(k=>`<div class="aa-placement"><h4>${LABELS[k]}</h4><div class="aa-checks">${check('placements.'+k+'.enabled','사용')}</div>${field('placements.'+k+'.slot','광고 단위 ID','text','inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required')}<div class="aa-checks">${check('placements.'+k+'.desktop','PC (800px 이상)')}${check('placements.'+k+'.mobile','모바일·태블릿')}</div></div>`).join('')}</div>
      </section>
      <section class="aa-card"><h3>PC 옆 여백</h3><div class="aa-checks">${check('placements.side.enabled','측면 광고 사용')}${GROUPS.map(k=>check('placements.side.'+k,{guide:'가이드',topics:'주제 모음',fonts:'폰트 상세',logos:'로고 상세',mascots:'캐릭터 상세'}[k])).join('')}</div>
        <div class="aa-grid aa-three">${field('placements.side.slot','광고 단위 ID','text','inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required')}<label class="aa-field"><span>가이드·주제 모음 위치</span><select name="placements.side.position"><option value="right">본문 오른쪽</option><option value="left">본문 왼쪽</option></select></label><label class="aa-field"><span>폰트 상세 위치</span><select name="placements.side.fontsPosition"><option value="left">본문 왼쪽</option><option value="right">본문 오른쪽</option></select></label>${['logos','mascots'].map(k=>`<label class="aa-field"><span>${k==='logos'?'로고':'캐릭터'} 상세 위치</span><select name="placements.side.${k}Position"><option value="left">본문 왼쪽</option><option value="right">본문 오른쪽</option></select></label>`).join('')}${select('placements.side.size','배너 크기',SIZES.side)}
        ${field('placements.side.gap','본문과 간격 (px)','number','min="24" max="120" step="1" required')}${field('placements.side.top','본문 시작부터 위 여백 (px)','number','min="24" max="240" step="1" required')}${field('placements.side.minArticle','가이드·상세 최소 화면 폭 (px)','number','min="1024" max="3000" step="1" required')}${field('placements.side.minTopics','주제 모음 최소 화면 폭 (px)','number','min="1024" max="3000" step="1" required')}</div>
        <p id="aaSafeWidth" class="aa-hint"></p><p class="note">본문 폭을 줄이지 않습니다. 로고·캐릭터 상세는 필요할 때 본문을 옆으로 조금 이동해 광고 쪽 여백을 확보합니다. 그래도 공간이 부족하면 요청하지 않습니다. 최소 폭은 스크롤바를 제외한 페이지 표시 폭 기준이며, 창 크기·화면 배율에 따라 달라집니다. 광고는 본문과 함께 스크롤됩니다.</p>
      </section>
      ${LISTING_GROUPS.map(k=>`<section class="aa-card"><h3>${LABELS[k]}</h3><div class="aa-checks">${check('placements.'+k+'.enabled',LABELS[k]+' 사용')}</div>
        <div class="aa-grid aa-three">${field('placements.'+k+'.slot','광고 단위 ID','text','inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required')}<label class="aa-field"><span>위치</span><select name="placements.${k}.position"><option value="right">본문 오른쪽</option><option value="left">본문 왼쪽</option></select></label>${select('placements.'+k+'.size','배너 크기',SIZES.side)}
        ${field('placements.'+k+'.gap','본문과 간격 (px)','number','min="24" max="120" step="1" required')}${field('placements.'+k+'.top','목록 시작부터 위 여백 (px)','number','min="24" max="240" step="1" required')}${field('placements.'+k+'.minWidth','최소 화면 폭 (px)','number','min="1280" max="3000" step="1" required')}</div>
        <p class="note">이 페이지의 폰트 목록 바깥 여백에만 표시합니다. 좌·우 위치는 여기서 선택하며 다른 배너와 겹치면 자동으로 숨깁니다. 고요서가 책 소개 배너는 현재 비활성 상태입니다. 글자 크기는 유지하며 광고 공간이 필요할 때 목록 폭을 조정합니다(최소 960px). 모바일·좁은 화면에서는 요청하지 않습니다. 검색이나 상세·비교·보관함 팝업 사용 중에는 숨기며, 본문과 함께 스크롤됩니다.</p>
      </section>`).join('')}
      <section class="aa-card"><h3>하단 배너 크기와 간격</h3><div class="aa-grid aa-three">${select('bottom.mobile','모바일 (500px 미만)',SIZES.mobile)}${select('bottom.tablet','태블릿 (500~799px)',SIZES.tablet)}${select('bottom.desktop','PC (800px 이상)',SIZES.desktop)}${field('bottom.marginDesktop','PC 본문과 간격 (px)','number','min="32" max="160" step="1" required')}${field('bottom.marginMobile','모바일 본문과 간격 (px)','number','min="32" max="160" step="1" required')}</div></section>
      <details class="aa-card"><summary>광고 제외 페이지</summary><p class="note">한 줄에 주소 하나씩, 최대 200개. 입력한 페이지는 하단·측면 광고를 모두 중지합니다. 한글 홈은 /, 영문은 /en/, 다국어는 /multilingual/을 입력하세요. 각 경로의 index.html도 같은 페이지로 처리합니다.</p><label class="aa-field"><span>제외할 페이지 주소</span><textarea name="excludedPaths" rows="5" placeholder="/font/noto-serif-kr.html&#10;/topics/commercial-free-korean-fonts.html"></textarea></label></details>
      <section class="aa-card"><div class="aa-preview-heading"><h3>배치 미리보기</h3><span class="note">현재 편집값 · 실제 광고 요청 없음</span></div><div class="aa-checks"><label>페이지 <select id="aaPreviewGroup"><option value="home">메인 홈</option><option value="english">영문 폰트</option><option value="multilingual">다국어 폰트</option><option value="guide">가이드</option><option value="topics">주제 모음</option><option value="fonts">폰트 상세</option><option value="logos">로고 상세</option><option value="mascots">캐릭터 상세</option></select></label><label>화면 폭 <select id="aaPreviewWidth"><option value="390">모바일 390px</option><option value="1280">PC 1280px</option><option value="1366">PC 1366px</option><option value="1440">PC 1440px</option><option value="1600">PC 1600px</option><option value="1920" selected>PC 1920px</option><option value="2560">PC 2560px</option></select></label></div><p class="note" id="aaPreviewText"></p><div class="aa-preview" id="aaPreview" role="img" aria-label="광고 배치 미리보기"></div></section>
      <div class="aa-savebar"><span id="aaDirty">저장된 설정</span><button type="submit" class="btn blue" id="aaSave">저장 — 사이트에 반영</button></div>
    </fieldset></form>
    <details class="aa-card aa-management"><summary>백업·복원·변경 이력</summary><p class="note">가져오기·기본값·이력 복원은 편집값만 바꿉니다. 확인 후 저장해야 운영에 반영됩니다. 이전 설정 10개를 보관합니다.</p><div class="aa-toolbar"><button class="btn sm" type="button" id="aaExport" disabled>편집 설정 내보내기</button><label class="btn sm aa-import">JSON 가져오기<input id="aaImport" type="file" accept=".json,application/json" disabled></label><button class="btn sm" type="button" id="aaDefaults" disabled>초기 배치 불러오기</button></div><div id="aaHistory"></div></details>
    <section class="aa-card aa-links"><h3>연결된 AdSense 계정</h3><p>게시자 <code>${PUBLISHER}</code></p><div class="aa-toolbar"><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${account}sites">사이트 승인·ads.txt 상태</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${account}myads/units">광고 단위 관리</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="${account}reports">수익·노출 보고서</a><a class="btn sm" target="_blank" rel="noopener noreferrer" href="/ads.txt">게시된 ads.txt</a></div><p class="note">광고 단위 생성, 자동 광고, 동의 메시지, 차단 설정은 Google AdSense에서 관리합니다. 성과 보고서는 위의 광고 성과에서도 조회할 수 있습니다. 자동 광고는 꺼진 상태로 유지하세요. 본 화면은 사이트의 수동 배너를 제어합니다.</p></section>`;
  const $=s=>root.querySelector(s), form=$('#aaForm'), controls=[...form.querySelectorAll('[name]')];
  $('#aaFeedJump').addEventListener('click',()=>{ $('#aaFeeds').focus({preventScroll:true});$('#aaFeeds').scrollIntoView({block:'center'}); });
  const consent=$('#aaLocalAdConsent');
  function browserStatus() {
    consent.checked=readAdPreference(window);
    const p=adPrivacy(navigator,consent.checked,window);
    $('#aaBrowserStatus').textContent=`페이지 표시 폭 ${document.documentElement.clientWidth}px · DNT ${sendsDNT(navigator,window)?'켜짐':'없음'} · GPC ${navigator.globalPrivacyControl?'켜짐':'없음'} · ${p.reason}`;
  }
  consent.addEventListener('change',()=>{
    try {
      if(consent.checked) window.localStorage.setItem(AD_PREFERENCE_KEY,'allowed');
      else window.localStorage.removeItem(AD_PREFERENCE_KEY);
      browserStatus();
    } catch (_) {browserStatus();$('#aaBrowserStatus').textContent+=' · 브라우저 저장이 차단되어 선택을 저장하지 못했습니다.';}
  });
  window.addEventListener('resize',browserStatus,{passive:true});
  window.addEventListener('storage',e=>{if(e.key===AD_PREFERENCE_KEY||e.key===null)browserStatus();});
  browserStatus();
  let saved=null,revision=null,history=[],busy=false;
  const message=(text,error=false)=>{$('#aaMessage').textContent=text;$('#aaMessage').classList.toggle('error',error);};
  function readForm() {
    const c={...copyDefaults(),feed:feedDefaults(),feedMode:'standard'};
    for(const el of controls) {
      let value=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
      if(el.type==='datetime-local') value=iso(el.value);
      if(el.name==='excludedPaths') value=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      set(c,el.name,value);
    }
    return withFeed(c);
  }
  function fill(c) {
    for(const el of controls) {
      const value=get(c,el.name);
      if(el.type==='checkbox') el.checked=value;
      else el.value=el.type==='datetime-local'?localTime(value):el.name==='excludedPaths'?value.join('\n'):value;
    }
    preview();
  }
  const differs=()=>{try{return !saved||JSON.stringify(readForm())!==JSON.stringify(saved);}catch(_){return true;}};
  function lock(value) {
    busy=value;$('#aaFields').disabled=value||!saved;
    for(const id of ['aaReload','aaStop','aaExport','aaImport','aaDefaults']) $('#'+id).disabled=value||(id!=='aaReload'&&!saved);
    root.querySelectorAll('[data-restore]').forEach(b=>b.disabled=value);
  }
  function preview() {
    $('#aaDirty').textContent=differs()?'저장하지 않은 변경 있음':'저장된 설정';
    try {
      const c=readForm(), variant=FEED_VARIANTS.find(v=>v.id===c.feedMode);
      const n=variant?.interval??c.feed.interval;
      for(const el of controls)if(el.name==='feed.interval'||(el.name.startsWith('feed.')&&el.name.endsWith('.slot')))el.readOnly=c.feedMode!=='standard';
      $('#aaFeedExample').textContent=servingReason(c)||(!c.feed.enabled?'피드 광고 중지':c.feedMode==='compare'
        ?'인피드와 반응형 디스플레이를 각각 8개·12개·16개 간격으로 비교합니다. 콘텐츠 48개를 볼 때 광고 자리는 각각 6개·4개·3개입니다.'
        :(variant?variant.label+' 간격 · ':'')+n+'·'+(2*n)+'·'+(3*n)+'번째 콘텐츠 뒤에 광고 한 칸');
      const group=$('#aaPreviewGroup').value,width=Number($('#aaPreviewWidth').value);
      $('#aaSafeWidth').textContent=`현재 크기에 필요한 최소 폭: 가이드 ${sideMinWidth(c,'guide')}px · 폰트 상세 ${sideMinWidth(c,'fonts')}px · 주제 모음 ${sideMinWidth(c,'topics')}px${['logos','mascots',...LISTING_GROUPS].map(k=>' · '+LABELS[k].replace(' 하단','')+' '+sideMinWidth(c,k)+'px').join('')}`;
      const example={home:'/',english:'/en/',multilingual:'/multilingual/',guide:'/guide.html',topics:'/topics/commercial-free-korean-fonts.html',fonts:'/font/noto-serif-kr.html',logos:'/logos/brands/adobe-brand/',mascots:'/mascots/brands/mm-linefriends/'}[group];
      const side=eligible(c,group,'side',example,width),bottom=eligible(c,group,'bottom',example,width),reason=servingReason(c);
      $('#aaPreviewText').textContent=(reason?reason+' · ':'')+`${width}px 표시 폭: 하단 ${bottom?'요청 가능':'숨김'} · 측면 ${side?'요청 가능':width<sideMinWidth(c,group)?'숨김 (최소 '+sideMinWidth(c,group)+'px 필요)':'설정에 따라 숨김'} · 실제 노출은 Google 배정에 따릅니다 · 대표 페이지 ${example}`;
      const content=side?sideContentWidth(c,group,width):Math.min(CONTENT_WIDTH[group],width-32),left=side?sideContentLeft(c,group,width):(width-content)/2;
      const sideConfig=sideSettings(c,group),[sw,sh]=dimensions(sideConfig.size);
      const sideX=sideConfig.position==='right'?left+content+sideConfig.gap:left-sideConfig.gap-sw;
      const [bw,bh]=dimensions(c.bottom[width>=800?'desktop':width>=500?'tablet':'mobile']);
      const pane=$('#aaPreview');
      pane.innerHTML=`<div class="aa-preview-header">헤더</div><div class="aa-preview-body" style="left:${left/width*100}%;width:${content/width*100}%"><b>본문·폰트 미리보기</b><span></span><span></span><span></span></div>${side?`<div class="aa-preview-ad aa-preview-side" style="left:${sideX/width*100}%;width:${sw/width*100}%;height:${sh===250?65:145}px">광고<br>${sw}×${sh}</div>`:''}${bottom?`<div class="aa-preview-ad aa-preview-bottom" style="left:${(left+content/2)/width*100}%;width:${Math.min(bw,content)/width*100}%">광고 ${bw}×${bh}</div>`:''}<div class="aa-preview-footer">푸터</div>`;
      pane.setAttribute('aria-label',$('#aaPreviewText').textContent);
    }catch(e) {$('#aaPreviewText').textContent=e.message;}
  }
  const watch=mountFeedWatch($('#aaFeedWatch'),call,{
    clean:()=>saved&&!busy&&!differs(),
    accept(data){
      if(!differs())accept(data);
      else watch.settings(data);
      root.dispatchEvent(new CustomEvent('letsum:ad-settings-saved'));
    }
  });
  function accept(data) {
    watch.settings(data);
    saved=withFeed({...data.config,feed:data.feed,feedMode:data.feedMode});
    $('#aaModeStatus').textContent='저장된 방식 · '+modeLabel(saved.feedMode)+(data.feedModeSince?' · '+date(data.feedModeSince)+'부터':'');
    revision=data.revision;history=data.history||[];
    $('#aaStatus').textContent=servingReason(saved)||'운영 중';
    $('#aaUpdated').textContent='마지막 저장: '+date(data.updated);
    $('#aaHistory').innerHTML=history.length?history.map((h,i)=>`<div class="aa-history-row"><span>${esc(date(h.updated))} · ${esc(modeLabel(h.feedMode))} · ${esc(servingReason(h.config)||'광고 사용')}</span><button type="button" class="btn sm" data-restore="${i}">이 설정 불러오기</button></div>`).join(''):'<p class="note">아직 이전 설정이 없습니다.</p>';
    fill(saved);
  }
  async function reload() {
    if(busy)return;
    if(saved&&differs()&&!window.confirm('저장하지 않은 편집값을 버리고 서버 설정을 불러올까요?'))return;
    lock(true);message('설정 불러오는 중…');
    try{accept(await call('ad-settings'));message('저장된 설정을 불러왔습니다.');}catch(e){message('불러오기 실패: '+e.message,true);$('#aaStatus').textContent='연결 확인 필요';}finally{lock(false);}
  }
  async function save(c,stop=false) {
    if(busy||!saved)return;
    lock(true);message('서버에 저장 중…');
    try {
      const {feed,feedMode,...config}=c;
      const data=await call('ad-settings',{config,feed,feedMode,expectedRevision:revision});
      accept(data);message(stop?'전체 중지를 저장했습니다. 새로 열거나 새로고침한 페이지부터 광고 요청을 중지합니다.':'저장 완료. 새로 열거나 새로고침한 페이지부터 적용됩니다.');
      root.dispatchEvent(new CustomEvent('letsum:ad-settings-saved'));
    }catch(e){message('저장 확인 실패: '+e.message+' 저장 설정을 다시 불러와 반영 여부를 확인해 주세요.',true);}finally{lock(false);}
  }
  form.addEventListener('submit',e=>{e.preventDefault();try{save(readForm());}catch(x){message(x.message,true);}});
  form.addEventListener('input',preview);form.addEventListener('change',preview);
  $('#aaReload').addEventListener('click',reload);
  $('#aaStop').addEventListener('click',()=>{
    if(!saved||busy)return;
    if(!window.confirm('저장된 배치 설정을 유지하고 광고 전체를 중지할까요? 중지 상태는 바로 저장됩니다.'))return;
    save({...saved,enabled:false},true);
  });
  $('#aaDefaults').addEventListener('click',()=>{if(differs()&&!window.confirm('편집값을 초기 배치 설정으로 바꿀까요?'))return;fill(withFeed(copyDefaults()));message('초기 배치를 편집값으로 불러왔습니다. 확인 후 저장해 주세요.');});
  $('#aaHistory').addEventListener('click',e=>{
    const b=e.target.closest('[data-restore]');if(!b||busy)return;
    if(differs()&&!window.confirm('현재 편집값을 선택한 이력으로 바꿀까요?'))return;
    try{const old=history[Number(b.dataset.restore)];fill(withFeed({...old.config,feed:old.feed,feedMode:old.feedMode},saved.feed));message('이전 설정을 편집값으로 불러왔습니다. 확인 후 저장해 주세요.');}catch(x){message(x.message,true);}
  });
  $('#aaExport').addEventListener('click',()=>{
    try{const c=readForm(),url=URL.createObjectURL(new Blob([JSON.stringify(c,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='letsum-ad-settings-'+new Date(Date.now()+9*3600e3).toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){message(e.message,true);}
  });
  $('#aaImport').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file)return;
    try{if(file.size>64000)throw new Error('설정 파일은 64KB 이하여야 합니다.');const c=withFeed(JSON.parse(await file.text()),saved.feed);if(differs()&&!window.confirm('현재 편집값을 가져온 설정으로 바꿀까요?'))return;fill(c);message('설정을 가져왔습니다. 미리보기 확인 후 저장해 주세요.');}catch(x){message('가져오기 실패: '+x.message,true);}finally{e.target.value='';}
  });
  window.addEventListener('beforeunload',e=>{if(saved&&differs()){e.preventDefault();e.returnValue='';}});
  await reload();
  import('./admin-ad-diagnostics.js?v=ed91064ea6').then(({mountAdDiagnostics})=>mountAdDiagnostics($('#adDiagnosticPanel'),call))
    .catch(()=>{$('#adDiagnosticPanel').textContent='진단 영역을 불러오지 못했습니다. 광고 설정은 계속 사용할 수 있습니다.';});
  mountReports($('#adReportsPanel'),call,watch,$('#aaRevenue')).catch(e=>{$('#adReportsPanel').textContent='성과 조회 화면을 준비하지 못했습니다. '+e.message;});
}
