import {aggregate,shiftDay,todayIn} from './adsense-report.js?v=95f4a5415f';
import {buildOutlook} from './ad-outlook.js?v=205d8679ce';

const zone='Asia/Seoul', pageSize=14;
const periods={daily:'일간',weekly:'주간',monthly:'월간'};
const number=n=>n==null?'—':n.toLocaleString('ko-KR');
const money=n=>n==null?'—':(n<0?'−':'')+'$'+Math.abs(n).toFixed(n!==0&&Math.abs(n)<0.01?4:2);
const date=d=>d?.replaceAll('-','.')||'—';
const period=p=>p.days===1?date(p.end):p.days===7?date(p.start)+' – '+date(p.end).slice(5):date(p.end).slice(0,7);
const stamp=ms=>date(todayIn(zone,ms))+' '+new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(ms)+' KST';
const eta=p=>p.revenueDays?p.eta:null;
const metrics={
  eta:{name:'도달 예상일',get:p=>eta(p)?Date.parse(p.eta):null,format:t=>date(new Date(t).toISOString().slice(0,10))},
  forecast30:{name:'30일 전망',get:p=>p.revenueDays?p.forecast30:null,format:money},
  earnings:{name:'수익',get:p=>p.earnings,format:money},
  visits:{name:'방문',get:p=>p.visits,format:number},
};
function change(p,previous){
  if(!p||!previous||!eta(p)||!eta(previous))return '—';
  const n=(Date.parse(p.eta)-Date.parse(previous.eta))/86400000;
  return n===0?'변동 없음':number(Math.abs(n))+'일 '+(n<0?'앞당김':'늦어짐');
}

// Only the fixed-domain Google report feeds this write. Never send unit IDs,
// arbitrary report columns, the Google token or a synthetic zero for a gap.
export function dailyPayload({report,range,mapping,zone:accountZone},fetched){
  if(report.currency!=='USD'||accountZone!==zone)throw new Error('한국 시간·USD 보고서만 저장합니다. 계정 시간대와 통화를 확인해 주세요.');
  const end=shiftDay(todayIn(zone,fetched),-1);
  if(range.end!==end)throw new Error('날짜가 바뀌었습니다. 수익을 새로고침해 주세요.');
  const days=aggregate(report,mapping).days.filter(d=>d.date>='2026-12-05'&&d.date>=range.start&&d.date<=end)
    .map(({date,earnings,impressions,clicks})=>({date,earnings,impressions,clicks}));
  return {site:'letsum.app',currency:'USD',zone,fetched,days};
}

function summary(rows){
  const p=rows.at(-1);
  if(!p)return '<p>첫 집계를 기다리고 있습니다.</p>';
  const last=rows.findLast(d=>d.revenueDays);
  const delta=last&&change(last,rows.at(-2));
  const budget=last?.remaining, detail=last?.reached?'목표 달성':budget==null?'수익 집계 대기':money(budget)+' 남음';
  const trend=last===p&&delta!=='—'?'전일 대비 '+delta:last?'수익 '+last.rollingDays+'일 기준':'수익 집계 대기';
  const notes=[];
  if(!last)notes.push('Google에 연결하면 최근 6개월 내 보고된 일별 실적을 불러옵니다.');
  else{
    if(last!==p)notes.push(date(p.end)+' 수익 미집계 · '+date(last.end)+' 기준 전망을 표시합니다.');
    if(last.cumulativeDays<last.elapsedDays)notes.push('누적 실적 중 '+number(last.elapsedDays-last.cumulativeDays)+'일이 빠져 있어 추정치가 달라질 수 있습니다.');
    if(last.rollingDays<7)notes.push('수익 자료가 7일 미만이라 예상일 변동이 큽니다.');
    if(!last.eta)notes.push(last.pace<=0?'일평균 수익이 양수가 되면 도달일을 계산합니다.':'도달 예상일이 계산 범위를 벗어났습니다.');
  }
  const card=(title,value,note)=>`<div><span>${title}</span><strong>${value}</strong><small>${note}</small></div>`;
  return `<div class="rvo-kpis">
      ${card('향후 30일 예상 수익',money(last?.forecast30),last?'일평균 '+money(last.pace)+' · '+last.rollingDays+'일 집계':'예상 수익 집계 대기')}
      ${card((last||p).end.slice(0,7).replace('-','년 ')+'월 말 예상',money(last?.monthForecast),last?'월 누적 '+last.monthDays+'일 반영':'집계 대기')}
      ${card('렛섬 누적 수익',money(last?.cumulative),detail)}
      ${card(last?.reached?'$100 도달일':'$100 도달 예상일'+(last?.provisional?' · 잠정':''),date(last?.eta),trend)}
    </div>
    ${notes.length?'<p class="rvo-notice">'+notes.join(' ')+'</p>':''}`;
}

function trendChart(rows,key){
  const metric=metrics[key], all=rows.map(metric.get), values=all.filter(v=>v!=null);
  if(!values.length)return '<p class="rvo-empty">이 기간에 표시할 '+metric.name+' 자료가 없습니다.</p>';
  const min=Math.min(...values),max=Math.max(...values);
  const x=i=>100*(i+0.5)/rows.length;
  const y=v=>min===max?50:90-80*(v-min)/(max-min);
  const path=all.map((v,i)=>v==null?'':(all[i-1]==null?'M':'L')+x(i)+' '+y(v)).join(' ');
  return `<div class="rvo-chart" role="group" aria-label="${metric.name} 추이">
    <div class="rvo-axis"><span>${metric.format(max)}</span><span>${max===min?'':metric.format(min)}</span></div>
    <div class="rvo-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    ${rows.map((p,i)=>{
      const v=all[i], label=rows.length<=7||i===0||i===rows.length-1||(i%3===0&&i<rows.length-2);
      const text=period(p)+' · '+metric.name+' '+(v==null?'미집계':metric.format(v));
      return `<button type="button" data-point="${i}" title="${text}" aria-label="${text}" aria-pressed="${i===rows.length-1}">
        ${v==null?'<small>—</small>':'<i style="top:'+y(v)+'%"></i>'}
        ${label?'<span>'+date(p.end).slice(p.days>7?2:5,p.days>7?7:10)+'</span>':''}</button>`;
    }).join('')}</div></div>`;
}

function table(rows,series,offset){
  const headings=['기간','방문','페이지뷰','수익','방문 RPM','노출','클릭','노출 RPM','30일 전망','누적','도달 예상일','직전 대비'];
  return `<div class="rvo-table" tabindex="0" role="region" aria-label="기간별 실적과 도달 예상일">
    <table><thead><tr>${headings.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>
    ${rows.map((p,i)=>{
      const values=[number(p.visits),number(p.views),money(p.earnings),money(p.visitRpm),number(p.impressions),number(p.clicks),money(p.impressionRpm),
        money(p.revenueDays?p.forecast30:null),money(p.cumulative),date(eta(p))+(eta(p)&&p.provisional?' *':''),change(p,series[offset+i-1])];
      return `<tr data-period="${i}"><th scope="row">${period(p)}${p.partial?'<small>방문 '+p.visitDays+'일 · 수익 '+p.revenueDays+'일 / '+p.days+'일</small>':''}</th>
        ${values.map(v=>'<td>'+v+'</td>').join('')}</tr>`;
    }).reverse().join('')}</tbody></table></div>`;
}

export function mountOutlook(root,call){
  root.innerHTML=`<div class="rv-row rv-title"><h4 id="rvoTitle">방문과 수익 전망</h4>
      <span id="rvoStamp"></span></div>
    <div class="rv-panel">
      <div id="rvoStatus" role="status">저장된 일별 실적을 불러오는 중…</div>
      <div id="rvoSummary"></div>
      <div id="rvoTrends" hidden>
        <div class="rv-row rvo-filters">
          <div class="rv-modes" role="group" aria-label="방문과 수익 집계 단위">
            ${Object.entries(periods).map(([key,value])=>'<button type="button" data-period-mode="'+key+'">'+value+'</button>').join('')}
          </div>
          <label>추이 <select id="rvoMetric">${Object.entries(metrics).map(([key,value])=>'<option value="'+key+'">'+value.name+'</option>').join('')}</select></label>
        </div>
        <div id="rvoHistory"></div>
      </div>
      <details class="rvo-info"><summary>계산 기준과 실제 지급 시점</summary>
        <p>한국 시간으로 어제까지의 렛섬 실적입니다. 방문·페이지뷰는 자체 통계, 광고 수익은 Google의 예상액(USD)입니다. 방문 RPM과 노출 RPM은 각각 수익과 해당 수치가 함께 있는 날의 합계로 계산한 1,000회당 수익입니다.</p>
        <p>각 기간 마지막 날까지 최근 30일 중 보고된 날의 평균 수익으로 다음 30일과 월말까지 남은 날을 추정합니다. 음수인 평균은 앞으로의 수익을 0으로 가정합니다. 월말 전망에는 해당 월에 보고된 금액을 더합니다. 주간은 월~일, 월간은 달력 기준이며 마감 다음 날부터 표시됩니다.</p>
        <p>2026년 12월 5일부터 누적한 예상 수익이 처음 $100에 이르는 날을 추정합니다. * 표시는 최근 30일에 수익 자료가 7일분 미만이거나 누락이 있는 잠정치입니다. —는 자료가 없거나 계산할 수 없는 값입니다. 수익이 정정되면 과거 전망도 당시까지의 자료로 다시 계산합니다.</p>
        <p>운영비와 다른 사이트 수익은 제외됩니다. 실제 지급은 계정의 확정 잔액과 지급 보류 여부에 따라 달라집니다. <a href="https://support.google.com/adsense/answer/7164703?hl=ko" target="_blank" rel="noopener noreferrer">Google 지급 일정 ↗</a></p>
      </details>
    </div>`;
  const $=s=>root.querySelector(s);
  let model,mode='daily',back=0,requestId=0;
  const status=(msg,error=false)=>{$('#rvoStatus').textContent=msg;$('#rvoStatus').classList.toggle('error',error);};
  function draw(){
    if(!model)return;
    for(const b of root.querySelectorAll('[data-period-mode]'))b.setAttribute('aria-pressed',String(b.dataset.periodMode===mode));
    const series=model[mode], history=$('#rvoHistory');
    if(!series.length){
      history.innerHTML='<p class="rvo-empty">'+(mode==='monthly'?'매월 1일에 지난달':'매주 월요일에 지난주')+' 통계와 도달 예상일이 표시됩니다.</p>';
      return;
    }
    const limit=series.length-back,offset=Math.max(0,limit-pageSize),rows=series.slice(offset,limit);
    history.innerHTML=`<div id="rvoSelected" aria-live="polite"></div>
      ${trendChart(rows,$('#rvoMetric').value)}
      <div class="rv-nav"><button type="button" data-back="1" ${offset?'':'disabled'}>‹ 이전</button>
        <span>${date(rows[0].start)} – ${date(rows.at(-1).end)}</span>
        <button type="button" data-back="-1" ${back?'':'disabled'}>다음 ›</button></div>
      ${table(rows,series,offset)}
      <p>수익과 RPM 단위는 USD입니다. * 잠정 추정 · — 미집계 또는 계산 불가</p>`;
    const select=i=>{
      const p=rows[i], previous=series[offset+i-1], delta=change(p,previous);
      const info=[period(p),'방문 '+number(p.visits),'수익 '+money(p.earnings),'방문 RPM '+money(p.visitRpm),
        '30일 전망 '+money(p.revenueDays?p.forecast30:null),'$100 '+(p.reached?'도달 ':'예상 ')+date(eta(p))+(p.provisional&&eta(p)?' (잠정)':'')];
      if(delta!=='—')info.push(delta);
      if(p.partial)info.push('부분 집계');
      else if(previous&&!previous.partial){
        const diff=(n,fmt)=>n===0?'변동 없음':(n>0?'+':'−')+fmt(Math.abs(n));
        info.push(({daily:'전일',weekly:'전주',monthly:'전월'})[mode]+' 대비 방문 '+diff(p.visits-previous.visits,number)+' · 수익 '+diff(p.earnings-previous.earnings,money));
      }
      $('#rvoSelected').innerHTML=info.map(v=>'<span>'+v+'</span>').join('');
      for(const b of history.querySelectorAll('[data-point]'))b.setAttribute('aria-pressed',String(+b.dataset.point===i));
      for(const tr of history.querySelectorAll('tr[data-period]'))tr.classList.toggle('rvo-active',+tr.dataset.period===i);
    };
    for(const b of history.querySelectorAll('[data-point]')){
      b.onfocus=b.onclick=()=>select(+b.dataset.point);
      b.onkeydown=e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();
          history.querySelector('[data-point="'+(+b.dataset.point+(e.key==='ArrowLeft'?-1:1))+'"]')?.focus();
        }
      };
    }
    select(rows.length-1);
  }
  for(const b of root.querySelectorAll('[data-period-mode]'))b.onclick=()=>{mode=b.dataset.periodMode;back=0;draw();};
  $('#rvoMetric').onchange=draw;
  $('#rvoHistory').onclick=e=>{
    const button=e.target.closest('[data-back]');
    if(!button||button.disabled)return;
    back=Math.max(0,back+Number(button.dataset.back)*pageSize);
    draw();
    $('#rvoHistory').querySelector('[data-back]:not(:disabled)')?.focus({preventScroll:true});
  };
  async function refresh(view,fetched){
    const id=++requestId;
    try{
      if(view)status('렛섬 일별 합계를 저장하는 중…');
      const payload=view?dailyPayload(view,fetched):undefined;
      const data=await call('ad-outlook',payload);
      if(id!==requestId)return;
      const end=data.days.at(-1)?.date;
      if(!end)throw new Error('마감한 날짜가 없습니다.');
      model=buildOutlook(data.days,end);
      const latest=model.daily.findLast(p=>p.revenueDays)?.end;
      $('#rvoStamp').textContent='집계 기준 '+date(end)+(latest?' · 최신 수익일 '+date(latest)+' · '+stamp(data.updated)+' 저장':'');
      $('#rvoSummary').innerHTML=summary(model.daily);
      $('#rvoTrends').hidden=false;
      draw();
      const saved=payload?.days.length&&data.updated===fetched;
      root.dataset.sync=view?(saved?'saved':'incomplete'):'loaded';
      if(!view)status('');
      else if(data.updated>fetched)status('더 최근에 저장한 자료를 표시합니다.');
      else if(!saved)status('새 일별 실적을 확인하지 못했습니다. 저장된 내역을 유지합니다.',true);
      else if(!payload.days.some(d=>d.date===end))status('일별 합계 저장 완료 · 어제 수익은 Google 보고서에서 확인되지 않았습니다.',true);
      else status('일별 합계 저장 완료 · '+number(payload.days.length)+'일 확인');
    }catch(e){
      if(id!==requestId)return;
      root.dataset.sync='failed';
      status((view?'일별 합계 저장 실패 · ':'저장 자료 조회 실패 · ')+e.message+(model?' 기존 집계를 표시합니다.':' 수익 새로고침으로 다시 시도해 주세요.'),true);
    }
  }
  void refresh();
  return {sync:refresh};
}
