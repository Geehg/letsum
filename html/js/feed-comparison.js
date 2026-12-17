const groupNames={pair:'유형 × 간격',format:'유형별',interval:'간격별'};
const instructions='Google 읽기 전용 연결 후 위에서 조회 기간을 선택하세요. 인피드와 반응형 디스플레이를 8개·12개·16개 간격으로 비교합니다.';
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=n=>new Intl.NumberFormat('ko-KR').format(n);
const percent=n=>new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:2}).format(n);
const money=(n,currency)=>new Intl.NumberFormat('ko-KR',{style:'currency',currency,
  maximumFractionDigits:currency==='KRW'?2:6}).format(n);

export function comparisonRows(rows,currency) {
  return rows.map(({label,slot,status,metrics:m})=>{
    const value=(n,format=count)=>n==null?'—':escapeText(format(n,currency));
    const bar=m?.coverage==null?'':'<span class="ao-volume" aria-hidden="true"><i style="width:'+m.coverage*100+'%"></i></span>';
    const detail=[slot,status].filter(Boolean).join(' · ');
    return '<tr><th scope="row">'+escapeText(label)+(detail?'<small>'+escapeText(detail)+'</small>':'')+'</th>'+
      '<td><b>'+value(m?.coverage,percent)+'</b>'+bar+'</td><td><b>'+value(m?.earnings,money)+'</b></td>'+
      '<td>'+value(m?.requestRpm,money)+'</td><td>'+value(m?.requests)+'</td><td>'+value(m?.matched)+'</td>'+
      '<td>'+value(m?.impressions)+'</td><td>'+value(m?.rpm,money)+'</td></tr>';
  }).join('');
}

export function comparisonExport({groups,range,timeZone,currency}) {
  const rows=[['사이트','시작일','종료일','시간대','통화','집계 기준','구분','광고 단위','상태','배정률(0~1)','예상 수익','요청 RPM','요청 수','배정 수','노출 수','노출 RPM']];
  for(const [key,title] of Object.entries(groupNames)){
    for(const {label,slot,status,metrics:m} of groups[key]){
      rows.push(['letsum.app',range.start,range.end,timeZone,currency,title,label,slot,status,
        m?.coverage,m?.earnings,m?.requestRpm,m?.requests,m?.matched,m?.impressions,m?.rpm]);
    }
  }
  return rows;
}

export function mountFeedComparison(root,download) {
  root.innerHTML=`<section class="ao-dashboard" aria-labelledby="fcTitle">
    <div class="aa-preview-heading ao-table-heading">
      <h3 id="fcTitle">피드 광고 비교</h3>
      <div class="aa-toolbar" id="fcControls" hidden>
        <label>집계 기준 <select id="fcGroup"><option value="pair">유형 × 간격</option><option value="format">유형별</option><option value="interval">간격별</option></select></label>
        <button class="btn sm" id="fcExport" type="button">피드 비교 CSV</button>
      </div>
    </div>
    <p class="note" id="fcStatus" role="status"></p>
    <div id="fcResults" hidden>
      <p class="ao-scroll-hint">표를 좌우로 밀어 전체 지표를 확인하세요.</p>
      <div class="ar-table-wrap" role="region" aria-label="피드 광고 유형과 간격별 실적" tabindex="0">
        <table class="ar-table"><thead><tr>
          <th scope="col" id="fcHeading">유형 × 간격</th><th scope="col">배정률</th><th scope="col">예상 수익</th>
          <th scope="col">요청 RPM</th><th scope="col">요청 수</th><th scope="col">배정 수</th><th scope="col">노출 수</th><th scope="col">노출 RPM</th>
        </tr></thead><tbody id="fcRows"></tbody></table>
      </div>
      <p class="note">배정률은 전체 요청 중 광고가 배정된 비율입니다. 요청 RPM과 노출 RPM은 각각 요청 1,000건과 노출 1,000회당 예상 수익입니다.</p>
      <details class="ar-help"><summary>집계 기준과 주의점</summary>
        <p class="note">메뉴를 합쳐 전용 광고 단위만 비교합니다. 인피드 단위는 Google에서 선별한 디스플레이 소재도 허용하므로, 유형은 요청한 광고 단위를 뜻합니다. 기존 메뉴별 광고는 아래 위치별 성과에서 확인하세요. 유형별·간격별 수치는 같은 자료를 다시 묶은 결과입니다. 각 조합의 배정 수 합계를 요청 수 합계로 나눠 배정률을 계산합니다.</p>
        <p class="note">조합별 요청이 1,000건 미만이면 표본 부족으로 표시합니다. 이는 참고 기준입니다. 이용자가 스크롤한 깊이와 광고 간격에 따라 요청 수가 달라지므로 총수익과 요청 RPM을 함께 비교하세요.</p>
        <p class="note">집계가 없는 조합이나 광고 단위가 겹친 조합은 —로 표시하고 해당 합계도 보류합니다. Google이 요청 수를 제공하지 않으면 배정률과 요청 RPM을 계산하지 않습니다.</p>
      </details>
    </div>
  </section>`;
  const $=s=>root.querySelector(s);
  let current=null;
  function clear(message=instructions){
    current=null;
    $('#fcControls').hidden=$('#fcResults').hidden=true;
    $('#fcRows').textContent='';
    $('#fcStatus').textContent=message;
  }
  function table(){
    if(!current)return;
    const key=$('#fcGroup').value;
    $('#fcHeading').textContent=groupNames[key];
    $('#fcRows').innerHTML=comparisonRows(current.groups[key],current.currency);
  }
  function render(data){
    current=data;
    const {groups,range,timeZone,currency,settings}=data;
    const since=settings?.feedModeSince?new Intl.DateTimeFormat('ko-KR',{timeZone,dateStyle:'medium',timeStyle:'short'}).format(settings.feedModeSince):'';
    const mode=settings?.feedMode==='compare'?'균등 비교':settings?.feedMode==='standard'?'메뉴별 기본 설정':'한 조합 고정';
    const guide=since?' 운영 방식은 '+since+'부터 '+mode+'입니다. 균등 비교와 고정 기간이 섞이지 않게 조회하세요.':'';
    const n=groups.pair.filter(row=>row.metrics).length;
    const issue=groups.pair.some(row=>row.status==='광고 단위 확인');
    const message=issue?'전용 광고 단위의 연결과 중복 여부를 확인하세요.':
      !n?'집계된 자료가 없습니다. 최근 요청은 Google 집계에 반영되기까지 시간이 걸릴 수 있습니다.':
      groups.pair.some(row=>row.status)?'자료가 부족한 조합은 비교에 주의하세요.':'';
    $('#fcStatus').textContent=`${range.start} ~ ${range.end} · ${timeZone} · ${currency} · ${n}/${groups.pair.length}개 조합 집계 ${message}${guide}`;
    $('#fcControls').hidden=$('#fcResults').hidden=false;
    table();
  }
  $('#fcGroup').addEventListener('change',table);
  $('#fcExport').addEventListener('click',()=>{
    if(current)download(comparisonExport(current),'letsum-feed-comparison',current.range);
  });
  clear();
  return {render,clear};
}
