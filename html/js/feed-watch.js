// Read-only summary of the December 2026 feed comparison.
import {aggregate,feedComparison,isoDay,positionMap,shiftDay,todayIn} from './adsense-report.js?v=95f4a5415f';
import {FEED_VARIANTS} from './feed-experiment.js?v=693b9176a1';

const START='2026-12-18',ZONE='Asia/Seoul',REVISION=1797519366809;
const MIN_REQUESTS=1000,MIN_DAYS=14;

export function trialPeriods(now=Date.now(),through=null) {
  const today=todayIn(ZONE,now);
  if(today<START)return [];
  // Only on the first day is the current, incomplete day shown for reference.
  let end=today===START?START:shiftDay(today,-1);
  if(through!==null&&isoDay(through)<end)end=through;
  const periods=[];
  for(let start=START;start<=end;start=shiftDay(start,93)){
    const last=shiftDay(start,92);
    periods.push({start,end:last<end?last:end});
  }
  return periods;
}

// The comparison table displays USD to six decimal places per report.
// Sum those rounded amounts as integer millionths to keep the 95% boundary exact.
const usd=new Intl.NumberFormat('en-US',{useGrouping:false,minimumFractionDigits:6,maximumFractionDigits:6});
const micros=amount=>Number(usd.format(amount).replace('.',''));
const count=n=>Number.isSafeInteger(n)&&n>=0;
function summarize(parts) {
  if(parts.some(p=>!p))return null;
  let requests=0,matched=0,amount=0;
  for(const part of parts){
    if(!Number.isFinite(part.earnings)||part.earnings<0)return null;
    const value=micros(part.earnings);
    if(!count(value)||(part.requests===0&&value!==0))return null;
    amount+=value;
    if(!count(part.requests)||!count(part.matched)||part.matched>part.requests){
      requests=matched=null;
    }else if(requests!==null){
      requests+=part.requests;
      matched+=part.matched;
    }
  }
  if(!count(amount))return null;
  if(!count(requests)||!count(matched))requests=matched=null;
  return {requests,matched,amount};
}

function chooseLeader(totals) {
  const candidates=totals.map((v,i)=>({...FEED_VARIANTS[i],...v,amount:BigInt(v.amount)}));
  const peak=candidates.reduce((max,v)=>v.amount>max?v.amount:max,0n);
  return candidates.filter(v=>v.amount*100n>=peak*95n).sort((a,b)=>{
    // Compare exact fractions, never the rounded percentages shown in the UI.
    const diff=BigInt(b.matched)*BigInt(a.requests)-BigInt(a.matched)*BigInt(b.requests);
    return Number(diff)||Number(b.amount-a.amount)||b.interval-a.interval||
      Number(b.format==='native')-Number(a.format==='native');
  })[0].id;
}

export function buildTrial(reports,settings,units,timeZone,now=Date.now()) {
  const periods=trialPeriods(now),end=periods.at(-1)?.end??null;
  const rows=FEED_VARIANTS.map(({id})=>({id,requests:null,matched:null,coverage:null,earnings:null,requestRpm:null}));
  const progress=Object.fromEntries(rows.map(r=>[r.id,null]));
  const result=(reason,leader=null,ready=false)=>({end,progress,leader,ready,reason,rows});
  const invalid=reason=>({...result(reason),invalid:true});
  if(!end)return invalid('비교 시작 전');
  if(settings?.feedMode!=='compare'||settings.revision!==REVISION||settings.feedModeSince!==REVISION)
    return invalid('비교 설정 변경');
  if(timeZone!==ZONE)return invalid('계정 시간대 확인 필요');
  if(!reports?.length)return result('집계 대기');
  if(reports.length!==periods.length)return invalid('조회 기간 확인 필요');
  const mapping=positionMap(settings,units||[]),pairs=[];
  let stale=false;
  for(const [i,{start,end}] of periods.entries()){
    const report=reports[i];
    if(report?.start!==start||report.end!==end||!Array.isArray(report.rows)||
        report.rows.some(row=>!(row?.date>=start&&row.date<=end)))
      return invalid('조회 기간 확인 필요');
    if(report.currency!=='USD')return invalid('보고서 통화 확인 필요');
    if(report.rows.some(row=>!Number.isFinite(row.earnings)))return result('예상 수익 확인 필요');
    const current=aggregate(report,mapping);
    if(current.latestDay!==end)stale=true;
    pairs.push(feedComparison(current,mapping).pair);
  }
  const totals=rows.map((row,i)=>summarize(pairs.map(pair=>pair[i].metrics)));
  for(const [i,row] of rows.entries()){
    if(!totals[i])continue;
    const {requests,matched,amount}=totals[i],earnings=amount/1e6;
    Object.assign(row,{requests,matched,earnings,coverage:requests?matched/requests:null,
      requestRpm:requests?earnings*1000/requests:null});
    if(requests!==null)progress[row.id]=Math.floor(Math.min(requests,MIN_REQUESTS)*1000/MIN_REQUESTS);
  }
  if(rows.every(row=>row.earnings===null))return result('집계 대기');
  if(stale)return result('마지막 날짜 집계 대기');
  if(rows.some(row=>row.requests===null))return result('일부 조합 집계 대기');
  if(rows.some(row=>row.requests===0))return result('요청 없는 조합 있음');
  if(!rows.some(row=>row.matched))return result('광고 배정 대기');
  const leader=chooseLeader(totals);
  if(todayIn(ZONE,now)<shiftDay(START,MIN_DAYS))return result('14일 집계 중',leader);
  if(rows.some(row=>row.requests<MIN_REQUESTS))return result('조합별 요청 1,000건 미달',leader);
  return result('비교 기준 충족',leader,true);
}
