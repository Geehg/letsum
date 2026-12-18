import {ACCOUNT,googleJSON,isoDay,shiftDay,todayIn} from './adsense-report.js?v=95f4a5415f';
import {buildPayout} from './ad-payout.js?v=3804cfa22b';

const base='https://adsense.googleapis.com/v2/'+ACCOUNT;
const zone='Asia/Seoul';
const rounded=n=>Math.round(n*1e9)/1e9;
const usd=n=>n==null?'—':(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const date=s=>s?s.replaceAll('-','.'):'—';
const stamp=n=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(n)+' KST';

// Payment.amount is formatted text. Check the account's native currency as well.
// A YouTube payment or a dated payment must never replace the unpaid balance.
export function unpaidUSD(paymentList,currency){
  const rows=paymentList?.payments;
  const matches=Array.isArray(rows)?rows.filter(p=>p?.name===ACCOUNT+'/payments/unpaid'):[];
  if(matches.length!==1)throw new Error('Google에서 애드센스 미지급 잔액을 확인할 수 없습니다.');
  if(currency!=='USD')throw new Error('USD 결제 계정에서만 100달러 전망을 계산합니다.');
  const raw=String(matches[0].amount??'').trim().replace(/\u2212/g,'-');
  const m=/^(-)?\s*(US\$|USD|\$)?\s*(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(USD|US\$|\$)?$/.exec(raw);
  if(!m||(!m[2]&&!m[6])||(m[1]&&m[3])||(m[2]&&m[6]&&m[6]!=='USD'))
    throw new Error('미지급 잔액의 달러 표기를 확인하지 못했습니다.');
  return (m[1]||m[3]?-1:1)*Number(m[4].replaceAll(',','')+'.'+(m[5]||'00'));
}

export async function fetchPayout(token,accountZone,fetched,options={}){
  if(accountZone!==zone)throw new Error('계정 시간대가 한국 시간과 달라 집계를 보류했습니다.');
  const today=todayIn(zone,fetched),first=today.slice(0,8)+'01';
  const start=shiftDay(today,-30),end=shiftDay(today,-1);
  // This query deliberately has no site/ad-unit filter. The AdSense account
  // report already includes LETSUM and Tistory, even before site tracking began.
  const q=new URLSearchParams({dateRange:'CUSTOM',reportingTimeZone:'ACCOUNT_TIME_ZONE',languageCode:'en',
    dimensions:'DATE',metrics:'ESTIMATED_EARNINGS',orderBy:'DATE'});
  for(const [key,value] of [['startDate',start],['endDate',end]]){
    value.split('-').forEach((v,i)=>q.set(key+'.'+['year','month','day'][i],String(Number(v))));
  }
  const [payments,report]=await Promise.all([
    googleJSON(base+'/payments?fields=payments(name,amount)',token,options),
    googleJSON(base+'/reports:generate?'+q,token,options)
  ]);
  const headers=report?.headers,rows=report?.rows??[];
  if(!Array.isArray(headers)||!Array.isArray(rows)||Number(report.totalMatchedRows||0)>rows.length)
    throw new Error('Google 계정 수익 보고서가 불완전합니다.');
  const d=headers.findIndex(h=>h.name==='DATE'),e=headers.findIndex(h=>h.name==='ESTIMATED_EARNINGS');
  if(d<0||e<0)throw new Error('계정 보고서에 날짜 또는 수익이 없습니다.');
  const balance=unpaidUSD(payments,headers[e].currencyCode);
  const seen=new Set();
  let monthToDate=today===first?0:null,rollingTotal=null;
  for(const row of rows){
    const day=isoDay(row.cells?.[d]?.value),amount=row.cells?.[e]?.value;
    if(day<start||day>end||seen.has(day)||typeof amount!=='string'||!amount.trim()||!Number.isFinite(Number(amount)))
      throw new Error('계정 보고서에 잘못된 날짜 또는 금액이 있습니다.');
    seen.add(day);
    rollingTotal=rounded((rollingTotal??0)+Number(amount));
    if(day>=first)monthToDate=rounded((monthToDate??0)+Number(amount));
  }
  return {date:today,currency:'USD',fetched,balance,monthToDate,rollingTotal,reportedDays:seen.size};
}

const crossing=m=>m.confirmed?'확정 잔액 도달':m.reached?'어제까지 도달 추정':date(m.eta);
const payout=m=>m.paymentStart?date(m.paymentStart)+'~'+m.paymentEnd.slice(-2)+'일':'계산 대기';

function overview(s,m,stale){
  const title=m.confirmed?'확정 잔액 기준':m.reached?'월말 정산 후 확인':m.eta?'예상 수익 포함':'수익 집계 대기';
  const details=[];
  if(stale)details.push('이전 조회 결과입니다. Google에 연결해 최신 잔액을 확인하세요.');
  if(m.finalizing)details.push('월초에는 지난달 수익이 잔액에 반영되는 중일 수 있습니다. 반영 후 다시 계산합니다.');
  if(m.checkCycle)details.push('이번 달 지급 처리 기간입니다. Google 결제 화면에서 지급 상태를 확인하세요.');
  if(m.confirmed&&Number(s.date.slice(-2))>26)details.push('이번 달 지급 기간이 지나 다음 주기를 표시합니다. 보류 여부를 확인하세요.');
  if(s.monthToDate==null)details.push('이번 달 예상 수익이 아직 집계되지 않았습니다.');
  if(m.partial)details.push('최근 30일 중 '+s.reportedDays+'일이 보고되어 전망이 달라질 수 있습니다.');
  if(!m.reached&&m.pace!=null&&m.pace<=0)details.push('최근 30일 수익이 양수일 때 도달일을 계산합니다.');
  const card=(label,value,note)=>`<div><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  return `<div class="rvo-kpis">
    ${card('Google 미지급 잔액',usd(s.balance),'확정 수익 · 계정 전체')}
    ${card('이달 수익 포함 예상액',usd(m.projected),'이달 미확정 '+usd(s.monthToDate)+' 포함')}
    ${card('$100 도달 예상일',crossing(m),title)}
    ${card('Google 지급 예상 기간',payout(m),m.checkCycle?'지급 상태 확인 필요':'지급 보류가 없을 때')}
  </div>
  <div class="rp-progress"><progress max="100" value="${Math.min(100,Math.max(0,m.projected??s.balance))}" aria-label="100달러 진행률"></progress>
    <b>${m.reached?'기준액 도달'+(m.confirmed?'':' 추정'):m.remaining==null?'집계 대기':usd(m.remaining)+' 남음'}</b></div>
  <p>최근 30일 계정 수익 ${usd(s.rollingTotal)} · 일평균 ${m.pace==null?'—':'$'+m.pace.toFixed(4)} · 매월 20일 지급 요건을 확인하고 21~26일에 지급합니다. 은행 입금일은 달라질 수 있습니다.</p>
  ${details.length?'<p class="rp-notice">'+details.join(' ')+'</p>':''}`;
}

function history(snapshots){
  return snapshots.slice().reverse().map(s=>{
    const m=buildPayout(s);
    return `<tr><th scope="row">${date(s.date)}</th><td>${usd(s.balance)}</td><td>${usd(s.monthToDate)}</td>
      <td>${usd(m.projected)}</td><td>${crossing(m)}</td><td>${payout(m)}</td></tr>`;
  }).join('');
}

export function mountPayout(root,call){
  root.innerHTML=`<div class="rv-row rv-title"><h4 id="rpTitle">애드센스 지급 전망</h4><span id="rpStamp"></span></div>
    <div class="rv-panel">
      <div id="rpStatus" role="status">저장된 잔액을 불러오는 중…</div>
      <div id="rpOverview"></div>
      <details class="rvo-info"><summary>지급 전망 기록과 계산 기준</summary>
        <p>미지급 잔액에 이달 1일부터 어제까지의 애드센스 계정 전체 예상 수익을 한 번만 더합니다. 렛섬·티스토리 수익은 이 금액에 포함됩니다. 다른 결제 계정인 유튜브 수익과 지급 완료 금액은 제외합니다.</p>
        <p>최근 30일 수익을 30으로 나눈 속도가 유지된다고 가정합니다. 예상액이 $100에 도달하면 보통 다음 달 초 수익이 확정됩니다. 확정 잔액이 이미 기준액에 도달했다면 이번 지급 주기를 확인합니다. 실제 지급은 최종 조정, 인증, 지급 수단, 계정의 기준액과 보류 설정에 따라 달라집니다. <a href="https://support.google.com/adsense/answer/7164703?hl=ko" target="_blank" rel="noopener noreferrer">Google 지급 일정 ↗</a></p>
        <div class="rvo-table" tabindex="0" role="region" aria-label="일별 계정 지급 전망 기록" hidden>
          <table><thead><tr><th scope="col">조회일</th><th scope="col">확정 잔액</th><th scope="col">이달 수익</th><th scope="col">예상액</th><th scope="col">$100 도달</th><th scope="col">지급 예상 기간</th></tr></thead><tbody></tbody></table>
        </div>
      </details>
    </div>`;
  const $=selector=>root.querySelector(selector);
  let latest=null,operation=0;
  function display(snapshots){
    const s=snapshots.at(-1);
    if(!s||latest&&s.fetched<latest.fetched)return;
    const m=buildPayout(s);
    $('#rpOverview').innerHTML=overview(s,m,s.date!==todayIn(zone));
    $('#rpStamp').textContent=date(s.date)+' '+stamp(s.fetched)+' 조회 · USD';
    $('tbody').innerHTML=history(snapshots);
    $('.rvo-table').hidden=false;latest=s;
  }
  const status=(state,text)=>{
    root.dataset.sync=state;
    $('#rpStatus').textContent=text;
  };
  void call('ad-payout').then(data=>{
    display(data.snapshots);
    if(operation===0)status('loaded',latest?'':'Google 읽기 전용 연결로 기존 잔액과 계정 수익을 확인하세요.');
  }).catch(()=>{if(operation===0)status('failed','기존 지급 기록을 불러오지 못했습니다. 수익을 새로고침해 주세요.');});
  return {async sync(token,accountZone,signal){
    const id=++operation;
    status('saving','Google 미지급 잔액과 계정 수익을 확인하고 있습니다…');
    try{
      const snapshot=await fetchPayout(token,accountZone,Date.now(),{signal});
      if(id!==operation)return;
      if(signal.aborted){status('cancelled','조회가 취소되었습니다.');return;}
      const data=await call('ad-payout',snapshot);
      if(id!==operation)return;
      display(data.snapshots);
      if(!latest||latest.fetched<snapshot.fetched)throw new Error('저장 결과를 확인하지 못했습니다.');
      status('saved','');
    }catch(e){
      if(id!==operation)return;
      if(signal.aborted){status('cancelled','조회가 취소되었습니다.');return;}
      status('failed','지급 전망 갱신 실패 · '+e.message+(latest?' 이전 조회 결과를 표시합니다.':''));
    }
  }};
}
