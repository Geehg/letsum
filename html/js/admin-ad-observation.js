import {OBSERVATION,observationSchedule} from './ad-observation.js?v=69e1a3ee9c';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=n=>new Intl.NumberFormat('ko-KR').format(n);
const money=(n,c)=>new Intl.NumberFormat('ko-KR',{style:'currency',currency:c,maximumFractionDigits:c==='KRW'?0:4}).format(n);
const day=d=>d.slice(5).replace('-','/');
const period=r=>`${day(r.start)}–${day(r.end)}`;
const stamp=n=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium',timeStyle:'short'}).format(n)+' KST';

export function mountObservation(root,onRefresh) {
  let current=null;
  root.innerHTML=`<section class="ao-dashboard" aria-labelledby="aoTitle">
    <div class="aa-preview-heading"><div><p class="ao-eyebrow">현재 배치를 유지하며 관찰</p><h3 id="aoTitle">2주 광고 관찰</h3></div><span class="ao-badge" id="aoPhase"></span></div>
    <p class="ao-period">2026. 12. 06–12. 19 · 한국 시간 · 자동 광고·자동 최적화 OFF 유지 원칙</p>
    <div class="ao-progress-label"><strong id="aoProgressText"></strong><span id="aoRemaining"></span></div>
    <progress id="aoProgress" max="14" value="0" aria-label="완료된 관찰 날짜"></progress>
    <div class="ao-milestones"><span><b>12/06</b> 관찰 시작</span><span><b>12/14</b> 중간 점검</span><span><b>12/21</b> 2주 비교 보고</span></div>
    <p class="note" id="aoCoverage">Google 연결 후 관찰 기간의 자료를 확인합니다.</p>
    <div class="ao-summary" id="aoSummary"></div>
    <p class="ao-message" id="aoMessage" role="status" aria-live="polite"></p>
    <div id="aoData" hidden><div class="aa-preview-heading ao-table-heading"><h4>위치별 비교와 다음 할 일</h4><label class="aa-field"><span class="sr-only">관찰 위치 정렬</span><select id="aoSort" aria-label="관찰 위치 정렬"><option value="priority">점검 우선</option><option value="default">위치 순서</option><option value="impressions">노출 많은 순</option></select></label></div>
    <p class="note" id="aoCompareNote"></p><p class="ao-scroll-hint">표를 좌우로 밀어 주간 비교와 권장 조치를 확인하세요.</p>
    <div class="ar-table-wrap ao-table-wrap" role="region" aria-label="2주 관찰 위치별 비교" tabindex="0"><table class="ar-table ao-table"><thead><tr><th scope="col">광고 위치 / 상태</th><th scope="col">노출 · 클릭</th><th scope="col">예상 수익</th><th scope="col">1주차 RPM<small>12/06–12/12</small></th><th scope="col">2주차 RPM<small>12/13–12/19</small></th><th scope="col">변화 · 권장 조치</th></tr></thead><tbody id="aoRows"></tbody></table></div></div>
    <div class="aa-toolbar ao-footer"><button class="btn sm" type="button" id="aoRefresh" disabled>관찰 현황 새로고침</button><span class="note" id="aoFetched">Google 읽기 전용 연결이 필요합니다.</span></div>
    <details class="ar-help"><summary>점검 기준과 데이터 해석</summary><ul class="note ao-rules"><li>진행률은 종료된 날짜 수입니다. Google 집계 행이 있는 날짜 수와 별도로 표시합니다. 12/05 설정·검증 수치는 관찰에서 제외합니다.</li><li>2주가 모두 끝나고 각 주 1,000회 이상 노출·집계 행 5일 이상이며 기준 주 RPM이 양수일 때 같은 위치의 RPM을 비교합니다. 20% 이상 감소하면 개선 검토 대상으로 표시합니다.</li><li>위 기준은 점검 우선순위를 정하는 운영 기준이며 통계적 유의성이나 실험 승자 판정이 아닙니다. 3일 이상 완료됐는데 집계 행이 없으면 유입·배너 도달·표시 조건 확인을 권합니다.</li><li>조회 실패·행 없음은 0으로 바꾸지 않습니다. 집계 지연·수익 조정이 있을 수 있습니다. 설정 변경·공유 단위·기간 경고가 있으면 자동 평가를 보류합니다.</li><li>관찰 자료는 아래 일반 조회 기간과 독립적입니다. 단위별 이용자·기기 구성은 다를 수 있어 위치 사이의 수익 순위를 효과 순위로 해석하지 않습니다. 광고 설정을 자동 변경하지 않습니다.</li></ul></details>
  </section>`;
  const $=s=>root.querySelector(s);
  function timeline(schedule) {
    $('#aoPhase').textContent={pending:'시작 전',running:'관찰 중',complete:'기간 완료'}[schedule.phase];
    $('#aoProgress').value=schedule.completed;
    $('#aoProgressText').textContent=`${schedule.completed} / 14일 완료`;
    $('#aoRemaining').textContent=schedule.phase==='pending'?'12월 6일부터 시작':schedule.remaining?`${schedule.remaining}일 남음`:'자료와 표본을 확인하세요';
  }
  const cards=(items)=>{$('#aoSummary').innerHTML=items.map(([label,value,note])=>`<div><span>${label}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></div>`).join('');};
  function clear(message='위의 Google 읽기 전용 연결 후 현황을 확인하세요.') {
    current=null;timeline(observationSchedule());$('#aoData').hidden=true;
    $('#aoCoverage').textContent='완료된 날짜와 Google의 실제 집계 날짜를 따로 확인합니다.';
    $('#aoFetched').textContent='조회 자료 없음';$('#aoMessage').textContent=message;
    cards([['노출수','—','아직 조회하지 않음'],['예상 수익','—','Google 공식 집계'],['점검할 위치','—','자료 확인 후 분류'],['판단 보류','—','충분한 관찰·표본 필요']]);
  }
  function table() {
    if(!current)return;
    const {model,currency}=current,groups=[...model.positions],max=Math.max(0,...groups.map(g=>g.impressions));
    if($('#aoSort').value==='priority')groups.sort((a,b)=>a.priority-b.priority);
    if($('#aoSort').value==='impressions')groups.sort((a,b)=>b.impressions-a.impressions);
    const rpm=g=>g?.records&&g.rpm!==null?money(g.rpm,currency):'—';
    $('#aoRows').innerHTML=groups.map(g=>{
      const change=g.rpmChange===null?'증감 판단 보류':`${g.rpmChange>0?'+':''}${(g.rpmChange*100).toFixed(1)}%`;
      const tone=['mapping','hold','no_rows','review','changed'].includes(g.state)?'review':g.state==='comparable'?'ready':'muted';
      const units=g.units.map(u=>u.slot||u.id).join(' / ');
      return `<tr><th scope="row">${esc(g.label)}<small><span class="ao-badge ${tone}">${esc(g.statusLabel)}</span></small>${units?`<small>${esc(units)}</small>`:''}</th>
        <td>${g.records?count(g.impressions)+'회':'—'}<small>${g.records?'클릭 '+count(g.clicks)+'회':'집계 행 없음'}</small><span class="ao-volume" aria-hidden="true"><i style="width:${max?g.impressions/max*100:0}%"></i></span></td>
        <td>${g.records?esc(money(g.earnings,currency)):'—'}</td><td>${esc(rpm(g.first))}<small>${g.first?.records?count(g.first.impressions)+'회 · '+g.firstDays+'일':'집계 행 없음'}</small></td>
        <td>${esc(rpm(g.second))}<small>${g.second?.records?count(g.second.impressions)+'회 · '+g.secondDays+'일':'집계 행 없음'}</small></td>
        <td class="ao-action"><b>${esc(change)}</b><small>${esc(g.action)}</small></td></tr>`;
    }).join('');
  }
  function render(data) {
    current=data;const {model,currency,fetched,cached}=data,s=model.schedule,t=model.current.total;
    timeline(s);$('#aoData').hidden=false;
    $('#aoCoverage').textContent=s.reference?`관찰 시작 전 참고 집계: ${period(s.range)} · 진행률에 포함하지 않음`:`관찰 누계 ${s.range?period(s.range):'완료일 없음'} · 전체 집계 행 ${model.reportedDays}일 / 완료 ${s.completed}일 · 최근 집계 행 ${model.current.latestDay||'없음'}`;
    cards([['노출수',t.records?count(t.impressions):'—',t.records?`클릭 ${count(t.clicks)}회`:'집계 행 없음'],['예상 수익',t.records?money(t.earnings,currency):'—',s.reference?'시작 전 참고 · 확정 수익 아님':'확정 수익 아님'],['점검할 위치',model.attention.length+'곳','노출·단위·자료·RPM 확인'],['판단 보류',model.deferred.length+'곳',s.reference?'관찰 시작 전':'기간 또는 표본을 더 모읍니다']]);
    $('#aoMessage').textContent=model.warnings.length?model.warnings.join(' '):model.changedDays.length?`관찰 기간 광고 설정 변경: ${model.changedDays.join(', ')}. 동일 배치의 전후 비교로 볼 수 없습니다.`:s.reference?'설정·검증 접속이 포함될 수 있습니다. 오늘 수치로 배치를 평가하지 않습니다.':model.attention.length?`${model.attention.length}곳은 먼저 확인할 항목이 있습니다. 아래 권장 조치를 확인하세요.`:s.completed<14?'현재 배치를 유지하고 집계를 더 모읍니다. 광고를 클릭하거나 다시 불러올 필요가 없습니다.':'두 주의 수집이 끝났습니다. 표본이 부족한 위치는 관찰을 연장하세요.';
    $('#aoCompareNote').textContent=s.reference?'첫째·둘째 주는 아직 시작 전입니다. 아래 누계는 참고용 오늘 집계입니다.':s.completed<14?'진행 중인 주의 RPM은 참고값입니다. 서로 다른 길이의 기간으로 증감을 계산하지 않습니다.':'같은 위치의 완료된 7일과 그다음 7일을 비교합니다. 충분한 표본이 있는 행에만 증감을 표시합니다.';
    $('#aoFetched').textContent=`조회 ${stamp(fetched)} · ${OBSERVATION.timeZone} · ${currency||'통화 미확인'}${cached?' · 5분 이내 자료':''}`;
    table();
  }
  $('#aoSort').addEventListener('change',table);$('#aoRefresh').addEventListener('click',onRefresh);clear();
  return {render,clear,lock:(busy,connected)=>{$('#aoRefresh').disabled=busy||!connected;}};
}
