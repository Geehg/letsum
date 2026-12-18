// All dates are AdSense account calendar dates. Only complete days are compared.
import {aggregate,isoDay,previousRange,shiftDay,todayIn} from './adsense-report.js?v=95f4a5415f';

export function revenueRange(timeZone,now=Date.now()){
  const end=shiftDay(todayIn(timeZone,now),-1);
  const first=new Date(end.slice(0,8)+'01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth()-5);
  return {start:first.toISOString().slice(0,10),end};
}
export function sliceReport(report,{start,end}){
  if(report.start && report.start>start || report.end && report.end<end)return null;
  return {...report,start,end,rows:report.rows.filter(row=>row.date>=start && row.date<=end)};
}
const rounded=n=>Math.round(n*1e9)/1e9;
const dayCount=(start,end)=>(Date.parse(end)-Date.parse(start))/86400000+1;

export function buildRevenue(report,mapping,range){
  if(report.rows.some(r=>r.date<range.start||r.date>range.end))throw new Error('보고서 날짜가 요청한 기간과 다릅니다.');
  const entries=aggregate(report,mapping).days;
  const days=new Map(entries.map(day=>[day.date,day]));
  function summary({start,end}){
    let earnings=0,impressions=0,clicks=0,reported=0;
    for(let date=start;date<=end;date=shiftDay(date,1)){
      const day=days.get(date);
      if(!day)continue;
      earnings+=day.earnings;impressions+=day.impressions;clicks+=day.clicks;reported++;
    }
    const count=dayCount(start,end);
    return {start,end,count,reported,earnings:reported?rounded(earnings):null,
      impressions:reported?impressions:null,clicks:reported?clicks:null};
  }
  const cards=[1,7,30].map(n=>{
    const current=summary({start:shiftDay(range.end,1-n),end:range.end});
    const prior=summary(previousRange(current.start,current.end));
    // Do not treat missing dates, including a period before launch, as zeros.
    const delta=current.reported===n && prior.reported===n?rounded(current.earnings-prior.earnings):null;
    return {...current,prior,delta};
  });
  const month=summary({start:range.end.slice(0,8)+'01',end:range.end});
  function series(mode){
    const points=[];
    for(let start=range.start;start<=range.end;){
      let end=start;
      if(mode==='week')end=shiftDay(start,(7-new Date(start+'T00:00:00Z').getUTCDay())%7);
      if(mode==='month')end=shiftDay(shiftDay(start.slice(0,8)+'01',32).slice(0,8)+'01',-1);
      if(end>range.end)end=range.end;
      points.push(summary({start,end}));
      start=shiftDay(end,1);
    }
    return points;
  }
  function positions({start,end}){
    const {total,groups}=aggregate({rows:report.rows.filter(r=>r.date>=start && r.date<=end)},mapping);
    return [{...total,label:'전체'},...groups.filter(g=>g.records).sort((a,b)=>b.earnings-a.earnings || b.impressions-a.impressions)];
  }
  const warnings=[...report.warnings];
  if(report.start && report.start!==range.start || report.end && report.end!==range.end)
    warnings.push('Google 응답 기간 '+(report.start||range.start)+' ~ '+(report.end||range.end));
  return {range,currency:report.currency,cards,month,series,positions,warnings};
}

// A date holds the site's total manually entered expense for that currency.
// Keep "no entry" distinct from an explicit zero; never infer a conversion rate.
export function costIndex(items,range){
  const map=new Map();
  if(!Array.isArray(items))throw new Error('운영비 목록을 확인해 주세요.');
  for(const item of items){
    if(!item || isoDay(item.date)<range.start || item.date>range.end || map.has(item.date)
       || !Number.isSafeInteger(item.updated) || item.updated<1 || typeof item.amount!=='string'
       || !/^\d{1,9}(?:\.\d{1,4})?$/.test(item.amount))throw new Error('운영비 내역을 확인해 주세요.');
    map.set(item.date,item);
  }
  return map;
}
export function withCosts(period,map){
  let sum=0,entries=0;
  if(map)for(const [date,item] of map){
    if(date<period.start||date>period.end)continue;
    sum+=Math.round(Number(item.amount)*10000);entries++;
  }
  const cost=entries?sum/10000:null;
  return {cost,net:cost===null||period.earnings===null?null:rounded(period.earnings-cost)};
}
export function amount(value,currency){
  if(value==null)return '—';
  const standard=new Intl.NumberFormat('ko-KR',{style:'currency',currency}).resolvedOptions().minimumFractionDigits;
  return value.toLocaleString('ko-KR',{minimumFractionDigits:standard,maximumFractionDigits:Math.abs(value)>0 && Math.abs(value)<0.0001?9:4});
}
