// Read-only AdSense reporting. No access tokens or financial reports are persisted.
import {PUBLISHER, copyDefaults} from './ad-settings.js?v=cd15372dea';
export const SCOPE='https://www.googleapis.com/auth/adsense.readonly';
export const ACCOUNT='accounts/'+PUBLISHER.replace(/^ca-/,'');
export const CLIENT=PUBLISHER;
const API='https://adsense.googleapis.com/v2/';
import {FEED_VARIANTS} from './feed-experiment.js?v=693b9176a1';
import {FEED_KEYS,FEED_UNITS,feedDefaults} from './feed-settings.js?v=20d58d1bf3';
export const POSITIONS={...Object.fromEntries(FEED_KEYS.map(k=>[k,FEED_UNITS[k].label+' 인피드'])),guide:'가이드 하단',topics:'주제별 모음 하단',fonts:'폰트 상세 하단',logos:'로고 상세 하단',mascots:'캐릭터 상세 하단',side:'본문 PC 옆 여백',home:'메인 홈 PC 옆 여백',english:'영문 폰트 PC 옆 여백',multilingual:'다국어 폰트 PC 옆 여백'};
const KEYS=['IMPRESSIONS','CLICKS','ESTIMATED_EARNINGS'];
const DELIVERY=['AD_REQUESTS','MATCHED_AD_REQUESTS'];
const DAY=86400000;
export function isoDay(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value+'T00:00:00Z'))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value) throw new Error('날짜를 확인해 주세요.');
  return value;
}
export const shiftDay=(day,n)=>new Date(Date.parse(isoDay(day)+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
export function todayIn(timeZone,now=Date.now()) {
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function dateRange(preset,timeZone='Asia/Seoul',now=Date.now()) {
  const today=todayIn(timeZone,now),yesterday=shiftDay(today,-1);
  if(preset==='today')return {start:today,end:today};
  if(preset==='month')return {start:today.slice(0,8)+'01',end:today};
  const n={yesterday:1,week:7,month28:28}[preset];
  if(!n)throw new Error('조회 기간을 선택해 주세요.');
  return {start:shiftDay(yesterday,1-n),end:yesterday};
}
export function validateRange(start,end,timeZone,now=Date.now()) {
  isoDay(start);isoDay(end);
  const count=(Date.parse(end)-Date.parse(start))/DAY+1;
  if(count<1||count>93)throw new Error('시작·종료일을 확인해 주세요. 한 번에 최대 93일까지 조회합니다.');
  if(end>todayIn(timeZone,now))throw new Error('AdSense 계정 시간대의 오늘 이후는 조회할 수 없습니다.');
  return {start,end,count};
}
export function previousRange(start,end) {
  isoDay(start);isoDay(end);
  const n=(Date.parse(end)-Date.parse(start))/DAY+1;
  return {start:shiftDay(start,-n),end:shiftDay(start,-1)};
}
export function reportURL(start,end,delivery=true) {
  isoDay(start);isoDay(end);
  const q=new URLSearchParams({dateRange:'CUSTOM',reportingTimeZone:'ACCOUNT_TIME_ZONE',languageCode:'en',limit:'100000'});
  for(const d of ['DATE','AD_UNIT_ID','AD_UNIT_NAME'])q.append('dimensions',d);
  for(const m of KEYS)q.append('metrics',m);
  if(delivery)for(const m of DELIVERY)q.append('metrics',m);
  q.append('filters','DOMAIN_CODE==letsum.app');q.append('filters','AD_CLIENT_ID=='+CLIENT);
  q.append('orderBy','DATE');
  for(const [name,value] of [['startDate',start],['endDate',end]])value.split('-').forEach((v,i)=>q.set(name+'.'+['year','month','day'][i],String(Number(v))));
  return API+ACCOUNT+'/reports:generate?'+q;
}
export function apiError(status,data) {
  const reason=JSON.stringify(data?.error?.details||[]);
  if(status===401)return Object.assign(new Error('Google 조회 연결이 만료되었습니다. 다시 연결해 주세요.'),{expired:true});
  if(status===403&&/SERVICE_DISABLED|accessNotConfigured/.test(reason+JSON.stringify(data?.error?.errors||[])))return new Error('Google Cloud의 letsum 프로젝트에서 AdSense Management API 사용 설정이 필요합니다.');
  if(status===403)return new Error('이 Google 계정에 렛섬 AdSense 조회 권한이 없거나 읽기 권한이 승인되지 않았습니다. AdSense 운영 계정으로 다시 연결해 주세요.');
  if(status===429)return new Error('Google 조회 한도에 도달했습니다. 잠시 후 다시 조회해 주세요.');
  if(status===400)return Object.assign(new Error('Google에서 조회 조건을 처리하지 못했습니다. 기간을 줄여 다시 시도해 주세요.'),{invalidQuery:true});
  return new Error('Google AdSense 보고서 연결 오류 ('+status+'). 잠시 후 다시 시도해 주세요.');
}
export async function googleJSON(url,token,{fetchImpl=fetch,signal}={}) {
  if(!url.startsWith(API+ACCOUNT))throw new Error('허용되지 않은 보고서 주소입니다.');
  const controller=new AbortController(),stop=()=>controller.abort();
  if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',stop,{once:true});
  const timer=setTimeout(stop,25000);
  try {
    const r=await fetchImpl(url,{method:'GET',headers:{authorization:'Bearer '+token},credentials:'omit',cache:'no-store',signal:controller.signal});
    let data;try{data=await r.json();}catch(_){throw new Error('Google 보고서 응답 형식을 확인할 수 없습니다.');}
    if(!r.ok)throw apiError(r.status,data);
    return data;
  } catch(e) {if(e.name==='AbortError')throw new Error('보고서 조회가 취소되었거나 응답 시간이 초과되었습니다.');throw e;}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
}
// Preserve the original revenue report if a metric combination is unavailable.
// Never drop either account or domain filters on fallback.
export async function fetchReport(start,end,token,options={}) {
  let report;
  try{report=await googleJSON(reportURL(start,end),token,options);}
  catch(e){
    if(!e.invalidQuery||options.signal?.aborted)throw e;
    report=await googleJSON(reportURL(start,end,false),token,options);
  }
  return parseReport(report);
}
const ACTIONS=new Map([
  ['AD_SERVING_DISABLED','게재 중지'],['AD_SERVING_RESTRICTED','게재 제한'],
  ['AD_PERSONALIZATION_RESTRICTED','개인 맞춤 제한'],['AD_SERVED_WITH_CLICK_CONFIRMATION','클릭 확인 적용'],
  ['WARNED','경고']
]);
// Policy Center issues are different from publisher-managed blocking controls.
// Request no URLs, topic details or page identifiers. Only return LETSUM counts.
export async function loadPolicySummary(token,options={}) {
  const counts=new Map(),seen=new Set();
  let page='',total=0;
  do {
    const q=new URLSearchParams({pageSize:'1000',fields:'nextPageToken,policyIssues(site,action)'});
    if(page)q.set('pageToken',page);
    const data=await googleJSON(API+ACCOUNT+'/policyIssues?'+q,token,options);
    if(!data||typeof data!=='object'||Array.isArray(data)||
      (data.policyIssues!==undefined&&!Array.isArray(data.policyIssues))||
      (data.nextPageToken!==undefined&&typeof data.nextPageToken!=='string'))throw new Error('Google 정책 응답 형식을 확인해 주세요.');
    for(const issue of data.policyIssues||[]){
      if(!issue?.site||typeof issue.site!=='string')throw new Error('정책 대상 사이트를 확인할 수 없습니다.');
      if(issue.site.toLowerCase()!=='letsum.app')continue;
      const label=ACTIONS.get(issue.action)||'기타·미분류';
      counts.set(label,(counts.get(label)||0)+1);total++;
    }
    page=data.nextPageToken||'';
    if(page&&(seen.has(page)||seen.size>=19))throw new Error('정책 목록이 길거나 중복돼 집계를 중단했습니다. AdSense 정책 센터에서 확인해 주세요.');
    seen.add(page);
  }while(page);
  return {total,actions:[...counts]};
}
export async function loadMetadata(token,options={}) {
  const account=await googleJSON(API+ACCOUNT,token,options);
  if(account.name!==ACCOUNT||!account.timeZone?.id)throw new Error('렛섬 AdSense 계정과 보고서 시간대를 확인할 수 없습니다.');
  todayIn(account.timeZone.id);
  const units=[],seen=new Set();let page='';
  do {
    const q=new URLSearchParams({pageSize:'100'});if(page)q.set('pageToken',page);
    const data=await googleJSON(API+ACCOUNT+'/adclients/'+CLIENT+'/adunits?'+q,token,options);
    if(data.adUnits!==undefined&&!Array.isArray(data.adUnits))throw new Error('광고 단위 목록 응답을 확인해 주세요.');
    units.push(...(data.adUnits||[]));page=data.nextPageToken||'';
    if(page&&(seen.has(page)||seen.size>=20))throw new Error('광고 단위 목록이 너무 길거나 중복됩니다. Google 보고서에서 확인해 주세요.');
    seen.add(page);
  }while(page);
  return {timeZone:account.timeZone.id,units};
}
function numeric(v,key) {
  if(typeof v!=='string'||!v.trim()||!Number.isFinite(Number(v))||(key!=='ESTIMATED_EARNINGS'&&(!Number.isSafeInteger(Number(v))||Number(v)<0)))throw new Error('Google 보고서에 해석할 수 없는 수치가 있습니다.');
  return Number(v);
}
function dateObject(d) {return d?isoDay([d.year,String(d.month).padStart(2,'0'),String(d.day).padStart(2,'0')].join('-')):null;}
export function parseReport(report) {
  if(!report||!Array.isArray(report.headers))throw new Error('Google 보고서 열 정보를 확인할 수 없습니다.');
  const index=Object.fromEntries(report.headers.map((h,i)=>[h.name,i]));
  for(const key of ['DATE','AD_UNIT_ID','AD_UNIT_NAME',...KEYS])if(index[key]===undefined)throw new Error('Google 보고서에 필요한 열이 없습니다: '+key);
  const rows=report.rows||[];
  if(!Array.isArray(rows)||Number(report.totalMatchedRows||0)>rows.length)throw new Error('Google 보고서가 일부만 반환되었습니다. 조회 기간을 줄여 주세요.');
  const currency=report.headers[index.ESTIMATED_EARNINGS].currencyCode;
  if(!/^[A-Z]{3}$/.test(currency||''))throw new Error('수익 통화를 확인할 수 없습니다.');
  const warnings=Array.isArray(report.warnings)?report.warnings.map(String):[];
  let incomplete=!DELIVERY.every(k=>index[k]!==undefined);
  const parsed=rows.map(row=>{
    const value=k=>row.cells?.[index[k]]?.value;
    if(!value('AD_UNIT_ID'))throw new Error('Google 광고 단위 ID를 확인할 수 없습니다.');
    let requests=null,matched=null;
    const pair=DELIVERY.map(value);
    if(pair.every(v=>typeof v==='string'&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))&&Number(pair[0])>=Number(pair[1])){
      [requests,matched]=pair.map(Number);
    }else incomplete=true;
    return {date:isoDay(value('DATE')),unitId:value('AD_UNIT_ID'),name:String(value('AD_UNIT_NAME')||''),impressions:numeric(value('IMPRESSIONS'),'IMPRESSIONS'),clicks:numeric(value('CLICKS'),'CLICKS'),earnings:numeric(value('ESTIMATED_EARNINGS'),'ESTIMATED_EARNINGS'),requests,matched};
  });
  if(incomplete)warnings.push('Google의 요청·일치 수치가 누락되거나 맞지 않아 해당 위치와 날짜, 전체 게재율을 표시하지 않았습니다.');
  return {rows:parsed,currency,warnings,start:dateObject(report.startDate),end:dateObject(report.endDate)};
}
// Exact API reportingDimensionId -> saved slot, never a name/fuzzy match.
export function positionMap(settings,units) {
  const owners=new Map();
  for(const {config:c,feed} of [settings,...(settings.history||[]),{config:copyDefaults(),feed:feedDefaults()}]) {
    for(const key of Object.keys(POSITIONS)) {
      if(['logos','mascots'].includes(key)&&!c?.placements?.[key]?.enabled)continue;
      const slot=(c?.placements?.[key]??feed?.placements?.[key])?.slot;if(!/^\d{10}$/.test(slot||''))continue;
      if(!owners.has(slot))owners.set(slot,new Set());owners.get(slot).add(key);
    }
  }
  // Dedicated test units remain distinct from legacy menu slots, even when
  // the comparison is stopped or a different layout is selected later.
  const labels={...POSITIONS};
  for(const variant of FEED_VARIANTS){
    const {slot,id,label}=variant;
    if(!/^\d{10}$/.test(slot||''))continue;
    const key='experiment:'+id;
    labels[key]='피드 비교 · '+label;
    if(!owners.has(slot))owners.set(slot,new Set());
    owners.get(slot).add(key);
  }
  const map=new Map();
  for(const unit of units) {
    const prefix=ACCOUNT+'/adclients/'+CLIENT+'/adunits/';
    if(!unit.name?.startsWith(prefix)||!unit.reportingDimensionId)continue;
    const slot=unit.name.slice(prefix.length),names=[...(owners.get(slot)||[])];
    const previous=map.get(unit.reportingDimensionId);
    if(previous&&previous.slot!==slot){
      map.set(unit.reportingDimensionId,{slot:'',owners:[],key:'unmapped:'+unit.reportingDimensionId,label:'보고서 ID 중복',name:''});
      continue;
    }
    map.set(unit.reportingDimensionId,{slot,owners:names,key:names.length===1?names[0]:names.length>1?'shared:'+slot:'unmapped:'+unit.reportingDimensionId,label:names.length===1?labels[names[0]]:names.length>1?names.map(k=>labels[k]).join(' / ')+' (공유·위치 변경)':'위치 미연결 광고 단위',state:unit.state,name:unit.displayName||''});
  }
  return map;
}
const empty=()=>({impressions:0,clicks:0,earnings:0,requests:0,matched:0,records:0});
function add(to,row){
  for(const k of ['impressions','clicks','earnings'])to[k]+=row[k];
  to.records++;
  if(to.requests===null||row.requests==null||row.matched==null){
    to.requests=to.matched=null;
  }else{
    to.requests+=row.requests;to.matched+=row.matched;
  }
}
export function rates(total) {
  // Sum before dividing. Neither impressions nor an average of daily percentages
  // measures how often an ad request returned at least one ad.
  const requests=total.records?total.requests:null,matched=total.records?total.matched:null;
  const unfilled=requests==null?null:requests-matched;
  return {...total,requests,matched,unfilled,coverage:requests?matched/requests:null,unfilledRate:requests?unfilled/requests:null,
    ctr:total.impressions?total.clicks/total.impressions:null,rpm:total.impressions?total.earnings/total.impressions*1000:null};
}
export function aggregate(report,mapping) {
  const total=empty(),groups=new Map(Object.entries(POSITIONS).map(([key,label])=>[key,{key,label,...empty(),units:new Map()}])),days=new Map();
  for(const row of report.rows) {
    const m=mapping.get(row.unitId)||{key:'unmapped:'+row.unitId,label:'위치 미연결 광고 단위',slot:'',name:row.name};
    if(!groups.has(m.key))groups.set(m.key,{key:m.key,label:m.label,...empty(),units:new Map()});
    const g=groups.get(m.key);add(g,row);add(total,row);g.units.set(row.unitId,{id:row.unitId,slot:m.slot,name:m.name||row.name});
    if(!days.has(row.date))days.set(row.date,{date:row.date,...empty()});add(days.get(row.date),row);
  }
  return {total:rates(total),groups:[...groups.values()].map(g=>({...rates(g),units:[...g.units.values()]})),days:[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(rates),latestDay:[...days.keys()].sort().at(-1)||null};
}
export function toCSV(rows) {
  return '\uFEFF'+rows.map(row=>row.map(v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
}

// Reuse the official period report. Never divide pooled earnings between menus,
// or combine an incomplete set of variants into a misleading total.
export function feedComparison(current,mapping) {
  const groups=new Map(current.groups.map(g=>[g.key,g]));
  const bySlot=[...mapping.values()];
  function summarize(label,variants) {
    const totals=empty(),slot=variants.length===1?variants[0].slot:'';
    let unlinked=false,small=false;
    for(const v of variants){
      const key='experiment:'+v.id;
      const units=bySlot.filter(u=>u.slot===v.slot);
      if(units.length!==1||units[0].key!==key){unlinked=true;continue;}
      const g=groups.get(key);
      if(!g?.records)continue;
      if(g.units.length!==1||g.units[0].slot!==v.slot){unlinked=true;continue;}
      add(totals,g);
      if(g.requests!=null&&g.requests<1000)small=true;
    }
    const status=unlinked?'광고 단위 확인':!totals.records?'집계 대기':
      totals.records!==variants.length?totals.records+'/'+variants.length+'개 집계':
      totals.requests==null?'요청 수 미제공':!totals.requests?'요청 없음':small?'표본 부족':'';
    const metrics=totals.records&&totals.records===variants.length&&!unlinked
      ?{...rates(totals),requestRpm:totals.requests?totals.earnings*1000/totals.requests:null}
      :null;
    return {label,slot,status,metrics};
  }
  return {
    pair:FEED_VARIANTS.map(v=>summarize(v.label,[v])),
    format:['native','display'].map(fmt=>summarize(fmt==='native'?'인피드':'반응형 디스플레이',FEED_VARIANTS.filter(v=>v.format===fmt))),
    interval:[8,12,16].map(n=>summarize(n+'개마다',FEED_VARIANTS.filter(v=>v.interval===n)))
  };
}
