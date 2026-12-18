// Calendar dates are already closed days in the site's reporting zone.
// The $100 milestone applies to the selected series, not the account balance.
const FIRST='2026-12-05',DAY=86400000,TARGET=100,PRECISION=1e9;
const counts=['visits','views','impressions','clicks'];
const round=value=>Math.round(value*PRECISION)/PRECISION;
const iso=t=>new Date(t).toISOString().slice(0,10);

function dayTime(date){
  const t=Date.parse(date);
  if(typeof date!=='string'||!Number.isFinite(t)||iso(t)!==date)throw new Error('집계 날짜를 확인해 주세요.');
  return t;
}

// The numerator and denominator must cover the same dates. Each RPM is
// computed from totals, even if one day's visit count dwarfs all others.
function period(rows,start,end,days){
  const sum=key=>{
    const measured=rows.filter(d=>d[key]!=null);
    if(!measured.length)return null;
    const value=measured.reduce((s,d)=>s+d[key],0);
    return key==='earnings'?round(value):value;
  };
  function rate(key){
    const matched=rows.filter(d=>d.earnings!=null&&d[key]!=null);
    const count=matched.reduce((s,d)=>s+d[key],0);
    const income=matched.reduce((s,d)=>s+d.earnings,0);
    return {count:matched.length,rpm:count?round(1000*income/count):null};
  }
  const visits=rate('visits');
  const revenueDays=rows.filter(d=>d.earnings!=null).length;
  const visitDays=rows.filter(d=>d.visits!=null).length;
  return {start,end,days,visitDays,revenueDays,pairedDays:visits.count,partial:visits.count<days,
    visits:sum('visits'),views:sum('views'),earnings:sum('earnings'),impressions:sum('impressions'),
    clicks:sum('clicks'),visitRpm:visits.rpm,impressionRpm:rate('impressions').rpm};
}

function estimatedDay(t,remaining,income,samples){
  if(remaining==null||income<=0)return null;
  // Round to whole nanodollars first so exact thresholds do not slip a day.
  const days=Math.ceil(Math.round(remaining*PRECISION)*samples/Math.round(income*PRECISION));
  const when=t+days*DAY;
  return when<=Date.parse('9999-12-31')?iso(when):null;
}

function indexDays(days,start,end){
  const byDate=new Map();
  for(const day of days){
    dayTime(day.date);
    if((start&&day.date<start)||(end&&day.date>end))continue;
    if(byDate.has(day.date)||day.earnings!=null&&!Number.isFinite(day.earnings)||
       counts.some(k=>day[k]!=null&&(!Number.isSafeInteger(day[k])||day[k]<0))){
      throw new Error('날짜별 방문·수익 집계를 확인해 주세요.');
    }
    byDate.set(day.date,day);
  }
  return byDate;
}

// Only a pair of actual reports can contribute to a combined series.
// Tistory has no visit data here, so LETSUM visits cannot serve as its denominator.
function sitePairs(letsumDays,tistoryDays,start,end){
  const a=indexDays(letsumDays,start,end),b=indexDays(tistoryDays,start,end);
  const dates=new Set([...a.keys(),...b.keys()]);
  return [...dates].sort().map(date=>{
    const letsum=a.get(date),tistory=b.get(date);
    const matched=letsum?.earnings!=null&&tistory?.earnings!=null;
    const add=key=>matched&&letsum[key]!=null&&tistory[key]!=null?letsum[key]+tistory[key]:null;
    const combined={date,visits:null,views:null,earnings:matched?round(add('earnings')):null,
      impressions:add('impressions'),clicks:add('clicks')};
    return {letsum,tistory,combined};
  });
}

export function combineDays(letsumDays,tistoryDays){
  return sitePairs(letsumDays,tistoryDays).map(pair=>pair.combined);
}

export function comparePeriod(letsumDays,tistoryDays,start,end){
  if(dayTime(start)>dayTime(end))throw new Error('비교할 기간을 확인해 주세요.');
  const pairs=sitePairs(letsumDays,tistoryDays,start,end).filter(p=>p.combined.earnings!=null);
  function summary(site){
    const rows=pairs.map(p=>p[site]);
    const {earnings,impressions,clicks,impressionRpm}=period(rows,start,end,pairs.length);
    return {earnings,impressions,clicks,impressionRpm};
  }
  return {pairedDays:pairs.length,letsum:summary('letsum'),tistory:summary('tistory'),combined:summary('combined')};
}

export function buildOutlook(days,end){
  const last=dayTime(end),byDate=indexDays(days,FIRST,end);
  const daily=[],weekly=[],monthly=[];
  let cumulative=null,cumulativeDays=0,hit=null,monthIncome=0,monthDays=0,monthSpan=0;
  for(let t=dayTime(FIRST);t<=last;t+=DAY){
    const date=iso(t),calendar=new Date(t),day=calendar.getUTCDate();
    const monthLength=new Date(Date.UTC(calendar.getUTCFullYear(),calendar.getUTCMonth()+1,0)).getUTCDate();
    const today=period([byDate.get(date)||{}],date,date,1);
    daily.push(today);
    if(day===1){monthIncome=0;monthDays=0;monthSpan=0;}
    monthSpan++;
    if(today.earnings!=null){
      cumulative=round((cumulative??0)+today.earnings);
      cumulativeDays++;
      monthIncome=round(monthIncome+today.earnings);
      monthDays++;
    }
    const reached=cumulative>=TARGET;
    hit=reached?(hit||date):null;
    const remaining=cumulative==null?null:round(Math.max(0,TARGET-cumulative));

    // Each estimate uses only the most recent 30 calendar days through this
    // date. A missing report has no weight, an explicit zero has full weight.
    const window=daily.slice(-30);
    const observed=window.filter(d=>d.earnings!=null);
    const income=round(observed.reduce((s,d)=>s+d.earnings,0));
    const rollingDays=observed.length;
    const pace=rollingDays?income/rollingDays:null;
    const forecast=pace==null?null:Math.max(0,pace);
    const snapshot={rollingDays,rollingSpan:window.length,pace,
      forecast30:forecast==null?null:round(30*forecast),
      monthForecast:monthDays?round(monthIncome+(monthLength-day)*(forecast??0)):null,
      monthDays,monthSpan,cumulative,cumulativeDays,elapsedDays:daily.length,remaining,reached,
      eta:hit||estimatedDay(t,remaining,income,rollingDays),
      provisional:rollingDays<7||cumulativeDays<daily.length};
    Object.assign(today,snapshot);
    if(calendar.getUTCDay()===0)weekly.push({...period(daily.slice(-7),iso(t-6*DAY),date,7),...snapshot});
    if(day===monthLength)monthly.push({...period(daily.slice(-day),date.slice(0,8)+'01',date,day),...snapshot});
  }
  return {daily,weekly,monthly};
}
