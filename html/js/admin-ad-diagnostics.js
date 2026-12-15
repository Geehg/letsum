import {isDiagnostic} from './ad-diagnostics.js?v=1';

const positions = new Map(Object.entries({
  home:'한글 폰트 측면',english:'영문 폰트 측면',multilingual:'다국어 폰트 측면',
  'fonts-side':'폰트 상세 측면','logos-side':'로고 상세 측면','mascots-side':'캐릭터 상세 측면',
  'guide-side':'가이드 측면','topics-side':'폰트 모음 측면',
  fonts:'폰트 상세 하단',logos:'로고 상세 하단',mascots:'캐릭터 상세 하단',guide:'가이드 하단',topics:'폰트 모음 하단',
  feedHome:'한글 폰트 피드',feedEnglish:'영문 폰트 피드',feedMultilingual:'다국어 폰트 피드',
  feedDingbat:'딩벳·특수 피드',feedLogos:'로고 피드',feedMascots:'캐릭터 피드'
}));
const shape = /^\d{4}-\d\d-\d\d$/;
const empty=()=>({request:0,filled:0,unfilled:0,'unfill-optimized':0,timeout:0,'script-error':0,'push-error':0,
  fallback:0,'config-error':0,'config-timeout':0});
const count=n=>n.toLocaleString('ko-KR');
const requests=r=>r.request||r.filled||r.unfilled||r['unfill-optimized']||r['script-error']||r['push-error']||r.timeout||r.fallback;
export function unfilledRate(r) {
  const missed=r.unfilled+r['unfill-optimized'];
  return (missed+r.filled) ? missed/(missed+r.filled) : null;
}
const rate=r=>unfilledRate(r)===null?'—':(100*unfilledRate(r)).toFixed(1)+'%';

export function summarize(data) {
  if(!shape.test(data?.from)||!shape.test(data?.to)||data.to<data.from||!Array.isArray(data.rows))throw Error();
  const total=empty(),byPosition=new Map(),byDay=new Map();
  for(const {day,group,event,n} of data.rows){
    if(!shape.test(day)||day<data.from||day>data.to||!isDiagnostic(group,event)||!Number.isSafeInteger(n)||n<1)throw Error();
    if(!byDay.has(day))byDay.set(day,empty());
    total[event]+=n;byDay.get(day)[event]+=n;
    if(group==='settings')continue;
    if(!positions.has(group))throw Error();
    if(!byPosition.has(group))byPosition.set(group,empty());
    byPosition.get(group)[event]+=n;
  }
  return {total,byPosition,byDay};
}

function table(title,rows,daily=false) {
  const heads=[daily?'한국 날짜':'광고 위치','요청 시도','배정','미배정률','일반 미배정','Google 최적화','자체 콘텐츠','응답 지연','스크립트 오류','요청 오류'];
  if(daily)heads.push('설정 조회 오류','설정 응답 지연');
  return `<div class="ar-table-wrap" tabindex="0" role="region" aria-label="${title}"><table class="ar-table" aria-label="${title}">
    <thead><tr>${heads.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([name,r])=>{
      const cols=[count(r.request),count(r.filled),rate(r),count(r.unfilled),count(r['unfill-optimized']),
        count(r.fallback),count(r.timeout),count(r['script-error']),count(r['push-error'])];
      if(daily)cols.push(count(r['config-error']),count(r['config-timeout']));
      return `<tr><th scope="row">${name}</th>${cols.map(v=>`<td>${v}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
}

export function diagnosticsHTML(data) {
  const {total:r,byPosition,byDay}=summarize(data);
  if(!byDay.size)return '<p class="aa-hint">선택한 기간에 도착한 진단 기록이 없습니다. 실제 광고 요청 수는 Google 광고 성과에서 확인하세요.</p>';
  const places=Array.from(positions,([key,label])=>[label,byPosition.get(key)]).filter(entry=>entry[1]);
  const dates=[...byDay.entries()].sort(([a],[b])=>b.localeCompare(a));
  const kpis=[
    ['광고 요청 시도',count(r.request),'렛섬에서 요청을 시작한 자리'],
    ['응답 중 미배정률',rate(r),`일반 ${count(r.unfilled)} · Google 최적화 ${count(r['unfill-optimized'])}`],
    ['오류 발생',count(r['script-error']+r['push-error']),`스크립트 ${count(r['script-error'])} · 요청 ${count(r['push-error'])}`],
    ['응답 지연',count(r.timeout),`자체 콘텐츠 표시 ${count(r.fallback)}건`]
  ];
  return (requests(r)?`<div class="ar-kpis">${kpis.map(([label,value,note])=>`<div><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`).join('')}</div>`:'')+
    `<p class="${r['config-error']||r['config-timeout']?'aa-hint':'note'}">광고 요청 전 설정 조회 오류 ${count(r['config-error'])}건 · 설정 응답 지연 ${count(r['config-timeout'])}건</p>
    <details class="ar-daily"><summary>위치별·날짜별 진단 보기</summary>
      <p class="note">기록이 도착한 위치와 날짜만 표시합니다. 표를 옆으로 밀어 오류 유형을 확인하세요.</p>
      ${places.length?table('위치별 광고 진단',places):''}
      <h4 style="margin-top:20px">날짜별 합계</h4>${table('날짜별 광고 진단',dates,true)}
      <p class="note">미배정률은 배정 여부를 확인한 자리 중 일반 미배정과 Google 최적화의 비율입니다. 자체 콘텐츠는 일반 미배정 이후에만 표시합니다. 응답이 늦었던 자리는 이후 배정 결과에도 포함될 수 있습니다.</p>
      <p class="note">스크립트 오류는 외부 코드 로드에 실패한 자리 수입니다. 공유 스크립트가 차단되면 여러 위치가 함께 영향을 받습니다. 요청 오류는 페이지에서 광고 요청을 시작하다 발생한 예외입니다.</p>
    </details>`;
}

export function mountAdDiagnostics(root,call) {
  root.innerHTML=`<div class="aa-preview-heading"><h3>배너 요청 진단</h3><span class="aa-status">렛섬 자체 집계</span></div>
    <p class="note">방문자 브라우저에서 받은 요청·응답 기록입니다. 광고 차단, 추적 안 함, 네트워크 오류 등으로 일부 기록이 빠질 수 있습니다. 실제 노출·클릭·수익은 Google 광고 성과에서 확인하세요.</p>
    <div class="aa-checks"><label>한국 시간 기준 <select id="aaDiagPeriod"><option value="1">오늘</option><option value="7" selected>오늘 포함 7일</option><option value="28">오늘 포함 28일</option></select></label>
      <button type="button" id="aaDiagRefresh" class="btn sm">진단 기록 조회</button>
      <span class="note" role="status" aria-live="polite" id="aaDiagNote"></span></div>
    <div id="aaDiagResult"></div>`;
  const $=s=>root.querySelector(s);
  const days=$('#aaDiagPeriod'),button=$('#aaDiagRefresh'),note=$('#aaDiagNote'),target=$('#aaDiagResult');
  async function read(){
    days.disabled=button.disabled=true;
    note.textContent='진단 기록을 조회하고 있습니다.';target.replaceChildren();
    try {
      const data=await call('ad-diagnostics?days='+days.value);
      target.innerHTML=diagnosticsHTML(data);
      note.textContent=data.from+' ~ '+data.to+' · 오늘은 집계 중';
    } catch {
      note.textContent='진단 기록을 가져오지 못했습니다. 잠시 후 다시 조회해 주세요.';
    } finally {days.disabled=button.disabled=false;}
  }
  days.addEventListener('change',read);
  button.addEventListener('click',read);
  return read();
}
