import {FEED_VARIANTS} from './feed-experiment.js?v=693b9176a1';
import {buildTrial,trialPeriods} from './feed-watch.js?v=55a9af00be';
import {todayIn} from './adsense-report.js?v=95f4a5415f';

const revision = 1797519366809;
const zone = 'Asia/Seoul';
const current = s => s?.revision === revision && s.feedMode === 'compare' && s.feedModeSince === revision;
const label = id => FEED_VARIANTS.find(v=>v.id===id)?.label;
const stamp = ms => new Intl.DateTimeFormat('ko-KR',{timeZone:zone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
const num = n => n.toLocaleString('ko-KR');
const html = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = day => day.replace(/-/g,'.');
const amount = n => n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:6});
const ids = FEED_VARIANTS.map(v=>v.id);
const same = (a,b) => a && b && a.end===b.end && a.leader===b.leader && a.ready===b.ready && ids.every(id=>a.progress[id]===b.progress[id]);

function group(title,format,summary,live) {
  const lines = FEED_VARIANTS.filter(v=>v.format===format).map(({id,interval})=>{
    const n = summary?.progress[id], row = live?.rows.find(r=>r.id===id);
    const win = summary?.leader === id;
    const progress = n==null ? '집계 대기' : num(n/10)+'%';
    const requests = n==null ? '' : n===1000 ? (row ? num(row.requests)+'건' : '달성') : num(1000-n)+'건 남음';
    const value = n==null ? '<span class="fw-no-bar"></span>' :
      '<progress max="1000" value="'+n+'" aria-label="'+title+' '+interval+'개 간격 요청 달성률" aria-valuetext="'+progress+'"></progress>';
    const extra = !live ? '' : '<span class="fw-value">'+(row?.coverage==null?'—':num(Math.round(row.coverage*10000)/100)+'%')+'</span><span class="fw-value">'+(row?.earnings==null?'—':amount(row.earnings))+'</span>';
    return '<li class="fw-line'+(win?' fw-win':'')+'"><b>'+interval+'개'+(win?'<span class="fw-star" aria-label="선정 후보">★</span>':'')+'</b><span class="fw-meter">'+value+'<span>'+progress+'</span></span><span class="fw-remaining">'+requests+'</span>'+extra+'</li>';
  }).join('');
  return '<div class="fw-group"><h4>'+title+'</h4><div class="fw-line fw-head"><span>간격</span><span>요청 달성률</span><span>목표 1,000건</span>'+
    (live?'<span>배정률</span><span>예상 수익</span>':'')+'</div><ul>'+lines+'</ul></div>';
}

export function overview(settings,live,now=Date.now()) {
  const stored = settings?.feedWatch, applied = stored?.appliedAt;
  const running = current(settings), untouched = !settings;
  const summary = running && live ? live : stored;
  const fixed = label(settings?.feedMode);
  const today = todayIn(zone,now);
  const end = summary?.end;
  const days = Math.floor((Date.parse(today)-Date.parse('2026-12-18'))/86400000);
  const elapsed = !running && end ? Math.max(0,1+(Date.parse(end)-Date.parse('2026-12-18'))/86400000) : days;
  const complete = Math.max(0,Math.min(14,elapsed));
  const counts = Object.values(summary?.progress||{}).filter(n=>n!=null);
  const done = counts.filter(n=>n===1000).length;
  const name = label(summary?.leader);
  const overdue = running && !live && (now-(stored?.checkedAt||Date.parse('2026-12-17T14:00:00+09:00'))>26*3600e3);
  const stage = untouched ? '설정 확인 중' : applied ? '자동 적용 완료' : !running ? '설정 변경으로 중단' :
    overdue ? '점검 기록 확인 필요' : summary?.ready ? '적용 조건 충족' : days>=14 ? '추가 관찰 중' : days<0 ? '시작 전' : '균등 비교 중';
  const timeLabel = days<0||(!running && !end) ? '—' : running && elapsed<14 ? (elapsed+1)+'일차' : complete+'일 완료';
  const status = applied ? label(stored.leader) : running ? (summary?.ready?'최종 확인 대기':'조건 충족 대기') : untouched?'확인 중':'자동 적용 안 됨';
  const detail = applied ? stamp(applied)+' 적용'+(settings.feedMode!==stored.leader?' · 현재 '+(fixed||'설정 변경'):'') :
    !running ? (untouched?'':'현재 '+(fixed||(settings.feedMode==='compare'?'새 비교 설정':'메뉴별 설정'))) :
    days<14 ? '2027.01.01 첫 판정' : '6개 모두 달성 후 한 번 적용';
  const hint = untouched?'저장된 광고 설정을 확인하고 있습니다.':applied?'적용 당시의 비교 결과입니다. 이후 실적은 기간별 상세 조회에서 확인하세요.':
    !running?'실험 시작 후 운영 설정이 변경되어 이 실험은 종료됐습니다.':
    overdue?'최근 점검 기록이 없습니다. 예약 기기의 실행 상태와 Google 연결을 확인하세요.':live ? live.reason : stored ? '마지막 점검 기준입니다. Google을 연결하면 최신 배정률과 예상 수익을 함께 볼 수 있습니다.' :
    '첫 점검 전입니다. Google을 연결하면 현재까지 집계된 실적을 볼 수 있습니다.';
  const calendar = Array.from({length:14},(_,i)=>'<i class="'+(i<complete?'past':running&&i===complete?'today':'')+'"></i>').join('');
  return '<div class="fw-top"><div><span class="fw-badge">'+stage+'</span><h3 id="fwTitle">피드 광고 2주 모니터링</h3></div><small>2026.12.18 – 12.31 · 매일 14시 점검 (한국 시간)</small></div>'+
    '<div class="fw-summary"><div><span>관찰 기간</span><strong>'+timeLabel+' <small>/ 14일</small></strong><div class="fw-days" aria-label="'+complete+'일 완료">'+calendar+'</div></div>'+
    '<div><span>1,000건 달성</span><strong>'+(counts.length?done:'—')+' <small>/ 6개 조합</small></strong><small>'+(counts.length===6?(done===6?'모든 조합 달성':'미달 '+(6-done)+'개 · 최대 '+num(1000-Math.min(...counts))+'건 부족'):counts.length+'개 집계 · '+(6-counts.length)+'개 대기')+'</small></div>'+
    '<div><span>'+(running?'현재 유리한 조합':'마지막 비교 1위')+'</span><strong>'+(name||'판단 대기')+'</strong><small>'+(name?(summary.ready?'선정 기준 충족':'잠정 1위 · 표본 수집 중'):'6개 조합의 실적이 필요합니다')+'</small></div>'+
    '<div><span>자동 적용 결과</span><strong>'+status+'</strong><small>'+detail+'</small></div></div>'+
    '<div class="fw-groups'+(live?' fw-detail':'')+'">'+group('인피드','native',summary,live)+group('반응형 디스플레이','display',summary,live)+'</div>'+
    '<p class="fw-reason">'+html(hint)+'</p><div class="fw-time">'+(end?'집계 기간 2026.12.18 – '+when(end)+(end==='2026-12-18'&&today===end?' (오늘 집계 중)':'')+' · ':'')+
    (live?'조회 시각 '+stamp(live.fetched)+' · ':'')+(stored?'마지막 기록 '+stamp(stored.checkedAt):'점검 기록 없음')+'</div>';
}

// The scheduled browser run uses the same admin session and report as the operator.
// No write on page load, connection or refresh. Send only a compact progress summary.
export function mountFeedWatch(root,call,guard) {
  const scheduled = new URLSearchParams(location.search).get('feed-watch')==='scheduled';
  let settings=null, live=null, busy=false, connected=false, writing=false, actions=null;
  root.innerHTML=`<div class="fw-overview"></div>
    <div class="fw-foot"><details><summary>선정 기준</summary><p>14일이 지나고 각 조합의 요청이 1,000건 이상이면 예상 총수익 1위의 95% 이상인 조합 중 배정률이 가장 높은 조합을 선택합니다. 동률이면 수익이 높은 순, 간격이 긴 순, 인피드 순으로 정합니다. 표본이 부족하면 매일 누적해서 다시 비교합니다.</p>
    <p>첫날에는 당일, 이후에는 어제까지의 Google 집계를 사용합니다. 점검은 예약된 기기에서 실행합니다. 관리자에는 마지막 달성률과 선정·적용 상태만 기록하며, Google 토큰이나 수익은 저장하지 않습니다.</p></details>
    <button type="button" class="btn sm" data-fw="refresh" disabled>Google 실적 연결</button></div>
    <div class="fw-job" hidden><button type="button" class="btn sm ghost" data-fw="record">점검 요약 기록</button><button type="button" class="btn sm" data-fw="apply" hidden>자동 선정 결과 적용</button></div>
    <div class="fw-message" role="status" aria-live="polite"></div>`;
  const $ = selector=>root.querySelector(selector);
  const refresh=$('[data-fw=refresh]'), record=$('[data-fw=record]'), apply=$('[data-fw=apply]');
  const message=text=>$('.fw-message').textContent=text;
  function controls(){
    const active=current(settings);
    refresh.hidden=!active;
    refresh.textContent=connected?'피드 실적 새로고침':'Google 실적 연결';
    refresh.disabled=busy||writing||!actions;
    $('.fw-job').hidden=!scheduled||!active||!connected;
    record.disabled=busy||writing||!live;
    apply.hidden=!live?.ready||!same(settings?.feedWatch,live);
    apply.disabled=record.disabled||apply.hidden;
  }
  function paint(){
    $('.fw-overview').innerHTML=overview(settings,live);
    controls();
  }
  refresh.addEventListener('click',()=>connected?actions.refresh():actions.connect());
  async function post(action) {
    if(!scheduled||busy||writing||!current(settings)||!live||!connected)return;
    if(!guard.clean())return message('운영 설정에 변경 사항이 있어 점검을 중지했습니다.');
    if(Date.now()-live.fetched>300000||live.end!==trialPeriods().at(-1)?.end)return message('피드 실적을 새로고침해 주세요.');
    if(action==='apply'&&(!live.ready||!same(settings.feedWatch,live)))return;
    const {end,leader,progress,ready}=live;
    writing=true;controls();message('확인 중…');
    try{
      const result=await call('feed-watch',{action,expectedRevision:revision,end,progress,leader,ready});
      if(!same(result.feedWatch,live))throw new Error('저장 결과를 확인해 주세요.');
      if(action==='apply'){
        if(!result.feedWatch.appliedAt||result.feedMode!==leader)throw new Error('적용 상태를 다시 확인해 주세요.');
        guard.accept(result);
        message('자동 선정 결과를 적용했습니다.');
      }else{
        settings=result;
        message('점검 요약을 기록했습니다.');
      }
    }catch(e){message('점검 저장 확인 필요 · '+e.message);}
    finally{writing=false;paint();}
  }
  record.addEventListener('click',()=>post('record'));
  apply.addEventListener('click',()=>post('apply'));
  paint();
  return {
    bind(callbacks){actions=callbacks;controls();},
    settings(value){
      if(settings?.revision!==value.revision)live=null;
      settings=value;message('');paint();
    },
    lock(locked,hasToken){busy=locked;connected=hasToken;controls();},
    clear(reason=''){live=null;message(reason);paint();},
    async query(value,metadata,fetchPeriod,signal,force=false,match=null){
      this.settings(value);
      if(!current(value))return;
      const now=Date.now(), windows=trialPeriods(now);
      if(!windows.length)return;
      if(!force&&live?.end===windows.at(-1).end&&now-live.fetched<300000)return;
      this.clear('피드 비교 기간의 Google 실적을 확인하고 있습니다…');
      const reports=[];
      for(const {start,end} of windows){
        const hit=match?.range.start===start&&match.range.end===end;
        reports.push(hit?match.report:await fetchPeriod(start,end));
        if(signal.aborted||!current(settings))return;
      }
      const model=buildTrial(reports,value,metadata.units,metadata.timeZone,now);
      if(model.invalid){this.clear('피드 실적 · '+model.reason);return;}
      live={...model,fetched:match?.cached?match.fetched:now};
      message('');paint();
    }
  };
}
