// Shared editorial classification for home search and generated topic pages.
(function(root) {
  const traditional = new Set(['k-deogon-princess','k-deogon-princess-classic','k-myungwon-jaemin4','k-yisunshin','k-chusalove','k-chosun-gungseo','k-yeongjuseonbi','k-jeonju-wanpanbon-gak','k-jeonju-wanpanbon-sun','k-yydimibang','k-js-arirang-ppuri','k-js-arirang-hon','k-js-arirang','k-jejuhallasan']);
  const strong = new Set(['dokdo','east-sea-dokdo','yeon-sung','kirang-haerang','k-mapohongdaefreedom','k-makgeolli','k-kccahnjunggeun','k-sumunjang-title','k-inje-haneulnaerin']);
  const groups = [
    {slug:'traditional-calligraphy-fonts',name:'전통 서예·궁서',terms:['서예','서예체','전통서예','궁서','궁서체']},
    {slug:'emotional-calligraphy-fonts',name:'감성 캘리그라피',terms:['감성캘리','감성캘리그라피','감성캘리그래피']},
    {slug:'bold-brush-fonts',name:'강한 붓글씨·제목용',terms:['강한붓글씨','붓글씨제목','제목용붓글씨']}
  ];
  const allTerms = ['캘리','캘리그라피','캘리그래피','붓','붓글씨','붓펜','calligraphy'];
  function group(f) {
    if (f.id === 'k-sumunjang-body') return null; // 본문용 고딕: 전통 태그만으로 붓글씨로 분류하지 않음
    if (traditional.has(f.id)) return groups[0];
    if (strong.has(f.id)) return groups[2];
    return (f.tags || []).some(t => /캘리|붓|육필|전통/.test(t)) ? groups[1] : null;
  }
  const normalize = q => String(q).toLowerCase().replace(/\s/g,'').replace(/^(상업용)?무료/,'').replace(/(무료)?(폰트|글꼴)$/,'');
  function matches(f,q) { const g=group(f), key=normalize(q); return !!g && (allTerms.includes(key) || g.terms.includes(key)); }
  function hanja(f,coverage) { const c=coverage && coverage[f.id]; const v=c && typeof c.hanja==='boolean' ? c.hanja : f.hanja; return v===true ? '한자 지원' : v===false ? '한자 지원 제한' : '한자 미확인'; }
  const note='한자 지원은 확인한 폰트 파일의 실제 한자 50자 이상 기준입니다. 지원 제한은 미수록 또는 50자 미만이며, 지원 표시도 모든 한자를 보장하지 않습니다. 사용할 문장을 미리보기로 확인하세요.';
  // 비슷한 분위기: 사람이 정리한 분류·모양 태그·분위기·용도 태그가 겹치는 정도로 고름(모양 측정값은 동점일 때만 참고)
  const LOOK_TAGS = new Set(["레트로", "붓", "붓펜", "붓글씨", "캘리", "둥근", "가는", "굵은", "초강조", "좁은", "장식", "기하학", "손글씨", "펜글씨", "분필", "육필", "귀여운", "전통", "부드러운", "개성", "간판"]);
  function similar(f, k, FONTS, metrics = {}) {
    const tg = new Set(f.tags || []), md = new Set(f.mood || []), byHolder = {};
    const m = metrics[f.id];
    return FONTS.filter((x) => x.id !== f.id && !x.intro).map((x) => {
      const why = [];
      let sc = x.category === f.category ? 3 : 0;
      (x.tags || []).forEach((t) => { if (tg.has(t)) { sc += LOOK_TAGS.has(t) ? 2 : 1; why.push((LOOK_TAGS.has(t) ? 0 : 1) + "#" + t); } });
      (x.mood || []).forEach((t) => { if (md.has(t)) { sc += 1.5; why.push("2" + t); } });
      const n = metrics[x.id];
      const tie = m && n ? Math.hypot(n.density - m.density, (n.width - m.width) / 2) : 1;
      return { x, sc, tie, why: why.sort().map((w) => w.slice(1)) };
    }).filter((r) => r.why.length >= 2)
      .sort((p, q) => q.sc - p.sc || p.tie - q.tie || (q.x.pop || 0) - (p.x.pop || 0))
      .filter((r) => { const h = r.x.holder || r.x.designer; byHolder[h] = (byHolder[h] || 0) + 1; return byHolder[h] <= 1; })
      .slice(0, k);
  }
  const api={groups,group,matches,hanja,note,similar};
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.FontTaxonomy=api;
})(typeof globalThis!=='undefined'?globalThis:this);
