// Operational review rules, not a statistical significance test or an ad experiment.
import {aggregate, positionMap, todayIn, shiftDay} from './adsense-report.js?v=95f4a5415f';

export const OBSERVATION = Object.freeze({
  start:'2026-12-06', end:'2026-12-19', timeZone:'Asia/Seoul',
  interim:'2026-12-14', review:'2026-12-21',
  minWeeklyImpressions:1000, minWeeklyReportedDays:5, rpmDrop:0.20, noRowsReviewDays:3
});
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
export function observationSchedule(now=Date.now()) {
  const today=todayIn(OBSERVATION.timeZone,now),yesterday=shiftDay(today,-1);
  const completed=Math.max(0,Math.min(14,days(OBSERVATION.start,yesterday)));
  const pending=today<OBSERVATION.start;
  return {today,completed,remaining:14-completed,percent:completed/14*100,
    phase:pending?'pending':completed<14?'running':'complete',
    reference:pending,
    range:pending?{start:today,end:today}:completed?{start:OBSERVATION.start,end:shiftDay(OBSERVATION.start,completed-1)}:null,
    week1:{start:OBSERVATION.start,end:shiftDay(OBSERVATION.start,6)},
    week2:{start:shiftDay(OBSERVATION.start,7),end:OBSERVATION.end}};
}
export function observationRequest(timeZone,now=Date.now()) {
  if(timeZone!==OBSERVATION.timeZone)throw new Error('관찰 기준은 한국 시간입니다. AdSense 계정 시간대가 달라 자동 주간 비교를 보류합니다.');
  return observationSchedule(now).range;
}
const slice=(report,start,end)=>({...report,rows:report.rows.filter(r=>r.date>=start&&r.date<=end)});
function stopped(config,key,feed) {
  if(key.startsWith('feed')){
    const placement=feed?.placements?.[key];
    return !config?.enabled || !feed?.enabled || !placement?.enabled || (!placement.desktop && !placement.mobile);
  }
  const p=config?.placements?.[key];
  return !config?.enabled||!p?.enabled||(['guide','topics','fonts','logos','mascots'].includes(key)&&!p.desktop&&!p.mobile)||(key==='side'&&!p.guide&&!p.topics&&!p.fonts&&!p.logos&&!p.mascots);
}
export function buildObservation(report,settings,units,now=Date.now()) {
  const schedule=observationSchedule(now),mapping=positionMap(settings,units);
  const inRange=schedule.range?slice(report,schedule.range.start,schedule.range.end):{...report,rows:[]};
  const current=aggregate(inRange,mapping);
  const first=aggregate(slice(inRange,schedule.week1.start,schedule.week1.end),mapping);
  const second=aggregate(slice(inRange,schedule.week2.start,schedule.week2.end),mapping);
  const changedDays=[...new Set([settings.updated,...(settings.history||[]).map(h=>h.updated)]
    .filter(v=>v&&Number.isFinite(Number(v))).map(v=>todayIn(OBSERVATION.timeZone,Number(v)))
    .filter(d=>d>=OBSERVATION.start&&d<=OBSERVATION.end&&d<=schedule.today))].sort();
  const warnings=[...(report.warnings||[])];
  if(schedule.range&&((report.start&&report.start!==schedule.range.start)||(report.end&&report.end!==schedule.range.end)))
    warnings.push('Google 응답 기간이 요청 기간과 다릅니다.');
  if(report.rows.some(r=>!schedule.range||r.date<schedule.range.start||r.date>schedule.range.end))
    warnings.push('요청 기간 밖의 집계 행을 제외했습니다.');
  const reportedDays=(group,range)=>new Set(inRange.rows.filter(r=>r.date>=range.start&&r.date<=range.end&&
    (mapping.get(r.unitId)?.key||'unmapped:'+r.unitId)===group.key).map(r=>r.date)).size;
  const positions=current.groups.map(g=>{
    const a=first.groups.find(x=>x.key===g.key),b=second.groups.find(x=>x.key===g.key);
    const firstDays=reportedDays(g,schedule.week1),secondDays=reportedDays(g,schedule.week2);
    const ambiguous=/^(shared|unmapped):/.test(g.key)||g.units.length>1||[...mapping.values()].some(m=>m.owners.length>1&&m.owners.includes(g.key));
    const sufficient=!!(a?.records&&b?.records&&a.impressions>=OBSERVATION.minWeeklyImpressions&&b.impressions>=OBSERVATION.minWeeklyImpressions&&firstDays>=OBSERVATION.minWeeklyReportedDays&&secondDays>=OBSERVATION.minWeeklyReportedDays);
    let state='collecting',label='관찰 중',action='현재 배치를 유지하며 완료된 날짜의 집계를 더 모읍니다.',priority=3,rpmChange=null;
    if(ambiguous){state='mapping';label='단위 확인';action='공유·변경된 광고 단위를 확인하고 위치별 비교에서 분리하세요.';priority=0;}
    else if(g.key.startsWith('experiment:')){label='피드 비교';action='기간별 상세 조회에서 피드 광고 조합별 결과를 확인하세요.';}
    else if(stopped(settings.config,g.key,settings.feed)){state='paused';label='운영 중지';action='저장된 설정에서 꺼져 있습니다. 의도한 중지인지 확인하세요.';priority=4;}
    else if(g.key.startsWith('feed')){state='collecting';label='메뉴별 인피드';action='비교 전용 단위의 실적은 피드 광고 비교에서 별도로 확인하세요.';priority=3;}
    else if(schedule.reference){state='pending';label='시작 전';action='오늘 집계는 참고값입니다. 12월 6일부터 관찰에 포함합니다.';priority=4;}
    else if(warnings.length){state='hold';label='자료 확인';action='보고서 경고와 실제 응답 기간을 확인한 뒤 비교하세요.';priority=0;}
    else if(changedDays.length){state='changed';label='설정 변경';action='관찰 중 설정이 바뀌었습니다. 변경 전후 기간을 나눠 검토하세요.';priority=1;}
    else if(!g.records){state=schedule.completed>=OBSERVATION.noRowsReviewDays?'no_rows':'waiting';label=state==='no_rows'?'노출 확인 필요':'집계 대기';action=state==='no_rows'?'집계 행이 없습니다. 해당 페이지 유입·광고 도달·표시 조건을 확인하세요.':'집계 행이 아직 없습니다. 0회 또는 장애로 판단하지 않습니다.';priority=state==='no_rows'?1:3;}
    else if(schedule.completed<14){state='collecting';label='관찰 중';action='두 주가 끝나기 전에는 주간 증감 판단을 보류합니다.';priority=3;}
    else if(!sufficient||!(a.rpm>0)||b.rpm<0){state='sample';label='표본 부족';action='각 주 1,000회·집계 행 5일과 비교 가능한 수익을 더 모읍니다.';priority=3;}
    else {
      rpmChange=(b.rpm-a.rpm)/a.rpm;
      if(rpmChange<=-OBSERVATION.rpmDrop){state='review';label='RPM 감소 검토';action='같은 위치의 RPM이 20% 이상 감소했습니다. 유입·기기·광고 도달을 먼저 비교하세요.';priority=0;}
      else {state='comparable';label='비교 가능';action='현재 배치를 유지하며 검색·미리보기·다운로드 이용 영향도 함께 확인하세요.';priority=2;}
    }
    return {...g,first:a,second:b,firstDays,secondDays,sufficient,rpmChange,state,statusLabel:label,action,priority};
  });
  return {schedule,current,first,second,positions,changedDays,warnings,
    attention:positions.filter(g=>['mapping','hold','changed','no_rows','review'].includes(g.state)),
    deferred:positions.filter(g=>['pending','waiting','collecting','sample'].includes(g.state)),
    reportedDays:current.days.length};
}
