import {amount,buildRevenue,costIndex,withCosts} from './ad-revenue.js?v=ff4b5f5024';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>n==null?'—':n.toLocaleString('ko-KR');
const short=day=>day.slice(5).replace('-','.');
const label=p=>p.start===p.end?p.start.replaceAll('-','.'):p.start.replaceAll('-','.')+' – '+(p.start.slice(0,4)===p.end.slice(0,4)?short(p.end):p.end.replaceAll('-','.'));
const coverage=p=>!p.reported?'집계 없음':p.reported===p.count?'':p.reported+'/'+p.count+'일 집계';
const modes={day:'일간',week:'주간',month:'월간'};
const arrow='<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>';

export function mountRevenue(root,call){
  const $=selector=>root.querySelector(selector);
  let model,costs,generation=0,mode='day',offset=0,points=[],selected=0,saving=false;
  const narrow=window.matchMedia('(max-width:640px)');
  const money=n=>amount(n,model.currency);
  const expenseText=n=>n==null?(costs?'미입력':'—'):money(n);
  function clear(message=''){
    ++generation;model=costs=null;points=[];offset=0;saving=false;
    root.textContent=message;root.hidden=!message;
  }
  function cards(){
    const {month,cards,currency}=model;
    $('#rvCards').innerHTML=[...cards,month].map((p,i)=>{
      const {cost,net}=withCosts(p,costs);
      const trend=i===3?label(p)+(coverage(p)?" · "+coverage(p):""):p.delta==null?(coverage(p)||'직전 기간 자료 부족'):
        (p.delta===0?'변동 없음':(p.delta>0?'▲ +':'▼ ')+money(p.delta))+' · 이전 '+p.count+'일 대비';
      return `<div class="rv-stat"><span>${i===3?'월 누적':'최근 '+p.count+'일'} 예상 수익</span>
        <strong>${money(p.earnings)} <small>${currency}</small></strong>
        <span class="${p.delta>0?'rv-up':p.delta<0?'rv-down':''}">${trend}</span>
        <div class="rv-pair"><span>운영비</span><b>${expenseText(cost)}</b><span>비용 차감 후</span><b>${money(net)}</b></div></div>`;
    }).join('');
  }
  function select(i){
    selected=i;
    const p=points[i],{cost,net}=withCosts(p,costs);
    $('#rvDate').textContent=label(p);
    $('#rvSelected').innerHTML=[coverage(p),'예상 수익 '+money(p.earnings)+' '+model.currency,'노출 '+num(p.impressions),'운영비 '+expenseText(cost),'차감 후 '+money(net)].filter(Boolean).map(v=>'<span>'+esc(v)+'</span>').join('');
    $('#rvChart').querySelectorAll('button').forEach((el,j)=>{
      el.setAttribute('aria-pressed',String(i===j));el.tabIndex=i===j?0:-1;
    });
    $('#rvRows').innerHTML=model.positions(p).map(g=>{
      const units=/^unmapped:/.test(g.key)?'<small>'+esc(g.units[0].name||g.units[0].id)+'</small>':'';
      const titles=['노출수','클릭수','노출 RPM','예상 수익'];
      const cells=g.records?[num(g.impressions),num(g.clicks),money(g.rpm),money(g.earnings)]:Array(4).fill('—');
      return '<tr><th scope="row">'+esc(g.label)+units+'</th>'+cells.map((v,i)=>'<td><span aria-hidden="true">'+titles[i]+'</span>'+v+'</td>').join('')+'</tr>';
    }).join('');
  }
  const pageSize=()=>mode==='month'?6:mode==='week'?(narrow.matches?6:12):(narrow.matches?7:21);
  function plot(){
    if(!model)return;
    const all=model.series(mode),size=pageSize();
    offset=Math.min(offset,Math.floor((all.length-1)/size)*size);
    const end=all.length-offset;
    points=all.slice(Math.max(0,end-size),end);
    $('#rvPrev').disabled=end<=size;$('#rvNext').disabled=!offset;
    $('#rvRange').textContent=label({start:points[0].start,end:points.at(-1).end});
    root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
    const low=Math.min(0,...points.map(p=>p.earnings)),high=Math.max(0,...points.map(p=>p.earnings));
    const maxViews=Math.max(0,...points.map(p=>p.impressions));
    const y=n=>92-83*(n-low)/(high-low||1);
    let line='';
    const buttons=points.map((p,i)=>{
      const x=100*(i+.5)/points.length,top=y(p.earnings);
      if(p.reported)line+=(points[i-1]?.reported?'L':'M')+x+','+top+' ';
      const tip=[label(p),'예상 수익 '+money(p.earnings)+' '+model.currency,'노출 '+num(p.impressions),'클릭 '+num(p.clicks),coverage(p)].filter(Boolean);
      const tick=mode==='month'?Number(p.start.slice(5,7))+'월':mode==='week'||narrow.matches||!i||p.start.endsWith('-01')?short(p.start):Number(p.start.slice(8));
      return `<button type="button" class="rv-point" aria-label="${tip.join(', ')}" data-index="${i}" style="--height:${83*(p.impressions||0)/(maxViews||1)}%;--y:${top}%">
        ${p.reported?'<i></i><b></b>':'<span class="rv-missing">—</span>'}<span class="rv-tick">${tick}</span>
        <span class="rv-tip" aria-hidden="true" style="--shift:${narrow.matches?(-x)+'%':x<20?'0':x>80?'-100%':'-50%'}">${tip.join('<br>')}</span></button>`;
    }).join('');
    $('#rvChart').innerHTML=`<div class="rv-max"><span>${points.some(p=>p.reported)?money(high):"—"} ${model.currency}</span><span>${points.some(p=>p.reported)?num(maxViews):"—"}회</span></div>
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 9H100M0 29.75H100M0 50.5H100M0 71.25H100M0 92H100" fill="none" stroke="var(--rv-line)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>
        ${low<0?'<path d="M0 '+y(0)+'H100" stroke="var(--rv-ink)" vector-effect="non-scaling-stroke"/>':''}
        <path d="${line}" stroke="var(--rv-blue)" stroke-width="2.5" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>${buttons}`;
    if(!points.some(p=>p.reported))$('#rvChart').insertAdjacentHTML('beforeend','<span class="rv-empty">이 기간에 보고된 실적이 없습니다.</span>');
    select(points.length-1);
  }
  narrow.addEventListener('change',()=>{offset=0;plot();});
  function fillCost(){
    const item=costs?.get($('#rvDay').value);
    $('#rvAmount').value=item?.amount||'';
    $('#rvRemove').hidden=!item;
    $('#rvSave').textContent=item?'운영비 수정':'운영비 저장';
    $('#rvFeedback').textContent='';
  }
  function refreshCosts(){
    cards();select(selected);
    $('#rvCostFields').disabled=!costs||saving;
    $('#rvEntries').innerHTML=costs?[...costs.values()].sort((a,b)=>b.date.localeCompare(a.date)).map(item=>
      '<button type="button" data-edit="'+item.date+'">'+item.date+'<b>'+money(Number(item.amount))+' '+model.currency+'</b></button>').join(''):'';
  }
  async function loadCosts(){
    const run=generation;
    const {currency,range:{start,end}}=model;
    $('#rvCostInfo').textContent='운영비 조회 중…';
    $('#rvRetry').hidden=true;$('#rvCostFields').disabled=true;
    try{
      const result=await call('ad-costs?'+new URLSearchParams({currency,start,end}));
      if(run!==generation)return;
      costs=costIndex(result.items,model.range);
      $('#rvCostInfo').textContent=costs.size?'입력 '+num(costs.size)+'일':'입력 내역 없음';
      refreshCosts();fillCost();
    }catch(e){
      if(run!==generation)return;
      $('#rvCostInfo').textContent='운영비 조회 실패 · '+e.message;$('#rvRetry').hidden=false;
    }
  }
  async function saveCost(remove){
    if(!model||!costs||saving)return;
    const date=$('#rvDay').value,old=costs.get(date),amount=remove?null:$('#rvAmount').value.trim();
    if(remove&&(!old||!confirm(date+' 운영비 '+old.amount+' '+model.currency+'를 삭제할까요?')))return;
    const run=generation;
    saving=true;$('#rvCostFields').disabled=true;
    $('#rvFeedback').textContent='저장 중…';
    try{
      const {item}=await call('ad-costs',{currency:model.currency,date,amount,updated:old?.updated||0});
      if(run!==generation)return;
      if(remove&&item!==null||!remove&&item?.date!==date)throw new Error('저장 결과를 다시 확인해 주세요.');
      if(remove)costs.delete(date);
      else costs.set(date,costIndex([item],model.range).get(date));
      refreshCosts();fillCost();
      $('#rvCostInfo').textContent='입력 '+num(costs.size)+'일';
      $('#rvFeedback').textContent=date+(remove?' 운영비를 삭제했습니다.':' 운영비를 저장했습니다.');
    }catch(e){
      if(run!==generation)return;
      $('#rvFeedback').textContent=e.message;$('#rvRetry').hidden=false;
    }finally{
      if(run===generation){saving=false;$('#rvCostFields').disabled=false;}
    }
  }
  function render({report,mapping,range,zone,fetched}){
    clear();
    model=buildRevenue(report,mapping,range);
    const stamp=new Intl.DateTimeFormat('ko-KR',{timeZone:zone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(fetched);
    root.hidden=false;
    root.innerHTML=`
      <div class="rv-row rv-title"><h4>렛섬 예상 수익</h4><span>${range.end}까지 · ${esc(zone)} · ${esc(stamp)} 조회</span></div>
      <div id="rvCards"></div>
      <details class="rv-cost"><summary>운영비 관리 <span id="rvCostInfo"></span></summary>
        <p>날짜별 렛섬 운영비 합계를 보고서 통화(${model.currency})로 직접 입력하세요. 입력한 금액만 차감하며, 비용을 입력하지 않은 기간은 차감액을 계산하지 않습니다.</p>
        <form id="rvForm" autocomplete="off"><fieldset id="rvCostFields" disabled>
          <label>지출일<input type="date" id="rvDay" required min="${range.start}" max="${range.end}" value="${range.end}"></label>
          <label>하루 합계 (${model.currency})<input type="text" id="rvAmount" inputmode="decimal" pattern="(0|[1-9][0-9]{0,8})([.][0-9]{1,4})?" required maxlength="14" title="0 이상, 정수 9자리와 소수 4자리까지" placeholder="0.00"></label>
          <button class="btn sm" type="submit" id="rvSave">운영비 저장</button><button id="rvRemove" type="button" hidden>삭제</button>
          <div id="rvEntries"></div>
        </fieldset></form><span role="status" id="rvFeedback"></span><button type="button" id="rvRetry" hidden>운영비 다시 조회</button>
        <p>입력 기간은 ${range.start}부터 ${range.end}까지입니다. 입력한 운영비는 관리자 전용으로 저장됩니다. 사이트별 일별 광고 합계는 수익 전망에 저장됩니다. Google 토큰과 보고서 원문은 저장하지 않습니다.</p>
      </details>
      <div class="rv-panel">
        <div class="rv-row"><div class="rv-heading"><h4 id="rvDate"></h4><span class="rv-legend">예상 수익</span><span class="rv-legend bars">노출수</span></div>
          <div class="rv-modes" role="group" aria-label="수익 집계 단위">${Object.entries(modes).map(([key,value])=>'<button type="button" data-mode="'+key+'">'+value+'</button>').join('')}</div></div>
        <div id="rvChart" role="group" aria-label="기간별 예상 수익과 노출수. 방향키로 선택"></div>
        <div class="rv-nav"><button id="rvPrev" type="button" aria-label="이전 기간">${arrow}</button><span id="rvRange"></span><button id="rvNext" type="button" aria-label="다음 기간">${arrow}</button></div>
        <div class="rv-selection" id="rvSelected" role="status"></div>
        <div class="rv-scroll" role="region" aria-label="선택 기간 광고 위치별 통계" tabindex="0">
          <table><thead><tr><th scope="col">광고 위치</th><th scope="col">노출수</th><th scope="col">클릭수</th><th scope="col">노출 RPM</th><th scope="col">예상 수익 (${model.currency})</th></tr></thead><tbody id="rvRows"></tbody></table>
        </div>
        <p>그래프에서 날짜를 선택하면 해당 기간의 실적을 볼 수 있습니다. 공유 광고 단위는 한 번만 합산합니다. 노출 RPM은 노출 1,000회당 예상 수익입니다.</p>
      </div>
      <p class="rv-caption">어제까지 보고된 날짜만 합산합니다. 빠진 날짜는 —로 표시하며, 비교 기간에 빠진 날이 있으면 증감을 표시하지 않습니다. 계정 전체 잔액과 최종 지급액은 포함하지 않습니다.</p>
      ${model.warnings.length?'<p class="aa-hint">'+esc(model.warnings.join(' '))+'</p>':''}`;
    root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;offset=0;plot();});
    $('#rvPrev').onclick=()=>{offset+=points.length;plot();};
    $('#rvNext').onclick=()=>{offset=Math.max(0,offset-pageSize());plot();};
    $('#rvChart').onclick=e=>{
      const button=e.target.closest('[data-index]');if(button)select(Number(button.dataset.index));
    };
    $('#rvChart').onkeydown=e=>{
      const next={ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:points.length-1}[e.key];
      if(next==null)return;
      e.preventDefault();select(Math.max(0,Math.min(points.length-1,next)));
      $('#rvChart [aria-pressed=true]').focus({preventScroll:true});
    };
    $('#rvDay').onchange=fillCost;
    $('#rvEntries').onclick=e=>{
      const b=e.target.closest('[data-edit]');if(!b)return;
      $('#rvDay').value=b.dataset.edit;fillCost();$('#rvAmount').focus();
    };
    $('#rvForm').onsubmit=e=>{e.preventDefault();saveCost(false);};
    $('#rvRemove').onclick=()=>saveCost(true);
    $('#rvRetry').onclick=loadCosts;
    cards();plot();loadCosts();
  }
  return {clear,render,get saving(){return saving;}};
}
