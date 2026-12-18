// Account estimates in USD. Only the current month's unfinalized earnings
// belong on top of the unpaid balance. The rolling report supplies a rate.
const DAY=86400000,KST=9*3600000,TARGET=100,SCALE=1e9;
const money=n=>Math.round(n*SCALE)/SCALE;
const validAmount=n=>Number.isFinite(n)&&Math.abs(n)<1e9;
const iso=ms=>new Date(ms).toISOString().slice(0,10);

function paymentWindow(date,nextMonth){
  if(!date)return {paymentStart:null,paymentEnd:null};
  const [year,month]=date.split('-').map(Number);
  const time=Date.UTC(year,month-1+Number(nextMonth),21);
  if(time>Date.parse('9999-12-21'))return {paymentStart:null,paymentEnd:null};
  return {paymentStart:iso(time),paymentEnd:iso(time+5*DAY)};
}

export function buildPayout(snapshot){
  const {fetched,currency,date,balance,monthToDate,rollingTotal,reportedDays}=snapshot;
  if(currency!=='USD'||!Number.isSafeInteger(fetched)||fetched<0||
    fetched+KST>Date.parse('9999-12-31T23:59:59.999Z')||iso(fetched+KST)!==date||
    !validAmount(balance)||Math.round(balance*100)/100!==balance||
    !Number.isInteger(reportedDays)||reportedDays<0||reportedDays>30||
    (reportedDays===0?rollingTotal!==null:!validAmount(rollingTotal))||
    (monthToDate!==null&&!validAmount(monthToDate))){
    throw new Error('계정 잔액과 수익 보고서의 날짜·통화·금액을 확인해 주세요.');
  }
  const today=Date.parse(date),day=new Date(today).getUTCDate();
  if(day===1&&monthToDate!=null&&monthToDate!==0)throw new Error('매월 1일에는 마감된 이번 달 수익이 없습니다.');
  const current=day===1?0:monthToDate;
  const projected=current==null?null:money(balance+current);
  const confirmed=balance>=TARGET,reached=confirmed||projected>=TARGET;
  const remaining=reached?0:projected==null?null:money(TARGET-projected);
  // Use the full 30-day calendar, including days without reported activity.
  const pace=rollingTotal==null?null:rollingTotal/30;
  const forecast30=rollingTotal==null?null:Math.max(0,rollingTotal);
  let eta=null;
  if(!confirmed&&reached){
    // The total through yesterday establishes an upper bound, not the crossing date.
    eta=iso(today-DAY);
  }else if(!reached&&remaining!=null&&pace>0){
    const days=Math.ceil(Math.round(remaining*SCALE)*30/Math.round(rollingTotal*SCALE));
    const time=today+(days-1)*DAY;
    if(time<=Date.parse('9999-12-31'))eta=iso(time);
  }
  // https://support.google.com/adsense/answer/7164703?hl=ko
  // Eligibility is checked on the 20th. During processing the status must
  // be checked directly. On days 1–5 the last month may still be finalizing.
  return {projected,remaining,pace,forecast30,eta,confirmed,reached,
    partial:reportedDays<30,finalizing:day<=5,checkCycle:confirmed&&day>=21&&day<=26,
    ...paymentWindow(confirmed?date:eta,!confirmed||day>26)};
}
