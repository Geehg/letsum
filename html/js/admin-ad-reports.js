import {fetchTistoryDays} from './ad-tistory.js?v=afc2eb96bd';
import {revenueRange,sliceReport} from './ad-revenue.js?v=ff4b5f5024';
import {mountPayout} from './admin-payout.js?v=4ec21463c9';
import {mountOutlook} from './admin-outlook.js?v=0c72bda4df';
import {mountRevenue} from './admin-revenue.js?v=e8c79a9e20';
import {SCOPE,dateRange,validateRange,previousRange,fetchReport,loadMetadata,loadPolicySummary,positionMap,aggregate,feedComparison,toCSV} from './adsense-report.js?v=95f4a5415f';
import {observationRequest,buildObservation} from './ad-observation.js?v=9da40bded9';
import {mountFeedComparison} from './feed-comparison.js?v=eb5108cea0';
import {mountObservation} from './admin-ad-observation.js?v=7414cac438';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=n=>new Intl.NumberFormat('ko-KR').format(n);
const percent=n=>n===null?'—':new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:2}).format(n);
const money=(n,currency)=>new Intl.NumberFormat('ko-KR',{style:'currency',currency,maximumFractionDigits:currency==='KRW'?0:2}).format(n);
const time=ms=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(ms)+' KST';
const deliveryHeaders='<th scope="col">요청수</th><th scope="col">일치 수</th><th scope="col">게재율</th><th scope="col">미배정 수</th><th scope="col">미배정률</th>';
const deliveryCells=g=>[g.requests==null?'—':count(g.requests),g.matched==null?'—':count(g.matched),percent(g.coverage),g.unfilled==null?'—':count(g.unfilled),percent(g.unfilledRate)];
let library;
function googleLibrary() {
  if(window.google?.accounts?.oauth2)return Promise.resolve();
  if(library)return library;
  library=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
    const timer=setTimeout(()=>{s.remove();reject(new Error('Google 연결 도구 응답이 늦습니다. 광고 차단 확장과 네트워크를 확인한 뒤 다시 시도해 주세요.'));},15000);
    s.onload=()=>{clearTimeout(timer);resolve();};s.onerror=()=>{clearTimeout(timer);s.remove();reject(new Error('Google 연결 도구를 불러오지 못했습니다. 브라우저 차단 설정과 네트워크를 확인해 주세요.'));};document.head.appendChild(s);
  }).catch(e=>{library=null;throw e;});
  return library;
}
export async function mountReports(root,call,watch,overview) {
  if(root.dataset.mounted)return;root.dataset.mounted='true';
  overview.innerHTML=`<div class="rv-row rv-connect">
      <div class="rv-heading"><h3 id="rvTitle">Google AdSense</h3><strong>letsum.app</strong><span id="arConnection">Google 연결 전</span></div>
      <div class="rv-tools"><button class="btn sm" id="arConnect" type="button" disabled>Google 읽기 전용 연결</button>
        <button id="rvRefresh" type="button" hidden>수익 새로고침</button>
        <button id="arDisconnect" type="button" hidden>이 화면 연결 해제</button></div>
    </div>
    <div class="rv-row rv-links"><span id="arStatus" role="status" aria-live="polite">조회 연결을 준비하는 중…</span>
      <div class="rv-tools"><button type="button" id="rvWatch">피드 모니터링 ↓</button><button type="button" id="arFeedJump" aria-controls="arFeedComparison">피드 광고 비교 보기</button></div></div>
    <section id="rvPayout" aria-labelledby="rpTitle"></section>
    <section id="rvOutlook" aria-labelledby="rvoTitle"></section>
    <div id="rvBody" hidden></div>`;
  root.innerHTML=`<h3>광고 성과</h3>
    <p class="note">Google AdSense가 집계한 <b>letsum.app</b>의 요청·게재율·노출수·클릭수·예상 수익입니다. 수익은 최종 지급액과 다를 수 있습니다.</p>
    <details class="ar-help"><summary>AdSense 게재 제한·차단 설정 점검</summary>
      <p class="note">정책 센터에 등록된 letsum.app 문제와 각 문제에 최근 7일 동안 적용된 가장 강한 조치를 조회합니다. 아래 성과 조회 기간과 별개입니다.</p>
      <div class="aa-toolbar"><button class="btn sm" type="button" id="arPolicy" disabled>렛섬 정책 제한 확인</button><span id="arPolicyStatus" class="note" role="status">Google 읽기 전용 연결 후 조회할 수 있습니다.</span></div>
      <p class="note">게시자가 설정한 차단 목록은 직접 확인해 주세요. <a class="linklike" href="https://adsense.google.com/" target="_blank" rel="noopener noreferrer">AdSense 열기 ↗</a> → 브랜드 안전성 → 콘텐츠 → 차단 관리에서 <b>모든 사이트</b>와 <b>letsum.app</b>의 일반·민감한 카테고리, 광고주 URL을 확인하세요. 광고 네트워크는 Authorized Buyers 설정도 확인하세요.</p>
      <p class="note">설정을 바꾸면 바로 저장될 수 있습니다. <a class="linklike" href="https://support.google.com/adsense/answer/186376?hl=ko" target="_blank" rel="noopener noreferrer">차단 관리 도움말 ↗</a> · <a class="linklike" href="https://support.google.com/adsense/answer/16146421?hl=ko" target="_blank" rel="noopener noreferrer">Authorized Buyers 도움말 ↗</a></p>
    </details>
    <div id="arObservation"></div>
    <h3 class="ar-detail-title">기간별 상세 조회</h3><form id="arForm"><fieldset id="arFields" disabled><div class="ar-filters"><label class="aa-field"><span>조회 기간</span><select id="arPeriod"><option value="today">오늘 (집계 중)</option><option value="yesterday">어제</option><option value="week" selected>최근 7일 (어제까지)</option><option value="month28">최근 28일 (어제까지)</option><option value="month">이번 달 (오늘 포함)</option><option value="custom">직접 지정</option></select></label><label class="aa-field"><span>시작일</span><input type="date" id="arStart" required></label><label class="aa-field"><span>종료일</span><input type="date" id="arEnd" required></label><button class="btn sm" type="submit">성과 조회</button><button class="btn sm" id="arRefresh" type="button">최신 집계 다시 받기</button></div></fieldset></form>
    <p id="arMeta" class="note">기간은 AdSense 계정 시간대를 기준으로 조회합니다.</p>
    <div id="arFeedComparison" tabindex="-1"></div>
    <div id="arResult" hidden><div id="arKpis" class="ar-kpis"></div><p id="arComparison" class="note"></p><p id="arWarnings" class="aa-hint" hidden></p>
      <div class="aa-preview-heading"><h4>위치별 성과</h4><button type="button" class="btn sm" id="arExport">CSV 내보내기</button></div>
      <p class="note">게재율은 Google이 집계한 요청 중 광고가 하나 이상 배정된 비율입니다. 미배정률은 나머지 요청의 비율입니다. 이 수치만으로 특정 브라우저에서 광고가 실제로 보였는지, 차단됐는지는 알 수 없습니다. 요청이 0건이면 비율을 —로 표시합니다.</p>
      <div class="ar-table-wrap" role="region" aria-label="광고 위치별 성과 표" tabindex="0"><table class="ar-table"><thead><tr><th scope="col">광고 위치 / 단위</th>${deliveryHeaders}<th scope="col">노출수</th><th scope="col">클릭수</th><th scope="col">CTR</th><th scope="col">예상 수익</th><th scope="col">노출 RPM</th></tr></thead><tbody id="arRows"></tbody></table></div>
      <p class="note">CTR = 클릭수 ÷ 노출수 · 노출 RPM = 노출 1,000회당 예상 수익. 같은 광고 단위를 여러 위치에서 썼다면 위치별로 나눌 수 없습니다. 현재 설정과 최근 10개 변경 이력·최초 배치를 대조하며, 미연결 단위도 합계에 포함합니다.</p>
      <details class="ar-daily"><summary>일별 추이·상세</summary><div class="aa-toolbar"><label class="aa-field"><span>추이 지표</span><select id="arChartMetric"><option value="impressions">노출수</option><option value="clicks">클릭수</option><option value="earnings">예상 수익</option></select></label></div><div id="arChart" class="ar-chart"></div><div class="ar-table-wrap" role="region" aria-label="광고 일별 성과 표" tabindex="0"><table class="ar-table"><thead><tr><th scope="col">날짜</th>${deliveryHeaders}<th scope="col">노출수</th><th scope="col">클릭수</th><th scope="col">CTR</th><th scope="col">예상 수익</th></tr></thead><tbody id="arDays"></tbody></table></div><p class="note">Google이 반환한 날짜만 표시합니다. 행이 없는 날짜는 0으로 채우지 않습니다.</p></details>
    </div>
    <details class="ar-help"><summary>연결·집계 안내</summary><p class="note">AdSense 운영 계정으로 로그인하고 <b>AdSense 데이터 보기</b>만 허용해 주세요. 연결하면 계정의 미지급 잔액·이달 수익·최근 30일 수익과 집계 일수, 렛섬과 티스토리의 일별 예상 수익·노출수·클릭수 및 조회 시각을 관리자 전용으로 저장합니다. 토큰과 Google 원본 보고서는 이 탭 메모리에서만 사용합니다. 위치별 실적과 비용은 기존대로 렛섬만 집계합니다. 일반 방문자에게는 공개되지 않습니다. Google이 반영 중인 최근 수치는 바뀔 수 있으며, 조회 실패·집계 행 없음은 0으로 표시하지 않습니다.</p><p class="note">최초 연결 시 Google Cloud의 letsum 프로젝트에서 AdSense Management API와 승인된 JavaScript 원본 <code>https://letsum.app</code> 설정이 필요합니다. Google 연결 권한 자체를 철회하려면 <a class="linklike" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Google 계정의 연결 관리 ↗</a>를 이용하세요.</p></details>`;
  const $=s=>overview.querySelector(s)||root.querySelector(s);
  const payout=mountPayout($('#rvPayout'),call);
  const outlook=mountOutlook($('#rvOutlook'),call);
  const revenue=mountRevenue($('#rvBody'),call);
  const scheduled=new URLSearchParams(location.search).get('feed-watch')==='scheduled';
  let revenueCache=null;
  $('#rvWatch').onclick=()=>document.getElementById('aaFeedWatch').scrollIntoView({block:'start'});
  $('#rvRefresh').onclick=()=>query(true);
  let client,token='',expires=0,metadata=null,busy=false,operation=0,abort=null,last=null;
  const cache=new Map();
  let observationCache=null, expiryTimer;
  const comparison=mountFeedComparison($('#arFeedComparison'),downloadCSV);
  $('#arFeedJump').addEventListener('click',()=>{
    $('#arFeedComparison').focus({preventScroll:true});
    $('#arForm').scrollIntoView({block:'center'});
  });
  const observation=mountObservation($('#arObservation'),()=>refreshObservation());
  const status=(text,error=false)=>{$('#arStatus').textContent=text;$('#arStatus').classList.toggle('error',error);};
  const lock=value=>{
    busy=value;
    $('#arConnect').hidden=!!token;
    $('#rvRefresh').hidden=!token;
    $('#rvRefresh').disabled=value;
    $('#arFields').disabled=$('#arPolicy').disabled=value||!token;$('#arConnect').disabled=value||!client;observation.lock(value,!!token);watch.lock(value,!!token);};
  function clear() {
    clearTimeout(expiryTimer);++operation;abort?.abort();token='';expires=0;metadata=null;last=null;revenueCache=null;revenue.clear();cache.clear();observationCache=null;observation.clear();comparison.clear();watch.clear();
    $('#arPolicyStatus').textContent='Google 읽기 전용 연결 후 조회할 수 있습니다.';
    $('#arComparison').textContent=$('#arWarnings').textContent='';
    $('#arConnection').textContent='Google 연결 전';$('#arResult').hidden=true;$('#arKpis').textContent='';$('#arRows').textContent='';$('#arDays').textContent='';$('#arChart').textContent='';$('#arDisconnect').hidden=true;$('#arMeta').textContent='기간은 AdSense 계정 시간대를 기준으로 조회합니다.';lock(false);
  }
  function setDates() {
    const preset=$('#arPeriod').value;if(preset==='custom')return;
    const range=dateRange(preset,metadata?.timeZone||'Asia/Seoul');$('#arStart').value=range.start;$('#arEnd').value=range.end;
  }
  function delta(current,previous,key,currency) {
    if(!current.records||!previous?.records||current[key]==null||previous[key]==null)return '비교 집계 없음';
    const a=current[key],b=previous[key],diff=a-b;
    if(key==='coverage'||key==='unfilledRate')return (diff>0?'+':'')+(diff*100).toFixed(2)+'%p';
    const value=key==='earnings'?money(diff,currency):count(diff);
    return (diff>0?'+':'')+value+(b>0?' ('+(diff>0?'+':'')+(diff/b*100).toFixed(1)+'%)':b===0&&a>0?' · 이전 기간 0':'');
  }
  function chart() {
    if(!last)return;
    const key=$('#arChartMetric').value,days=last.current.days,max=Math.max(...days.map(d=>Math.abs(d[key])),0);
    $('#arChart').innerHTML=days.length?days.map(d=>{const value=key==='earnings'?money(d[key],last.currency):count(d[key]);return `<div class="ar-bar-row"><span>${d.date.slice(5)}</span><div class="ar-track"><i style="width:${max?Math.abs(d[key])/max*100:0}%"></i></div><span>${esc(value)}</span></div>`;}).join(''):'<p class="note">집계된 날짜가 없습니다.</p>';
  }
  function render(data) {
    last=data;const {current,previous,currency,range,prior,report,settings,fetched,cached,compareError}=data,t=current.total;
    $('#arResult').hidden=false;
    const cards=[['요청수','requests',count],['일치 수','matched',count],['게재율','coverage',percent],['미배정률','unfilledRate',percent],['노출수','impressions',n=>count(n)],['클릭수','clicks',n=>count(n)],['예상 수익','earnings',n=>money(n,currency)]];
    $('#arKpis').innerHTML=cards.map(([label,key,format])=>`<div><span>${label}</span><strong>${t.records&&t[key]!=null?esc(format(t[key])):'—'}</strong><small>${esc(delta(t,previous?.total,key,currency))}</small></div>`).join('')+`<div><span>노출 CTR</span><strong>${t.records?percent(t.ctr):'—'}</strong><small>클릭수 ÷ 노출수</small></div>`;
    $('#arComparison').textContent=`직전 동일 기간 비교: ${prior.start} ~ ${prior.end}${compareError?' · 비교 자료 조회 실패: '+compareError:''}`;
    $('#arMeta').textContent=`${range.start} ~ ${range.end} · ${metadata.timeZone} · 통화 ${currency} · 최근 집계 행 ${current.latestDay||'없음'} · 조회 ${time(fetched)}${cached?' · 5분 이내 조회 결과':''}`;
    comparison.render({groups:data.feedGroups,range,currency,timeZone:metadata.timeZone,settings});
    $('#arRows').innerHTML=current.groups.map(g=>{
      const configured=settings.config.placements[g.key]??settings.feed?.placements?.[g.key];
      const unitText=g.units.length?g.units.map(u=>`${u.slot||u.id}${u.name?' · '+u.name:''}`).join(' / '):configured?.slot||'';
      const cells=g.records?[...deliveryCells(g),count(g.impressions),count(g.clicks),percent(g.ctr),money(g.earnings,currency),g.rpm===null?'—':money(g.rpm,currency)]:Array(10).fill('—');
      return `<tr><th scope="row">${esc(g.label)}<small>${esc(unitText)}</small>${!g.records?'<small>집계 행 없음</small>':''}</th>${cells.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`;
    }).join('');
    $('#arDays').innerHTML=current.days.map(d=>`<tr><th scope="row">${d.date}</th>${deliveryCells(d).map(c=>`<td>${esc(c)}</td>`).join('')}<td>${count(d.impressions)}</td><td>${count(d.clicks)}</td><td>${percent(d.ctr)}</td><td>${esc(money(d.earnings,currency))}</td></tr>`).join('')||'<tr><td colspan="10">선택 기간에 Google이 반환한 집계 행이 없습니다.</td></tr>';
    const warnings=[...report.warnings];
    if(!t.records)warnings.unshift('선택 기간에 Google이 반환한 집계 행이 없습니다. 새 광고는 집계 반영까지 시간이 걸릴 수 있습니다.');
    if(current.groups.some(g=>/^(shared|unmapped):/.test(g.key)))warnings.push('공유·위치 변경 또는 미연결 광고 단위가 있습니다. 중복 합산하지 않고 별도 행으로 표시합니다.');
    if(report.start&&report.end&&(report.start!==range.start||report.end!==range.end))warnings.push(`Google 응답 기준 기간: ${report.start} ~ ${report.end}`);
    $('#arWarnings').hidden=!warnings.length;$('#arWarnings').textContent=warnings.join(' ');chart();
  }
  async function loadObservation(settings,force,op,matching=null) {
    const now=Date.now(),observationRange=observationRequest(metadata.timeZone,now);
    const observationKey=observationRange?observationRange.start+':'+observationRange.end:'no-complete-days';
    let observationData;
    if(!observationRange)observationData={report:{rows:[],currency:matching?.report.currency||null,warnings:[],start:null,end:null},fetched:now,cached:false};
    else if(matching&&observationRange.start===matching.range.start&&observationRange.end===matching.range.end)observationData=matching;
    else if(!force&&observationCache?.key===observationKey&&now-observationCache.fetched<300000)observationData={...observationCache,cached:true};
    else observationData={report:await fetchReport(observationRange.start,observationRange.end,token,{signal:abort.signal}),fetched:Date.now(),cached:false};
    if(op!==operation)return;
    observationCache={...observationData,key:observationKey};
    observation.render({model:buildObservation(observationData.report,settings,metadata.units,now),currency:observationData.report.currency,fetched:observationData.fetched,cached:observationData.cached});
  }
  async function refreshObservation() {
    if(busy)return;
    if(!token||Date.now()>=expires){clear();status('Google 조회 연결이 만료되었습니다. 다시 연결해 주세요.',true);return;}
    lock(true);observation.clear('관찰 자료를 조회하고 있습니다…');
    const op=++operation;abort?.abort();abort=new AbortController();
    try {
      const info=await loadMetadata(token,{signal:abort.signal});if(op!==operation)return;metadata=info;
      const settings=await call('ad-settings');if(op!==operation)return;
      await loadObservation(settings,true,op);if(op!==operation)return;
      status('2주 관찰 자료를 갱신했습니다. 아래 일반 조회 기간과는 별도입니다.');
    }catch(e){if(op!==operation)return;if(e.expired)clear();observation.clear('관찰 자료 조회 실패: '+e.message);status(e.message,true);}
    finally{if(op===operation)lock(false);}
  }
  async function loadWatch(settings,force,op,match) {
    const signal=abort.signal;
    try{
      await watch.query(settings,metadata,(start,end)=>fetchReport(start,end,token,{signal}),signal,force,match);
    }catch(e){
      if(op!==operation)return;
      if(e.expired)throw e;
      watch.clear('피드 실적 조회 실패 · '+e.message);
    }
  }
  async function refreshWatch(){
    if(busy)return;
    if(!token||Date.now()>=expires){clear();watch.clear('연결이 만료되었습니다. 다시 연결해 주세요.');return;}
    lock(true);
    const op=++operation;abort?.abort();abort=new AbortController();
    try {
      const info=await loadMetadata(token,{signal:abort.signal});if(op!==operation)return;metadata=info;
      const settings=await call('ad-settings');if(op!==operation)return;
      await loadWatch(settings,true,op);
    }catch(e){
      if(op!==operation)return;
      if(e.expired)clear();
      watch.clear('피드 실적 조회 실패 · '+e.message);
    }finally{if(op===operation)lock(false);}
  }
  watch.bind({connect:()=>$('#arConnect').click(),refresh:refreshWatch});
  // One account-timezone report feeds both the summary and any covered detail dates.
  // Keep the existing short query path for scheduled checks and as an error fallback.
  async function loadRevenue(settings,op,force){
    if(scheduled)return null;
    const range=revenueRange(metadata.timeZone);
    if(!force && revenueCache?.range.end===range.end && Date.now()-revenueCache.fetched<300000)return revenueCache;
    void payout.sync(token,metadata.timeZone,abort.signal);
    revenue.clear('렛섬 수익과 노출 추이를 불러오고 있습니다…');
    revenueCache=null;
    try{
      const started=Date.now();
      const report=await fetchReport(range.start,range.end,token,{signal:abort.signal});
      if(op!==operation)return null;
      const fetched=Date.now();
      const view={report,range,fetched,zone:metadata.timeZone,mapping:positionMap(settings,metadata.units)};
      revenue.render(view);
      const signal=abort.signal;
      const period={start:range.start<'2026-12-05'?'2026-12-05':range.start,end:range.end};
      void outlook.sync(view,started,()=>fetchTistoryDays(period,token,{signal}));
      revenueCache={report,range,fetched};
      return revenueCache;
    }catch(e){
      if(op!==operation)return null;
      if(e.expired)throw e;
      revenue.clear('수익 요약 조회 실패 · '+e.message);
      return null;
    }
  }
  async function query(force=false) {
    if(busy)return;
    if(!token||Date.now()>=expires){clear();status('Google 조회 연결이 만료되었습니다. 다시 연결해 주세요.',true);return;}
    if(revenue.saving){status('운영비 저장 후 다시 조회해 주세요.');return;}
    lock(true);$('#arResult').hidden=true;last=null;comparison.clear('Google의 피드 광고 실적을 조회하고 있습니다…');observation.clear('관찰 자료를 조회하고 있습니다…');status('Google의 광고 단위와 성과 보고서를 조회하고 있습니다…');
    const op=++operation;abort?.abort();abort=new AbortController();
    try {
      if(!metadata||force){const info=await loadMetadata(token,{signal:abort.signal});if(op!==operation)return;metadata=info;setDates();}
      const settings=await call('ad-settings');if(op!==operation)return;
      const history=await loadRevenue(settings,op,force);if(op!==operation)return;
      const range=validateRange($('#arStart').value,$('#arEnd').value,metadata.timeZone),prior=previousRange(range.start,range.end);
      function period(dates){
        if(history && dates.start>=history.range.start && dates.end<=history.range.end){
          const slice=sliceReport(history.report,dates);
          if(slice)return slice;
        }
        return fetchReport(dates.start,dates.end,token,{signal:abort.signal});
      }
      const key=range.start+':'+range.end,cached=cache.get(key);let data;
      if(!force&&cached&&Date.now()-cached.fetched<300000)data={...cached,cached:true};
      else {
        const results=await Promise.allSettled([period(range),period(prior)]);
        if(op!==operation)return;
        if(results[0].status==='rejected')throw results[0].reason;
        const report=results[0].value;let previousReport=null,compareError='';
        try{if(results[1].status==='rejected')throw results[1].reason;previousReport=results[1].value;if(previousReport.currency!==report.currency)throw new Error('비교 기간 통화가 다릅니다.');}catch(e){if(e.expired)throw e;previousReport=null;compareError=e.message;}
        data={report,previousReport,compareError,fetched:Date.now(),cached:false};cache.set(key,data);if(cache.size>12)cache.delete(cache.keys().next().value);
      }
      if(op!==operation)return;
      const mapping=positionMap(settings,metadata.units);
      const current=aggregate(data.report,mapping);
      render({...data,settings,range,prior,currency:data.report.currency,current,feedGroups:feedComparison(current,mapping),previous:data.previousReport?aggregate(data.previousReport,mapping):null});
      await loadWatch(settings,force,op,{...data,range});if(op!==operation)return;
      try {
        await loadObservation(settings,force,op,{...data,range});if(op!==operation)return;
      }catch(e){if(op!==operation)return;if(e.expired){clear();status(e.message,true);return;}observation.clear('관찰 자료 조회 실패: '+e.message);}
      $('#arConnection').textContent='읽기 전용 연결됨';status('Google 집계 조회 완료 · 이 탭에서만 연결이 유지됩니다.');
    }catch(e){if(op!==operation)return;if(e.expired)clear();watch.clear('실적 조회 실패 · '+e.message);comparison.clear('피드 광고 실적을 불러오지 못했습니다. 연결과 조회 기간을 확인해 주세요.');observation.clear('관찰 자료를 확인하지 못했습니다. 연결·조회 기간을 확인하고 다시 조회해 주세요.');status(e.message||'보고서를 불러오지 못했습니다.',true);}
    finally{if(op===operation)lock(false);}
  }
  $('#arPolicy').addEventListener('click',async()=>{
    if(busy)return;
    if(!token||Date.now()>=expires){clear();status('Google 조회 연결이 만료되었습니다. 다시 연결해 주세요.',true);return;}
    lock(true);const op=++operation;abort?.abort();abort=new AbortController();
    const out=$('#arPolicyStatus');out.textContent='정책 센터를 조회하고 있습니다…';
    try {
      const {total,actions}=await loadPolicySummary(token,{signal:abort.signal});
      if(op!==operation)return;
      const result=total
        ? '정책 문제 '+count(total)+'건 · '+actions.map(([label,n])=>label+' '+count(n)+'건').join(' · ')+' · 세부 사항은 AdSense 정책 센터에서 확인하세요.'
        : '반환된 letsum.app 정책 문제가 없습니다. 광고 배정 여부와 직접 설정한 차단 항목은 따로 확인해 주세요.';
      out.textContent=time(Date.now())+' · '+result;
    }catch(e){
      if(op!==operation)return;
      if(e.expired){clear();status(e.message,true);return;}
      out.textContent='정책 조회 실패 · '+e.message;
    }finally{if(op===operation)lock(false);}
  });
  function dirtyPeriod() {$('#arResult').hidden=true;last=null;comparison.clear('변경한 기간으로 성과를 조회하세요.');status('기간이 바뀌었습니다. 성과 조회를 눌러 주세요.');}
  $('#arPeriod').addEventListener('change',()=>{setDates();dirtyPeriod();});
  for(const id of ['arStart','arEnd'])$('#'+id).addEventListener('change',()=>{$('#arPeriod').value='custom';dirtyPeriod();});
  $('#arForm').addEventListener('submit',e=>{e.preventDefault();query();});$('#arRefresh').addEventListener('click',()=>query(true));
  $('#arDisconnect').addEventListener('click',()=>{clear();status('Google 연결을 해제했습니다. 저장된 잔액과 일별 합계는 관리자 화면에 남습니다. Google에 부여한 권한 자체는 연결 관리에서 철회할 수 있습니다.');});
  $('#arChartMetric').addEventListener('change',chart);
  $('#arExport').addEventListener('click',()=>{
    if(!last)return;
    const {range,current,currency}=last;
    const delivery=g=>[g.requests,g.matched,g.coverage,g.unfilled,g.unfilledRate];
    const rows=[['사이트','시작일','종료일','시간대','통화','구분','위치/날짜','광고 단위','노출수','클릭수','CTR','예상 수익','요청수','일치 수','게재율(0~1)','미배정 수','미배정률(0~1)'],...current.groups.map(g=>['letsum.app',range.start,range.end,metadata.timeZone,currency,'위치',g.label,g.units.map(u=>u.slot||u.id).join(' / '),g.records?g.impressions:'',g.records?g.clicks:'',g.records?g.ctr??'':'',g.records?g.earnings:'',...delivery(g)]),...current.days.map(d=>['letsum.app',range.start,range.end,metadata.timeZone,currency,'일별',d.date,'',d.impressions,d.clicks,d.ctr??'',d.earnings,...delivery(d)])];
    downloadCSV(rows,'letsum-ad-performance',range);
  });
  function downloadCSV(rows,prefix,range){
    const url=URL.createObjectURL(new Blob([toCSV(rows)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`${prefix}-${range.start}-${range.end}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  setDates();
  async function prepare() {
    lock(true);status('Google 읽기 전용 연결을 준비하는 중…');
    try {
      const config=await call('ad-report-config');
      if(!config.clientId)throw new Error('Google OAuth 클라이언트가 설정되지 않았습니다. 운영 설정을 확인해 주세요.');
      await googleLibrary();
      client=window.google.accounts.oauth2.initTokenClient({client_id:config.clientId,scope:SCOPE,include_granted_scopes:false,
        callback:response=>{
          if(!response.access_token||!window.google.accounts.oauth2.hasGrantedAllScopes(response,SCOPE)){clear();status('AdSense 데이터 보기 권한을 허용해야 성과를 조회할 수 있습니다.',true);return;}
          const seconds=Number(response.expires_in);
          if(!Number.isFinite(seconds)||seconds<=30){clear();status('Google 연결의 유효 시간을 확인할 수 없습니다. 다시 연결해 주세요.',true);return;}
          clear();$('#arPolicyStatus').textContent='버튼을 눌러 정책 센터를 조회하세요.';
          token=response.access_token;expires=Date.now()+(seconds-30)*1000;
          expiryTimer=setTimeout(()=>{clear();status('Google 조회 연결이 만료되었습니다. 다시 연결해 주세요.',true);},(seconds-30)*1000);
          metadata=null;cache.clear();observationCache=null;$('#arConnection').textContent='읽기 전용 연결됨';$('#arDisconnect').hidden=false;lock(false);query();
        },error_callback:()=>{lock(false);status('Google 연결 창이 닫혔거나 열리지 않았습니다. 다시 연결해 주세요.',true);}});
      lock(false);status('읽기 전용 연결 시 계정 잔액과 수익 합계를 관리자 전용으로 저장하고 지급 전망을 갱신합니다.');
    }catch(e){status(e.message,true);lock(false);$('#arConnect').disabled=false;watch.clear('Google 연결 준비 실패 · '+e.message);}
  }
  $('#arConnect').addEventListener('click',()=>{
    if(!client){prepare();return;}
    // Keep this call synchronous with the click so popup blockers do not interfere.
    try{lock(true);client.requestAccessToken({prompt:'select_account'});}catch(e){lock(false);status('Google 연결 창을 열지 못했습니다. 팝업 허용 여부를 확인해 주세요.',true);}
  });
  window.addEventListener('pagehide',clear);
  root.closest('#adSettingsPanel')?.addEventListener('letsum:ad-settings-saved',()=>{
    ++operation;abort?.abort();cache.clear();revenueCache=null;revenue.clear();observationCache=null;last=null;$('#arResult').hidden=true;
    if(token)$('#arPolicyStatus').textContent='버튼을 눌러 정책 센터를 조회하세요.';
    watch.clear();comparison.clear('광고 설정이 변경됐습니다. 피드 광고 실적을 다시 조회하세요.');
    observation.clear('광고 설정이 변경됐습니다. 관찰 현황을 다시 조회해 주세요.');lock(false);
    status('광고 설정이 변경됐습니다. 다시 조회하면 새 설정으로 위치를 대조합니다.');
  });
  await prepare();
}
