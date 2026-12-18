// Independently scoped read. Keep every existing LETSUM report, placement,
// experiment and cost calculation on the exact letsum.app filter.
import {ACCOUNT, CLIENT, googleJSON, isoDay} from './adsense-report.js?v=95f4a5415f';

const dimensions=['DATE','DOMAIN_CODE'];
const metrics=['IMPRESSIONS','CLICKS','ESTIMATED_EARNINGS'];

export async function fetchTistoryDays({start,end},token,options={}){
  const params=new URLSearchParams({dateRange:'CUSTOM',reportingTimeZone:'ACCOUNT_TIME_ZONE',languageCode:'en',limit:'100000'});
  for(const [field,value] of [['startDate',start],['endDate',end]]){
    isoDay(value).split('-').forEach((part,i)=>params.set(field+'.'+['year','month','day'][i],String(Number(part))));
  }
  for(const dimension of dimensions)params.append('dimensions',dimension);
  for(const metric of metrics)params.append('metrics',metric);
  params.append('filters','AD_CLIENT_ID=='+CLIENT);
  params.append('filters','DOMAIN_CODE=@tistory.com');
  params.append('orderBy','DATE');
  const report=await googleJSON('https://adsense.googleapis.com/v2/'+ACCOUNT+'/reports:generate?'+params,token,options);
  return parseTistoryDays(report,start,end);
}

export function parseTistoryDays(report,start,end){
  const rows=report?.rows??[], headers=report?.headers;
  if(!Array.isArray(rows)||!Array.isArray(headers)||Number(report.totalMatchedRows||0)>rows.length)
    throw new Error('티스토리 보고서가 불완전합니다.');
  const idx=Object.fromEntries(headers.map((h,i)=>[h.name,i]));
  if([...dimensions,...metrics].some(k=>idx[k]===undefined)||headers[idx.ESTIMATED_EARNINGS].currencyCode!=='USD')
    throw new Error('티스토리 보고서의 항목과 USD 통화를 확인해 주세요.');
  const seen=new Set(), days=new Map(), hosts=new Set();
  for(const row of rows){
    const get=k=>row.cells?.[idx[k]]?.value;
    const host=get('DOMAIN_CODE')?.toLowerCase();
    if(!host)throw new Error('티스토리 도메인이 누락됐습니다.');
    // The API filter is substring-only. Never include unrelated lookalike hosts.
    if(!/^(?:[a-z0-9-]+\.)*tistory\.com$/.test(host))continue;
    const date=isoDay(get('DATE')),key=host+'/'+date;
    if(date<start||date>end||seen.has(key))throw new Error('티스토리 보고서 날짜가 중복되거나 기간을 벗어났습니다.');
    seen.add(key);hosts.add(host);
    const day=days.get(date)||{date,earnings:0,impressions:0,clicks:0};
    for(const metric of metrics){
      const raw=get(metric),n=Number(raw);
      if(typeof raw!=='string'||!raw.trim()||!Number.isFinite(n)||
        (metric!=='ESTIMATED_EARNINGS'&&(!Number.isSafeInteger(n)||n<0)))
        throw new Error('티스토리 일별 금액 또는 건수가 누락됐습니다.');
      day[metric==='ESTIMATED_EARNINGS'?'earnings':metric.toLowerCase()]+=n;
    }
    days.set(date,day);
  }
  return {days:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)),hostCount:hosts.size};
}
