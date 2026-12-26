// LETSUM — 상업용 무료 한글 폰트 (홈)
// 구조: 전역 컨트롤(문장·크기·굵기) → 필터 → 목록/격자/맥락 보기 → 비교 트레이 → 상세 모달
(function () {
  // Localize browser dialogs without changing user-entered text.
  const alert = message => window.alert(window.LSUI ? LSUI.t(message) : message);
  const confirm = message => window.confirm(window.LSUI ? LSUI.t(message) : message);
  const prompt = (message, value) => window.prompt(window.LSUI ? LSUI.t(message) : message, value);
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const DETAIL_ID = document.body.dataset.fontDetail || "";
  // The detail page embeds only this font's names and character map. Older cached pages
  // keep using the catalogue endpoints until they have the new markup.
  const detailData = (() => {
    if (!DETAIL_ID) return null;
    try { const row=typeof LS_DETAIL !== 'undefined' ? LS_DETAIL : JSON.parse($('#detailPreviewData')?.textContent || 'null'); return row?.id === DETAIL_ID ? row : null; }
    catch (_) { return null; }
  })();
  const LS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const EN = window.LS_LANG === "en"; if (EN) document.documentElement.classList.add("lang-en"); const G1 = EN ? "Aa" : "가"; // /en/ — 영문 폰트 모드(한글 전용 기능: 한글 글자 검사·옛한글·한자 끔)
  // /dingbat/ — 딩벳(기호·아이콘) 모드: 문장 대신 각 폰트의 견본 기호(f.icons·f.sample)를 보여 준다. 한글 전용 기능은 영문처럼 끈다
  const DB = window.LS_LANG === "db"; if (DB) document.documentElement.classList.add("lang-db"); const LAT = EN || DB;
  const g1 = (f) => DB ? ((f.icons || [])[0] || [f.sample || "★"])[0] : G1; // 굵기 견본 한 글자
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  // 한글 전체 이름 목록: HTML부터 숨기고, 관리자가 켠 경우에만 표시한다.
  const koreanDirectory = document.querySelector("[data-korean-font-directory]");
  if (koreanDirectory) {
    fetch("/api/site-display", { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("display settings unavailable"); return r.json(); })
      .then((settings) => { koreanDirectory.hidden = !settings || settings.koreanFontDirectory !== true; })
      .catch(() => { koreanDirectory.hidden = true; });
  }

  // ---------- 폰트 로딩: data.js의 굵기 정보로 Google Fonts 링크 생성 ----------
  // 스타일시트가 도착하기 전에 document.fonts.load를 부르면 폰트가 없는 것으로 판정되므로, 링크 로드를 기다린다
  // Google Fonts는 폰트별 CSS, 직접 연결한 웹폰트는 필요한 파일만 받아 FontFace로 등록한다.
  const isGF = (f) => !f.webfont && !f.intro;
  // 소개 전용(intro): 라이선스상 미리보기 웹폰트를 만들 수 없는 폰트 — 견본 이미지(specimen)가 있으면 그것만, 없으면 안내 상자
  // outline: 브라우저가 웹폰트로 열지 못하는 원본 파일 — 원본 글자 윤곽으로 입력 문장을 그린다(outline-preview.js, 파일 수정 없음)
  const OL_SIZE = { big: [44, 4], ctx: [36, 4], slide: [32, 3] };
  const olWeight = (f) => { const ws = Object.keys(f.outline).map(Number); return ws.includes(400) ? 400 : ws.reduce((a, b) => (Math.abs(b - 400) < Math.abs(a - 400) ? b : a)); };
  const introBox = (f, cls) => griunSpecimen(f, esc) || (f.outline
    ? `<div class="intro-pv ol${cls ? " " + cls : ""}" data-ol-url="${esc(f.outline[olWeight(f)])}" data-ol-text="${esc(state.text || f.name)}" data-ol-name="${esc(f.name)}" data-ol-size="${(OL_SIZE[cls] || [28, 3])[0]}" data-ol-lines="${(OL_SIZE[cls] || [28, 3])[1]}">${f.specimen ? `<img src="${f.specimen}" alt="${esc(f.name)} 견본" loading="lazy">` : ""}<span class="i-cap">원본 폰트 파일로 그린 미리보기 · 입력 문장 적용</span></div>`
    : f.specimen
    ? `<div class="intro-pv${cls ? " " + cls : ""}"><img src="${f.specimen}" alt="${esc(f.name)} 견본" loading="lazy"><span class="i-cap">${f.sourceOnly ? "소스 빌드 견본" : "원본 폰트 견본 이미지"} · 입력 문장 미적용</span></div>`
    : `<div class="intro-pv none${cls ? " " + cls : ""}"><b>${esc(f.name)}</b><span class="i-cap">미리보기 미제공 · 배포처에서 생김새 확인</span></div>`);
  // 출시일 표기: 확인된 정밀도까지만 (2009 → 2009년, 2016-10 → 2016년 10월, 2014-07-15 → 2014.07.15)
  const fmtRel = (d) => !d ? "" : d.length === 4 ? d + "년" : d.length === 7 ? `${d.slice(0, 4)}년 ${+d.slice(5)}월` : d.replace(/-/g, ".");
  // One queue entry per family/file. All weights mapped to one variable font share one face.
  const faceState = {}, faceEntries = new Map(), faceQueue = [], nearFaces = new Set(), visibleFaces = new Set(), googleSheets = new Map();
  let faceActive = 0, faceClock = 0, detailWeights, relatedPreviews, updateFaceMetrics;
  const FACE_MAX = 6, FACE_CACHE_MAX = 96;
  const shownW = (f) => {
    const ws = f.webfont ? Object.keys(f.webfont).map(Number) : f.weights;
    const w = f.id === DETAIL_ID && $('#tW') ? Number($('#tW').value) : state.weight;
    return ws.reduce((p,c) => Math.abs(c-w) < Math.abs(p-w) ? c : p);
  };
  const idOf = (el) => FONTS.find((x) => x.id === el.dataset.id);
  const faceKey = (f, w) => f.id + ':' + (f.webfont ? f.webfont[w] : w);
  const currentFace = f => faceEntries.get(faceKey(f, shownW(f)));
  const isShown = f => f.id === DETAIL_ID || Array.from(visibleFaces).some(el => el.isConnected && el.dataset.id === f.id)
    || document.querySelector('#nbTrack .sp.on')?.dataset.id === f.id;
  const trPreview = s => window.LSUI ? window.LSUI.t(s) : s;
  function showSpecimen(box, id) {
    if (box.querySelector('.fl-specimen') || box.dataset.noSample || navigator.onLine === false) return;
    const img = document.createElement('img');
    img.className = 'fl-specimen'; img.alt = trPreview('고정 견본 · 입력 문장과 선택 굵기는 적용되지 않습니다');
    img.decoding = 'async'; img.hidden = true;
    img.onload = () => { img.hidden = false; };
    img.onerror = () => { img.remove(); box.dataset.noSample = '1'; };
    box.appendChild(img); img.src = '/img/og/' + id + '.png';
  }
  function markFace(id, st) {
    faceState[id] = st;
    document.querySelectorAll('[data-id="' + id + '"]').forEach(el => {
      if (st === 'ok') el.removeAttribute('data-fl'); else el.setAttribute('data-fl', st);
      const media = el.querySelector('.ig-media');
      if (st === 'fail' && media && visibleFaces.has(el)) showSpecimen(media,id);
      else media?.querySelector('.fl-specimen')?.remove();
    });
    if (id !== DETAIL_ID) return;
    const box = $('#previewNotice'), pv = $('#pvBig');
    if (!box || !pv) return;
    const failed = st === 'fail' || st === 'offline';
    pv.hidden = failed; pv.setAttribute('aria-busy',String(st === 'wait' || st === 'slow'));
    box.hidden = !failed && st !== 'slow';
    box.querySelector('button').hidden = !failed;
    box.querySelector('span').textContent = trPreview(st === 'offline' ? '연결을 기다리는 중입니다. 연결되면 자동으로 다시 시도합니다.'
      : st === 'fail' ? '선택한 굵기를 불러오지 못했습니다.' : st === 'slow' ? '글꼴을 불러오는 중입니다.' : '');
    if (st === 'fail' && document.querySelector('meta[property="og:image"][content$="/' + id + '.png"]')) showSpecimen(box,id);
    else box.querySelector('.fl-specimen')?.remove();
  }
  function pinnedFaces() {
    const ids = new Set([...nearFaces].filter(el => el.isConnected).map(el => el.dataset.id));
    const hero = document.querySelector('#nbTrack .sp.on'); if (hero) ids.add(hero.dataset.id);
    if (document.querySelector('#overlay.open')) {
      const id = location.hash.match(/^#f=([\w-]+)/); if (id) ids.add(id[1]);
      document.querySelectorAll('#modalBox [data-open],#modalBox [data-cid],#modalBox [data-did]').forEach(el => ids.add(el.dataset.open || el.dataset.cid || el.dataset.did));
    }
    if (DETAIL_ID) ids.add(DETAIL_ID);
    return ids;
  }
  function trimFaces() {
    if (faceEntries.size <= FACE_CACHE_MAX && googleSheets.size <= 24) return;
    const pinned = pinnedFaces();
    for (const [id, sheet] of [...googleSheets].sort((a,b) => a[1].used - b[1].used)) {
      if (googleSheets.size <= 24) break;
      if (pinned.has(id) || sheet.status === 'loading' || [...faceEntries.values()].some(e=>e.f.id===id && e.status==='loading')) continue;
      sheet.link.remove(); googleSheets.delete(id);
      for (const e of faceEntries.values()) if (e.f.id === id) faceEntries.delete(e.key);
      delete faceState[id];
    }
    let excess = faceEntries.size - FACE_CACHE_MAX;
    for (const e of [...faceEntries.values()].sort((a,b) => a.used - b.used)) {
      if (excess <= 0) break;
      if (pinned.has(e.f.id) || e.status === 'loading' || e.status === 'queued') continue;
      if (e.face) document.fonts.delete(e.face);
      faceEntries.delete(e.key); excess--;
      if (!currentFace(e.f)) delete faceState[e.f.id];
    }
  }
  function ensureGoogleFont(f, priority) {
    // 미리보기는 화면에 보이는 폰트만 폰트별 시트로 받는다(굵기 전부). 한글 목록의 글자 지원 검사는 아래 fontsCssReady(굵기 1개 묶음)를 따로 쓴다.
    let sheet = googleSheets.get(f.id);
    if (sheet?.status === 'failed' && priority) { sheet.link.remove(); googleSheets.delete(f.id); sheet = null; }
    if (sheet) { sheet.used = ++faceClock; return sheet.promise; }
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.dataset.fontPreview = f.id;
    sheet = { link, status:'loading', used:++faceClock };
    sheet.promise = new Promise(resolve => {
      const done = ok => { if (sheet.status !== 'loading') return; clearTimeout(timer); sheet.status = ok ? 'loaded' : 'failed'; resolve(ok); trimFaces(); };
      const timer = setTimeout(() => done(false), 10000);
      link.onload = () => done(true); link.onerror = () => done(false);
    });
    googleSheets.set(f.id, sheet);
    link.href = 'https://fonts.googleapis.com/css2?family=' + f.en.replace(/ /g, '+') + ':wght@' + f.weights.join(';') + '&display=swap';
    document.head.appendChild(link);
    return sheet.promise;
  }
  // Same files already published in the mirror repository. Never send restricted /fonts-hosted/
  // or other vendor URLs to a proxy. Alternatives use the same verified commits.
  function alternatePreview(url) {
    // Only allow these exact upstream WOFF2 files, byte-matched against the release.
    if (url === 'https://raw.githubusercontent.com/foldedpress/bangulmo/c1eb12b499219324d756aa5a29d275ddcc1891b9/web/Bangulmo-Regular.woff2')
      return 'https://cdn.jsdelivr.net/gh/foldedpress/bangulmo@c1eb12b499219324d756aa5a29d275ddcc1891b9/web/Bangulmo-Regular.woff2';
    if (url === 'https://raw.githubusercontent.com/foldedpress/kiunmo/03460b101d46950ecb8673c379f86a0a1d05feaa/web/Kiunmo-Italic.woff2')
      return 'https://cdn.jsdelivr.net/gh/foldedpress/kiunmo@03460b101d46950ecb8673c379f86a0a1d05feaa/web/Kiunmo-Italic.woff2';
    const prefix = 'https://geehg.github.io/letsum-mirror/webfonts/';
    if (url.startsWith(prefix) && /^[a-z0-9-]+\/[\w.-]+\.(?:ttf|otf|woff2?)$/i.test(url.slice(prefix.length)))
      return 'https://raw.githubusercontent.com/geehg/letsum-mirror/main/webfonts/' + url.slice(prefix.length);
    if (url === 'https://raw.githubusercontent.com/Partyb0ssishere/cef-fonts-cjk/f6377c860fad7a466cfd9273649a797ae7a0272d/CEFFontsCJK-Regular.ttf')
      return 'https://cdn.jsdelivr.net/gh/Partyb0ssishere/cef-fonts-cjk@f6377c860fad7a466cfd9273649a797ae7a0272d/CEFFontsCJK-Regular.ttf';
    return '';
  }
  const pendingFiles = new Map();
  function readFont(url, reload, priority) {
    const existing = pendingFiles.get(url);
    if (existing) return existing;
    const ctl = new AbortController();
    // Large CJK originals need more time on mobile. A stalled transfer must release its slot.
    const timeout = setTimeout(() => ctl.abort(), /CEFFontsCJK|\.otf$|\.ttf$/i.test(url) ? 45000 : 16000);
    const immutable = /^https:\/\/fonts\.gstatic\.com\/s\/|\/[0-9a-f]{40}\/|@\d+\.\d+\.\d+\//.test(url);
    const file = fetch(url,{signal:ctl.signal, credentials:'omit', mode:'cors',
      priority:priority ? 'high' : 'low', cache:reload ? 'reload' : immutable || navigator.onLine === false ? 'force-cache' : 'default'})
      .then(r => {
        if (!r.ok) throw Object.assign(new Error(),{reason:r.status >= 500 ? 'http-5xx' : r.status >= 400 ? 'http-4xx' : 'http-other'});
        return r.arrayBuffer();
      }).finally(() => { clearTimeout(timeout); pendingFiles.delete(url); });
    pendingFiles.set(url,file); return file;
  }
  function withDeadline(p) {
    let timer;
    return Promise.race([p,new Promise((_,reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error(), {reason:'load-timeout',name:'AbortError'})),16000);
    })]).finally(() => clearTimeout(timer));
  }
  async function attemptFace(e, retry) {
    const f = e.f, fam = f.family.split(',')[0].replace(/['"]/g,'').trim();
    if (!f.webfont) {
      if ((retry || e.manual || e.retried) && googleSheets.get(f.id)?.status === 'loaded' && ![...faceEntries.values()].some(job => job.f === f && job.status === 'loaded')) {
        // Browsers keep the failed CSS face in an error state until it is re-registered.
        googleSheets.get(f.id).link.remove(); googleSheets.delete(f.id);
      }
      if (!await ensureGoogleFont(f,true)) throw Object.assign(new Error(),{reason:'stylesheet'});
      const match = await withDeadline(document.fonts.load(e.w + ' 32px "' + fam + '"','가'));
      if (!match.length) throw Object.assign(new Error(),{reason:'unknown'});
      return;
    }
    const first = f.webfont[e.w], backup = retry && alternatePreview(first);
    const bytes = await readFont(backup || first, (retry || e.manual) && !backup, e.priority);
    const weights = Object.keys(f.webfont).filter(w => f.webfont[w] === first).map(Number);
    const weight = weights.length > 1 ? Math.min(...weights) + ' ' + Math.max(...weights) : String(e.w);
    try {
      const face = new FontFace(fam, bytes, {weight,display:'swap'});
      await withDeadline(face.load());
      document.fonts.add(face); e.face = face;
    } catch (error) {
      throw Object.assign(new Error(),{name:error.name,reason:error.reason || 'load-rejected-url-reachable'});
    }
  }
  // Count only the selected, visible preview once per job. Prefetch and secondary
  // weights never become incidents. A manual retry after a final failure is a new job.
  function reflectFace(e) {
    if (currentFace(e.f) !== e) return;
    const st = e.status === 'loaded' ? 'ok' : e.status === 'failed' ? 'fail' : e.status === 'offline' ? 'offline' : e.slow ? 'slow' : 'wait';
    markFace(e.f.id,st);
    if (DETAIL_ID && e.f.id === DETAIL_ID && (st === 'ok' || st === 'fail' || st === 'offline')) updateFaceMetrics?.(st);
    if (e.counted || !isShown(e.f) || document.hidden || noTrack) return;
    if (st === 'offline' && !e.waitCounted) { e.waitCounted = true; previewCount('pf_wait'); }
    if (st !== 'ok' && st !== 'fail') return;
    e.counted = true;
    if (st === 'ok') previewCount(e.retried ? 'pf_retry' : 'pf_ok');
    else ev('ffail',e.f.id,{version:1, result:'final',weight:shownW(e.f),reason:e.reason,error:e.error});
  }
  async function loadFace(e) {
    e.status = 'loading';
    const slow = setTimeout(() => { e.slow = true; reflectFace(e); },4000);
    try {
      for (let i=0; i<2; i++) {
        try {
          await attemptFace(e,i === 1);
          e.status = 'loaded'; break;
        } catch (error) {
          e.error = error.name || 'unknown';
          e.reason = error.reason || (error.name === 'AbortError' ? 'load-timeout' : 'network-or-cors');
          if (navigator.onLine === false) { e.status='offline'; break; }
          if (i || (e.reason === 'http-4xx' && !alternatePreview(e.f.webfont?.[e.w] || ''))) { e.status='failed'; break; }
          if (!isShown(e.f) && !e.priority) { e.status='deferred'; break; }
          e.retried = true;
          await new Promise(resolve => setTimeout(resolve,350+Math.random()*250));
          if (navigator.onLine === false) { e.status='offline'; break; }
        }
      }
    } catch (_) { e.status='failed'; e.error='loader-exception'; e.reason='unknown'; }
    finally {
      clearTimeout(slow); e.slow = false;
      e.resolve(e.status === 'loaded'); reflectFace(e); trimFaces();
    }
  }
  function pumpFaces() {
    // Reserve two slots for visible cards and user changes during speculative loading.
    while (faceQueue.length && faceActive < (faceQueue[0].priority ? FACE_MAX : FACE_MAX-2)) {
      const e = faceQueue.shift(); faceActive++;
      loadFace(e).finally(() => { faceActive--; pumpFaces(); });
    }
  }
  function ensureFace(f, priority, weights, manual = false) {
    if (!f || f.intro) return Promise.resolve(false);
    const primary = shownW(f), wanted = Array.isArray(weights) ? weights : [primary];
    const jobs = new Set();
    for (const w of wanted) {
      if (f.webfont ? !f.webfont[w] : !f.weights.includes(w)) continue;
      const key = faceKey(f,w);
      let e = faceEntries.get(key), resumed = false;
      if (e && (e.status === 'offline' && (navigator.onLine !== false || manual) ||
          e.status === 'deferred' && priority || e.status === 'failed' && (manual || (priority && !e.counted && !e.priority)))) {
        resumed = e.status !== 'failed';
        faceEntries.delete(key);
      }
      if (!faceEntries.has(key)) {
        e = {key,f,w,manual,priority:!!priority && key === faceKey(f,primary),status:'queued',used:++faceClock,
          retried:resumed,waitCounted:resumed && e.waitCounted};
        e.promise = new Promise(resolve => { e.resolve = resolve; });
        faceEntries.set(key,e); e.priority ? faceQueue.unshift(e) : faceQueue.push(e);
      } else {
        e.used = ++faceClock;
        if (priority && key === faceKey(f,primary)) {
          e.priority = true;
          if (e.status === 'queued') {
            const i = faceQueue.indexOf(e); if (i>0) faceQueue.unshift(faceQueue.splice(i,1)[0]);
          }
        }
      }
      jobs.add(e);
    }
    const current = currentFace(f);
    if (current && jobs.has(current)) reflectFace(current);
    pumpFaces();
    return Promise.all([...jobs].map(e => e.promise)).then(results => results.length > 0 && results.every(Boolean));
  }
  function resumePreviews() {
    if (document.hidden) return;
    for (const e of [...faceEntries.values()]) {
      if (currentFace(e.f) !== e || !isShown(e.f)) continue;
      if (e.status === 'offline' && navigator.onLine !== false) {
        ensureFace(e.f,true).then(ok=>{ if (ok && e.f.id === DETAIL_ID && isGF(e.f)) scheduleCoverage(); });
      }
      else reflectFace(e);
    }
  }
  addEventListener('online',resumePreviews);
  addEventListener('pageshow',resumePreviews);
  document.addEventListener('visibilitychange',resumePreviews);
  const faceNear = 'IntersectionObserver' in window ? new IntersectionObserver(ents => {
    for (const e of ents) {
      if (e.isIntersecting) {
        nearFaces.add(e.target);
        const f = idOf(e.target);
        if (!navigator.connection?.saveData && navigator.onLine !== false && !/cef-fonts-cjk/.test(f?.id)) ensureFace(f,false);
      } else nearFaces.delete(e.target);
    }
    trimFaces();
  }, {rootMargin:'30% 0px'}) : null;
  const faceSeen = 'IntersectionObserver' in window ? new IntersectionObserver(ents => {
    for (const e of ents) {
      if (!e.isIntersecting) { visibleFaces.delete(e.target); continue; }
      visibleFaces.add(e.target);
      const f = idOf(e.target);
      ensureFace(f,true).then(ok => {
        if (ok && visibleFaces.has(e.target) && state.view === 'list' && matchMedia('(hover:none)').matches)
          ensureFace(f,false,f.weights);
      });
    }
  }) : null;
  function observeFaces(root) {
    (root || document).querySelectorAll('[data-id]').forEach(el => {
      const f = idOf(el); if (!f || f.intro) return;
      if (faceState[f.id] && faceState[f.id] !== 'ok') el.setAttribute('data-fl',faceState[f.id]);
      if (el.classList.contains('row') && !el.dataset.flBound) {
        el.dataset.flBound = '1';
        const weights = () => ensureFace(f,true).then(ok => { if (ok && el.isConnected) ensureFace(f,false,f.weights); });
        el.addEventListener('mouseenter',weights); el.addEventListener('focusin',weights);
      }
      if (faceNear) { faceNear.observe(el); faceSeen.observe(el); } else { visibleFaces.add(el); ensureFace(f,true); }
    });
  }
  function observeDetailPreviews(host,f) {
    detailWeights?.disconnect(); relatedPreviews?.disconnect();
    const strip = host.querySelector('.r-weights');
    const extras = () => ensureFace(f,false,f.weights);
    const related = el => ensureFace(FONTS.find(x=>x.id===el.dataset.open),false);
    if (!('IntersectionObserver' in window)) { if (strip) extras(); host.querySelectorAll('.simcard').forEach(related); return; }
    detailWeights = new IntersectionObserver(entries => {
      if (entries.some(x=>x.isIntersecting)) { detailWeights.disconnect(); extras(); }
    },{rootMargin:'160px'});
    if (strip) detailWeights.observe(strip);
    relatedPreviews = new IntersectionObserver(entries => {
      for (const x of entries) if (x.isIntersecting) { relatedPreviews.unobserve(x.target); related(x.target); }
    },{rootMargin:'160px'});
    host.querySelectorAll('.simcard').forEach(el=>relatedPreviews.observe(el));
  }
  function resetFaceObservers() {
    faceNear?.disconnect(); faceSeen?.disconnect(); nearFaces.clear(); visibleFaces.clear();
    const keep = pinnedFaces();
    for (let i=faceQueue.length-1; i>=0; i--) {
      const e = faceQueue[i]; if (keep.has(e.f.id)) continue;
      faceQueue.splice(i,1); faceEntries.delete(e.key); e.resolve(false);
    }
  }
  // KS X 1001 완성형 2,350자 집합 — 2,350자 폰트의 누락 글자를 폰트를 받지 않고도 판정
  const KSX = (() => {
    const s = new Set();
    try {
      const dec = new TextDecoder("euc-kr"); const buf = [];
      for (let a = 0xb0; a <= 0xc8; a++) for (let b = 0xa1; b <= 0xfe; b++) buf.push(a, b);
      for (const ch of dec.decode(new Uint8Array(buf))) if (ch >= "가" && ch <= "힣") s.add(ch);
    } catch (e) {}
    return s;
  })();

  // 처음 필요할 때(글자 지원 검사) 한 번만 만든다 — 첫 화면 그리기와 경쟁하지 않게
  let fontsCssP = null;
  const fontsCssReady = () => fontsCssP || (fontsCssP = new Promise((resolve) => {
    if (LAT) { resolve(); return; }
    // 글자 지원·옛한글·한자 검사용 — 굵기는 하나(400에 가장 가까운 것)만. 전 굵기를 한 번에 부르면 CSS가 5MB를 넘는다.
    const oneW = (f) => f.weights.reduce((a, w) => (Math.abs(w - 400) < Math.abs(a - 400) ? w : a), f.weights[0]);
    const fam = FONTS.filter(f => isGF(f) && (!DETAIL_ID || f.id === DETAIL_ID)).map((f) => "family=" + f.en.replace(/ /g, "+") + ":wght@" + oneW(f)).join("&");
    if (!fam) { resolve(); return; }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?" + fam + "&display=swap";
    link.onload = link.onerror = () => resolve();
    setTimeout(resolve, 8000);
    document.head.appendChild(link);
  }));

  // ---------- 예시 문장 ----------
  // 접속·새로고침마다 무작위. 관리자가 고친 목록(/api/samples)을 지난 방문에 받아 둔 것이 있으면 그것을, 없으면 data.js 기본 30개
  let SAMPLES = SAMPLE_LINES;
  try { const c = JSON.parse(localStorage.getItem(EN ? "ls_samples_en" : "ls_samples") || "null"); if (c && Array.isArray(c) && c.length) SAMPLES = c; } catch (e) {}
  const pickSample = (not) => { const L = SAMPLES.length > 1 && not ? SAMPLES.filter((x) => x.t !== not) : SAMPLES; return L[Math.floor(Math.random() * L.length)]; };
  let curSample = pickSample();
  const srcLabel = (x) => [x.cat, x.src && x.src !== x.cat ? x.src : ""].filter(Boolean).join(" · ");

  // ---------- 상태 ----------
  const state = {
    liveOnly: false, body: (() => { try { return localStorage.getItem("ls_body") || ""; } catch (e) { return ""; } })(), bodySize: 11.5, bodyLh: 185, bodyLs: 0,
    q: "", cat: "전체", mood: new Set(), lic: new Set(), cov: new Set(), favOnly: false, coverOnly: false,
    only: null, onlyLabel: "", coll: null,
    sort: "released", text: DB ? "" : curSample.t, size: DB ? 44 : EN ? 60 : 30, weight: 400, inv: false, pair: false,
    view: "feed", ctx: "thumb",
  };
  // Generated from the same verified records as the topic pages and sitemaps.
  const redirects = JSON.parse($("#fontRedirects")?.textContent || "{}");
  const currentId = id => Object.prototype.hasOwnProperty.call(redirects, id) ? redirects[id] : id;
  const favs = new Set(LS("fm_favs", []).map(currentId));
  const CMP_KEY = 'ls_compare_' + (DB ? 'db' : EN ? 'en' : 'ko');
  const needsCatalog = () => DETAIL_ID && typeof DETAIL_CATALOG !== 'undefined' && !catalogReady;
  let catalogReady = false, catalogLoad;
  function loadDetailCatalog() {
    if (!needsCatalog()) return Promise.resolve();
    if (!catalogLoad) catalogLoad = fetch(DETAIL_CATALOG).then(r => {
      if (!r.ok) throw Error('Font catalog ' + r.status);
      return r.json();
    }).then(rows => {
      if (!Array.isArray(rows) || !rows.some(f => f.id === DETAIL_ID)) throw Error('Invalid font catalog');
      const current = FONTS.find(f => f.id === DETAIL_ID);
      FONTS.splice(0,FONTS.length,...rows.map(f => f.id === DETAIL_ID ? current : f));
      catalogReady = true;
      updateProjBtn();
    }).catch(err => { catalogLoad = null; throw err; });
    return catalogLoad;
  }
  const cmp = new Set((() => { try { return JSON.parse(sessionStorage.getItem(CMP_KEY) || '[]').map(currentId).filter(id => typeof id === 'string' && (needsCatalog() || FONTS.some(f => f.id === id))).slice(0,4); } catch (_) { return []; } })());
  const detect = {}; // id → { old: bool, hanja: bool } 자동 검출 결과
  const coverage = {}; // id → 누락 글자 배열 (현재 문장 기준)

  // ---------- 글리프 지원 검출 (한글 특화) ----------
  // 원리: 대상 폰트로 그린 글자와, 한글이 없는 라틴 폰트(Inter)로 그린 글자를 비교.
  // 대상 폰트에 글자가 없으면 둘 다 같은 시스템 대체 폰트로 그려져 픽셀이 같다.
  const probe = (() => {
    const c = document.createElement("canvas"); c.width = 72; c.height = 72;
    const x = c.getContext("2d", { willReadFrequently: true });
    const cache = new Map();
    function draw(font, ch) {
      x.clearRect(0, 0, 72, 72); x.font = "44px " + font; x.textBaseline = "top"; x.fillStyle = "#000"; x.fillText(ch, 6, 6);
      return x.getImageData(0, 0, 72, 72).data;
    }
    function same(a, b) { for (let i = 3; i < a.length; i += 4) if (a[i] !== b[i]) return false; return true; }
    return function has(en, ch) {
      const k = en + "|" + ch;
      if (cache.has(k)) return cache.get(k);
      let r = true;
      try { r = !same(draw(`"${en}"`, ch), draw(`"Inter"`, ch)); } catch (e) {}
      cache.set(k, r); return r;
    };
  })();
  const isCJK = (ch) => /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-퟿㐀-䶿一-鿿豈-﫿]/.test(ch);

  async function detectAll() {
    if (LAT) return;
    await fontsCssReady();
    const gf = FONTS.filter(isGF);
    await Promise.all(gf.map((f) => document.fonts.load(`400 44px "${f.en}"`, "ᄒᆞᆫ漢가나다ㅣㅡ").catch(() => {})));
    await document.fonts.load('44px "Inter"', "ᄒᆞᆫ漢가").catch(() => {});
    gf.forEach((f) => { detect[f.id] = { old: probe(f.en, "ᆞ") && probe(f.en, "ᄒ"), hanja: probe(f.en, "漢") && probe(f.en, "國") }; });
    gf.forEach((f) => (metrics[f.id] = measure(f.en)));
    // LETSUM 웹폰트는 빌드 때 폰트 파일(cmap)에서 계산한 값을 그대로 쓴다 — 파일을 미리 받지 않음
    FONTS.filter((f) => f.webfont).forEach((f) => { const c = covData && covData[f.id]; detect[f.id] = c ? { old: c.old, hanja: c.hanja } : { old: !!f.old, hanja: !!f.hanja }; });
  }
  // LETSUM 웹폰트의 형태 측정은 상세를 열 때(파일을 받은 뒤) 한다
  async function measureLazy(f) {
    if (f.intro || metrics[f.id]) return;
    if (!await ensureFace(f, true, f.webfont ? [400 in f.webfont ? 400 : shownW(f)] : undefined)) return;
    const fam = f.family.split(",")[0].replace(/['"]/g, "").trim();
    await document.fonts.load(`400 48px "${fam}"`, LAT ? 'ABCIX' : "가나다ㅣㅡ").catch(() => {});
    metrics[f.id] = measure(fam);
  }

  // ---------- 글자 형태 측정 (AI 없이, 브라우저 캔버스 측정만으로) — 상세 측정값 표시·비슷한 분위기 동점 정렬에 사용 ----------
  // 굵기 = '가나다' 잉크 밀도, 너비 = 글자폭/크기, 대비 = 가로획(ㅡ) 두께 / 세로획(ㅣ) 두께
  const metrics = {};
  const measure = (() => {
    const c = document.createElement("canvas"); c.width = 240; c.height = 90;
    const x = c.getContext("2d", { willReadFrequently: true });
    function ink(text) {
      x.clearRect(0, 0, 240, 90); x.font = `400 48px "${arguments[1]}"`; x.textBaseline = "top"; x.fillStyle = "#000"; x.fillText(text, 4, 8);
      const d = x.getImageData(0, 0, 240, 90).data; const rows = new Set(), cols = new Set(); let n = 0;
      for (let i = 3, p = 0; i < d.length; i += 4, p++) if (d[i] > 100) { n++; rows.add(Math.floor(p / 240)); cols.add(p % 240); }
      return { n, rows: rows.size, cols: cols.size, w: x.measureText(text).width };
    }
    return function (en) {
      try {
        const a = ink(LAT ? 'ABC' : "가나다", en), v = ink(LAT ? 'I' : "ㅣ", en), h = ink(LAT ? '_' : "ㅡ", en);
        return { density: a.n / (a.w * 48 || 1), width: a.w / 48 / 3, contrast: h.rows / (v.cols || 1) };
      } catch (e) { return null; }
    };
  })();
  const similar = (f,k) => FontTaxonomy.similar(f,k,FONTS,metrics);
  let covTimer = null;
  function scheduleCoverage() { clearTimeout(covTimer); covTimer = setTimeout(runCoverage, 350); }
  // 글자 지원 판정 — 상태 4가지: ok(검사한 글자 모두 지원) · miss(누락 있음) · pending(확인 중) · na(확인 불가: 소개 전용)
  // 검사 범위: 한글 음절·자모, 한자, 옛한글(영문·숫자·기호·이모지는 검사하지 않음). 문장 속 서로 다른 글자 80자까지.
  // · LETSUM 미리보기 폰트: 빌드 때 폰트 파일에서 '실제로 그려진' 글자 목록(data/coverage.json)으로 판정
  // · Google Fonts: 폰트를 받은 뒤 브라우저 캔버스로 글자마다 대조
  const covState = {}; let covData = null; let covChars = [];
  const covLoad = LAT ? Promise.resolve((covData = {})) :
    detailData ? Promise.resolve((covData = detailData.coverage ? {[DETAIL_ID]:detailData.coverage} : {})) : fetch("data/coverage.json?v=1").then((r) => (r.ok ? r.json() : {})).then((j) => (covData = j || {})).catch(() => (covData = {}));
  const covHas = (rec, ch) => { const i = ch.charCodeAt(0) - 0xAC00; return !rec.h || ((covBits[rec.h] || (covBits[rec.h] = Uint8Array.from(atob(rec.h), (c) => c.charCodeAt(0))))[i >> 3] >> (i & 7)) & 1; };
  const covBits = {};
  // 실제 글자 데이터가 오면 옛한글·한자 표시와 '완성형 11,172자' 필터를 그 기준으로 다시 그린다
  covLoad.then(() => { Object.entries(covData).forEach(([id, c]) => { if (detect[id] || FONTS.some((x) => x.id === id)) detect[id] = { old: c.old, hanja: c.hanja }; }); render(); });
  let coverageGeneration = 0;
  async function runCoverage() {
    const generation = ++coverageGeneration;
    const fonts = DETAIL_ID ? FONTS.filter(f => f.id === DETAIL_ID) : FONTS;
    if (LAT) { fonts.forEach((f) => { coverage[f.id] = []; covState[f.id] = "ok"; }); return; }
    const chars = covChars = [...new Set([...state.text])].filter(isCJK).slice(0, 80);
    const scope = "검사 범위: 한글·한자·옛한글(영문·숫자·기호 제외)";
    if (!chars.length) { fonts.forEach((f) => { coverage[f.id] = []; covState[f.id] = f.intro ? "na" : "ok"; }); ($("#coverNote") || {}).textContent = "· 문장에 검사할 한글·한자가 없습니다"; render(); return; }
    fonts.forEach((f) => { covState[f.id] = f.intro ? "na" : "pending"; coverage[f.id] = []; });
    ($("#coverNote") || {}).textContent = `· 확인 중… (${scope})`; render();
    await covLoad;
    if (generation !== coverageGeneration) return;
    fonts.filter((f) => f.webfont).forEach((f) => {
      const rec = covData[f.id]; if (!rec) return; // 목록이 없으면 확인 중으로 둔다
      coverage[f.id] = chars.filter((ch) => {
        if (ch >= "가" && ch <= "힣") return !covHas(rec, ch);
        if (/[一-鿿㐀-䶿豈-﫿]/.test(ch)) return !rec.hanja;
        if (/[ㄱ-ㅣ]/.test(ch)) return rec.jamo === false; // 낱자 ㄱ~ㅣ
        if (/[ᄀ-ᇿꥠ-꥿ힰ-퟿ㅤ-㆏]/.test(ch)) return !rec.old;
        return false;
      });
      covState[f.id] = coverage[f.id].length ? "miss" : "ok";
    });
    const txt = chars.join(""); const gf = fonts.filter(isGF);
    if (gf.length && DETAIL_ID) {
      if (!await ensureFace(gf[0],true)) { updateDetailCoverage(); return; }
    } else if (gf.length) await fontsCssReady();
    await Promise.all(gf.map((f) => document.fonts.load(`400 44px "${f.en}"`, txt).catch(() => {})));
    if (generation !== coverageGeneration) return;
    gf.forEach((f) => {
      if (!document.fonts.check(`400 44px "${f.en}"`, "가")) return; // 폰트를 못 받았으면 판정 보류
      coverage[f.id] = chars.filter((ch) => !probe(f.en, ch)); covState[f.id] = coverage[f.id].length ? "miss" : "ok";
    });
    const n = (st) => fonts.filter((f) => covState[f.id] === st).length;
    ($("#coverNote") || {}).textContent = `· 누락 ${n("miss")}종${n("pending") ? ` · 확인 중 ${n("pending")}종` : ""}${n("na") ? ` · 확인 불가 ${n("na")}종` : ""} (${scope})`;
    render();
  }

  // ---------- 초성 검색 ----------
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const choseong = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? CHO[Math.floor((c - 0xac00) / 588)] : ch; }).join("");
  const isChoQuery = (q) => q.length > 0 && [...q].every((ch) => CHO.includes(ch) || ch === " ");

  // ---------- 설치 후 이름(폰트 파일 속 이름표 · data/names.json, tools/build_names.py) ----------
  // Windows 글꼴 목록 · Mac 서체 관리자/Adobe · 포토샵 '글꼴 누락'(PostScript) 이름으로도 찾고, 상세·카드·확인 기록에 표시
  let NAMES = {}; const nameIdx = {};
  const WN = { 100: "Thin", 200: "ExtraLight", 300: "Light", 350: "SemiLight", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
  const nk = (s) => String(s || "").toLowerCase().replace(/[\s\-_.·,()]/g, "");
  const namesLoad = (detailData ? Promise.resolve(detailData.names ? {[DETAIL_ID]:detailData.names} : {}) :
    fetch("data/names.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))).then((j) => {
    NAMES = j || {};
    Object.entries(NAMES).forEach(([id, n]) => {
      const parts = [n.fam, n.famEn, n.file]; Object.values(n.w || {}).forEach((v) => parts.push(v.win, v.winEn, v.ps, v.fam + v.sty, v.famEn + v.sty));
      nameIdx[id] = parts.filter(Boolean).map(nk).join("|");
    });
  });

  const searchPicks = JSON.parse($("#searchPicks")?.textContent || "[]");
  const pickKey = q => nk(q).replace(/^#/, "").replace(/[+*]+$/, "").replace(/^(?:상업용)?무료/, "").replace(/^(?:한글)(?=작은|모바일)/, "").replace(/(?:무료)?(?:폰트|글꼴|서체)$/, "");
  const picksByKey = new Map(), suggestionsByKey = new Map();
  for (const t of searchPicks) {
    t.ids = new Set(t.ids);
    for (const term of t.queries) picksByKey.set(pickKey(term), t);
    // A bundled font is never treated as the name of a free family.
    for (const term of t.suggest) suggestionsByKey.set(pickKey(term), t);
  }

  const latinSearchLinks = new Map([
    ["arvo", "Arvo"], ["arizonia", "Arizonia"], ["kantumruypro", "Kantumruy Pro"],
    ["labelleaurore", "La Belle Aurore"], ["parisienne", "Parisienne"],
    ["mountainsofchristmas", "Mountains of Christmas"], ["크리스마스", "Mountains of Christmas"],
    ["크리스마스폰트", "Mountains of Christmas"],
    ["courgette", "Courgette"], ["courgettefont", "Courgette"],
    ["pacifico", "Pacifico"], ["pacificoregular", "Pacifico"], ["pacificoregular*", "Pacifico"],
    ["architectsdaughter", "Architects Daughter"], ["architectsdauhter", "Architects Daughter"],
    ["corinthia", "Corinthia"], ["bodoni", "Bodoni"],
    ["permanentmarker", "Permanent Marker"], ["amaticsc", "Amatic SC"], ["kalam", "Kalam"]
  ]);

  // ---------- 검색 보조: 유료 폰트 안내 · 다른 표기·오타 제안 (규칙·브라우저 계산만, data/paid_fonts.json) ----------
  let PAID = [], SEARCH_NOTICES = [], BUNDLE_GUIDANCE = [], FONT_ALTERNATIVES = [];
  const paidLoad = DETAIL_ID ? Promise.resolve() : Promise.all(["data/paid_fonts.json", "data/font_alternatives.json"].map(url => fetch(url, { cache: "no-cache" }).then(r => r.ok ? r.json() : {}).catch(() => ({})))).then(([j, alternatives]) => {
    FONT_ALTERNATIVES = (alternatives.groups || []).map(g => ({...g, rx: g.re ? new RegExp(g.re) : null}));
    BUNDLE_GUIDANCE = ((j && j.bundleGuidance && j.bundleGuidance.patterns) || []).map((r) => { try { return { ...r, rx: new RegExp(r.re) }; } catch (e) { return null; } }).filter(Boolean);
    SEARCH_NOTICES = ((j && j.notices) || []).map((r) => { try { return { ...r, rx: new RegExp(r.re) }; } catch (e) { return null; } }).filter(Boolean);
    PAID = ((j && j.rules) || []).map((r) => { try { return { ...r, rx: new RegExp(r.re) }; } catch (e) { return null; } }).filter(Boolean);
  });
  const paidRule = (q) => { const k = nk(q); return k.length >= 2 ? PAID.find((r) => r.rx.test(k)) || null : null; };
  // 한/영 전환을 잊고 친 검색어(qksekf → 반달)를 두벌식 자판 기준으로 되돌림
  const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ", JONG = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
  const KEYS = { q: "ㅂ", w: "ㅈ", e: "ㄷ", r: "ㄱ", t: "ㅅ", y: "ㅛ", u: "ㅕ", i: "ㅑ", o: "ㅐ", p: "ㅔ", a: "ㅁ", s: "ㄴ", d: "ㅇ", f: "ㄹ", g: "ㅎ", h: "ㅗ", j: "ㅓ", k: "ㅏ", l: "ㅣ",
    z: "ㅋ", x: "ㅌ", c: "ㅊ", v: "ㅍ", b: "ㅠ", n: "ㅜ", m: "ㅡ", Q: "ㅃ", W: "ㅉ", E: "ㄸ", R: "ㄲ", T: "ㅆ", O: "ㅒ", P: "ㅖ" };
  const VV = { "ㅗㅏ": "ㅘ", "ㅗㅐ": "ㅙ", "ㅗㅣ": "ㅚ", "ㅜㅓ": "ㅝ", "ㅜㅔ": "ㅞ", "ㅜㅣ": "ㅟ", "ㅡㅣ": "ㅢ" };
  const CC = { "ㄱㅅ": "ㄳ", "ㄴㅈ": "ㄵ", "ㄴㅎ": "ㄶ", "ㄹㄱ": "ㄺ", "ㄹㅁ": "ㄻ", "ㄹㅂ": "ㄼ", "ㄹㅅ": "ㄽ", "ㄹㅌ": "ㄾ", "ㄹㅍ": "ㄿ", "ㄹㅎ": "ㅀ", "ㅂㅅ": "ㅄ" };
  function fromQwerty(s) {
    if (!/^[a-z ]{2,}$/i.test(s)) return "";
    let out = "", cho = "", jung = "", jong = "";
    const flush = () => { out += cho && jung ? String.fromCharCode(0xac00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + JONG.indexOf(jong || " ")) : cho + jung; cho = jung = jong = ""; };
    for (const ch of s) {
      if (ch === " ") { flush(); out += " "; continue; }
      const x = KEYS[ch] || KEYS[ch.toLowerCase()];
      if (JUNG.includes(x)) {
        if (cho && !jung) jung = x;
        else if (jung && !jong && VV[jung + x]) jung = VV[jung + x];
        else if (jong) { const pair = Object.keys(CC).find((k) => CC[k] === jong); let mv; if (pair) { jong = pair[0]; mv = pair[1]; } else { mv = jong; jong = ""; } flush(); cho = mv; jung = x; }
        else { flush(); out += x; }
      } else if (cho && jung && !jong && JONG.includes(x)) jong = x;
      else if (jong && CC[jong + x]) jong = CC[jong + x];
      else { flush(); cho = x; }
    }
    flush();
    return /[가-힣]/.test(out) ? out : "";
  }
  // 굵기·확장자·'체/폰트' 같은 덧붙은 말을 떼어 낸 검색어(온글잎 아라라체 regular → 온글잎 아라라)
  const relax = (q) => String(q).replace(/^#|[*+]+$/g, "").replace(/(extra|ultra|semi|demi)?\s?(thin|light|regular|normal|book|medium|bold|heavy|black)|italic|otf|ttf|woff2?/gi, " ")
    .replace(/레귤러|볼드|라이트|미디엄|상업용|무료/g, " ").replace(/(폰트|글꼴|서체|fonts?)\s*$/i, "").replace(/\s+/g, " ").trim().replace(/체$/, "").trim();
  // 같은 뜻 다른 말 → 사이트 분류·태그 이름
  const SYN = [[/^(노토산스|노토산스kr|노토산스한글)$/, "본고딕"], [/^(노토세리프|노토세리프kr)$/, "본명조"],
    [/^핟교안심$/, "학교안심"], [/^겨울(폰트)?$/, "눈꽃"], [/^architectsdauhter$/, "Architects Daughter"],
    [/^동햐독도체?$/, "동해독도"], [/^picxel$/, "픽셀"], [/^(필기체|필기|손글씨체|손글씨폰트|손편지체|handwriting|script)$/, "손글씨"], [/^(바탕|바탕체|명조체|세리프|serif)$/, "명조"], [/^(돋움|돋움체|고딕체|산세리프|sans|sansserif)$/, "고딕"],
    [/^(고어|옛글|옛글자|옛한글체|아래아|중세국어)$/, "옛한글"], [/^(날카로운|샤프|sharp|각진체|각진글씨|각진고딕)$/, "각진"], [/^(둥근체|라운드|round|rounded|동글|동글체)$/, "둥근"],
    [/^(도트|도트체|8비트|비트맵|pixel)$/, "픽셀"], [/^(코딩|코딩용|mono|monospace|모노)$/, "고정폭"], [/^(궁서체)$/, "궁서"], [/^(귀여운체|귀염|큐트|cute)$/, "귀여운"], [/^(굵은체|두꺼운|헤비)$/, "굵은"], [/^(얇은|가는체)$/, "가는"]];
  const synOf = (q) => { const k = nk(q); const hit = SYN.find(([rx]) => rx.test(k)); return hit ? hit[1] : ""; };
  // 붙여 쓴 분류·태그 낱말 나누기(가는각진 → 가는, 각진). 띄어 쓴 검색어는 그대로 나눔
  let tagWords = null;
  function tokensOf(q) {
    const parts = String(q).toLowerCase().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return parts;
    if (!tagWords) tagWords = [...new Set(FONTS.flatMap((f) => [...f.tags, ...f.mood, f.category]).map(nk).filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length);
    const out = []; let rest = nk(q);
    while (rest) { const t = tagWords.find((w) => rest.startsWith(w)); if (!t) return []; out.push(t); rest = rest.slice(t.length); }
    return out;
  }
  const altQueries = (q) => { const r = relax(q); return [...new Set([r, synOf(r || q), fromQwerty(q)])].filter((a) => a && a.length >= 1 && a.toLowerCase() !== q.toLowerCase()); };
  // 비슷한 이름: 자모로 풀어 두 글자씩 겹치는 정도(Dice)로 비교 — 오타·띄어쓰기·받침 실수에 강함
  const jamo = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c < 0 || c > 11171 ? ch : CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + (c % 28 ? JONG[c % 28] : ""); }).join("");
  const grams = (s) => { const t = " " + s + " ", g = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
  const dice = (a, b) => { let n = 0, tot = 0; a.forEach((v, k) => { n += Math.min(v, b.get(k) || 0); tot += v; }); b.forEach((v) => { tot += v; }); return tot ? (2 * n) / tot : 0; };
  let simIdx = null;
  function similarFonts(q, limit = 6) {
    const key = jamo(nk(relax(q) || q)); if (key.length < 3) return [];
    if (!simIdx) simIdx = FONTS.map((f) => {
      const vs = new Set([f.name, f.en, f.name.replace(/체$/, ""), f.name.replace(/^(온글잎|학교안심|나눔손글씨|나눔|KCC|HS|GS)\s*/, ""), ...f.name.split(/\s+/).filter((w) => w.length >= 2)]);
      return { f, vs: [...vs].map((v) => jamo(nk(v))).filter((v) => v.length >= 2).map((v) => [v, grams(v)]) };
    });
    const gq = grams(key);
    return simIdx.map(({ f, vs }) => ({ f, s: Math.max(...vs.map(([v, g]) => dice(gq, g) + (v.includes(key) || key.includes(v) && v.length >= 4 ? 0.25 : 0))) }))
      .filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s || (a.f.intro ? 1 : 0) - (b.f.intro ? 1 : 0) || b.f.pop - a.f.pop).slice(0, limit).map((x) => x.f);
  }
  function scannerIntent(q) {
    const key = nk(q);
    if (/^(?:이미지|사진|캡처|캡쳐)?(?:로|에서|속)?(?:한글)?(?:폰트|글씨체|글꼴|서체)(?:찾기|검색|인식|판별|찾아줘)$/.test(key) || /^(이미지|사진)(폰트|글꼴)$/.test(key)) return "image";
    if (/^(?:pdf|psd|pptx?|hwpx|docx|파일|문서)(?:에서|속)?(?:폰트|서체|글꼴)(?:확인|검색|추출|찾기|분석)?$/.test(key) || /^(폰트스캐너|폰트추출기)$/.test(key)) return "file";
    return "";
  }
  function searchAssist(list) {
    const original = state.q; if (!original || isChoQuery(original)) return "";
    // 검색어 교정은 안내에만 적용한다. 스캐너의 파일명 판별에는 쓰지 않는다.
    const q = !list.length && /^휴면명조체?(?:폰트|글꼴|서체)?$/.test(nk(original)) ? "휴먼명조" : original;
    const uiEn = /^en/.test(document.documentElement.lang || ""); const T = (ko, en) => (uiEn ? en : ko); // 화면 언어(한국어/English 버튼) 기준
    let html = "";
    if (q !== original) html += '<div class="sq-note">' + T("‘" + esc(original) + "’ 검색어와 가까운 <b>‘휴먼명조’</b>의 이용 조건을 안내합니다.", "Showing license guidance for <b>휴먼명조</b>, a close match for “" + esc(original) + "”.") + "</div>";
    if (state.qUsed) html += `<div class="sq-note">${T(`‘${esc(q)}’(으)로는 찾은 폰트가 없어 <b>‘${esc(state.qUsed)}’</b>(으)로 찾은 결과입니다.`, `No fonts matched “${esc(q)}”, so these are results for <b>“${esc(state.qUsed)}”</b>.`)}</div>`;
    const bundle = BUNDLE_GUIDANCE.find((r) => r.rx.test(nk(q)));
    if (scannerIntent(q)) {
      const image = scannerIntent(q) === "image";
      const text = image ? T("이미지로 한글 폰트 찾기 (베타)", "Find a Korean font from an image (beta)") : T("파일에서 사용한 글꼴 확인하기", "Check fonts used in a file");
      html += `<div class="sq-note"><a href="/font-extractor.html#${image ? "image-finder" : "formats-title"}"><b>${text} →</b></a></div>`;
    }
    const pick = picksByKey.get(pickKey(q)) || suggestionsByKey.get(pickKey(q));
    if (pick) html += `<div class="sq-note"><a href="/topics/${esc(pick.slug)}.html"><b>${esc(pick.label)}</b> · ${pick.ids.size}${T("종 비교와 사용 조건 보기 →", " fonts · Compare and check usage terms →")}</a></div>`;
    const rule = paidRule(q);
    const notice = SEARCH_NOTICES.find((r) => r.rx.test(nk(q)));
    if ((!list.length || state.qUsed) && !rule && notice) html += `<div class="sq-note"><b>${T("이용조건 확인 중", "License not verified")}</b> · ${esc(uiEn ? notice.note_en || notice.note : notice.note)}</div>`;
    if (!LAT) {
      const latinName = latinSearchLinks.get(nk(q)) || latinSearchLinks.get(nk(relax(q)));
      if (latinName) html += `<div class="sq-note"><b>${esc(latinName)}</b> · <a href="/en/?q=${encodeURIComponent(latinName)}">${T("영문 폰트에서 보기 →", "View Latin font →")}</a></div>`;
    }
    const note = rule ? esc(uiEn ? rule.note_en || rule.note : rule.note) : "";
    const freeHit = rule && list.some((f) => nk(f.name + f.en).includes(nk(q)));
    const go = rule ? `${esc(rule.vendor)} ${T("바로가기", "")} ↗` : "";
    if ((bundle || (rule && rule.bundled)) && !freeHit) html += `<aside class="paid-note" role="note" aria-label="${T("번들 폰트 사용·분쟁 주의", "Bundled font use and dispute guidance")}">
      <p class="pn-h"><span class="pn-tag">${T("이용범위 주의", "Check usage rights")}</span> ${T("한글·워드에 보이는 폰트, 상업 이용 전에 확인하세요", "Fonts shown in HWP or Word: check the terms before commercial use")}</p>
      <p>${T("설치되어 있다는 사실만으로 모든 용도의 무료 사용권이 생기지는 않습니다. 반대로 <b>번들 폰트의 상업 이용이 모두 금지되는 것도 아닙니다.</b> 정품 제품·버전의 약관과 글꼴의 실제 입수 경로를 확인하세요.", "Installation alone does not grant free use for every purpose. <b>Commercial use of bundled fonts is not universally prohibited either.</b> Check your licensed product, version and the font’s actual source.")}</p>
      <p>${T("한컴은 정품 한컴오피스로 만든 결과물의 영리 이용을 허용합니다. Microsoft의 Windows 제공 글꼴 안내도 허용된 프로그램에서 만든 인쇄물·이미지 등의 상업 이용과 폰트 파일 재배포를 구분합니다. <b>외부 프로그램 사용·웹폰트 업로드·파일 전달·문서 임베딩은 각각의 조건을 확인하세요.</b>", "Hancom permits commercial use of output from licensed Hancom Office. Microsoft distinguishes commercial output made with Windows-supplied fonts in permitted software from font-file redistribution. <b>Check separate conditions for other applications, web hosting, file sharing and document embedding.</b>")}</p>
      <p><b>${T("내용증명·고액 패키지 구매 요구 주의", "Caution: demand letters and costly font-package offers")}</b> — ${T("한국저작권위원회는 침해가 없거나 약관 문제인 사안에서 부당한 합의금·패키지 구매로 이어진 사례를 안내합니다. 요구를 받았다는 이유만으로 침해나 지급 의무가 확정되지는 않습니다.", "The Korea Copyright Commission reports cases of unjustified settlements or package purchases where infringement was absent or the issue concerned contract terms. A demand alone does not establish infringement or a duty to pay.")}</p>
      <p>${T("발신자의 권리·위임 근거, 지목한 파일과 이용 행위, 적용 약관, 금액 근거를 확인하고 구매·설치 기록과 받은 문서를 보관하세요. 바로 결제·합의하지 말고 독립적인 저작권 상담을 받으세요. 법원 서류나 대응 기한은 무시하지 마세요.", "Check the sender’s rights and authority, the specific file and alleged use, applicable terms and the basis for the amount. Keep purchase, installation and correspondence records; seek independent copyright advice before paying or settling. Do not ignore court papers or response deadlines.")}</p>
      <p class="pn-act"><a class="btn sm" href="/guide.html#bundled-fonts">${T("공식 근거·대응 체크리스트 →", "Official sources and checklist (Korean) →")}</a><small>${T("특정 폰트·제작사·대리인의 위법성을 단정하는 안내가 아닙니다.", "This guidance does not allege wrongdoing by any font maker or representative.")}</small></p>
    </aside>`;

    if (rule && freeHit) html += `<div class="paid-note"><p>${T("아래는 무료로 공개된 폰트만 보여 드립니다.", "Only free releases are listed below.")} ${note} ${T("유료 서체는 라이선스를 구매한 뒤 판매처를 통해 이용할 수 있어요.", "Paid typefaces can be used after buying a license from the vendor.")} <a href="${esc(rule.url)}" target="_blank" rel="noopener nofollow">${go}</a></p></div>`;
    if (rule && !freeHit) {
      html += `<div class="paid-note"><p class="pn-h"><span class="pn-tag">${rule.bundled ? T("유료·번들", "Paid · bundled") : T("유료", "Paid")}</span> ${T(`‘${esc(q)}’은(는) ${esc(rule.label)}로 보입니다`, `“${esc(q)}” looks like a ${esc(rule.label_en || rule.label)}`)}</p>
        <p>${note} ${rule.bundled ? T("LETSUM에서는 해당 파일을 제공하지 않습니다. <b>이미 보유한 번들·구매 라이선스가 사용 목적을 허용하면 그 범위에서 이용할 수 있으며, 추가 권한이 필요한 경우에만 판매처에 문의하세요.</b>", "LETSUM does not provide this font file. <b>If your existing bundled or purchased license covers your use, you can use it within that scope. Contact the vendor only when additional rights are needed.</b>") : T(`LETSUM은 상업용 무료 폰트만 소개하므로 여기서는 받을 수 없어요. <b>${esc(rule.label)}류는 유료이므로 라이선스를 구매한 뒤 판매처를 통해 이용할 수 있습니다.</b>`, `LETSUM lists only fonts that are free for commercial use, so it is not available here. <b>It is a paid typeface: buy a license and get it from the vendor.</b>`)}</p>
        <p class="pn-act"><a class="btn sm" href="${esc(rule.url)}" target="_blank" rel="noopener nofollow">${go}</a><small>${T("쓰려는 곳(인쇄·웹·영상·앱·로고)이 라이선스 범위에 드는지 판매처에서 꼭 확인하세요.", "Check with the vendor that your use (print, web, video, app, logo) is covered by the license.")}</small></p>
        </div>`;
    }
    if ((bundle || rule) && !freeHit) {
      const group = FONT_ALTERNATIVES.find(g => g.rx && g.rx.test(nk(q))) || FONT_ALTERNATIVES.find(g => g.id === (EN ? "general-en" : "general-ko"));
      const items = group ? group.items.filter(f => {
        const current = FONTS.find(x => x.id === f.id);
        return !current || (!current.intro && current.status === "verified" && current.license === "OFL" && ["print","web","video","embed","bici","package","ofl"].every(k => current.matrix[k] === "ok"));
      }).slice(0,3) : [];
      if (items.length) html += `<section class="font-alternatives" aria-label="${T("상업용 무료 대체 폰트", "Free commercial-use font alternatives")}">
        <h3>${T("상업용 무료 대체 폰트", "Free commercial-use font alternatives")}</h3>
        <p><b>${esc(T(group.title,group.title_en))}</b> · ${esc(T(group.reason,group.reason_en))}${group.source ? ` <a href="${esc(group.source)}" target="_blank" rel="noopener">${T("제작사 설명 ↗", "Designer notes ↗")}</a>` : ""}</p>
        <div class="font-alt-grid">${items.map(f => `<article class="font-alt-card"><strong>${esc(uiEn ? f.en : f.name)}</strong><span>${f.language === "en" ? T("영문 중심", "Latin-focused") : T("한글 지원", "Korean support")} · ${esc(T(f.category,({"고딕":"Sans serif","명조":"Serif","손글씨":"Handwriting","디스플레이":"Display"})[f.category] || f.category))} · OFL</span><a class="btn sm" href="/font/${encodeURIComponent(f.id)}.html${uiEn ? '?ui=en' : ''}">${T("미리보기·사용 조건 →", "Preview & license →")}</a></article>`).join("")}</div>
        <p class="font-alt-note">${T("상업 이용 가능한 OFL 검증 폰트입니다. 파일 재배포 시 저작권·라이선스 고지를 유지하고, 수정본은 예약 글꼴 이름 조건을 확인하세요. 교체 후 글자 지원·줄바꿈·굵기를 확인하세요.", "Verified OFL fonts allow commercial use. Keep copyright and license notices when redistributing files and check reserved font names for modified versions. Check glyph coverage, line breaks and weights after replacement.")}</p>
      </section>`;
    }
    if (!list.length && !rule && !scannerIntent(q) && !suggestionsByKey.has(pickKey(q))) {
      const sims = similarFonts(q);
      const toks = tokensOf(relax(q) || q).map((t) => synOf(t) || t).filter((t) => filterBy(t.toLowerCase()).length);
      if (toks.length >= 2) html += `<div class="sq-sugg"><p>${T("낱말을 모두 갖춘 폰트는 없어요. 하나씩 찾아 보세요.", "No font matches every word. Try them one at a time.")}</p><div class="sq-chips">${toks.map((t) => `<button class="fbtn" data-sq="${esc(t)}">${esc(t)} <small>${filterBy(t.toLowerCase()).length}</small></button>`).join("")}</div></div>`;
      if (sims.length) html += `<div class="sq-sugg"><p>${T("혹시 이 폰트를 찾으셨나요?", "Did you mean one of these?")}</p><div class="sq-chips">${sims.map((f) => `<button class="fbtn" data-open="${f.id}">${esc(f.name)}</button>`).join("")}</div></div>`;
    }
    return html;
  }

  // 설치 후 대표 이름이 LETSUM 표기와 다르면 알려 줄 이름(아니면 "")
  // 띄어쓰기만 무시하고 비교 — 'TTF'·'체'·영문 이름처럼 작은 차이도 글꼴 목록에서 찾기 어렵게 만들므로 알려 준다
  function instName(f) {
    const n = NAMES[f.id]; if (!n || !n.fam) return "";
    const sp = (x) => String(x || "").toLowerCase().replace(/\s/g, "");
    return sp(n.fam) === sp(f.name) ? "" : n.fam;
  }
  const instHTML = (f) => { const t = instName(f); return t ? `<span class="inst" title="설치하면 프로그램 글꼴 목록에 이 이름으로 보여요">설치 후 이름 <b>${esc(t)}</b></span>` : ""; };
  // 검색어가 '설치 후 이름'으로만 맞은 경우: 어떤 굵기의 어떤 이름인지
  function nameHit(f, q) {
    const n = NAMES[f.id]; if (!n || !q) return null; const k = nk(q); if (k.length < 3) return null;
    for (const [w, v] of Object.entries(n.w || {})) for (const [lab, val] of [["포토샵 '글꼴 누락'·PostScript", v.ps], ["Windows 글꼴 목록", v.win], ["Windows(영문)", v.winEn], ["Mac 서체 관리자·Adobe", v.fam + " " + v.sty]]) if (val && nk(val).includes(k)) return { w, lab, val };
    if (n.file && nk(n.file).includes(k)) return { w: "", lab: "받은 파일 이름", val: n.file };
    return null;
  }

  // ---------- 컨트롤 구성 ----------
  if ($("#presetSel")) $("#presetSel").innerHTML = `<option value="">프리셋</option><option value="rnd">다른 예시 문장 ↻</option>` + TEXT_PRESETS.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");
  $("#presetSel")?.addEventListener("change", (e) => {
    if (e.target.value === "rnd") { if (topicLines) { const L = topicLines.lines.filter((x) => x !== state.text); setText(L[Math.floor(Math.random() * L.length)] || topicLines.lines[0]); } else { curSample = pickSample(state.text); setText(curSample.t); } e.target.value = ""; return; }
    const p = TEXT_PRESETS.find((x) => x.id === e.target.value); if (!p) return;
    setText(p.t); e.target.value = "";
  });
  const previewInput = $("#previewText");
  const emptyHint = previewInput.placeholder;
  let sampleText = state.text;
  previewInput.addEventListener("input", () => syncPreviewText(true));
  previewInput.addEventListener("blur", () => {
    if (previewInput.value && !previewInput.value.trim()) {
      previewInput.value = "";
      syncPreviewText();
    }
  });
  let evTyped = false;
  // 주제 예시 문장: 주제 칩을 누르면 그 주제 문장 중 하나로 바뀐다(직접 입력한 문장은 건드리지 않음). 주제를 해제하면 원래 문장으로.
  let topicLines = null, beforeTopic = null, typedOwn = false;
  function setText(sample) {
    sampleText = sample;
    previewInput.placeholder = sample || emptyHint;
    previewInput.value = "";
    syncPreviewText();
  }
  function useSavedText(text) {
    previewInput.value = text;
    syncPreviewText();
  }
  function syncPreviewText(fromInput = false) {
    typedOwn = !!previewInput.value.trim();
    const t = typedOwn ? previewInput.value : sampleText;
    state.text = t;
    const src = $("#textSrc"); if (src) { const sm = SAMPLES.find((x) => x.t === t); src.textContent = topicLines && topicLines.lines.includes(t) ? "주제 예시 · " + topicLines.name : sm ? srcLabel(sm) : ""; }
    if (fromInput && !evTyped && t.trim().length >= 2) { evTyped = true; ev("text_custom"); } // 직접 문장을 입력한 방문 수(내용은 보내지 않음)
    renderPreviews(); scheduleCoverage();
  }
  if (LAT && !DETAIL_ID) { const r = $("#sizeRange"); r.max = 200; r.value = state.size; $("#sizeV").textContent = state.size + "px"; }
  $("#sizeRange")?.addEventListener("input", (e) => { state.size = +e.target.value; $("#sizeV").textContent = state.size + "px"; renderPreviews(); });
  $$("#weightSeg button").forEach((b) => b.addEventListener("click", () => { state.weight = +b.dataset.w; $$("#weightSeg button").forEach((x) => x.classList.toggle("on", x === b)); renderPreviews();
    $$("[data-id]").forEach((el) => { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight * 2) ensureFace(idOf(el), r.top < innerHeight); }); })); // 화면 근처 카드의 새 굵기를 바로 받기
  // 기울임: 미리보기 글자만 기울여 본다(폰트 파일은 그대로, 이탤릭 글꼴이 없으면 브라우저가 기울여 그림)
  { const ib = $("#italicBtn"); if (ib) ib.addEventListener("click", () => { const on = !ib.classList.contains("on"); ib.classList.toggle("on", on); ib.setAttribute("aria-pressed", String(on)); document.documentElement.toggleAttribute("data-pv-italic", on); }); }
  $$("#viewSeg button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.v)));
  // 열 수 조절(피드·격자 보기): 0 = 자동. 고른 값은 이 브라우저에만 저장
  function setCols(c, quiet) {
    c = [0, 2, 3, 4, 5].includes(+c) ? +c : 0;
    if (c) { document.documentElement.setAttribute("data-cols", c); document.documentElement.style.setProperty("--cols", c); }
    else { document.documentElement.removeAttribute("data-cols"); document.documentElement.style.removeProperty("--cols"); }
    $$("#colSeg button").forEach((x) => x.classList.toggle("on", +x.dataset.c === c));
    if (!quiet) { try { localStorage.setItem("ls_cols", String(c)); } catch (e) {} }
  }
  $$("#colSeg button").forEach((b) => b.addEventListener("click", () => setCols(b.dataset.c)));
  let c0 = null; try { c0 = localStorage.getItem("ls_cols"); } catch (e) {}
  if (!DETAIL_ID) setCols(c0 === null ? 4 : c0, true); // 기본 4열(직접 고른 값이 있으면 그 값)
  function setView(v) {
    if (v !== state.view) ev("view", v);
    state.view = v; $$("#viewSeg button").forEach((x) => x.classList.toggle("on", x.dataset.v === v));
    $("#ctxChips").style.display = v === "ctx" ? "flex" : "none";
    $("#viewHint").textContent = { list: "많은 후보를 빠르게 훑기", grid: "같은 문장으로 여러 폰트 비교", ctx: "쓰임새에 적용해 보기", feed: "적용 예시를 넘겨 보며 발견" }[v] || "";
    syncBodyPanel();
    document.body.classList.toggle("feed-mode", v === "feed"); document.body.classList.toggle("show-cols", v === "feed" || v === "grid"); state.feedN = 24; render();
  }
  // 보기 방식 안내: 기본으로는 숨기고, ? 버튼에 마우스를 올리거나 누를 때만 버튼 아래에 띄움
  if (!DETAIL_ID) {
  let tourPinned = false, tourT = 0;
  const tourEl = $("#vtour"), helpBtn = $("#viewHelp");
  function placeTour() {
    const r = helpBtn.getBoundingClientRect(), w = Math.min(980, innerWidth - 32);
    tourEl.style.width = w + "px";
    tourEl.style.left = Math.max(16, Math.min(r.left + r.width / 2 - w / 2, innerWidth - 16 - w)) + "px";
    tourEl.style.top = r.bottom + 10 + "px";
  }
  function showTour(on) {
    clearTimeout(tourT);
    tourEl.hidden = !on; helpBtn.setAttribute("aria-expanded", on);
    if (!on) { tourPinned = false; return; }
    $$("#vtour [data-tour]").forEach((b) => b.classList.toggle("on", b.dataset.tour === state.view));
    placeTour();
  }
  const tourLater = (on, ms) => { clearTimeout(tourT); tourT = setTimeout(() => showTour(on), ms); };
  $$("#vtour [data-tour]").forEach((b) => b.addEventListener("click", () => { showTour(false); setView(b.dataset.tour); }));
  $("#vtourX").addEventListener("click", () => showTour(false));
  helpBtn.addEventListener("click", (e) => { e.stopPropagation(); if (tourPinned) showTour(false); else { showTour(true); tourPinned = true; } });
  if (matchMedia("(hover:hover)").matches) {
    helpBtn.addEventListener("mouseenter", () => { if (tourEl.hidden) tourLater(true, 150); else clearTimeout(tourT); });
    helpBtn.addEventListener("mouseleave", () => { if (!tourPinned) tourLater(false, 250); });
    tourEl.addEventListener("mouseenter", () => clearTimeout(tourT));
    tourEl.addEventListener("mouseleave", () => { if (!tourPinned) tourLater(false, 250); });
  }
  document.addEventListener("click", (e) => { if (!tourEl.hidden && !e.target.closest("#vtour, #viewHelp")) showTour(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !tourEl.hidden) showTour(false); });
  addEventListener("scroll", () => { if (!tourEl.hidden) placeTour(); }, { passive: true });
  addEventListener("resize", () => { if (!tourEl.hidden) placeTour(); });
  }
  const CTX = [["thumb", "유튜브 썸네일"], ["book", "책 본문"], ["sub", "영상 자막"], ["menu", "카페 메뉴판"], ["card", "카드뉴스"], ["ui", "문서·UI"]];
  if ($("#ctxChips")) $("#ctxChips").innerHTML = CTX.map(([k, l]) => `<button class="tbtn${k === state.ctx ? " on" : ""}" data-ctx="${k}">${l}</button>`).join("");
  $$("[data-ctx]").forEach((b) => b.addEventListener("click", () => { state.ctx = b.dataset.ctx; $$("[data-ctx]").forEach((x) => x.classList.toggle("on", x === b)); syncBodyPanel(); render(); }));
  // 책 본문 맥락: 내 원고를 붙여 넣어 긴 글로 비교(이 브라우저에만 저장, 서버로 보내지 않음)
  function syncBodyPanel() { $("#bodyPanel").hidden = !(state.view === "ctx" && state.ctx === "book"); }
  if ($("#bodyText")) $("#bodyText").value = state.body;
  let bodyT = null;
  $("#bodyText")?.addEventListener("input", (e) => { state.body = e.target.value; clearTimeout(bodyT); bodyT = setTimeout(() => { try { localStorage.setItem("ls_body", state.body); } catch (x) {} render(); }, 250); });
  [["bodySize", "px"], ["bodyLh", "%"], ["bodyLs", ""]].forEach(([k, u]) => $("#" + k)?.addEventListener("input", (e) => { state[k] = +e.target.value; $("#" + k + "V").textContent = e.target.value + u; render(); }));
  $("#bodyReset")?.addEventListener("click", () => { state.body = ""; $("#bodyText").value = ""; try { localStorage.removeItem("ls_body"); } catch (x) {} render(); });
  // 휴대폰: '조절'로 크기·굵기·반전 펼치기 / 1060px 이하: '필터' 시트
  $("#deckMore")?.addEventListener("click", (e) => { const on = $(".deck").classList.toggle("more"); e.currentTarget.setAttribute("aria-expanded", on); e.currentTarget.textContent = on ? "조절 ▴" : "조절 ▾"; });
  const sideOpen = (on) => { document.body.classList.toggle("side-open", on); $("#filterBtn")?.setAttribute("aria-expanded", on); $("#sideBackdrop").hidden = !on; };
  $("#filterBtn")?.addEventListener("click", () => sideOpen(true));
  $("#sideClose")?.addEventListener("click", () => sideOpen(false));
  $("#sideBackdrop")?.addEventListener("click", () => sideOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("side-open")) sideOpen(false); });
  // 상황별 시작·용도 추천을 누르면 시트를 닫고 결과로
  document.addEventListener("click", (e) => { if (document.body.classList.contains("side-open") && e.target.closest("#side [data-coll], #side .wiz-cta")) sideOpen(false); });
  $("#liveOnly")?.addEventListener("change", (e) => { state.liveOnly = e.target.checked; render(); });
  // 정렬: 용도 추천을 적용하면 '추천 순'이 생기고, 다른 정렬을 고르면 그 정렬이 그대로 적용된다
  function setSort(v) {
    const sel = $("#sort"); let opt = sel.querySelector('option[value="rec"]');
    if (v === "rec" && !opt) { opt = document.createElement("option"); opt.value = "rec"; opt.textContent = "추천 순"; sel.prepend(opt); }
    if (v !== "rec" && opt && !state.rank) opt.remove();
    state.sort = v; sel.value = v;
  }
  $("#sort")?.addEventListener("change", (e) => { state.sort = e.target.value; render(); });
  let sqT = null, sqLast = "";
  if (!DETAIL_ID) $("#qTop").addEventListener("input", (e) => {
    state.q = e.target.value.trim(); render();
    // 방문 통계: 입력을 1.5초 멈춘 검색어만(합계). 결과 수가 0이면 '찾는데 없는 폰트'로도 집계
    clearTimeout(sqT); sqT = setTimeout(() => { const v = state.q; if (v && v !== sqLast && window.lsSearch) { sqLast = v; window.lsSearch(v, filtered().length); } }, 1500);
  });
  $("#themeBtn").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", cur); try { localStorage.setItem("ls_theme", cur); } catch (e) {}
  });

  // ---------- 필터 구성 ----------
  const cats = ["전체", ...new Set(FONTS.map((f) => f.category))];
  if ($("#catGrp")) $("#catGrp").innerHTML = cats.map((c) => `<button class="fbtn${c === "전체" ? " on" : ""}" data-cat="${c}">${c}<span class="n">${c === "전체" ? FONTS.length : FONTS.filter((f) => f.category === c).length}</span></button>`).join("");
  $$("[data-cat]").forEach((b) => b.addEventListener("click", () => { state.cat = b.dataset.cat; $$("[data-cat]").forEach((x) => x.classList.toggle("on", x === b)); render(); }));
  if ($("#moodGrp")) $("#moodGrp").innerHTML = MOODS.map((m) => `<button class="fbtn" data-mood="${m}">${m}</button>`).join("");
  $$("[data-mood]").forEach((b) => b.addEventListener("click", () => { toggleSet(state.mood, b.dataset.mood); b.classList.toggle("on"); render(); }));
  $("#moodClear")?.addEventListener("click", () => { state.mood.clear(); $$("[data-mood]").forEach((x) => x.classList.remove("on")); render(); });
  const LIC_FILTERS = [{ key: "commercial", label: "상업용 OK", keys: ["print", "web", "video", "bici", "package"] }, ...LICENSE_CATS.filter((c) => c.key !== "ofl").map((c) => ({ key: c.key, label: c.label, keys: [c.key] }))];
  if ($("#licGrp")) $("#licGrp").innerHTML = LIC_FILTERS.map((p) => `<button class="fbtn ok" data-lic="${p.key}">${p.label}</button>`).join("");
  $$("[data-lic]").forEach((b) => b.addEventListener("click", () => {
    const p = LIC_FILTERS.find((x) => x.key === b.dataset.lic);
    const on = p.keys.every((k) => state.lic.has(k));
    p.keys.forEach((k) => (on ? state.lic.delete(k) : state.lic.add(k)));
    syncLic(); render();
  }));
  function syncLic() { $$("[data-lic]").forEach((b) => { const p = LIC_FILTERS.find((x) => x.key === b.dataset.lic); b.classList.toggle("on", p.keys.every((k) => state.lic.has(k))); }); }
  $("#licClear")?.addEventListener("click", () => { state.lic.clear(); syncLic(); render(); });
  $$("[data-cov]").forEach((b) => b.addEventListener("click", () => { toggleSet(state.cov, b.dataset.cov); b.classList.toggle("on"); render(); }));
  $("#coverOnly")?.addEventListener("change", (e) => { state.coverOnly = e.target.checked; if (e.target.checked) ev("cover_only"); render(); });
  $("#favOnly")?.addEventListener("change", (e) => { state.favOnly = e.target.checked; render(); });
  function toggleSet(set, k) { set.has(k) ? set.delete(k) : set.add(k); }

  // 상황별 큐레이션: 분류 + 맥락 + 문장을 한 번에
  if ($("#collList")) $("#collList").innerHTML = COLLECTIONS.map((c) => `<button data-coll="${c.id}"><b>${c.title}</b><span>${c.desc}</span></button>`).join("");
  $$("[data-coll]").forEach((b) => b.addEventListener("click", () => {
    const c = COLLECTIONS.find((x) => x.id === b.dataset.coll);
    if (state.coll === c.id) { state.coll = null; state.cat = "전체"; setView("list"); }
    else {
      state.coll = c.id; state.cat = c.cat; state.ctx = c.ctx; setText(c.text);
      $$("[data-ctx]").forEach((x) => x.classList.toggle("on", x.dataset.ctx === c.ctx));
      setView("ctx");
    }
    $$("[data-cat]").forEach((x) => x.classList.toggle("on", x.dataset.cat === state.cat));
    $$("[data-coll]").forEach((x) => x.classList.toggle("on", x.dataset.coll === state.coll));
    window.scrollTo({ top: $(".deck").offsetTop - 56, behavior: "smooth" });
  }));
  // 유료 폰트 대안
  if ($("#altList")) $("#altList").innerHTML = ALTERNATIVES.map((a, i) => `<button data-alt="${i}">${a.for}</button>`).join("");
  $$("[data-alt]").forEach((b) => b.addEventListener("click", () => {
    const a = ALTERNATIVES[+b.dataset.alt];
    if (state.onlyLabel === a.for) { state.only = null; state.onlyLabel = ""; }
    else { state.only = new Set(a.ids); state.onlyLabel = a.for; }
    state.rank = null; state.recNote = ""; state.useLic = null; if (state.sort === "rec") setSort("released");
    $$("[data-alt]").forEach((x) => x.classList.toggle("on", ALTERNATIVES[+x.dataset.alt].for === state.onlyLabel)); render();
  }));

  // ---------- 필터링 ----------
  function matrixOk(f, keys) { return keys.every((k) => f.matrix[k] === "ok"); }
  function filtered() {
    state.qUsed = "";
    let list = filterBy(state.q.toLowerCase());
    // 결과가 없으면 덧붙은 말 떼기 → 같은 뜻 다른 말 → 한/영 오타 순으로 다시 찾아 본다
    if (!list.length && state.q && !isChoQuery(state.q)) for (const alt of altQueries(state.q)) { const l = filterBy(alt.toLowerCase()); if (l.length) { state.qUsed = alt; list = l; break; } }
    // 그래도 없으면 낱말마다 따로 찾아 모두 맞는 폰트(가는각진 → 가는 + 각진)
    if (!list.length && state.q && !isChoQuery(state.q)) {
      const toks = tokensOf(relax(state.q) || state.q);
      if (toks.length >= 2) { const sets = toks.map((t) => new Set(filterBy((synOf(t) || t).toLowerCase()))); const l = [...sets[0]].filter((f) => sets.every((st) => st.has(f))); if (l.length) { state.qUsed = toks.map((t) => synOf(t) || t).join(" + "); list = l; } }
    }
    return sortList(list);
  }
  function filterBy(q) {
    const key = nk(q), pick = q && picksByKey.get(pickKey(q));
    return FONTS.filter((f) => {
      if (state.only && !state.only.has(f.id)) return false;
      if (state.cat !== "전체" && f.category !== state.cat) return false;
      if (state.mood.size && ![...state.mood].some((m) => f.mood.includes(m))) return false;
      if (state.lic.size && !matrixOk(f, [...state.lic])) return false;
      if (state.cov.has("11172") && ((covData && covData[f.id]) ? covData[f.id].n : f.cov) < 11172) return false;
      if (state.cov.has("old") && !(detect[f.id] && detect[f.id].old)) return false;
      if (state.cov.has("hanja") && FontTaxonomy.hanja(f, covData) !== "한자 지원") return false;
      if (state.cov.has("multi") && f.weights.length < 3) return false;
      if (state.favOnly && !favs.has(f.id)) return false;
      if (state.coverOnly && covState[f.id] !== "ok") return false;
      if (state.liveOnly && f.intro) return false; // 확인 중·확인 불가는 '지원'으로 치지 않는다
      if (q) {
        if (q === f.id || pick?.ids.has(f.id)) return true;
        if (!LAT && /^(?:한자|한자지원)(?:폰트|서체|글꼴)?(?:찾기)?$/.test(key)) return FontTaxonomy.hanja(f, covData) === "한자 지원";
        if (!LAT && key === "가는" && f.weights.some(w => w <= 300) && !f.weightsUnknown && !f.intro) return true;
        if (isChoQuery(q)) { if (!choseong(f.name).includes(q.replace(/ /g, ""))) return false; }
        else { const hay = (f.name + " " + f.en + " " + f.designer + " " + f.tags.join(" ") + " " + f.mood.join(" ")).toLowerCase(); if (!FontTaxonomy.matches(f, q) && !hay.includes(q) && !(nk(q).length >= 2 && ((nameIdx[f.id] || "").includes(nk(q)) || (f.searchAliases || []).some((a) => nk(a) === nk(q)) || nk(f.name + f.en).includes(nk(q)) || nk((f.holder || "") + f.name).includes(nk(q))))) return false; }
      }
      return true;
    });
  }
  function sortList(list) {
    const s = state.sort;
    if (s === "rec" && state.rank && state.only) return list.sort((a, b) => state.rank.get(a.id) - state.rank.get(b.id)); // 용도 추천 순
    const introLast = (cmp) => (a, b) => (a.intro ? 1 : 0) - (b.intro ? 1 : 0) || cmp(a, b); // 미리보기가 되는 폰트 먼저
    if (s === "pop") list.sort(introLast((a, b) => b.pop - a.pop));
    if (s === "new") list.sort(introLast((a, b) => b.added.localeCompare(a.added) || b.pop - a.pop || (b.released || "0").localeCompare(a.released || "0")));
    if (s === "released") list.sort((a, b) => (b.released || "0").localeCompare(a.released || "0") || b.pop - a.pop);
    if (s === "name") list.sort(introLast((a, b) => a.name.localeCompare(b.name, "ko")));
    if (s === "weights") list.sort(introLast((a, b) => b.weights.length - a.weights.length || b.pop - a.pop));
    if (s === "new") return mixNeighbors(list); // 기본 정렬: 같은 분류·같은 제작사가 연달아 나오지 않게
    return list;
  }
  // 이웃 섞기 — 순서는 거의 유지하면서(앞쪽 30장 안에서 당겨 오고, 12칸 넘게 밀린 카드는 바로 보냄) 바로 앞 카드와 분류가 같거나, 앞 두 장과 제작사가 같은 카드를 피한다.
  // 소개 전용(맨 뒤) 묶음은 따로 섞는다. 조건을 만족하는 카드가 없으면 원래 순서대로.
  function mixNeighbors(list) {
    const maker = (f) => String(f.holder || f.designer || "").split(/[,·(]/)[0].trim();
    const run = (src) => {
      const rest = src.slice(), out = [], at = new Map(src.map((f, i) => [f, i]));
      while (rest.length) {
        if (out.length - at.get(rest[0]) >= 12) { out.push(rest.shift()); continue; } // 12칸 넘게 밀린 카드는 바로(뒤로 계속 밀리지 않게)
        const p1 = out[out.length - 1], p2 = out[out.length - 2]; const win = Math.min(rest.length, 30);
        const ok = (f, strict) => !p1 || ((f.category !== p1.category) && (!strict || (maker(f) !== maker(p1) && (!p2 || maker(f) !== maker(p2)))));
        let k = -1;
        for (let i = 0; i < win && k < 0; i++) if (ok(rest[i], true)) k = i;
        for (let i = 0; i < win && k < 0; i++) if (ok(rest[i], false)) k = i;
        for (let i = 0; i < win && k < 0; i++) if (!p1 || maker(rest[i]) !== maker(p1)) k = i;
        out.push(rest.splice(k < 0 ? 0 : k, 1)[0]);
      }
      return out;
    };
    return [...run(list.filter((f) => !f.intro)), ...run(list.filter((f) => f.intro))];
  }

  // ---------- 렌더 조각 ----------
  const LIC_SHORT = { print: "인쇄", web: "웹", video: "영상", embed: "임베딩", bici: "BI·CI", package: "포장" };
  // 사용 범위 배지: 지금 고른 용도(용도 추천·상황별 시작·사용 범위 필터)에 관련된 칸만 강조하고 나머지는 한 줄로 요약
  const COLL_LIC = { thumb: ["video", "web"], book: ["print"], subtitle: ["video"], menu: ["print", "package"], card: ["web"], doc: ["print"] };
  const focusKeys = () => { const k = new Set(state.useLic || []); (COLL_LIC[state.coll] || []).forEach((x) => k.add(x)); state.lic.forEach((x) => { if (LIC_SHORT[x]) k.add(x); }); return [...k]; };
  // 사용 범위 아이콘(Lucide check · triangle-alert · x, ISC) — 굵은 선으로 통일, 배지·히어로·상세 표에 공통 사용
  const LIC_IC = {
    ok: '<svg class="lic-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    cond: '<svg class="lic-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    no: '<svg class="lic-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  };
  const licenseHint = (f, key) => {
    const translate = text => window.LSUI ? LSUI.t(text) : text;
    const rule = licenseCondition(f, key);
    const hint = rule ? `${translate(rule.label)} — ${translate(rule.reason)}` : translate(f.matrix[key] === "ok" ? "가능" : "불가");
    return esc(translate(LIC_SHORT[key] || key) + " · " + hint);
  };
  const licIc = (v) => LIC_IC[v] || LIC_IC.cond;
  const pillOf = (f, k, key) => {
    const hint = licenseHint(f, k);
    return `<span class="pill ${f.matrix[k]}${key ? " key" : ""}" title="${hint}" aria-label="${hint}">${LIC_SHORT[k]}${licIc(f.matrix[k])}</span>`;
  };
  const pills = (f) => {
    const keys = focusKeys(); const all = Object.keys(LIC_SHORT);
    let h;
    if (!keys.length) h = all.map((k) => pillOf(f, k)).join("");
    else {
      const rest = all.filter((k) => !keys.includes(k)); const no = rest.filter((k) => f.matrix[k] === "no").length, cond = rest.filter((k) => f.matrix[k] === "cond").length;
      h = keys.map((k) => pillOf(f, k, true)).join("") + (rest.length ? `<span class="pill rest" title="${rest.map(k => licenseHint(f, k)).join(" · ")}">그 외 ${no || cond ? [cond ? `조건부 ${cond}` : "", no ? `불가 ${no}` : ""].filter(Boolean).join("·") : "모두 가능"}</span>` : "");
    }
    return h + (f.status === "verified" ? "" : `<span class="pill chk">확인 중</span>`) + (f.intro ? `<span class="pill intro" title="${esc(f.introReason || "")}">소개 전용</span>` : "");
  };
  const famOf = (f) => f.family;
  const wOf = (f) => { const w = state.weight; if (f.weights.includes(w)) return w; return f.weights.reduce((p, c) => Math.abs(c - w) < Math.abs(p - w) ? c : p); };
  function pvText(f, n) {
    if (DB) return f.typeable ? esc(f.sample) : (f.icons || []).slice(0, n || 99).map((x) => `<i class="dbg">${esc(x[0])}</i>`).join(" "); // 딩벳: 입력 문장 대신 견본 기호(기호마다 간격)
    const t = state.text || f.name; const miss = coverage[f.id] || [];
    if (!miss.length) return esc(t);
    return [...t].map((ch) => miss.includes(ch) ? `<span class="miss" title="이 폰트에 없는 글자(참고)">${esc(ch)}</span>` : esc(ch)).join("");
  }
  const covTags = (f) => {
    const d = detect[f.id];
    const hj = FontTaxonomy.hanja(f, covData);
    if (LAT) return `<span class="cov"><span class="y">${esc(f.glyphs || "라틴")}</span></span>`;
    if (!f.cov) return `<span class="cov"><span class="dim">글자수 배포처 확인</span><span class="dim">${hj}</span></span>`;
    return `<span class="cov"><span class="${f.cov >= 11172 ? "y" : ""}">${f.cov >= 11172 ? "11,172" : f.cov.toLocaleString()}자</span>`
      + (d ? `<span class="${d.old ? "y" : "dim"}">옛한글</span>` : "") + `<span class="${hj === "한자 지원" ? "y" : "dim"}" title="${FontTaxonomy.note}">${hj}</span></span>`;
  };
  const missPill = (f) => covState[f.id] === "miss" ? `<span class="pill miss" title="이 폰트에 없는 글자: ${esc(coverage[f.id].join(" "))}">누락 ${coverage[f.id].length}자</span>`
    : covState[f.id] === "pending" ? `<span class="pill chk">글자 확인 중</span>` : covState[f.id] === "na" && covChars.length ? `<span class="pill">글자 지원 미확인</span>` : "";
  const acts = (f) => `<div class="r-acts">
      <button class="abtn fav${favs.has(f.id) ? " on" : ""}" data-fav="${f.id}" aria-label="즐겨찾기">${favs.has(f.id) ? "♥" : "♡"}</button>
      ${f.intro ? "" : `<button class="abtn${cmp.has(f.id) ? " on" : ""}" data-cmp="${f.id}">${cmp.has(f.id) ? "비교 중" : "+ 비교"}</button>`}
      <a class="abtn" data-open="${f.id}" href="/font/${f.id}.html">상세</a></div>`;
  const pvStyle = (f) => `font-family:${famOf(f)};font-size:${state.size}px;font-weight:${wOf(f)}`;

  function rowHTML(f) {
    return `<article class="row" data-id="${f.id}" tabindex="0">
      <div class="r-meta">
        <div class="r-name">${esc(f.name)}<span class="en">${esc(f.en)}</span></div>
        <div class="r-by">${esc(f.designer)}</div>${instHTML(f)}
        <div class="r-spec">${f.weightsUnknown ? "굵기 배포처 확인" : `굵기 ${f.weights.length}종`} · ${f.formats.join("/")}</div>
        ${covTags(f)}
      </div>
      <div class="r-pvwrap">
        ${f.intro ? introBox(f) : `<div class="r-pv" style="${pvStyle(f)}">${pvText(f)}</div>
        <div class="r-weights" style="font-family:${f.family}">${f.weights.map((w) => `<i style="font-weight:${w}">${esc(g1(f))}<small>${w}</small></i>`).join("")}</div>`}
      </div>
      <div class="r-side"><div class="pills">${pills(f)}${missPill(f)}</div>${acts(f)}</div>
    </article>`;
  }
  function cardHTML(f) {
    return `<article class="card" data-id="${f.id}" tabindex="0">
      ${f.intro ? introBox(f) : `<div class="r-pv" style="font-family:${famOf(f)};font-weight:${wOf(f)};font-size:${Math.min(state.size, DB ? 34 : LAT ? 80 : 40)}px">${pvText(f, 8)}</div>`}
      <div class="r-name">${esc(f.name)}<span class="en">${esc(f.designer)}</span></div>${instHTML(f)}
      <div class="pills">${pills(f)}${missPill(f)}</div>
      <div class="foot">${covTags(f)}${acts(f)}</div>
    </article>`;
  }
  const BODY = EN ? "This paragraph shows how the typeface sets as running text across several lines, the way a page of a book or a long article would. Good body type keeps an even color on the page, with comfortable spacing between letters and words, so the eye can move along each line without effort. Numbers like 1,234 and 56.7% and punctuation (quotes, dashes — and commas) should sit naturally beside the letters." : "한글 본문 테스트입니다. 이 문장은 실제 책 본문처럼 여러 줄에 걸쳐 조판되는 모습을 확인하기 위한 장문 샘플입니다. 자간과 행간, 글줄 길이가 읽기에 알맞은지 살펴보세요. 명조체는 긴 글에, 고딕체는 제목과 화면에 자주 쓰입니다. 다람쥐 헌 쳇바퀴에 타고파.";
  function mockHTML(f, ctx) {
    const fam = famOf(f), w = wOf(f), t = esc(state.text || f.name);
    const fs = `font-family:${fam}`;
    switch (ctx) {
      case "thumb": return `<div class="mock thumb" style="${fs}"><div class="ch"><i></i>LETSUM 채널</div><div class="t" style="font-weight:${Math.max(w, f.weights[f.weights.length - 1])}">${t.replace(/(\S+)$/, "<em>$1</em>")}</div><span class="dur">12:34</span></div>`;
      case "book": return `<div class="mock book" style="${fs}"><div class="h" style="font-weight:${f.weights.includes(700) ? 700 : Math.max(w, f.weights[f.weights.length - 1])}">${t}</div><div class="p" style="font-weight:${w};font-size:${state.bodySize}px;line-height:${state.bodyLh}%;letter-spacing:${state.bodyLs / 100}em">${state.body.trim() ? esc(state.body).replace(/\n/g, "<br>") : `${BODY} ${BODY} ${BODY} ${BODY}`}</div><div class="pg">— 27 —</div></div>`;
      case "sub": return `<div class="mock sub"><div class="bar" style="${fs};font-weight:${w}">${t}</div></div>`;
      case "menu": return `<div class="mock menu" style="${fs}"><div class="mt" style="font-weight:${w}">${t}</div>${[["아메리카노", "4,500"], ["카페라떼", "5,000"], ["바닐라 크림 콜드브루", "5,800"], ["제주 말차 라떼", "6,200"]].map(([n, p]) => `<div class="mi" style="font-weight:${w}"><span>${n}</span><b>${p}</b></div>`).join("")}</div>`;
      case "card": return `<div class="mock card" style="${fs}"><div class="cn">01 / 05</div><div class="ct" style="font-weight:${Math.max(w, 700) in f.weights ? 700 : w}">${t}</div><div class="cp" style="font-weight:${w}">${BODY.slice(0, 92)}…</div></div>`;
      case "ui": return `<div class="mock ui" style="${fs};font-weight:${w}"><div class="tabs"><b>일반</b><span>알림</span><span>보안</span></div><div class="win"><div class="ut">${t}</div><div class="ub">변경 사항은 다음 로그인부터 적용됩니다. 계정 설정에서 언제든지 되돌릴 수 있습니다.</div><div class="ubtn">확인</div></div></div>`;
    }
    return "";
  }
  function ctxHTML(f) {
    return `<article class="ctxcard" data-id="${f.id}" tabindex="0">
      ${f.intro ? introBox(f, "ctx") : mockHTML(f, state.ctx)}
      <div class="lab"><div class="r-name">${esc(f.name)}<span class="en">${esc(f.designer)}</span>${instHTML(f)}</div>${acts(f)}</div>
      <div class="pills">${pills(f)}${missPill(f)}</div>
    </article>`;
  }

  // ---------- 이용 지표: 어떤 기능을 하루에 몇 번 썼는지 '합계'만 보낸다 ----------
  // IP·방문자 식별값·검색어·입력 문장은 보내지 않는다. 브라우저 '추적 안 함'·GPC가 켜져 있으면 보내지 않는다.
  const evQ = []; let evT = null;
  const noTrack = navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  // Aggregate in memory, never one request per card. No text, URL or visitor ID.
  const previewCounts = Object.create(null);
  let countTimer;
  function previewCount(name) {
    if (noTrack || location.origin !== 'https://letsum.app') return;
    previewCounts[name] = Math.min(10000,(previewCounts[name] || 0)+1);
    if (!countTimer) countTimer = setTimeout(flushEv,15000);
  }
  function flushEv() {
    clearTimeout(countTimer); countTimer = null;
    if (navigator.onLine === false) return;
    for (const name of Object.keys(previewCounts)) {
      while (previewCounts[name] > 0) {
        const n = Math.min(100,previewCounts[name]); evQ.push({e:name,n}); previewCounts[name] -= n;
      }
    }
    while (evQ.length) {
      const body = JSON.stringify(evQ.splice(0,20));
      try { if (!navigator.sendBeacon || !navigator.sendBeacon("/api/e", new Blob([body], {type:"application/json"}))) fetch("/api/e",{method:"POST",headers:{"content-type":"application/json"},body,keepalive:true}).catch(()=>{}); } catch (_) {}
    }
  }
  addEventListener('online',flushEv);
  function ev(e, v, diagnostic) {
    if (noTrack || !/^https:\/\/letsum\.app$/.test(location.origin)) return;
    if (evQ.length >= 100 && navigator.onLine === false) return;
    evQ.push(v ? { e, v: String(v), ...(diagnostic ? { diagnostic } : {}) } : { e }); clearTimeout(evT); evT = setTimeout(flushEv, 3000);
    if (evQ.length >= 20) flushEv();
  }
  addEventListener("pagehide", flushEv); document.addEventListener("visibilitychange", () => { if (document.hidden) flushEv(); });
  try { if (!sessionStorage.getItem("ls_v")) { sessionStorage.setItem("ls_v", "1"); ev("visit"); } } catch (e) {}
  // 다운로드·배포처 링크: data-dl="zip|page" data-fid="<id>"
  document.addEventListener("click", (e) => { const a = e.target.closest("a[data-dl]"); if (a) { ev(a.dataset.dl === "zip" ? "dl_zip" : "dl_page", a.dataset.fid); installTip(a.dataset.fid, a.dataset.dl, a.pathname); } }, true);

  // ---------- 받은 뒤 설치 안내(운영체제별) ----------
  // 브라우저는 보안상 사이트가 글꼴을 대신 설치할 수 없다 → 받기를 누르면 내 컴퓨터에 맞는 설치 순서와 '설치 후 보이는 이름'을 오른쪽 아래에 알려 준다
  const OS = (() => { const u = navigator.userAgent; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(u) ? "android" : /Mac/.test(u) ? "mac" : /Windows/.test(u) ? "win" : "etc"; })();
  function installTip(id, kind, path) {
    try { if (localStorage.getItem("ls_noTip") === "1") return; } catch (e) {}
    const f = FONTS.find((x) => x.id === id); if (!f || f.sourceOnly) return;
    const n = NAMES[f.id] || {}; const w4 = (n.w || {})[400] || Object.values(n.w || {})[0] || {};
    const gfPage = !EN ? false : /fonts\.google\.com/.test((f.dl || {}).page || "");
    const steps = {
      win: ["받은 zip 파일을 <b>오른쪽 클릭 → 압축 풀기</b>", "글꼴 파일(.ttf·.otf)을 <b>오른쪽 클릭 → 설치</b>", "쓰던 프로그램(파워포인트·포토샵 등)을 <b>껐다 켜면</b> 목록에 보입니다"],
      mac: ["받은 zip 파일을 <b>더블클릭</b>하면 폴더가 풀립니다", "글꼴 파일(.ttf·.otf)을 <b>더블클릭 → 서체 설치</b>", "쓰던 프로그램을 <b>껐다 켜면</b> 목록에 보입니다"],
      ios: ["아이폰·아이패드는 글꼴 설치를 지원하는 앱에서만 쓸 수 있어요", "PC나 Mac에서 설치해 작업하는 것을 권합니다"],
      android: ["안드로이드는 앱마다 글꼴 추가 방법이 다릅니다", "PC나 Mac에서 설치해 작업하는 것을 권합니다"],
    }[OS] || ["받은 파일의 압축을 풀고 글꼴 파일(.ttf·.otf)을 운영체제 글꼴 폴더에 설치하세요"];
    // 리디바탕처럼 설치 파일 자체를 받은 경우에는 압축 해제 단계가 없다.
    if (kind === "zip" && /\.(otf|ttf)$/i.test(path) && (OS === "win" || OS === "mac")) steps.shift();
    const pre = kind === "page" ? [gfPage ? "열린 Google Fonts 페이지 오른쪽 위 <b>Get font → Download all</b>" : "열린 배포처 페이지에서 이용 조건을 확인하고 파일을 받으세요"] : [];
    const nameRow = n.fam || w4.win ? `<p class="it-name">설치 후 프로그램에서 찾을 이름<br><b>${esc(OS === "mac" ? (n.fam || w4.win) : (w4.win || n.fam))}</b>${w4.ps ? ` <small>포토샵 PostScript: ${esc(w4.ps)}</small>` : ""}</p>` : "";
    let el = document.getElementById("instTip");
    if (!el) { el = document.createElement("aside"); el.id = "instTip"; el.className = "inst-tip"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.innerHTML = `<button class="it-x" type="button" aria-label="닫기">×</button>
      <p class="it-k">${esc(f.name)} 설치 방법 · ${{ win: "Windows", mac: "Mac", ios: "iPhone·iPad", android: "Android" }[OS] || "PC"}</p>
      <ol>${[...pre, ...steps].map((x) => `<li>${x}</li>`).join("")}</ol>${nameRow}
      <label class="it-no"><input type="checkbox"> 다시 보지 않기</label>`;
    el.hidden = false;
    el.querySelector(".it-x").onclick = () => { el.hidden = true; };
    el.querySelector(".it-no input").onchange = (e) => { try { localStorage.setItem("ls_noTip", e.target.checked ? "1" : "0"); } catch (x) {} if (e.target.checked) el.hidden = true; };
  }

  // ---------- 좋아요 수·댓글 (Cloudflare Worker /api — 서버가 없거나 실패하면 조용히 숨김) ----------
  const social = {}; let apiOk = true;
  // 같은 GET 요청이 동시에 여러 번 나가지 않게(서버의 과다 요청 차단에 걸리지 않도록) 진행 중인 요청을 같이 씀
  const inflight = new Map();
  function api(path, opt) {
    if (!opt && inflight.has(path)) return inflight.get(path);
    const p = apiRaw(path, opt);
    if (!opt) { inflight.set(path, p); p.finally(() => inflight.delete(path)); }
    return p;
  }
  async function apiRaw(path, opt) {
    if (!apiOk) return null;
    try {
      const r = await fetch("/api/" + path, opt && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(opt) });
      if (!(r.headers.get("content-type") || "").includes("json")) { apiOk = false; return null; }
      const j = await r.json(); return r.ok ? j : { error: j.error || "오류" };
    } catch (e) { return null; }
  }
  const statsWait = new Set(); // 받는 중인 폰트(같은 폰트를 또 요청하지 않음)
  async function loadStats(ids) {
    ids = ids.filter((id) => !social[id] && !statsWait.has(id));
    if (!ids.length) { paintSocial(); return; } // 이미 받은 폰트도 다시 그린 카드에 칠함
    ids.forEach((id) => statsWait.add(id));
    try {
      for (let i = 0; i < ids.length; i += 60) {
        const j = await api("stats?ids=" + ids.slice(i, i + 60).join(","));
        if (!j || j.error) return;
        Object.assign(social, j);
      }
    } finally { ids.forEach((id) => statsWait.delete(id)); }
    paintSocial();
  }
  function paintShots() {
    $$(".ig[data-id]").forEach((card) => {
      const s = social[card.dataset.id]; if (!s || !s.shots || !s.shots.length || card.dataset.shots) return;
      card.dataset.shots = "1";
      const tr = card.querySelector(".ig-track"); const first = tr.firstElementChild;
      const html = s.shots.map((x) => `<div class="ig-s ig-shot"><img src="/api/shot/${x.id}" alt="사용 사례" loading="lazy"><span class="ig-cap2">사용 사례 · ${esc(x.name)}</span></div>`).join("");
      first.insertAdjacentHTML("afterend", html);
      const n = tr.children.length - (tr.querySelector(".ig-clone") ? 1 : 0); const m = card.querySelector(".ig-media");
      let dots = m.querySelector(".ig-dots");
      if (!dots) { m.insertAdjacentHTML("beforeend", '<button class="ig-nav prev" aria-label="이전 이미지">‹</button><button class="ig-nav next" aria-label="다음 이미지">›</button><div class="ig-dots"></div>'); dots = m.querySelector(".ig-dots"); bindCarousel(m); }
      dots.innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k ? "" : "on"}"></i>`).join("");
    });
  }
  function paintSocial() {
    paintShots();
    $$("[data-likes]").forEach((el) => { const s = social[el.dataset.likes]; el.textContent = s && s.likes ? s.likes.toLocaleString() : ""; });
    $$("[data-cmts]").forEach((el) => { const s = social[el.dataset.cmts]; el.textContent = s && s.comments ? s.comments.toLocaleString() : ""; });
    $$("[data-likeline]").forEach((el) => { const s = social[el.dataset.likeline]; el.textContent = s && s.likes ? `좋아요 ${s.likes.toLocaleString()}개` : ""; });
    // 카드엔 대표 댓글 1개만(서버가 좋아요 가장 많은 댓글, 없으면 첫 댓글을 줌) — 이름 대신 원형 사람 아이콘, 닉네임은 '익명'이 아닐 때만
    $$("[data-recent]").forEach((el) => { const s = social[el.dataset.recent]; const c = s && s.recent && s.recent[0];
      el.innerHTML = c ? `<span class="ig-rav" aria-hidden="true">${IC.person}</span><span class="ig-rtx">${c.name && c.name !== "익명" ? `<b>${esc(c.name)}</b> ` : ""}${esc(c.body)}</span>` : ""; });
  }
  // 좋아요 = 즐겨찾기(이 브라우저) + 서버 좋아요 수
  async function toggleLike(id) {
    const on = !favs.has(id); toggleSet(favs, id); save("fm_favs", [...favs]);
    try { const fs = LS("ls_favsnap", {}); const f = FONTS.find((x) => x.id === id); if (on && f) fs[id] = snap(f); else delete fs[id]; save("ls_favsnap", fs); } catch (e) {}
    const s = social[id] || (social[id] = { likes: 0, comments: 0, liked: false });
    s.likes = Math.max(0, s.likes + (on ? 1 : -1)); s.liked = on;
    if (on) ev("like", id);
    const j = await api("like", { id, on });
    if (j && !j.error) s.likes = j.likes;
    return on;
  }
  const IC = {
    heart: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.6 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    person: '<svg viewBox="0 0 24 24" width="14" height="14"><circle cx="12" cy="9" r="4" fill="currentColor"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6z" fill="currentColor"/></svg>',
    cmt: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.4L3.5 20.5l1.6-4.4A8.4 8.4 0 1 1 20.5 11.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    save: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4.6-6 4.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  };

  // ---------- 피드 보기 (인스타그램식 카드) ----------
  // 한 폰트 = 한 게시물. 가운데 이미지는 넘겨 보는 슬라이드: ① 문장 샘플 ② 디자인 적용안 ③ 설명 카드 ④ 굵기 가족
  // 좋아요는 즐겨찾기(이 브라우저에만 저장), 저장은 비교 담기. 서버가 없어 좋아요 수·댓글은 표시하지 않는다(가짜 숫자 금지).
  const FEED_BG = [["var(--lime)", "var(--lime-ink)"], ["var(--ink)", "var(--paper)"], ["#e9e4d8", "#1b1b1b"], ["#dfe7f3", "#14213d"], ["#f3e1dc", "#3a1a12"]];
  const FEED_CTX = { "디스플레이": "thumb", "명조": "book", "손글씨": "card", "고딕": "ui" };
  // 영문 피드 글자 크기: 기본 15cqw(짧으면 20), 가장 긴 단어가 한 줄에 들어가지 않으면 그만큼만 줄인다(넘치는 줄은 CSS가 3줄로 자름)
  function enFit(t) {
    const longest = Math.max(1, ...String(t).split(/\s+/).map((w) => w.length));
    const base = String(t).length <= 12 ? 20 : 15;
    return Math.max(10, Math.min(base, Math.floor(84 / (longest * 0.62) * 2) / 2)); // 가장 긴 단어가 한 줄(폭 84cqw)에 들어가는 크기까지만
  }

  // 피드 카드 슬라이드 — 정사각 영역의 폭(cqw)에 맞춰 글자 크기를 정하므로 카드 크기가 달라도 비율이 같다
  const FEED_POSTER = {
    "디스플레이": (f, t, fam) => `<div class="ig-s fp fp-thumb" style="font-family:${fam}"><div class="fp-ch"><i></i>LETSUM 채널 · 조회수 12만회</div><div class="fp-t" style="font-weight:${f.weights[f.weights.length - 1]}">${esc(t).replace(/(\S+)$/, "<em>$1</em>")}</div><span class="fp-dur">12:34</span><span class="ig-cap2">유튜브 썸네일 적용안</span></div>`,
    "명조": (f, t, fam) => `<div class="ig-s fp fp-book" style="font-family:${fam}"><div class="fp-k">제1장</div><div class="fp-t" style="font-weight:${f.weights.includes(700) ? 700 : f.weights[f.weights.length - 1]}">${esc(t)}</div><p style="font-weight:${f.weights.includes(400) ? 400 : f.weights[0]}">${state.body.trim() ? esc(state.body) : BODY}</p><div class="fp-pg">— 27 —</div><span class="ig-cap2">책 본문 적용안</span></div>`,
    "손글씨": (f, t, fam) => `<div class="ig-s fp fp-note" style="font-family:${fam}"><div class="fp-k">To. 오늘의 나에게</div><div class="fp-t">${esc(t)}</div><div class="fp-sign">— 렛섬 드림</div><span class="ig-cap2">손편지·카드 적용안</span></div>`,
    "고딕": (f, t, fam) => `<div class="ig-s fp fp-ui" style="font-family:${fam}"><div class="fp-win"><div class="fp-bar"><b>알림</b><span>방금</span></div><div class="fp-t" style="font-weight:${f.weights.includes(700) ? 700 : f.weights[f.weights.length - 1]}">${esc(t)}</div><p style="font-weight:${f.weights.includes(400) ? 400 : f.weights[0]}">변경 사항은 다음 로그인부터 적용됩니다. 계정 설정에서 언제든지 되돌릴 수 있습니다.</p><div class="fp-btn">확인</div></div><span class="ig-cap2">앱 화면 적용안</span></div>`,
  };
  // 글자 효과 적용안(CSS만으로 그림) — 분류로 효과 4가지를, 분위기로 그라데이션 색을 고른다
  const FX_LABEL = { outline: "외곽선", extrude: "3D 입체", retro: "레트로 오프셋", glitch: "글리치", grad: "그라데이션", shadow: "드롭섀도", neon: "네온 사인", press: "레터프레스", chalk: "칠판", thin: "가는 외곽선" };
  const FX_BY_CAT = { "디스플레이": ["outline", "extrude", "retro", "glitch"], "고딕": ["shadow", "grad", "neon", "outline"], "명조": ["press", "grad", "shadow", "thin"], "손글씨": ["neon", "chalk", "grad", "shadow"] };
  const GRAD_BY_MOOD = { "강렬한": "metal", "세련된": "metal", "귀여운": "candy", "발랄한": "candy", "따뜻한": "sunset", "고전적": "gold", "차분한": "ocean", "단정한": "ocean" };
  function fxTiles(f, t, n) {
    let fx = (FX_BY_CAT[f.category] || FX_BY_CAT["고딕"]).slice();
    if (f.category === "디스플레이" && !(f.mood || []).includes("강렬한")) fx[3] = "grad";
    const grad = GRAD_BY_MOOD[(f.mood || []).find((m) => GRAD_BY_MOOD[m])] || (f.category === "명조" ? "gold" : "ocean");
    const w = f.weights[f.weights.length - 1];
    const word = DB && !f.typeable ? t : [...(t.split(/\s+/).find(Boolean) || f.name)].slice(0, n).join("");
    return fx.map((k) => `<div class="fx fx-${k}${k === "grad" ? " g-" + grad : ""}"><span style="font-family:${famOf(f)};font-weight:${w}" data-t="${esc(word)}">${esc(word)}</span><i>${FX_LABEL[k]}</i></div>`).join("");
  }
  function fxSlide(f, t) {
    return `<div class="ig-s ig-fx">${fxTiles(f, t, 5)}<span class="ig-cap2">효과 적용안</span></div>`;
  }
  // 딩벳 피드: ① 견본 기호 크게 ② 기호표(이름 포함) ③ 효과 ④ 설명 ⑤ 굵기
  function dbSlides(f, i, info) {
    const [bg, fg] = FEED_BG[i % FEED_BG.length]; const fam = famOf(f), w = wOf(f); const ic = f.icons || [];
    const big = f.typeable ? `<div class="sm-t" style="font-family:${fam};font-weight:${w};font-size:${f.typeable ? 13 : 16}cqw">${esc(f.sample)}</div>`
      : `<div class="db-big" style="font-family:${fam};font-weight:${w}">${ic.slice(0, 9).map((x) => `<i>${esc(x[0])}</i>`).join("")}</div>`;
    const sheet = f.typeable ? "" : `<div class="ig-s db-sheet"><div class="db-cells">${ic.slice(0, 12).map((x) => `<div><i style="font-family:${fam};font-weight:${w}">${esc(x[0])}</i><small>${esc(x[1])}</small></div>`).join("")}</div><span class="ig-cap2">기호표 · ${esc(f.glyphs)}</span></div>`;
    const ws = f.weights.length > 6 ? f.weights.filter((_, k) => k % 2 === 0 || k === f.weights.length - 1) : f.weights;
    const wsS = ic.slice(0, f.typeable ? 1 : 4).map((x) => x[0]).join(f.liga ? " " : "");
    return [
      `<div class="ig-s ig-sample db-s" style="background:${bg};color:${fg}">${big}<span class="ig-cap2">${esc(f.name)}</span></div>`,
      sheet, fxSlide(f, f.typeable ? f.sample : ic.slice(0, 3).map((x) => x[0]).join(f.liga ? " " : "")), info,
      f.weights.length > 1 ? `<div class="ig-s ig-weights" style="font-family:${f.family}">${ws.map((x) => `<div style="font-weight:${x}"><b>${esc(wsS)}</b><small>${x}</small></div>`).join("")}<span class="ig-cap2">굵기 ${f.weights.length}종</span></div>` : "",
    ].filter(Boolean);
  }
  function feedSlides(f, i) {
    const [bg, fg] = FEED_BG[i % FEED_BG.length];
    const t = state.text || f.name;
    // 라틴 글자는 한글보다 폭이 절반 정도라 같은 크기면 작아 보인다 → 영문은 약 2배
    // 크기는 거의 고정(문장 길이에 따라 들쑥날쑥하지 않게) — 넘치면 줄 수를 잘라 '…'(한글 4줄 · 영문 3줄)
    const sz = EN ? enFit(t) : [...t].length <= 6 ? 16 : 12;
    const meta = [!LAT ? FontTaxonomy.hanja(f, covData) : "", !LAT && FontTaxonomy.group(f) ? FontTaxonomy.group(f).name : "", f.weightsUnknown ? "" : `굵기 ${f.weights.length}종`, DB ? f.glyphs : EN ? (f.variable ? "가변" : "") : f.cov ? `한글 ${f.cov >= 11172 ? "11,172" : f.cov.toLocaleString()}자` : "", f.released ? `${fmtRel(f.released)} 출시` : ""].filter(Boolean).join(" · ");
    const info = `<div class="ig-s ig-info"><div class="ii-k">${esc(f.category)} · ${esc(licInfo(f).short)}</div>
      <div class="ii-n" style="${f.intro || DB ? "" : `font-family:${f.family};font-weight:${f.weights[f.weights.length - 1]}`}">${esc(f.name)}</div>
      <p data-ui-editorial>${esc(f.desc)}</p><div class="ii-m">${esc(meta)}</div></div>`;
    if (f.intro) return [`<div class="ig-s ig-intro">${introBox(f, "big")}</div>`, info];
    if (DB) return dbSlides(f, i, info);
    const ws = f.weights.length > 6 ? f.weights.filter((_, k) => k % 2 === 0 || k === f.weights.length - 1) : f.weights;
    return [
      `<div class="ig-s ig-sample" style="background:${bg};color:${fg}"><div class="sm-t" style="font-family:${famOf(f)};font-weight:${wOf(f)};font-size:var(--feed-specimen-size,${sz}cqw)">${esc(t)}</div><span class="ig-cap2">${esc(f.name)}</span></div>`,
      (FEED_POSTER[f.category] || FEED_POSTER["고딕"])(f, t, famOf(f)),
      fxSlide(f, t),
      info,
      `<div class="ig-s ig-weights" style="font-family:${f.family}">${ws.map((w) => `<div style="font-weight:${w}"><b>가나다 Aa 123</b><small>${w}</small></div>`).join("")}<span class="ig-cap2">굵기 ${f.weights.length}종${ws.length < f.weights.length ? " 중 일부" : ""}</span></div>`,
    ];
  }
  // 배포 주체 아이콘(빌드 때 받은 파비콘·로고) — 없으면 글자 아바타
  let avatars = {};
  if (!DETAIL_ID) fetch("data/avatars.json?v=2").then((r) => (r.ok ? r.json() : {})).then((j) => { avatars = j || {}; if (state.view === "feed") $$(".ig[data-id]").forEach((c) => { const a = avatars[c.dataset.id]; const el = c.querySelector(".ig-av"); if (a && el && !el.querySelector("img")) { el.innerHTML = `<img src="${a.icon}" alt="">`; el.classList.add("img"); const s = c.querySelector(".ig-who small"); if (s) s.textContent = a.label; } }); }).catch(() => {});
  const avHTML = (f) => { const a = avatars[f.id]; return a ? `<span class="ig-av img" aria-hidden="true"><img src="${a.icon}" alt=""></span>` : `<span class="ig-av" aria-hidden="true">${esc([...(f.holder || f.designer)][0] || "L")}</span>`; };
  function feedHTML(f, i) {
    const sl = feedSlides(f, i); const dl = dlFor(f); const av = avatars[f.id];
    return `<article class="ig" data-id="${f.id}" tabindex="0">
      <header class="ig-h">${avHTML(f)}
        <div class="ig-who"><b>${esc(f.name)}</b><small>${esc(av ? av.label : f.designer)}</small></div>
        <a class="ig-follow" data-open="${f.id}" href="/font/${f.id}.html">상세</a></header>
      <div class="ig-media">
        <div class="ig-track">${sl.join("")}</div>
        ${sl.length > 1 ? `<button class="ig-nav prev" aria-label="이전 이미지">‹</button><button class="ig-nav next" aria-label="다음 이미지">›</button>
        <div class="ig-dots">${sl.map((_, k) => `<i class="${k ? "" : "on"}"></i>`).join("")}</div>` : ""}
      </div>
      <div class="ig-act">
        <button class="ig-ic${favs.has(f.id) ? " on" : ""}" data-like="${f.id}" aria-label="좋아요" title="좋아요 — 즐겨찾기에도 저장">${IC.heart}</button>
        <button class="ig-ic ig-cn" data-cmt="${f.id}" aria-label="댓글" title="댓글 모두 보기">${IC.cmt}<span class="ig-n" data-cmts="${f.id}"></span></button>
        <button class="ig-ic" data-share="${f.id}" aria-label="공유" title="링크 공유">${IC.share}</button>
        ${f.intro ? "" : `<button class="ig-ic${cmp.has(f.id) ? " on" : ""}" data-cmp="${f.id}" aria-label="비교에 저장" title="저장 — 비교에 담기">${IC.save}</button>`}
        <span class="ig-right">
          ${dl.ok ? dlBtn(f, dl, "ig-pill dl", "퀵다운", dl.files.length > 1 ? `${dl.srcName}에서 형식 골라 받기` : `${dl.srcName}에서 파일 바로 받기`) : ""}
          <button class="ig-pill" data-lic-open="${f.id}" title="${esc(licInfo(f).full)} — 사용 범위 보기">라이선스</button>
          <a class="ig-pill" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener" title="원 배포처 페이지(${esc(dl.srcName)})">${f.sourceOnly ? "빌드 안내 ↗" : "받기 ↗"}</a>
        </span>
      </div>
      <div class="ig-body">
        <p class="ig-likes" data-likeline="${f.id}"></p>
        <div class="ig-titlerow"><span class="ig-lics">${pills(f)}</span></div>
        <p class="ig-tags">${[f.category, ...f.tags, ...f.mood].slice(0, 6).map((x) => `#${esc(String(x).replace(/\s+/g, ""))}`).join(" ")}</p>
        ${window.LSShowcase ? LSShowcase.feed(f.id) : ""}
        <button type="button" class="ig-recent" data-cmt="${f.id}" data-recent="${f.id}" title="리뷰 모두 보기"></button>
      </div>
    </article>`;
  }
  let lastScroll = 0; addEventListener("scroll", () => { lastScroll = Date.now(); }, { passive: true });
  // '동작 줄이기'(윈도우 '애니메이션 효과' 끔) 설정이어도 넘김은 유지하고, 미끄러지는 대신 바로 바꾼다
  const canHover = matchMedia("(hover:hover)").matches;
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const carouselDisposers = new Map();
  function disposeCarousels() { for (const dispose of carouselDisposers.values()) dispose(); carouselDisposers.clear(); }
  function bindCarousel(m) {
    if (m.dataset.bound) return; m.dataset.bound = "1";
    const tr = m.querySelector(".ig-track");
    let disposed = false, t = null, t0 = null, se = null, fade = null;
    const stop = () => { clearInterval(t); clearTimeout(t0); clearTimeout(se); clearTimeout(fade); t = t0 = se = fade = null; };
    carouselDisposers.set(m, () => { disposed = true; stop(); });
    const loadWeights = () => { const card = m.closest('[data-id]'); if (card) { const f = idOf(card); ensureFace(f,true).then(ok => { if (ok && card.isConnected) ensureFace(f,false,f.weights); }); } };
    m.addEventListener('pointerdown', loadWeights, { passive: true });
    m.addEventListener('mouseenter', loadWeights);
    // 마우스를 올리면 1.6초마다 다음 이미지로 — 마지막 뒤에 첫 장 복제를 붙여 계속 왼쪽으로 넘어가는 무한 반복(되감기 없음)
    const count = () => tr.children.length - (tr.querySelector(".ig-clone") ? 1 : 0);
    const kOf = () => Math.round(tr.scrollLeft / tr.clientWidth);
    // 진행 중인 부드러운 넘김·스냅을 끊고 첫 장으로 순간 이동
    const jump0 = () => { if (disposed) return; tr.style.scrollSnapType = "none"; tr.scrollLeft = 0; requestAnimationFrame(() => { if (disposed) return; tr.scrollLeft = 0; tr.style.scrollSnapType = ""; }); };
    // 고정 견본은 읽는 동안 유지하고 버튼과 스와이프로만 다음 장을 보인다.
    if (canHover && count() > 1 && !tr.querySelector(".gr-sample")) {
      const cl = tr.children[0].cloneNode(true); cl.setAttribute("aria-hidden", "true"); cl.classList.add("ig-clone"); tr.appendChild(cl);
      const card = m.closest(".ig") || m;
      const step = () => { if (disposed || !m.isConnected || document.hidden) { stop(); return; } const real = count(); let k = kOf(); if (k >= real) { tr.style.scrollSnapType = "none"; tr.scrollLeft = 0; tr.style.scrollSnapType = ""; k = 0; } tr.scrollTo({ left: (k + 1) * tr.clientWidth, behavior: lessMotion ? "auto" : "smooth" }); };
      // 복제 장(=첫 장과 같은 그림)에 도착하면 보이지 않게 진짜 첫 장으로 순간 이동
      const snap = () => { if (kOf() >= count()) jump0(); };
      tr.addEventListener("scroll", () => { clearTimeout(se); se = setTimeout(snap, 140); }, { passive: true });
      // 0.7초 이상 머물 때만 시작(스크롤하며 스치는 것은 무시)
      card.addEventListener("mouseenter", () => {
        clearInterval(t); clearTimeout(t0);
        t0 = setTimeout(() => { if (disposed || !m.isConnected || Date.now() - lastScroll < 300 || !card.matches(":hover")) return; step(); t = setInterval(step, lessMotion ? 2200 : 1600); }, 700);
      });
      // 떠나면 멈추고, 뒤로 감기는 움직임 없이 살짝 사라졌다 첫 장으로 나타남
      card.addEventListener("mouseleave", () => {
        clearInterval(t); clearTimeout(t0); t = t0 = null;
        if (tr.scrollLeft < 2) return;
        tr.classList.add("ig-fade");
        fade = setTimeout(() => { jump0(); requestAnimationFrame(() => requestAnimationFrame(() => tr.classList.remove("ig-fade"))); }, 180);
      });
    }
    const go = (d) => tr.scrollBy({ left: d * tr.clientWidth, behavior: "smooth" });
    m.addEventListener("click", (e) => { const b = e.target.closest(".ig-nav"); if (b) go(b.classList.contains("prev") ? -1 : 1); });
    tr.addEventListener("scroll", () => { const k = kOf() % count(); m.querySelectorAll(".ig-dots i").forEach((d, j) => d.classList.toggle("on", j === k)); }, { passive: true });
  }
  function bindFeed(host) {
    host.querySelectorAll(".ig-media").forEach(bindCarousel);
    host.querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", async () => {
      const f = FONTS.find((x) => x.id === b.dataset.share);
      const url = `${location.origin}/font/${f.id}.html`; ev("share", f.id);
      try { if (navigator.share) { await navigator.share({ title: `${f.name} — LETSUM`, text: f.desc, url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); b.classList.add("done"); b.title = "링크 복사됨"; setTimeout(() => b.classList.remove("done"), 1500); } catch (e) { prompt("링크를 복사하세요", url); }
    }));
    host.querySelectorAll("[data-like]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.like; b.classList.toggle("on", !favs.has(id)); b.classList.add("pop");
      setTimeout(() => b.classList.remove("pop"), 300);
      const p = toggleLike(id); paintSocial(); await p; paintSocial();
    }));
    host.querySelectorAll("[data-cmt]").forEach((b) => b.addEventListener("click", () => openDetail(b.dataset.cmt, "comments")));
    host.querySelectorAll("[data-lic-open]").forEach((b) => b.addEventListener("click", () => openDetail(b.dataset.licOpen, "license")));
    loadStats([...host.querySelectorAll(".ig[data-id]")].map((el) => el.dataset.id));
  }

  // ---------- 메인 렌더 ----------
  let renderSig = "", shownN = 60, renderedN = 0, moreObserver = null;
  // 목록 불러오기: 120종까지만 화면 끝에서 자동으로 이어 붙이고, 그 뒤는 '더 보기' 버튼으로(푸터에 늘 닿도록)
  const AUTO_MAX = 120, STEP = 60;
  // 다른 페이지에 갔다가 돌아오면 불러온 개수·위치를 되살림(이 탭에서만)
  let restore = null; try { restore = JSON.parse(sessionStorage.getItem("ls_listpos") || "null"); } catch (e) {}
  const savePos = () => { if (DETAIL_ID) return; try { sessionStorage.setItem("ls_listpos", JSON.stringify({ sig: renderSig, n: shownN, y: scrollY })); } catch (e) {} };
  addEventListener("pagehide", savePos); document.addEventListener("visibilitychange", () => { if (document.hidden) savePos(); });
  function render(append = false) {
    if (DETAIL_ID) { updateDetailCoverage(); return; }
    const list = filtered();
    $("#count").innerHTML = `<b>${list.length}</b> / ${FONTS.length}종`;
    const host = $("#results");
    if (moreObserver) { moreObserver.disconnect(); moreObserver = null; }
    // 한 번에 다 그리지 않고 60개씩: 끝에 닿으면 이어서 그린다(DOM을 가볍게)
    const sig = state.view + "|" + list.length + "|" + (list[0] || {}).id;
    if (sig !== renderSig) {
      append = false; renderSig = sig; shownN = STEP;
      if (restore && restore.sig === sig) { shownN = Math.max(STEP, restore.n | 0); const y = restore.y; restore = null; setTimeout(() => scrollTo(0, y), 60); }
    }
    if (!append) { disposeCarousels(); resetFaceObservers(); renderedN = 0; }
    const retained = !append && list.length && state.view === 'feed' && host.querySelector(':scope > .igrid');
    const keep = typeof retained?.replaceFeedCards === 'function';
    let mount = append || keep ? document.createElement('div') : host;
    const start = append ? renderedN : 0;
    const part = list.slice(start, shownN);
    const more = list.length > shownN ? `<div class="more-sentinel" id="moreSentinel"><button class="btn ghost" id="moreBtn">더 보기 <small>${shownN} / ${list.length}종</small></button>${shownN >= AUTO_MAX ? `<p class="more-help">찾는 폰트가 따로 있나요? <button class="linklike" data-more="wiz">용도로 고르기</button> · <button class="linklike" data-more="filter">필터로 좁히기</button> · <button class="linklike" data-more="search">이름으로 검색</button></p>` : ""}</div>` : "";
    const hits = state.q && !isChoQuery(state.q) ? list.slice(0, 3).map((f) => [f, nameHit(f, state.q)]).filter(([f, h]) => h && !(f.name + f.en).toLowerCase().includes(state.q.toLowerCase())) : [];
    const hitBar = hits.length ? `<div class="name-hit">${hits.map(([f, h]) => `<p><span class="nh-k">${esc(h.lab)}</span> <code>${esc(h.val)}</code> → <button class="linklike" data-open="${f.id}"><b>${esc(f.name)}</b>${h.w ? ` ${WN[h.w] || h.w}(${h.w})` : ""}</button></p>`).join("")}<small>프로그램에 보이는 이름이 LETSUM 표기와 달라도 찾아 드려요.</small></div>` : "";
    const assist = append ? "" : searchAssist(list);
    if (!list.length && assist && (scannerIntent(state.q) || suggestionsByKey.has(pickKey(state.q)))) mount.innerHTML = assist;
    else if (!list.length) mount.innerHTML = assist + `<div class="empty">조건에 맞는 폰트가 없습니다. 필터를 줄여 보세요.${state.q ? `<br><small>포토샵 '글꼴 누락' 창의 이름은 하이픈(-) 앞부분만 넣어 보세요. ${/^en/.test(document.documentElement.lang || "") ? "" : `찾는 무료 폰트가 아직 없다면 <a href="submit.html">등록을 제보</a>해 주세요.`}</small>` : ""}</div>`;
    else if (state.view === "list") mount.innerHTML = part.map(rowHTML).join("") + more;
    else if (state.view === "grid") mount.innerHTML = `<div class="grid">${part.map(cardHTML).join("")}</div>` + more;
    else if (state.view === "feed") {
      const n = state.feedN || 24;
      mount.innerHTML = `<div class="igrid">${list.slice(start, n).map((f, i) => feedHTML(f, start + i)).join("")}</div>`
        + (list.length > n ? `<div class="ig-more"><button class="btn ghost" id="feedMore">더 보기 <small>${n} / ${list.length}종</small></button></div>` : "");
    }
    else mount.innerHTML = `<div class="ctxgrid">${part.map(ctxHTML).join("")}</div>` + more;
    if (hitBar && !append) mount.insertAdjacentHTML("afterbegin", hitBar);
    if (assist && list.length) mount.insertAdjacentHTML("afterbegin", assist);
    if (keep) {
      const fresh = mount.querySelector(':scope > .igrid');
      for (const node of Array.from(host.childNodes)) if (node !== retained) node.remove();
      while (fresh.previousSibling) retained.before(mount.firstChild);
      retained.replaceFeedCards(fresh);
      fresh.remove();
      host.append(...mount.childNodes);
      mount = host;
    }
    if (assist) mount.querySelectorAll("[data-sq]").forEach((b) => b.addEventListener("click", () => { $("#qTop").value = b.dataset.sq; state.q = b.dataset.sq; render(); }));
    if (!append) renderActive(); bind(mount); observeFaces(mount);
    if (state.view === "feed") bindFeed(mount);
    if (append) {
      host.querySelector('.more-sentinel,.ig-more')?.remove();
      const addedGrid = mount.querySelector('.igrid,.grid,.ctxgrid');
      if (addedGrid) { host.querySelector('.igrid,.grid,.ctxgrid').append(...addedGrid.childNodes); addedGrid.remove(); }
      host.append(...mount.childNodes);
      paintSocial();
    }
    renderedN = Math.min(list.length, state.view === 'feed' ? state.feedN || 24 : shownN);
    const feedMore = $('#feedMore');
    if (feedMore) {
      const grid = host.querySelector(':scope > .igrid');
      // Row completion borrows the next sorted results. Leave the page size
      // unchanged and advance the append cursor past every borrowed card.
      grid.feedPage = {base: renderedN, total: list.length, appendTo(end) {
        const extra = document.createElement('div');
        extra.innerHTML = list.slice(renderedN, end).map((f, i) => feedHTML(f, renderedN + i)).join("");
        bind(extra); observeFaces(extra); bindFeed(extra);
        grid.append(...extra.childNodes);
        renderedN = end;
        paintSocial();
        if (end === list.length) feedMore.parentElement.remove();
        else feedMore.querySelector('small').textContent = end + ' / ' + list.length + '종';
      }};
      feedMore.addEventListener('click', () => { state.feedN = (state.feedN || 24) + 24; render(true); });
    } else if (state.view === 'feed') {
      const grid = host.querySelector(':scope > .igrid');
      if (grid) delete grid.feedPage;
    }
    const sen = $("#moreSentinel");
    if (sen) {
      const grow = () => { const y = scrollY; shownN += STEP; render(true); scrollTo(0, y); };
      $("#moreBtn").addEventListener("click", grow);
      sen.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => {
        const k = b.dataset.more;
        if (k === "wiz") $("#wizBtn").click();
        else if (k === "search") { scrollTo({ top: 0, behavior: "smooth" }); setTimeout(() => $("#qTop").focus(), 300); }
        else { const fb = $("#filterBtn"); if (fb && fb.offsetParent) fb.click(); else { scrollTo({ top: 0, behavior: "smooth" }); $("#side")?.scrollTo({ top: 0 }); } }
      }));
      // 자동 이어 붙이기는 AUTO_MAX까지만
      if (shownN < AUTO_MAX && "IntersectionObserver" in window) { moreObserver = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting) && sen.isConnected) { moreObserver.disconnect(); moreObserver = null; grow(); } }, { rootMargin: "800px 0px" }); moreObserver.observe(sen); }
    }
  }
  function renderActive() {
    const chips = [];
    if (state.coll) chips.push(["coll", COLLECTIONS.find((c) => c.id === state.coll).title]);
    if (state.onlyLabel) chips.push(["only", /^(용도|주제):/.test(state.onlyLabel) ? state.onlyLabel : "대안: " + state.onlyLabel]);
    if (state.cat !== "전체") chips.push(["cat", state.cat]);
    state.mood.forEach((m) => chips.push(["mood:" + m, m]));
    LIC_FILTERS.forEach((p) => { if (p.keys.every((k) => state.lic.has(k)) && (p.key === "commercial" || !LIC_FILTERS[0].keys.every((k) => state.lic.has(k)) || !LIC_FILTERS[0].keys.includes(p.key))) chips.push(["lic:" + p.key, p.label]); });
    state.cov.forEach((c) => chips.push(["cov:" + c, { "11172": "완성형 11,172자", old: "옛한글", hanja: "한자", multi: "굵기 3종+" }[c]]));
    if (state.coverOnly) chips.push(["cover", "문장 글자 모두 지원"]);
    if (state.favOnly) chips.push(["fav", "즐겨찾기"]);
    const fn = $("#filterN"); if (fn) fn.textContent = chips.length ? chips.length : "";
    const bar = $("#activeBar");
    bar.innerHTML = chips.length ? `<span class="k">적용 중</span>` + chips.map(([k, l]) => `<button class="fbtn on" data-rm="${k}">${esc(l)} ×</button>`).join("") + `<button class="fbtn" data-rm="all">모두 지우기</button>` : "";
    if (state.recNote && state.only) bar.insertAdjacentHTML("beforeend", `<p class="rec-note">${esc(state.recNote)}${state.sort !== "rec" ? " (지금은 선택한 정렬 순서로 표시 중)" : ""}</p>`);
    bar.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => removeFilter(b.dataset.rm)));
  }
  // 주제 바로가기(홈 소개 아래 칩): 다른 페이지로 가지 않고 이 화면에서 그 주제 목록만 거른다. 주소 ?topic=<slug>로 새로고침·공유해도 유지.
  // 칩의 href(/topics/…)는 검색엔진용 소개 페이지 그대로 둔다(스크립트가 클릭만 가로챔).
  let TOPIC_DATA = null;
  const topicLoad = () => TOPIC_DATA ? Promise.resolve(TOPIC_DATA) : fetch("data/topics.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).then((j) => (TOPIC_DATA = j)).catch(() => ({}));
  function topicTextBack() { // 주제를 해제하면, 주제 문장을 그대로 쓰고 있을 때만 원래 문장으로 되돌린다
    if (topicLines && topicLines.lines.includes(sampleText) && beforeTopic != null) {
      sampleText = beforeTopic;
      previewInput.placeholder = sampleText || emptyHint;
      topicLines = null;
      syncPreviewText();
    }
    topicLines = null; beforeTopic = null;
  }
  function topicUrl(slug) {
    if (!slug) topicTextBack();
    try { const u = new URL(location.href); if (slug) u.searchParams.set("topic", slug); else u.searchParams.delete("topic"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) {}
    $$(".seo-topics a").forEach((a) => a.classList.toggle("on", !!slug && a.getAttribute("href").includes("/" + slug + ".html")));
  }
  async function applyTopic(slug, scroll) {
    const T = await topicLoad(); const t = T[slug]; if (!t) return;
    if (!t.ids.some((id) => FONTS.some((f) => f.id === id))) { location.href = (t.home || "/") + "?topic=" + slug; return; } // 다른 섹션의 주제 주소로 들어온 경우 그 섹션 홈으로
    if (state.onlyLabel === "주제: " + t.name) { removeFilter("only"); return; } // 같은 칩을 다시 누르면 해제
    state.only = new Set(t.ids); state.onlyLabel = "주제: " + t.name; state.rank = null; state.recNote = "";
    if ((t.lines || []).length && !typedOwn) { // 주제에 맞는 문장으로(누를 때마다 무작위)
      if (beforeTopic == null) beforeTopic = state.text;
      topicLines = { name: t.name, lines: t.lines }; const L = t.lines.filter((x) => x !== state.text);
      setText(L[Math.floor(Math.random() * L.length)] || t.lines[0]);
    }
    topicUrl(slug); render();
    if (scroll) { const el = $("#activeBar") || $("#results"); scrollTo({ top: el.getBoundingClientRect().top + scrollY - 140, behavior: "smooth" }); }
  }
  // 소개의 '주제로 보기'(기본 펼침): 접으면 이 브라우저에 기억
  { const d = $(".si-d"); if (d) { try { if (localStorage.getItem("ls_intro_closed") === "1") d.open = false; } catch (e) {}
      d.addEventListener("toggle", () => { try { localStorage.setItem("ls_intro_closed", d.open ? "0" : "1"); } catch (e) {} }); } }
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".seo-topics a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const m = (a.getAttribute("href") || "").match(/topics\/([\w-]+)\.html/); if (!m) return;
    if (searchPicks.some(t => t.slug === m[1])) return; // Curated comparisons have their own reading guides.
    e.preventDefault(); applyTopic(m[1], true);
  });
  function removeFilter(k) {
    const [t, v] = k.split(":");
    if (k === "all") { topicUrl(""); state.cat = "전체"; state.mood.clear(); state.lic.clear(); state.cov.clear(); state.coverOnly = false; state.favOnly = false; state.only = null; state.onlyLabel = ""; state.rank = null; state.recNote = ""; state.useLic = null; if (state.sort === "rec") setSort("released"); state.coll = null; $("#coverOnly").checked = false; $("#favOnly").checked = false; }
    else if (t === "coll") { state.coll = null; state.cat = "전체"; }
    else if (t === "only") { state.only = null; state.onlyLabel = ""; state.rank = null; state.recNote = ""; state.useLic = null; if (state.sort === "rec") setSort("released"); topicUrl(""); }
    else if (t === "cat") state.cat = "전체";
    else if (t === "mood") state.mood.delete(v);
    else if (t === "lic") LIC_FILTERS.find((p) => p.key === v).keys.forEach((x) => state.lic.delete(x));
    else if (t === "cov") state.cov.delete(v);
    else if (t === "cover") { state.coverOnly = false; $("#coverOnly").checked = false; }
    else if (t === "fav") { state.favOnly = false; $("#favOnly").checked = false; }
    $$("[data-cat]").forEach((x) => x.classList.toggle("on", x.dataset.cat === state.cat));
    $$("[data-mood]").forEach((x) => x.classList.toggle("on", state.mood.has(x.dataset.mood)));
    $$("[data-cov]").forEach((x) => x.classList.toggle("on", state.cov.has(x.dataset.cov)));
    $$("[data-coll]").forEach((x) => x.classList.toggle("on", x.dataset.coll === state.coll));
    $$("[data-alt]").forEach((x) => x.classList.toggle("on", ALTERNATIVES[+x.dataset.alt].for === state.onlyLabel));
    syncLic(); render();
  }
  // 문장·크기·굵기 변경은 전체 재렌더 없이 미리보기만 갱신
  function renderPreviews() {
    if (DETAIL_ID) {
      const f = FONTS.find(f => f.id === DETAIL_ID), pv = $('#pvBig');
      if (pv) pv.innerHTML = pvText(f);
      if (window.LSOutline) $$('#fontDetail [data-ol-url]').forEach(el => LSOutline.setText(el, state.text || f.name));
      const mock = $('#fontDetail .m-ctx'), fx = $('#fontDetail .m-fx');
      if (mock) mock.innerHTML = ['thumb','book','sub'].map(c => mockHTML(f,c)).join('');
      if (fx && !DB) fx.innerHTML = fxTiles(f,state.text || f.name,5);
      if (!DB) $$('#fontDetail .simcard .r-pv').forEach(el => { el.textContent = state.text; });
      return;
    }
    if (state.view === "ctx" || state.view === "feed") { render(); return; }
    if (window.LSOutline) $$("[data-ol-url]").forEach((el) => LSOutline.setText(el, state.text || el.dataset.olName));
    $$("[data-id]").forEach((el) => {
      const f = FONTS.find((x) => x.id === el.dataset.id); if (!f) return;
      const pv = el.querySelector(".r-pv"); if (!pv) return;
      pv.innerHTML = pvText(f, el.classList.contains("card") ? 8 : 0);
      pv.style.fontFamily = famOf(f); pv.style.fontWeight = wOf(f);
      pv.style.fontSize = (el.classList.contains("card") ? Math.min(state.size, DB ? 34 : LAT ? 80 : 40) : state.size) + "px";
    });
  }
  function bind(host) {
    host.querySelectorAll("[data-id]").forEach((el) => {
      const preview = el.querySelector('.ig-track, .r-pv, .intro-pv, .mock');
      if (preview) { preview.tabIndex = 0; preview.setAttribute('role', 'button'); preview.removeAttribute('aria-haspopup'); preview.setAttribute('aria-label', (FONTS.find(f => f.id === el.dataset.id)?.name || '폰트') + ' 상세 보기'); preview.style.cursor = 'pointer'; }
      let gesture = null;
      el.addEventListener('pointerdown', e => { gesture = {x:e.clientX,y:e.clientY,moved:false}; }, {passive:true});
      el.addEventListener('pointermove', e => { if (gesture && e.buttons && Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>8) gesture.moved=true; }, {passive:true});
      el.addEventListener('pointercancel', () => { if (gesture) gesture.moved=true; }, {passive:true});
      el.addEventListener("click", (e) => { if (e.target.closest("button, a, input, select, textarea") || (e.detail && gesture?.moved)) return; openDetail(el.dataset.id); });
      el.addEventListener("keydown", (e) => { if ((e.target===el || e.target===preview) && ['Enter',' '].includes(e.key)) { e.preventDefault(); openDetail(el.dataset.id); } });
    });
    host.querySelectorAll("[data-fav]").forEach((b) => b.addEventListener("click", () => { toggleLike(b.dataset.fav); render(); })); // 즐겨찾기 = 좋아요
    host.querySelectorAll("[data-cmp]").forEach((b) => b.addEventListener("click", () => toggleCmp(b.dataset.cmp)));
    host.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", followDetail));
  }

  // ---------- 비교 트레이 ----------
  function toggleCmp(id) {
    if (cmp.has(id)) cmp.delete(id);
    else { if (cmp.size >= 4) { alert("비교는 최대 4종까지 담을 수 있습니다."); return; } cmp.add(id); ev("cmp_add", id); }
    renderTray(); render();
  }
  function renderTray() {
    // Keep previously selected fonts in session storage even if the network is offline.
    const missing = [...cmp].filter(id => !FONTS.some(f => f.id === id));
    if (missing.length && needsCatalog()) {
      loadDetailCatalog().then(renderTray).catch(() => {});
      return;
    }
    missing.forEach(id => cmp.delete(id));
    try { sessionStorage.setItem(CMP_KEY, JSON.stringify([...cmp])); } catch (_) {}
    $("#tray").classList.toggle("open", cmp.size > 0);
    $("#trayNames").innerHTML = [...cmp].map((id) => { const f = FONTS.find((x) => x.id === id); return `<button data-untray="${id}" title="빼기">${esc(f.name)} ×</button>`; }).join("");
    $$("[data-untray]").forEach((b) => b.addEventListener("click", () => toggleCmp(b.dataset.untray)));
    document.body.style.paddingBottom = cmp.size ? "70px" : "";
  }
  $("#trayClear").addEventListener("click", () => { cmp.clear(); renderTray(); render(); });
  $("#cmpOpen").addEventListener("click", openCompare);
  const overlay = $("#overlay"), modal = $("#modalBox");
  function openCompare() {
    const list = [...cmp].map((id) => FONTS.find((x) => x.id === id)); if (!list.length) return;
    ev("cmp_open");
    list.forEach(f => ensureFace(f, true));
    const t = { size: Math.max(28, state.size), ls: 0, lh: 140, inv: false };
    modal.className = "modal wide";
    modal.innerHTML = `<button class="x" id="mx" aria-label="닫기">×</button>
      <div class="m-head"><h2>나란히 비교</h2><span class="en">${list.length}종 · 같은 문장, 같은 조건</span></div>
      <div class="tester" style="border-top:1px solid var(--rule2);margin-top:14px">
        <div class="t-row"><span>문장</span><input id="cText" type="text" value="${esc(state.text)}" style="flex:1;border:1px solid var(--rule2);padding:6px 9px;font-size:14px"></div>
        ${DB ? "" : `<div class="t-row" role="group" aria-label="구별용 견본">
          <button class="tbtn on" type="button" data-cmp-sample="custom" aria-pressed="true">내 문장</button>
          ${EN ? "" : '<button class="tbtn" type="button" data-cmp-sample="hangul" aria-pressed="false">한글 받침</button>'}
          <button class="tbtn" type="button" data-cmp-sample="latin" aria-pressed="false">영문·숫자</button>
        </div>`}
        <div class="t-row"><span>크기</span><input type="range" id="cSize" min="14" max="120" value="${t.size}"><b id="cSizeV">${t.size}px</b>
          <span>자간</span><input type="range" id="cLs" min="-5" max="20" value="0"><b id="cLsV">0px</b>
          <span>행간</span><input type="range" id="cLh" min="110" max="220" value="140"><b id="cLhV">140%</b>
          <button class="tbtn${t.inv ? " on" : ""}" id="cInv">■ 반전</button>
          <button class="tbtn" id="cShot" type="button" title="지금 비교 화면을 이미지로">이미지로 저장·공유</button>
          <button class="tbtn" id="cNorm" title="폰트마다 같은 크기 값이라도 실제로 보이는 글자 높이가 다릅니다. 한글 글자 높이를 재서 눈에 보이는 크기를 맞춥니다.">눈에 보이는 크기 맞춤</button></div>
      </div>
      <div class="cmp" style="grid-template-columns:repeat(${Math.min(list.length, 4)},1fr)">${list.map((f) => `
        <div class="col${t.inv ? " inv" : ""}" data-cid="${f.id}">
          <div class="r-name">${esc(f.name)}<span class="en">${esc(f.designer)}</span><span class="norm-k" data-normk></span></div>
          <div class="pv" style="font-family:${famOf(f)};font-weight:${wOf(f)};font-size:${t.size}px;line-height:1.4">${pvText(f)}</div>
          <div class="r-weights" style="font-family:${f.family};opacity:1">${f.weights.map((w) => `<i style="font-weight:${w}">${G1}<small>${w}</small></i>`).join("")}</div>
          ${covTags(f)}
          <div class="pills">${pills(f)}${missPill(f)}</div>
          <a class="abtn" data-open="${f.id}" href="/font/${f.id}.html">상세 보기</a>
        </div>`).join("")}</div>`;
    overlay.classList.add("open");
    $("#mx").addEventListener("click", closeModal);
    const pvs = $$(".cmp .pv");
    $("#cShot").addEventListener("click", () => {
      const txt = $("#cText").value; const blocks = [{ t: "kicker", text: `나란히 비교 · ${list.length}종 · 같은 문장, 같은 조건`, size: 24, after: 26 }];
      list.slice(0, 8).forEach((f) => { blocks.push({ t: "meta", text: f.name + (f.en && f.en !== f.name ? "  " + f.en : ""), size: 24, weight: 700, color: "#141413", after: 4 },
        { t: "text", text: DB ? (f.icons || []).slice(0, 10).map((x) => x[0]).join(f.liga ? " " : "") : txt || f.name, family: f.family, weight: wOf(f), size: 66, min: 30, maxLines: 2, lh: 1.25, after: 30 }); });
      LSShot.open({ title: "LETSUM 폰트 비교", file: "letsum-compare", w: 1080, h: "auto", blocks, footer: "같은 문장으로 폰트 비교", url: "letsum.app", shareText: list.map((f) => f.name).join(" vs ") + " — LETSUM" });
    });
    const field = $("#cText");
    const presets = {hangul:"가 각 간 / 고 곡 공", latin:"Il1 / O0 / B8"};
    const buttons = [...modal.querySelectorAll("[data-cmp-sample]")];
    let custom = field.value;
    function updateSample(key) {
      for (const button of buttons) {
        const active = button.dataset.cmpSample === key;
        button.classList.toggle("on", active);
        button.setAttribute("aria-pressed", String(active));
      }
      for (const pv of pvs) {
        const font = list.find(f => f.id === pv.closest("[data-cid]").dataset.cid);
        if (field.value) pv.textContent = field.value;
        else pv.textContent = font.name;
      }
    }
    field.addEventListener("input", () => { custom = field.value; updateSample("custom"); });
    for (const button of buttons) button.addEventListener("click", () => {
      const key = button.dataset.cmpSample;
      field.value = key === "custom" ? custom : presets[key];
      updateSample(key);
    });
    // 눈에 보이는 크기 맞춤: 각 폰트로 '가나다라'를 그려 잉크 높이를 재고, 가운데값에 맞춰 글자 크기를 비례 조정(브라우저 측정)
    let norm = false, ratio = {};
    const inkH = (fam, w) => { const c = document.createElement("canvas"); c.width = 520; c.height = 200; const x = c.getContext("2d", { willReadFrequently: true });
      x.font = `${w} 120px ${fam}`; x.textBaseline = "top"; x.fillText("가나다라", 10, 30); const d = x.getImageData(0, 0, 520, 200).data;
      let top = -1, bot = -1; for (let y = 0; y < 200; y++) { for (let i = 0; i < 520; i++) if (d[(y * 520 + i) * 4 + 3] > 100) { if (top < 0) top = y; bot = y; break; } } return top < 0 ? 0 : bot - top + 1; };
    async function measureNorm() {
      await Promise.all(list.map((f) => Promise.race([document.fonts.load(`${wOf(f)} 120px ${f.family.split(",")[0]}`, "가나다라").catch(() => {}), new Promise((r) => setTimeout(r, 3000))])));
      const hs = list.map((f) => inkH(f.family.split(",")[0], wOf(f))); const ok = hs.filter(Boolean).sort((a, b) => a - b); const mid = ok[Math.floor(ok.length / 2)] || 1;
      list.forEach((f, i) => (ratio[f.id] = hs[i] ? mid / hs[i] : 1));
    }
    const applySize = () => { const v = +$("#cSize").value; pvs.forEach((p) => { const id = p.closest("[data-cid]").dataset.cid; const k = norm ? ratio[id] || 1 : 1; p.style.fontSize = (v * k).toFixed(1) + "px"; const lab = p.closest("[data-cid]").querySelector("[data-normk]"); if (lab) lab.textContent = norm && Math.abs(k - 1) > 0.01 ? `크기 ×${k.toFixed(2)}` : ""; }); $("#cSizeV").textContent = v + "px"; };
    $("#cSize").addEventListener("input", applySize);
    $("#cNorm").addEventListener("click", async (e) => { const btn = e.currentTarget; norm = !norm; btn.classList.toggle("on", norm); if (norm && !Object.keys(ratio).length) { btn.textContent = "재는 중…"; await measureNorm(); if (!btn.isConnected) return; btn.textContent = "눈에 보이는 크기 맞춤"; } applySize(); });
    $("#cLs").addEventListener("input", (e) => { pvs.forEach((p) => (p.style.letterSpacing = e.target.value + "px")); $("#cLsV").textContent = e.target.value + "px"; });
    $("#cLh").addEventListener("input", (e) => { pvs.forEach((p) => (p.style.lineHeight = e.target.value + "%")); $("#cLhV").textContent = e.target.value + "%"; });
    $("#cInv").addEventListener("click", (e) => { e.currentTarget.classList.toggle("on"); $$(".cmp .col").forEach((c) => c.classList.toggle("inv")); });
    modal.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", followDetail));
  }

  // ---------- 다운로드 경로 (3단계: 자체 미러 → 원 배포처 직링크 → 배포처 페이지) ----------
  // links.json은 tools/watch_sources.py가 매주 직링크 응답을 점검해 쓴다. 없으면 링크가 살아 있다고 본다.
  const extra = detailData?.extra;
  let links = extra ? {[DETAIL_ID]:extra.link} : {};
  if (!extra) fetch("data/links.json").then((r) => (r.ok ? r.json() : {})).then((j) => { links = j || {}; refreshDetailDownload(); }).catch(() => {});
  // 배포처가 형식별(TTF·OTF·WOFF2·ZIP)로 따로 주는 직링크 — tools/collect_dl_files.py가 만든다. 2개 이상이면 다운로드 버튼이 '골라 받기' 메뉴가 된다.
  let dlFiles = extra ? {[DETAIL_ID]:extra.files} : {};
  if (!extra) fetch("data/dl_files.json").then((r) => (r.ok ? r.json() : {})).then((j) => { dlFiles = j || {}; if (Object.keys(dlFiles).length) render(); refreshDetailDownload(); }).catch(() => {});
  // 형식 골라 받기 메뉴(.dlm): 누르면 열고 닫기, 밖을 누르거나 Esc면 닫기. 마우스를 올리면 CSS가 연다.
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".dlm-btn");
    document.querySelectorAll(".dlm-list:not([hidden])").forEach((l) => { if (!b || l !== b.nextElementSibling) { l.hidden = true; l.previousElementSibling.setAttribute("aria-expanded", "false"); } });
    if (b) { e.preventDefault(); const l = b.nextElementSibling; l.hidden = !l.hidden; b.setAttribute("aria-expanded", String(!l.hidden)); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".dlm-list:not([hidden])").forEach((l) => { l.hidden = true; l.previousElementSibling.setAttribute("aria-expanded", "false"); }); });

  // 원칙: 파일은 원 배포처 링크로 받게 한다. LETSUM 보관본(mirror)은 배포처 링크가 끊겼을 때만 대체로 보여준다.
  function dlFor(f) {
    const gfam = f.en.replace(/ /g, "+");
    const o = f.dl || {};
    const files = f.intro ? [] : dlFiles[f.id] || [];
    const zip = o.zip || (files[0] && files[0].url) || (isGF(f) ? `https://fonts.google.com/download?family=${gfam}` : null);
    const page = o.page || `https://fonts.google.com/specimen/${gfam}`;
    // 이전 주소의 실패 기록이 새 공식 파일을 숨기지 않도록 URL도 비교한다.
    const st = links[f.id]?.url === zip ? links[f.id] : null;
    return { zip, page, files, ok: files.length > 0 || (!!zip && !(st && st.ok === false)), checked: st && st.checked, srcName: o.srcName || (isGF(f) ? "Google Fonts" : "공유마당"), mirror: o.mirror || null };
  }
  // 다운로드 버튼: 형식별 링크가 2개 이상이면 '형식 골라 받기' 메뉴(마우스를 올리거나 누르면 펼침), 아니면 바로 받기 링크
  function dlBtn(f, dl, cls, inner, title) {
    const fs = dl.files || [];
    const t = title ? ` title="${esc(title)}"` : "";
    if (fs.length < 2) return `<a class="${cls}" data-dl="zip" data-fid="${f.id}" href="${esc(dl.zip)}" target="_blank" rel="noopener"${t}>${inner}</a>`;
    return `<span class="dlm"><button type="button" class="${cls} dlm-btn" aria-haspopup="true" aria-expanded="false"${t}>${inner}<span class="dlm-car" aria-hidden="true">▾</span></button><span class="dlm-list" role="menu" hidden><span class="dlm-h">${esc(dl.srcName)} · 형식 골라 받기</span>${fs.map((x) => `<a role="menuitem" data-dl="zip" data-fid="${f.id}" href="${esc(x.url)}" target="_blank" rel="noopener"><b>${esc(x.fmt)}${x.w ? ` · ${esc(x.w)}` : ""}</b><small>${esc(x.file || "")}</small></a>`).join("")}</span></span>`;
  }
  // 상세 창의 주 받기 동작은 다운로드 방식과 관계없이 항상 우상단에 둔다.
  function detailDownload(f, dl) {
    return dl.ok
      ? dlBtn(f, dl, "btn", "↓ 받기", dl.srcName)
      : `<a class="btn" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">${f.sourceOnly ? "빌드 안내 ↗" : "배포처에서 받기 ↗"}</a>`;
  }
  function refreshDetailDownload() {
    const slot = document.getElementById("fontDownload");
    const f = slot && FONTS.find((x) => x.id === slot.dataset.fid);
    if (f) slot.innerHTML = detailDownload(f, dlFor(f));
  }
  // 사용 조건 확인 기록: 이 폰트를 고를 때 LETSUM에서 확인한 조건·출처·확인일을 텍스트로 남긴다.
  // 사용 권리를 보증하는 문서가 아니라 '언제 무엇을 확인했는지'의 메모다.
  // 확인 근거(원문 대조 요약·근거 페이지·원본 출처·폰트 버전) — 필요할 때 한 번만 받는다
  const reasonsLoad = extra ? Promise.resolve({[DETAIL_ID]:extra.reason}) : !DETAIL_ID ? Promise.resolve({}) : fetch("data/reasons.json?v=1").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  let evidence = extra ? {[DETAIL_ID]:extra.evidence} : null;
  const evidenceLoad = () => evidence ? Promise.resolve(evidence) : fetch("data/evidence.json?v=1").then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => (evidence = j));
  const stText = (f) => f.status === "verified" ? "원문 대조 완료" : "확인 중(원문 대조 전)";
  function namesSec(f) {
    const n = NAMES[f.id];
    if (!n) return `<div class="m-sec" id="nameSec"><h3>설치 후 보이는 이름</h3><p class="note">${Object.keys(NAMES).length ? "이 폰트는 파일 속 이름을 아직 읽지 못했습니다." : "불러오는 중…"}</p></div>`;
    const W = Object.entries(n.w || {});
    const cp = (v) => v ? `<button class="nm-cp" data-cp="${esc(v)}" title="눌러서 복사">${esc(v)}</button>` : "—";
    const gf = !f.webfont && !f.intro;
    const diff = instName(f);
    return `<div class="m-sec" id="nameSec"><h3>설치 후 보이는 이름 <span class="note">— 프로그램마다 달라요</span></h3>
      ${diff ? `<p class="nm-diff">LETSUM 표기 <b>${esc(f.name)}</b> ≠ 설치 후 이름 <b>${esc(diff)}</b> — 글꼴 목록에서는 오른쪽 이름으로 찾으세요.</p>` : ""}
      <div class="adm-scroll"><table class="spec nm-table"><tr><th>굵기</th><th>Windows 앱 글꼴 목록<small>워드·한글·파워포인트</small></th><th>Mac 서체 관리자 · 포토샵<small>글꼴 / 스타일</small></th><th>포토샵 '글꼴 누락' 창<small>PostScript 이름 · 인쇄소 납품</small></th></tr>
        ${W.map(([w, v]) => `<tr><td><b>${WN[w] || w}</b> <span class="note">${w}</span></td><td>${cp(v.win)}${v.winEn && v.winEn !== v.win ? `<div class="note">영문 Windows: ${esc(v.winEn)}</div>` : ""}</td><td>${cp(v.fam)} <span class="note">/ ${esc(v.sty)}</span>${v.famEn && v.famEn !== v.fam ? `<div class="note">영문 표시: ${esc(v.famEn)}</div>` : ""}</td><td>${cp(v.ps)}</td></tr>`).join("")}
      </table></div>
      <ul class="nm-notes">
        ${n.noKoWin ? `<li>이 파일에는 Windows용 한국어 이름이 없어, 한국어 Windows에서도 <b>${esc(n.famEn)}</b>(영문)으로 보입니다.</li>` : ""}
        ${n.file ? `<li>배포처에서 받은 파일 이름: <code>${esc(n.file)}</code></li>` : ""}
        <li>웹(CSS)에서 설치된 글꼴을 쓸 때: <code>font-family: '${esc(n.famEn)}'</code> · 포토샵 영문 표시 설정('글꼴 이름을 영어로 표시')을 켜면 영문 이름으로 보입니다.</li>
        <li class="note">${gf ? "Google Fonts에서 받은 파일 기준입니다. 같은 폰트라도 다른 배포처 파일은 이름이 다를 수 있습니다. " : ""}폰트 파일 속 이름표에서 읽은 값입니다. Mac 이름은 macOS(한국어)로 확인했고, Windows·Adobe 표시는 일반적인 규칙 기준입니다.</li>
      </ul></div>`;
  }
  function usageSummary(f, key) {
    const condition = licenseCondition(f, key);
    return condition ? `${condition.label} — ${condition.reason}` : "배포처에서 이용 범위를 확인하세요.";
  }
  function proofLines(f, dl, E, note) {
    const L = licInfo(f);
    return [
      `폰트: ${f.name} (${f.en})`, `저작권자: ${f.holder} · 제작: ${f.designer}`,
      `라이선스: ${L.full} — ${L.note}`,
      ...(L.url ? [`라이선스 원문: ${L.url}`] : []),
      ...(f.attribution ? [`출처 표시 예: ${f.attribution}`] : []),
      `검토 상태: ${stText(f)} · LETSUM 최근 확인일 ${f.verified}`,
      ...(E.ev ? [`확인 근거: ${E.ev}`] : []), ...(E.pg ? [`근거 자료: ${E.pg}`] : []),
      ...(E.src ? [`원본 파일 출처: ${E.src}`] : []), ...(E.ver ? [`폰트 버전(LETSUM 확인 파일 기준): ${E.ver}`] : []), "",
      "사용 범위(LETSUM 정리):", ...LICENSE_CATS.map((c) => `  - ${c.label}: ${f.matrix[c.key] === "ok" ? "사용 가능" : f.matrix[c.key] === "no" ? "사용 불가" : usageSummary(f, c.key)}`), "",
      `원 배포처: ${dl.page}`,
      f.sourceOnly ? "빌드 방법 · " + dl.page : dl.zip ? `직접 다운로드: ${dl.zip}` : "직접 다운로드: 제공 안 함 — 원 배포처에서 받으세요",
      `LETSUM 페이지: https://letsum.app/font/${f.id}.html`,
      ...(NAMES[f.id] ? ["", "설치 후 보이는 이름(폰트 파일 기준):", `  - Mac 서체 관리자·포토샵: ${NAMES[f.id].fam}${NAMES[f.id].famEn !== NAMES[f.id].fam ? ` (영문 ${NAMES[f.id].famEn})` : ""}`, ...Object.entries(NAMES[f.id].w || {}).map(([w, v]) => `  - ${WN[w] || w}: Windows 목록 '${v.win}' · PostScript '${v.ps}'`), ...(NAMES[f.id].file ? [`  - 받은 파일 이름: ${NAMES[f.id].file}`] : [])] : []),
      ...(note ? [`선택 이유(메모): ${note}`] : []),
    ];
  }
  const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const PROOF_TAIL = (now) => ["", `기록 저장 시각: ${now.toLocaleString("ko-KR")} (${now.toISOString()})`, "",
    "※ 이 기록은 LETSUM이 정리한 참고 정보와 확인 시점을 남긴 메모이며, 사용 권리를 보증하지 않습니다.",
    "   최종 판단은 저작권자의 라이선스 원문을 따르고, 사용 시점에 원문을 다시 확인해 주세요."];
  function downloadText(name, lines) {
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // 라이선스 확인서(PDF, js/report.js) — 폰트 1개면 PDF, 여러 개면 ZIP
  function reportData(f, E, note) {
    const L = licInfo(f), dl = dlFor(f), n = NAMES[f.id];
    const hv = f.weights[f.weights.length - 1];
    return {
      id: f.id, name: f.name, en: f.en, category: f.category, designer: f.designer, holder: f.holder, intro: !!f.intro,
      family: f.family, weight: f.weights.includes(700) ? 700 : hv,
      licFull: L.full, licNote: L.note, licUrl: L.url || "", attribution: f.attribution || "",
      verified: f.status === "verified", checked: f.verified, ev: E.ev || "", pg: E.pg || "", ver: E.ver || "",
      matrix: LICENSE_CATS.map(c => licenseRow(f, c)),
      page: dl.page, zip: dl.zip || "", letsum: `https://letsum.app/font/${f.id}.html`, note: note || "",
      names: n ? { fam: n.fam, famEn: n.famEn, file: n.file || "", rows: Object.entries(n.w || {}).map(([w, v]) => ({ label: WN[w] || w, win: v.win, ps: v.ps })) } : null,
    };
  }
  async function saveReport(items, zipName, btn) {
    // A saved collection may include fonts outside the current detail page.
    if (extra && items.some(([f])=>f.id!==DETAIL_ID)) {
      const read = url => fetch(url).then(r=>r.ok?r.json():{}).catch(()=>({}));
      const [allEvidence,allFiles,allLinks,allNames] = await Promise.all(
        ["data/evidence.json?v=1","data/dl_files.json","data/links.json","data/names.json"].map(read));
      Object.assign(evidence, allEvidence);
      Object.assign(dlFiles, allFiles);
      Object.assign(links, allLinks);
      Object.assign(NAMES, allNames);
    }
    const E = await evidenceLoad();
    const list = items.map(([f, note]) => reportData(f, E[f.id] || {}, note));
    const label = btn && btn.querySelector("b") ? btn.querySelector("b") : btn; const old = label ? label.textContent : "";
    if (btn) btn.disabled = true;
    try { await window.LSReport.download(list, zipName, (i, n) => { if (label) label.textContent = n > 1 ? `만드는 중… ${i}/${n}` : "만드는 중…"; }); }
    catch (e) { alert("확인서를 만들지 못했습니다. 잠시 후 다시 시도해 주세요."); }
    finally { if (btn) { btn.disabled = false; if (label) label.textContent = old; } }
  }
  async function saveProof(f, dl, btn) { ev("record", f.id); await saveReport([[f, ""]], f.name, btn); }

  // 웹사이트·앱에 쓸 때의 안내 — 라이선스의 임베딩 칸에 따라 다르게(공통 안내로 잘못 안내하지 않도록)
  function webUseNote(f) {
    const m = f.matrix.embed, L = licInfo(f);
    if (m === "cond") return ["web", "embed"].map(key => licenseCondition(f, key))
      .filter(Boolean).map(c => esc(c.reason)).filter((s, i, a) => a.indexOf(s) === i).join("<br>");
    if (f.intro) return "이 폰트는 소개 전용입니다. 웹·앱 사용 가능 여부는 원 배포처의 라이선스 원문을 확인하세요.";
    if (m === "ok") return `웹사이트에 쓰려면 원 배포처에서 받은 파일을 직접 호스팅하세요(${esc(L.short)} — 웹 임베딩 허용).`;
    if (m === "no") return `<b>이 폰트는 웹폰트·앱 임베딩이 허용되지 않습니다.</b> 이미지·인쇄물·영상 등 사용 범위 표에서 허용된 방식으로만 쓰세요.`;
    return esc(L.note);
  }
  // ---------- 상세 모달 ----------
  let evDetail = "";
  // 폰트 한 종 견본 이미지(이미지로 저장·공유) — 정사각형, 견본은 그 폰트로 직접 그림
  function shotFont(f) {
    const sample = DB ? (f.typeable ? f.sample : (f.icons || []).slice(0, 12).map((x) => x[0]).join(f.liga ? " " : "")) : state.text || f.name;
    const ws = f.weights.length > 7 ? f.weights.filter((_, k) => k % 2 === 0 || k === f.weights.length - 1) : f.weights;
    const blocks = [{ t: "gap", h: 24 }, { t: "text", text: f.name + (f.en && f.en !== f.name ? "  " + f.en : ""), size: 40, weight: 800, maxLines: 1, min: 26, after: 26 },
      { t: "text", text: sample, family: f.family, weight: wOf(f), size: DB ? 96 : 104, min: 40, maxLines: 3, lh: DB ? 1.3 : 1.22, after: 30 }];
    if (f.weights.length > 1 && !f.weightsUnknown && !(DB && f.typeable)) blocks.push({ t: "row", family: f.family, size: 60, items: ws.map((w) => ({ weight: w, text: g1(f), label: w })) });
    blocks.push({ t: "meta", text: [f.designer, f.glyphs, licInfo(f).short].filter(Boolean).join(" · "), size: 24, maxLines: 2, after: 20 },
      { t: "pills", items: LICENSE_CATS.filter((c) => c.key !== "ofl" && c.key !== "package").map((c) => [c.label, (f.matrix || {})[c.key] || "cond"]) });
    LSShot.open({ title: f.name + " — LETSUM", file: "letsum-" + f.id, w: 1080, h: 1080, badge: f.category, blocks,
      footer: DB ? "상업용 무료 딩벳 폰트" : EN ? "상업용 무료 영문 폰트" : "상업용 무료 한글 폰트", url: "letsum.app/font/" + f.id, shareText: `${f.name} — ${location.origin}/font/${f.id}.html`, onAction: (a) => ev("share", f.id) });
  }
  // 딩벳 상세: 견본 기호표(누르면 글자·아이콘 이름을 복사)
  function dbTable(f) {
    if (f.typeable) return `<div class="m-sec"><h3>입력 방법</h3><p class="note">${esc(f.glyphs)} — 예: <code>${esc(f.sample)}</code></p></div>`;
    return `<div class="m-sec"><h3>견본 기호 ${(f.icons || []).length}개${f.nIcons ? ` <span class="note">(전체 ${f.nIcons.toLocaleString()}개 중)</span>` : ""}</h3>
      <div class="db-table">${(f.icons || []).map((x) => `<button type="button" class="db-cell" data-copy="${esc(x[0])}" title="${f.liga ? "아이콘 이름" : "글자"} 복사"><i style="font-family:${f.family};font-weight:${wOf(f)}">${esc(x[0])}</i><b>${esc(x[1])}</b><code>${esc(f.liga ? x[0] : x[2] || "U+" + x[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0"))}</code></button>`).join("")}</div>
      <p class="note" style="margin-top:8px">${f.liga ? "이 글꼴을 적용한 뒤 아이콘 이름(예: home)을 입력하면 아이콘으로 바뀝니다." : "칸을 누르면 그 기호가 복사됩니다. 이 글꼴을 적용한 곳에 붙여 넣으면 아이콘으로 보입니다."} 전체 목록은 원 배포처에서 확인하세요.</p></div>`;
  }
  document.addEventListener("click", async (e) => { const b = e.target.closest("[data-copy]"); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.copy); b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1200); } catch (x) {} });
  // The same renderer now lives in document flow; dialogs remain only for tools.
  function followDetail(e) {
    const b = e.currentTarget;
    if (b.tagName === "A") {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    }
    openDetail(b.dataset.open);
  }
  function openDetail(id, focus) {
    if (!DETAIL_ID || id !== DETAIL_ID) {
      if (!FONTS.some(f => f.id === id)) return;
      try { sessionStorage.setItem('ls_detail_context', JSON.stringify({id, text:typedOwn ? state.text : '', weight:state.weight, focus, from:location.pathname + location.search, at:Date.now()})); } catch (_) {}
      const url = '/font/' + encodeURIComponent(id) + '.html';
      if (location.hash.startsWith('#f=')) location.replace(url); else location.assign(url);
      return;
    }
    if (overlay.classList.contains("open")) closeModal();
    const f = FONTS.find((x) => x.id === id); if (!f) return;
    if (evDetail !== id) { ev("detail", id); evDetail = id; }
    updateFaceMetrics = null;
    ensureFace(f, true);
    const gfam = f.en.replace(/ /g, "+");
    const gfont = `https://fonts.googleapis.com/css2?family=${gfam}:wght@${f.weights.join(";")}&display=swap`;
    const specimen = "https://fonts.google.com/specimen/" + gfam;
    const d = detect[f.id] || {};
    const miss = coverage[f.id] || [];
    const dl = dlFor(f);
    const detailHost = $("#fontDetail");
    const art = detailScenes[f.id]?.(f);
    const previewSize = f.previewSize || 44;
    const titleWeight = f.weights[f.weights.length - 1];
    if (art) ensureFace(f, true, [titleWeight]);
    const terms = licInfo(f).short;
    const freeLabel = terms.startsWith("상업용 무료") ? terms : `상업용 무료 · ${terms}`;
    const badges = `<span class="badge">${f.category}</span>${(f.matrix || {}).print === "ok" || (f.matrix || {}).web === "ok" ? `<span class="badge free">${esc(freeLabel)}</span>` : `<span class="badge check">무료 배포 · 상업 이용은 원문 확인 필요</span>`}${f.status !== "verified" ? '<span class="badge check">확인 중</span>' : ""}`;
    const identity = `
      <div class="m-head"><h1>${esc(f.name)}</h1><span class="en">${esc(f.en)}</span>${art ? `<span class="detail-badges">${badges}</span>` : badges}</div>
      <p class="m-sub">저작권자 ${esc(f.holder)}<span class="m-creator"><span> · </span>제작 <button class="linklike" id="dsgBtn">${esc(f.designer)}</button></span><span class="m-mood"><span> · </span>${f.mood.join(" · ")}</span></p>`;
    detailHost.innerHTML = `
      <div class="font-modal-toolbar">
        <span class="font-modal-name" translate="no">${esc(f.name)}</span>
        <div class="font-modal-actions">
          <button class="font-install-open" type="button" aria-haspopup="dialog" translate="no"><span>설치가 안 되나요?</span><b>설치 도움</b></button>
          <div id="fontDownload" data-fid="${f.id}">${detailDownload(f, dl)}</div><a class="detail-back" href="${detailBackURL()}" aria-label="폰트 목록으로 돌아가기">목록으로</a></div>
      </div>
      ${art ? `<div class="detail-station" style="--station-family:${f.family};--station-weight:${titleWeight}">
        ${art}
        <div class="detail-station-info">${identity}</div>
      </div>` : ""}
      <div class="font-modal-body">
      ${art ? "" : identity}
      ${f.intro ? griunSpecimen(f, esc, true) || `${introBox(f, "big")}<div class="intro-why"><b>소개 전용 폰트</b> — ${esc(f.introReason || "")}${f.sourceOnly ? "" : " 우상단 받기 버튼으로 원 배포처에서 받을 수 있습니다."}</div>` : `<div id="previewNotice" class="fl-notice" role="status" hidden><span></span><button type="button" class="btn ghost">다시 시도</button><small>고정 견본 · 입력 문장과 선택 굵기는 적용되지 않습니다</small></div><div class="pv-big" id="pvBig" data-preview-id="${f.id}"${f.previewHint ? ` data-preview-hint="${esc(f.previewHint)}"` : ""} style="font-family:${f.family};font-size:${previewSize}px;font-weight:${wOf(f)}${f.previewLineHeight ? `;line-height:${f.previewLineHeight}` : ""}">${pvText(f)}</div>
      <div class="tester">
        <div class="t-row"><span>크기</span><input type="range" id="tSize" min="12" max="110" value="${previewSize}"><b id="tSizeV">${previewSize}px</b>
          <span>굵기</span><select id="tW">${f.weights.map((w) => `<option value="${w}"${w === wOf(f) ? " selected" : ""}>${w}</option>`).join("")}</select></div>
        <div class="t-row"><span>자간</span><input type="range" id="tLs" min="-5" max="20" value="0"><b id="tLsV">0px</b>
          <span>행간</span><input type="range" id="tLh" min="110" max="240" value="${Math.round((f.previewLineHeight || 1.4) * 100)}"><b id="tLhV">${Math.round((f.previewLineHeight || 1.4) * 100)}%</b></div>
        <div class="t-row">
          <button class="tbtn" id="tDark">■ 반전</button>
          <button class="tbtn" id="tVert">↕ 세로쓰기</button>
          <button class="tbtn" id="tLong">장문</button>
          ${DB ? "" : TEXT_PRESETS.filter((p) => ["pang", "batchim", "mixed", "old", "hanja"].includes(p.id)).map((p) => `<button class="tbtn" data-tp="${p.id}">${p.label}</button>`).join("")}
        </div>
        <div class="t-row" style="margin-bottom:0"><span class="k">글자 범위</span>${covTags(f)}
          ${LAT || DETAIL_ID ? "" : ({ miss: `<span class="pill miss">현재 문장에서 누락 ${miss.length}자: ${esc(miss.join(" "))}</span>`, pending: `<span class="pill chk">글자 지원 확인 중</span>`, na: `<span class="pill">소개 전용 · 글자 지원 미확인</span>` }[covState[f.id]] || (covChars.length ? `<span class="pill ok">현재 문장의 한글·한자 모두 지원</span>` : `<span class="note">문장에 검사할 한글·한자가 없습니다</span>`))}
          ${LAT ? "" : '<span id="detailCoverage" class="note" role="status"></span><span class="note">한자는 파일 검사 기준 · 문장 누락은 브라우저 검출(참고용)</span>'}</div>
      </div>`}
      <p data-ui-editorial style="margin-top:16px;color:var(--ink2)">${esc(f.desc)}</p>
      ${f.intro ? "" : `<button class="tbtn" id="shotBtn" type="button" title="이 폰트 견본을 이미지로 — 카톡·메신저로 보내 의견 묻기">이미지로 저장·공유</button>`}
      <div class="why-box" id="whyBox" hidden></div>

      ${DB ? dbTable(f) : ""}
      ${f.intro || DB ? "" : `<div class="m-sec"><h3>쓰임새에서 보기</h3>
        <div class="m-ctx">${["thumb", "book", "sub"].map((c) => mockHTML(f, c)).join("")}</div>
        <p class="note" style="margin-top:8px">목록의 '용도' 보기에서 메뉴판·카드뉴스·UI 프레임도 확인할 수 있습니다.</p></div>`}

      ${f.intro ? "" : `<div class="m-sec"><h3>효과 적용 예시</h3>
        <div class="m-fx">${fxTiles(f, DB ? (f.typeable ? f.sample : (f.icons || []).slice(0, 3).map((x) => x[0]).join(f.liga ? " " : "")) : state.text || f.name, 5)}</div>
        <p class="note" style="margin-top:8px">${esc(f.category)}·분위기에 어울리는 효과를 골라 이 글꼴로 바로 그렸습니다. 포토샵·피그마·캔바의 외곽선·그림자·그라데이션 설정으로 비슷하게 만들 수 있습니다.</p></div>

      <div class="m-sec"><h3>비슷한 분위기</h3>
        <div class="simrow">${similar(f, 3).map(({ x: s, why }) => `<a class="simcard" data-open="${s.id}" href="/font/${s.id}.html"><span class="r-pv" style="font-family:${s.family};font-weight:${wOf(s)};font-size:26px">${DB ? esc((s.icons || []).slice(0, 4).map((x) => x[0]).join(s.liga ? " " : "") || s.sample) : esc(state.text || s.name)}</span><span class="r-name">${esc(s.name)}<span class="en">${s.category}</span></span><span class="sim-why">${why.slice(0, 4).map((w) => `<i>${esc(w)}</i>`).join("")}</span></a>`).join("") || '<span class="note">겹치는 태그가 충분한 폰트가 없습니다.</span>'}</div>
        <p class="note" style="margin-top:8px">LETSUM이 정리한 분류·모양·분위기·용도 태그가 많이 겹치는 순입니다(같은 제작사는 1종만). 글자 모양이 똑같다는 뜻은 아닙니다.</p></div>`}

      ${f.intro || DB ? "" : namesSec(f)}

      <div class="m-sec"><h3>사양</h3>
        <table class="spec">
          ${f.intro || DB ? "" : `<tr><th>측정값</th><td id="fontMetrics">${metrics[f.id] ? `굵기 밀도 ${(metrics[f.id].density * 100).toFixed(0)}% · 너비 ${metrics[f.id].width.toFixed(2)}em · 획 대비 ${metrics[f.id].contrast.toFixed(2)} <span class="note">(브라우저 측정)</span>` : "측정 중…"}</td></tr>`}
          <tr><th>굵기</th><td>${f.weightsUnknown ? '<span class="note">배포처에서 확인</span>' : f.intro ? f.weights.join(" · ") : `<span class="r-weights" style="font-family:${f.family};opacity:1;font-size:24px">${f.weights.map((w) => `<i style="font-weight:${w}">${esc(g1(f))}<small>${w}</small></i>`).join("")}</span>`}</td></tr>
          <tr><th>출시·배포일</th><td>${f.released ? `${fmtRel(f.released)} <span class="note">— 출처: <a class="linklike" href="${esc(f.releasedUrl)}" target="_blank" rel="noopener">${esc(f.releasedSrc)}</a></span>` : '<span class="note">원 출시일 확인 중</span>'}</td></tr>
          <tr><th>지원 형식</th><td>${f.formats.join(", ")}</td></tr>
          <tr><th>${DB ? "수록 기호" : EN ? "지원 문자" : "한글 글자수"}</th><td>${f.glyphs}${!f.intro && f.cov && f.cov < 11172 ? ' <span class="note">— 완성형 전체가 아니라 희귀 글자(뷁·똠 등)가 빠질 수 있습니다. 위 문장 검사로 확인하세요.</span>' : ""}</td></tr>
          ${f.intro || LAT ? "" : `<tr><th>옛한글 · 한자</th><td>${d.old ? "옛한글 지원" : "옛한글 미지원"} · ${FontTaxonomy.hanja(f, covData)} <span class="note">${FontTaxonomy.note}</span></td></tr>`}
          <tr><th>라이선스</th><td>${licInfo(f).url ? `<a class="linklike" href="${licInfo(f).url}" target="_blank" rel="noopener">${esc(licInfo(f).full)}</a>` : esc(licInfo(f).full)} <span class="note">— ${esc(licInfo(f).note)}</span>${f.attribution ? `<br><span class="note">출처 표시 예: ${esc(f.attribution)}</span>` : ""}${f.hostedNote ? `<br><span class="note">미리보기: ${esc(f.hostedNote)}</span>` : ""}</td></tr>
          <tr><th>검토 상태</th><td>${stText(f)} · 최근 확인일 ${f.verified}<div class="ev-box" id="evBox"></div></td></tr>
        </table></div>

      <div class="m-sec" id="licSec"><h3>사용 범위 (라이선스 매트릭스)</h3>
        ${licenseTable(f, esc, licIc)}
        ${!f.intro && f.matrix.embed !== "no" ? `<p class="note" style="margin-top:8px"><a class="linklike" href="subset.html?f=${f.id}">이 폰트를 내 웹사이트에 넣는 코드 만들기 →</a></p>` : ""}</div>

      <div class="m-sec"><h3>${f.sourceOnly ? "빌드 방법" : "받기"}</h3>
        <div class="dlrow">
          <a class="btn ghost" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">${f.sourceOnly ? "제작자 저장소 ↗" : "원 배포처 페이지 ↗"}</a>
          ${!dl.ok && dl.mirror ? `<a class="btn ghost" href="${esc(dl.mirror)}" rel="noopener">보관본 받기 <small>배포처 링크 끊김 시 대체 · 원본 그대로</small></a>` : ""}
          <button class="btn ghost" id="proofBtn" title="이 폰트의 라이선스·사용 범위·출처·LETSUM 확인일을 A4 확인서(PDF)로 받습니다">📑 라이선스 확인서 (PDF)</button>
        </div>
        ${dl.ok || f.sourceOnly ? "" : f.intro ? `<p class="note" style="margin-top:6px">파일은 <b>${esc(dl.srcName)}</b>에서만 받을 수 있습니다. 이용 조건을 그곳에서 확인한 뒤 내려받으세요.</p>` : !isGF(f) ? `<p class="note" style="margin-top:6px">이 폰트는 <b>${esc(dl.srcName)}</b> 페이지에서 이용 범위를 확인한 뒤 내려받습니다. 원 배포처 페이지 버튼을 눌러 주세요.</p>` : `<p class="note" style="margin-top:6px">⚠ 배포처 다운로드 링크가 최근 점검(${esc(dl.checked || "—")})에서 응답하지 않습니다. 배포처 페이지에서 받아 주세요.${dl.mirror ? " 급하면 LETSUM이 보관한 원본 그대로의 ZIP(폰트 파일·라이선스 원문·출처 포함)을 받을 수 있습니다." : ""}</p>`}
        <p class="note" style="margin-top:8px">${dl.ok ? `파일은 LETSUM이 아니라 <b>원 배포처(${esc(dl.srcName)})</b>에서 내려받습니다. ${esc(f.downloadNote || "라이선스 원문은 배포처에서 함께 확인하세요.")}` : ""} 받은 뒤가 막히면 아래 설치 안내를 펼쳐 보세요.</p>
        <details class="howto"><summary>설치 · PPT/한글 적용 안내 (Windows · Mac · 아이폰 · 갤럭시)</summary>
          <div class="howto-body">
            <p><b>Windows</b> — ZIP 압축을 풀고 .ttf/.otf 파일을 우클릭 → <b>설치</b>. 같은 굵기는 한 형식만 설치하세요.</p>
            <p><b>Mac</b> — 파일을 더블클릭 → 서체 관리자에서 <b>설치</b>. 또는 서체 관리자에 드래그.</p>
            <p><b>PPT·한글·포토샵에 안 보일 때</b> — ① 프로그램을 <b>완전히 종료 후 다시 실행</b> ② 목록에는 파일명이 아니라 <b>글꼴 이름</b>(이 폰트는 "${esc(f.en)}" 또는 "${esc(f.name)}")으로 뜹니다 ③ .woff/.woff2는 웹 전용이라 설치되지 않습니다 ④ 다른 PC에서 열면 글꼴이 바뀌니 PPT는 <b>파일 &gt; 옵션 &gt; 저장 &gt; 파일의 글꼴 포함</b>으로 저장하거나 PDF로 보내세요.</p>
            <p><b>아이폰</b> — iOS는 폰트 설치 앱(예: iFont, Fontcase)으로 프로필을 설치해야 하며, 시스템 글꼴은 바뀌지 않고 Pages·Keynote 등 앱 안에서만 쓸 수 있습니다. <b>갤럭시</b> — 설정 &gt; 디스플레이 &gt; 글꼴에서는 Galaxy Store 글꼴만 적용됩니다. 문서 앱 안에서 쓰려면 앱별 글꼴 추가 기능을 이용하세요.</p>
            <p><b>영상·디자인 프로그램</b> — 프리미어·애프터이펙트·피그마는 설치 후 재실행하면 바로 나타납니다. 캔바(무료)는 자체 폰트만 쓸 수 있고, 유료 플랜에서 업로드가 됩니다.</p>
          </div>
        </details>
        ${isGF(f) ? `<div class="codehead"><span>웹폰트 (Google Fonts CDN)</span><button class="abtn" data-copy="c1">복사</button></div>
        <pre class="code" id="c1">&lt;link href="${gfont}" rel="stylesheet"&gt;
font-family: ${esc(f.family)};</pre>
        <div class="codehead"><span>개발자용 (Fontsource · npm, 자체 호스팅)</span><button class="abtn" data-copy="c2">복사</button></div>
        <pre class="code" id="c2">npm i @fontsource/${f.id}
import "@fontsource/${f.id}/400.css";</pre>
        <p class="note" style="margin-top:8px">필요한 글자만 내려받는 CSS는 <a href="subset.html" class="linklike">서브셋 생성기</a>에서 만들 수 있습니다. 임베딩 허용 여부는 위 매트릭스를 따릅니다.</p>` : `<p class="note" style="margin-top:12px">${webUseNote(f)} LETSUM의 미리보기용 웹폰트는 이 사이트의 미리보기 전용이며 내려받아 쓰는 파일이 아닙니다.</p>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
          <button class="btn ghost" id="projAdd">＋ 보관함에 담기</button>
          <button class="btn ghost" id="favBtn">${favs.has(f.id) ? "♥ 즐겨찾기 해제" : "♡ 즐겨찾기"}</button>
          ${f.intro ? "" : `<button class="btn ghost" id="cmpBtn">${cmp.has(f.id) ? "비교에서 빼기" : "+ 비교에 담기"}</button>`}
        </div></div>
      <div class="m-sec" id="shotSec"><h3>사용 사례 <span class="note" id="shotCount"></span></h3>
        <div class="shot-grid" id="shotGrid"></div>
        <details class="shot-up"><summary>이 폰트로 만든 작업 사진 올리기</summary>
          <form class="cmt-form" id="shotForm" autocomplete="off">
            <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required aria-label="이미지 파일">
            <input name="caption" maxlength="100" placeholder="한 줄 설명 (예: 카페 메뉴판 제목에 사용)" aria-label="설명">
            <input name="name" maxlength="20" placeholder="닉네임 (선택)" aria-label="닉네임">
            <input name="website" class="hp" tabindex="-1" aria-hidden="true">
            <label class="note shot-agree"><input type="checkbox" name="agree" required> 제가 만든(또는 게시 권한이 있는) 이미지이며, LETSUM에 사용 사례로 게시하는 데 동의합니다. 얼굴·연락처 등 개인정보가 없는지 확인했습니다.</label>
            <div class="cmt-row"><span class="note">운영자 검토 후 공개됩니다. 하루 3장까지, 긴 변 1280px로 줄여 올라갑니다.</span><button class="btn" type="submit">올리기</button></div>
            <p class="note cmt-msg" id="shotMsg"></p>
          </form></details></div>
      <div class="m-sec" id="cmtSec"><h3>리뷰 <span class="note" id="cmtCount"></span></h3>
        <p class="note rv-side-note" id="rvSideNote">리뷰는 오른쪽 창에서 보고 남길 수 있어요.</p>
        <div class="rv-inline" id="rvInline"></div></div>
      <p class="disclaimer">※ 위 사용 범위는 참고용으로, 정확한 사용 범위는 이용 전 폰트 저작권자에게 확인하시기 바랍니다. 사용 범위는 저작권자의 규정에 따라 달라질 수 있습니다.</p></div>`;
    const help = detailHost.querySelector('.font-install-open');
    const labelHelp = () => {
      const english = document.documentElement.lang === "en";
      help.firstElementChild.textContent = english ? "Installation help" : "설치가 안 되나요?";
      help.lastElementChild.textContent = english ? "Help" : "설치 도움";
    };
    labelHelp();
    document.addEventListener('ls:ui-language', labelHelp);
    help.onclick = async () => {
      try {
        const installer = await import('/js/font-install.js?v=2');
        await namesLoad;
        installer.openInstall({name:f.name, formats:f.formats, sourceOnly:f.sourceOnly, names:NAMES[f.id],
          selected:document.getElementById('tW')?.value});
      } catch { location.href = '/guide.html#install'; }
    };
    // Returning to the catalog uses its history entry, retaining filters and scroll.
    detailHost.querySelector('.detail-back').addEventListener('click', e => {
      try { const ref = new URL(document.referrer);
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && ref.origin === location.origin && /^\/(?:index\.html|en\/|dingbat\/)?$/.test(ref.pathname) && history.length > 1) { e.preventDefault(); history.back(); }
      } catch (_) {}
    });
    $('#fontFallback').hidden = true;
    detailHost.hidden = false;
    $('.detail-preview-editor').hidden = !!f.intro && !f.outline;
    updateDetailCoverage();
    const pv = $("#pvBig"); const base = () => state.text || f.name;
    const metricCell = $('#fontMetrics');
    let measuring = false;
    updateFaceMetrics = async st => {
      if (!metricCell?.isConnected || metrics[f.id] || measuring) return;
      if (st !== 'ok') { metricCell.textContent = trPreview('글꼴을 불러온 뒤 측정합니다.'); return; }
      measuring = true;
      try { await measureLazy(f); } catch (_) {} finally { measuring = false; }
      if (!metricCell.isConnected) return;
      const m = metrics[f.id];
      if (!m) { metricCell.textContent = trPreview('측정할 수 없습니다.'); return; }
      metricCell.innerHTML = `굵기 밀도 ${(m.density * 100).toFixed(0)}% · 너비 ${m.width.toFixed(2)}em · 획 대비 ${m.contrast.toFixed(2)} <span class="note">(브라우저 측정)</span>`;
    };
    const whyBox = $("#whyBox"), evBox = $("#evBox");
    reasonsLoad.then((Rz) => { const r = Rz[f.id]; const b = whyBox; if (!r || !b?.isConnected) return; b.hidden = false;
      b.innerHTML = `<b>추천 이유</b><p>${esc(r.why)}</p><p class="note">잘 맞는 곳: ${r.good.map(esc).join(" · ")}${r.caution ? `<br>주의: ${esc(r.caution)}` : ""}</p>`; });
    evidenceLoad().then((E) => { const x = E[f.id]; const box = evBox; if (!x || !box?.isConnected) return;
      box.innerHTML = `<details><summary>확인 근거 보기</summary>${x.ev ? `<p>${esc(x.ev)}</p>` : ""}${x.pg ? `<p><a class="linklike" href="${esc(x.pg)}" target="_blank" rel="noopener">근거 자료 ↗</a></p>` : ""}${x.src ? `<p class="note">원본 파일: ${esc(x.src)}</p>` : ""}${x.ver ? `<p class="note">폰트 버전: ${esc(x.ver)}</p>` : ""}</details>`; });
    const commonBind = () => {
      bindComments(f, focus); bindShots(f);
      $("#proofBtn").addEventListener("click", (e) => saveProof(f, dl, e.currentTarget));
      $("#dsgBtn").addEventListener("click", () => openDesigner(f.designer));
      $("#shotBtn")?.addEventListener("click", () => shotFont(f));
      $("#favBtn").addEventListener("click", () => { toggleLike(f.id); openDetail(f.id); render(); });
      $("#projAdd")?.addEventListener("click", () => openProjects({ addIds: [f.id] }));
    };
    if (f.intro) { commonBind(); return; }
    const LONG = BODY;
    $("#tSize").addEventListener("input", (e) => { pv.style.fontSize = e.target.value + "px"; $("#tSizeV").textContent = e.target.value + "px"; });
    const requestWeight = (manual=false) => {
      pv.style.fontWeight = $("#tW").value;
      ensureFace(f,true,[Number($("#tW").value)],manual);
    };
    $("#tW").addEventListener("change", () => requestWeight());
    $("#previewNotice button").addEventListener("click", () => requestWeight(true));
    if (f.id === 'e-datatype') {
      const note = document.createElement('p'); note.className = 'note';
      note.textContent = trPreview('Datatype은 원본에서 일부 영문과 숫자의 모양이 굵기에 따라 달라지지 않습니다.');
      $('#tW').closest('.t-row').after(note);
    }
    observeDetailPreviews(detailHost,f);
    requestWeight();
    $("#tLs").addEventListener("input", (e) => { pv.style.letterSpacing = e.target.value + "px"; $("#tLsV").textContent = e.target.value + "px"; });
    $("#tLh").addEventListener("input", (e) => { pv.style.lineHeight = e.target.value + "%"; $("#tLhV").textContent = e.target.value + "%"; });
    const tgl = (id, fn) => $(id).addEventListener("click", (e) => { e.currentTarget.classList.toggle("on"); fn(e.currentTarget.classList.contains("on")); });
    tgl("#tDark", (on) => pv.classList.toggle("dark", on));
    tgl("#tVert", (on) => pv.classList.toggle("vert", on));
    tgl("#tLong", (on) => { pv.textContent = on ? LONG : base(); });
    detailHost.querySelectorAll("[data-tp]").forEach((b) => b.addEventListener("click", () => { pv.textContent = TEXT_PRESETS.find((p) => p.id === b.dataset.tp).t; }));
    detailHost.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#" + b.dataset.copy).textContent); } catch (e) {} b.textContent = "복사됨 ✓"; setTimeout(() => (b.textContent = "복사"), 1500); }));
    detailHost.querySelectorAll(".simcard[data-open]").forEach((b) => b.addEventListener("click", followDetail));
    detailHost.querySelectorAll("[data-cp]").forEach((b) => b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(b.dataset.cp); b.classList.add("done"); setTimeout(() => b.classList.remove("done"), 1200); } catch (e) {} }));
    commonBind();
    $("#cmpBtn").addEventListener("click", () => { toggleCmp(f.id); openDetail(f.id); });
  }
  const fmtAgo = (t) => { const d = (Date.now() - t) / 1000; return d < 60 ? "방금" : d < 3600 ? `${Math.floor(d / 60)}분 전` : d < 86400 ? `${Math.floor(d / 3600)}시간 전` : new Date(t).toLocaleDateString("ko-KR"); };
  const cmtHTML = (c) => `<div class="cmt" data-cid="${c.id}"><b>${esc(c.name)}</b><span class="note">${fmtAgo(c.created)}</span><p>${esc(c.body).replace(/\n/g, "<br>")}</p><button class="linklike cmt-rep" data-rep="${c.id}">신고</button></div>`;
  // 사진을 브라우저에서 줄여(긴 변 1280px, WebP→안 되면 JPEG) 700KB 이하로 만든다
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.75, 0.6, 0.45]) {
        let d = c.toDataURL("image/webp", q); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", q);
        if (d.length * 0.75 < 690 * 1024) return d;
      }
      return null;
    } finally { URL.revokeObjectURL(url); }
  }
  async function bindShots(f) {
    const grid = $("#shotGrid"), form = $("#shotForm"), msg = $("#shotMsg"); if (!grid) return;
    const j = await api("shots?id=" + f.id);
    if (!grid.isConnected) return;
    if (!j || j.error || !Array.isArray(j.items)) { $("#shotSec").style.display = "none"; return; }
    $("#shotCount").textContent = j.items.length ? `${j.items.length}장` : "";
    grid.innerHTML = j.items.length ? j.items.map((x) => `<figure><a href="/api/shot/${x.id}" target="_blank" rel="noopener"><img src="/api/shot/${x.id}" alt="${esc(x.caption || "사용 사례")}" loading="lazy"></a><figcaption>${esc(x.caption)} <span class="note">— ${esc(x.name)}</span></figcaption></figure>`).join("")
      : '<p class="note">아직 사용 사례가 없습니다. 이 폰트로 만든 작업을 처음으로 공유해 주세요.</p>';
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); const fd = new FormData(form); const btn = form.querySelector("button[type=submit]");
      const file = fd.get("file"); if (!file || !file.size) return;
      btn.disabled = true; msg.style.color = ""; msg.textContent = "이미지를 줄이는 중…";
      let image = null; try { image = await shrink(file); } catch (x) {}
      if (!image) { btn.disabled = false; msg.textContent = "이미지를 읽지 못했습니다. JPEG·PNG·WebP 파일을 올려 주세요."; return; }
      msg.textContent = "올리는 중…";
      const r = await api("shots", { id: f.id, name: fd.get("name"), caption: fd.get("caption"), image, agree: !!fd.get("agree"), website: fd.get("website") });
      btn.disabled = false;
      if (!r || r.error) { msg.textContent = (r && r.error) || "잠시 후 다시 시도해 주세요."; return; }
      ev("shot_up", f.id); form.reset(); msg.style.color = "var(--ink2)"; msg.textContent = "접수됐습니다. 운영자 검토 후 공개됩니다. 감사합니다!";
    });
  }
  // 리뷰: 넓은 화면(상세 창 + 360px가 들어가면)은 상세 창 오른쪽 고정 패널, 아니면 상세 창 안
  const RV_W = 360, RV_GAP = 16;
  let rvMounted = null, rvFont = null, rvMode = "", rvHost = null;
  const rvSide = (() => { const el = document.createElement("aside"); el.className = "rv-side"; el.id = "rvSide"; el.hidden = true; el.setAttribute("aria-label", "폰트 리뷰"); (DETAIL_ID ? $(".font-detail-layout") : overlay).appendChild(el); return el; })();
  const rvWide = () => innerWidth >= (DETAIL_ID ? 900 + 2 * (RV_W + RV_GAP + 24) : 900 + RV_W + RV_GAP * 3 + 32); // 상세 창(900) + 패널 + 여백
  function rvPlace() {
    if (rvMode !== "side") return;
    if (DETAIL_ID) return;
    const r = modal.getBoundingClientRect();
    rvSide.style.left = Math.round(r.right + RV_GAP) + "px";
  }
  function rvMount(f) {
    const wide = rvWide(); const mode = wide ? "side" : "inline";
    const host = wide ? rvSide : $("#rvInline");
    if (!DETAIL_ID) overlay.classList.toggle("has-rv", wide); rvSide.hidden = !wide;
    const note = $("#rvSideNote"); if (note) note.hidden = !wide;
    // 같은 폰트면 다시 만들지 않고 옮기기만 함(상세 창이 다시 그려지거나 화면 폭이 바뀌어도 쓰던 글 유지)
    if (rvMounted && rvFont === f.id) { rvMounted.moveTo(host); rvHost = host; rvMode = mode; rvPlace(); return; }
    if (rvMounted) rvMounted.destroy();
    rvFont = f.id; rvMode = mode;
    rvHost = host;
    rvMounted = window.LSReviews.mount(host, f, {
      onCount: (n) => { const c = $("#cmtCount"); if (c) c.textContent = n ? `${n}개` : ""; },
      onPosted: () => { ev("comment", f.id); const s = social[f.id]; if (s) { s.comments++; paintSocial(); } },
    });
    rvPlace();
  }
  function rvUnmount() { if (rvMounted) rvMounted.destroy(); rvMounted = null; rvFont = null; rvMode = ""; rvHost = null; rvSide.hidden = true; overlay.classList.remove("has-rv"); }
  // 폭이 바뀌어 넓은/좁은 배치가 달라질 때만 자리 옮김(키보드·작은 크기 변화로는 아무 일도 안 함)
  let rvRT = null;
  addEventListener("resize", () => { if (!rvFont) return; clearTimeout(rvRT); rvRT = setTimeout(() => {
    const f = FONTS.find((x) => x.id === rvFont); if (!f || !$("#cmtSec")) return;
    if ((rvWide() ? "side" : "inline") !== rvMode) rvMount(f); else rvPlace();
  }, 150); });
  // 상세가 아닌 다른 창(보관함 등)으로 바뀌면 리뷰 패널을 닫음
  new MutationObserver(() => { if (!$("#cmtSec") && rvFont) rvUnmount(); }).observe(modal, { childList: true });
  async function bindComments(f, focus) {
    if (focus === "license") setTimeout(() => $("#licSec")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    if (!apiOk) { rvUnmount(); $("#cmtSec").style.display = "none"; return; }
    rvMounted && rvFont !== f.id && rvUnmount();
    rvMount(f);
    if (focus === "comments") setTimeout(() => { if (rvMode === "side") rvSide.querySelector("textarea")?.focus(); else $("#cmtSec")?.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
  }
  function openDesigner(name) {
    if (needsCatalog()) {
      loadDetailCatalog().then(() => openDesigner(name), () => alert('폰트 목록을 읽지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'));
      return;
    }
    const list = FONTS.filter((f) => f.designer === name);
    list.forEach(f => ensureFace(f, true));
    modal.className = "modal";
    modal.innerHTML = `<button class="x" id="mx" aria-label="닫기">×</button>
      <div class="m-head"><h2>${esc(name)}</h2><span class="en">LETSUM 등록 폰트 ${list.length}종</span></div>
      <div class="grid" style="margin-top:18px">${list.map((f) => `<article class="card" data-did="${f.id}"><div class="r-pv" style="font-family:${f.family};font-size:30px">${esc(state.text || f.name)}</div><div class="r-name">${esc(f.name)}<span class="en">굵기 ${f.weights.length}종</span></div></article>`).join("")}</div>
`;
    overlay.classList.add("open");
    $("#mx").addEventListener("click", closeModal);
    modal.querySelectorAll("[data-did]").forEach((b) => b.addEventListener("click", () => openDetail(b.dataset.did)));
  }
  // 팝업이 열려 있는 동안 뒤 페이지는 스크롤되지 않게 고정(스크롤바 폭만큼 보정해 화면이 출렁이지 않게)
  new MutationObserver(() => {
    const on = overlay.classList.contains("open"), html = document.documentElement;
    if (on && !html.classList.contains("modal-open")) { html.style.setProperty("--sbw", (innerWidth - html.clientWidth) + "px"); html.classList.add("modal-open"); }
    else if (!on && html.classList.contains("modal-open")) html.classList.remove("modal-open");
  }).observe(overlay, { attributes: true, attributeFilter: ["class"] });
  function closeModal() { if (!DETAIL_ID) rvUnmount && rvUnmount(); overlay.classList.remove("open"); modal.replaceChildren(); trimFaces(); try { if (location.hash.startsWith("#f=")) history.replaceState(null, "", location.pathname); } catch (e) {} }
  // 폰트별 정적 페이지(font/<id>.html)와 공유 링크에서 #f=<id>로 들어오면 바로 상세를 연다
  function openFromHash() { const m = location.hash.match(/^#f=([\w-]+)/); if (m && FONTS.some((x) => x.id === currentId(m[1]))) openDetail(currentId(m[1])); }
  window.addEventListener("hashchange", openFromHash);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // ---------- 용도 질문 마법사 (규칙 점수, AI 없음) ----------
  // 필수: 용도의 라이선스 칸이 모두 '사용 가능'. 점수: 분류 + 분위기 + 필요 조건 + 굵은 굵기 + 검수 완료 + 인기(동점 정리)
  // 소개 전용 폰트는 생김새를 확인할 수 없어 추천에서 뺀다.
  const wiz = { use: null, mood: new Set(), need: new Set() };
  function wizScore(f) {
    const u = WIZARD_USES.find((x) => x.id === wiz.use); if (!u) return null;
    if (f.intro || !u.lic.every((k) => f.matrix[k] === "ok")) return null;
    const why = [`${u.lic.map((k) => LICENSE_CATS.find((c) => c.key === k).label).join("·")} 사용 가능`];
    let sc = (u.cat[f.category] || 0) * 2; if (u.cat[f.category] >= 2) why.push(`${f.category} — ${u.why}`);
    const hit = f.mood.filter((m) => wiz.mood.has(m)); sc += hit.length * 4; if (hit.length) why.push(`분위기 ${hit.join("·")}`);
    const d = detect[f.id] || {};
    const cd = covData && covData[f.id]; // 미리보기 폰트는 실제 그려진 글자 수 기준
    const has = { full: (cd ? cd.n : f.cov) >= 11172, multi: f.weights.length >= 3, hanja: cd ? cd.hanja : !!d.hanja, old: cd ? cd.old : !!d.old };
    for (const n of wiz.need) { if (!has[n]) return null; }
    [...wiz.need].forEach((n) => why.push(WIZARD_NEEDS.find((x) => x.id === n).label));
    if (u.full && has.full) sc += u.full; if (u.multi && has.multi) sc += u.multi;
    const maxW = f.weights[f.weights.length - 1]; if (u.heavy && maxW >= 800) { sc += u.heavy * 2; why.push(`굵기 ${maxW}까지`); }
    if (f.status === "verified") sc += 1;
    return { f, sc: sc + f.pop / 100, why };
  }
  function wizResults() { return FONTS.map(wizScore).filter(Boolean).sort((a, b) => b.sc - a.sc); }
  function openWizard() {
    ev("wiz_open");
    modal.className = "modal wide wiz";
    const chip = (grp, id, label, on, sub) => `<button class="fbtn${on ? " on" : ""}" data-w${grp}="${id}">${label}${sub ? `<small>${sub}</small>` : ""}</button>`;
    const draw = () => {
      const u = WIZARD_USES.find((x) => x.id === wiz.use);
      const res = u ? wizResults() : [];
      const top = res.slice(0, 6); top.forEach((r) => ensureFace(r.f));
      modal.innerHTML = `
        <button class="x" id="mx" aria-label="닫기">×</button>
        <div class="m-head"><h2>용도로 고르기</h2><span class="en">용도와 필요한 조건을 고르면, 맞는 폰트를 추천해 드려요</span></div>
        <div class="wiz-q"><div class="wq-k">1. 어디에 쓰세요? <em>필수</em></div><div class="chips">${WIZARD_USES.map((x) => chip("u", x.id, x.label, wiz.use === x.id)).join("")}</div></div>
        <div class="wiz-q"><div class="wq-k">2. 어떤 느낌이면 좋을까요? <em>최대 2개 · 선택</em></div><div class="chips">${MOODS.map((m) => chip("m", m, m, wiz.mood.has(m))).join("")}</div></div>
        <div class="wiz-q"><div class="wq-k">3. 꼭 필요한 조건이 있나요? <em>선택</em></div><div class="chips">${WIZARD_NEEDS.map((n) => chip("n", n.id, n.label, wiz.need.has(n.id), n.note)).join("")}</div></div>
        <div class="wiz-res">${!u ? `<p class="note">1번에서 용도를 고르면 바로 추천이 나옵니다.</p>`
          : !res.length ? `<p class="note">조건을 모두 만족하는 폰트가 없습니다. 3번 조건을 줄여 보세요.</p>`
          : `<div class="wq-k">추천 ${top.length}종 <span class="note">/ 조건에 맞는 ${res.length}종 중 · 라이선스 '${u.lic.map((k) => LICENSE_CATS.find((c) => c.key === k).label).join("·")}' 사용 가능만</span></div>
            <div class="wiz-grid">${top.map((r, i) => `<button class="wiz-card" data-open="${r.f.id}">
              <span class="wc-n">${i + 1}</span>
              <span class="wc-pv" style="font-family:${r.f.family};font-weight:${u.heavy ? r.f.weights[r.f.weights.length - 1] : (r.f.weights.includes(400) ? 400 : r.f.weights[0])}">${esc(u.text)}</span>
              <span class="r-name">${esc(r.f.name)}<span class="en">${esc(r.f.designer)}</span></span>
              <span class="wc-why">${r.why.map((w) => `<i>${esc(w)}</i>`).join("")}</span></button>`).join("")}</div>
            <div class="wiz-acts"><button class="btn" id="wizApply">추천 순으로 ${res.length}종 모두 보기</button><span class="note">사용 범위는 참고용입니다. 상세에서 라이선스 원문을 확인하세요.</span></div>`}</div>`;
      $("#mx").addEventListener("click", closeModal);
      modal.querySelectorAll("[data-wu]").forEach((b) => b.addEventListener("click", () => { wiz.use = wiz.use === b.dataset.wu ? null : b.dataset.wu; draw(); }));
      modal.querySelectorAll("[data-wm]").forEach((b) => b.addEventListener("click", () => {
        const m = b.dataset.wm; if (wiz.mood.has(m)) wiz.mood.delete(m); else { if (wiz.mood.size >= 2) wiz.mood.delete([...wiz.mood][0]); wiz.mood.add(m); } draw(); }));
      modal.querySelectorAll("[data-wn]").forEach((b) => b.addEventListener("click", () => { toggleSet(wiz.need, b.dataset.wn); draw(); }));
      modal.querySelectorAll(".wiz-card[data-open]").forEach((b) => b.addEventListener("click", followDetail));
      const ap = $("#wizApply");
      if (ap) ap.addEventListener("click", () => {
        state.only = new Set(res.map((r) => r.f.id)); state.onlyLabel = `용도: ${u.label}`; state.rank = new Map(res.map((r, i) => [r.f.id, i]));
        state.recNote = `필수 조건(${u.lic.map((k) => LICENSE_CATS.find((c) => c.key === k).label).join("·")} 사용 가능${wiz.need.size ? ", " + [...wiz.need].map((n) => WIZARD_NEEDS.find((x) => x.id === n).label).join(", ") : ""})을 충족한 ${res.length}종을 '${u.label}'${wiz.mood.size ? "·" + [...wiz.mood].join("·") : ""}에 가까운 순으로 보여드려요. 분위기는 거르는 조건이 아니라 순위에만 반영됩니다.`;
        state.useLic = u.lic; setSort("rec"); ev("wiz_apply", u.id);
        state.ctx = u.ctx; setText(u.text);
        $$("[data-ctx]").forEach((x) => x.classList.toggle("on", x.dataset.ctx === u.ctx));
        $$("[data-alt]").forEach((x) => x.classList.remove("on"));
        closeModal(); setView("ctx");
        window.scrollTo({ top: $(".deck").offsetTop - 56, behavior: "smooth" });
      });
    };
    draw(); overlay.classList.add("open");
  }
  $("#wizBtn")?.addEventListener("click", openWizard);
  $("#wizSide")?.addEventListener("click", openWizard);

  // ---------- 히어로: 최근 출시 폰트 스포트라이트 (한 장에 한 폰트) ----------
  // 기준: 원 제작사의 출시·배포일(released, 출처 있는 날짜만). 이번 주(월~오늘) 출시분, 없으면 최근 출시 12종.
  // 디자인 규칙: 분류 → 레이아웃(포스터·지면·노트·그리드), 분위기 → 단색 배색. 움직임: 굵기 순환·타자 효과·이름 띠.
  const SPOT_PAL = {
    "강렬한": ["#111111", "#f4f1e8", "#d8ff4a"], "세련된": ["#16171b", "#f2f2ee", "#c9b98a"], "발랄한": ["#ffe14d", "#1b1b1b", "#ff5a36"],
    "귀여운": ["#ffd6e0", "#3a1a26", "#ff4f8b"], "따뜻한": ["#f6e3cf", "#3a2414", "#d9632b"], "차분한": ["#dfe7f1", "#14213d", "#2f6db5"],
    "단정한": ["#f4f4f1", "#15151a", "#2f6db5"], "고전적": ["#f1eadb", "#2a2015", "#8b2e1f"],
  };
  // 브랜드 테마: 제작사 공식 소개 페이지의 색·표현을 따른 폰트별 히어로(사람이 확인 후 등록). 없으면 분위기 팔레트
  // split: 제목 앞부분 글자 수만큼 강조색 · style: sticker(흰 외곽선 스티커) | plain
  const BRAND = {
    "k-hs-hwalgong-gulim": { bg: "#fff100", fg: "#333333", ac: "#333333", acInk: "#fff100", style: "plain", scene: "gulim-stop", line: ["바닷길 정류장"], src: "https://blog.naver.com/hp0/224471962233" },
    "k-gs-hyejaroun": { bg: "#b4e3fa", fg: "#0b2c8a", ac: "#1769f0", acInk: "#ffffff", split: 2, style: "sticker", line: ["어제의 혜자보다 오늘 더 혜자롭게", "혜자로운 이야기"], src: "hyejaroun.com" },
  };
  // 우선순위: 관리자 저장(서버 /api/brand, off면 끔) > 위 기본 등록 > 자동 추출 추천색(data/brand_auto.json, 확인 전에도 게시) > 분위기 팔레트
  let BRAND_AUTO = {}, BRAND_ADMIN = {};
  const themeOf = (f) => {
    const a = BRAND_ADMIN[f.id]; if (a) return a.off ? null : a;
    if (BRAND[f.id]) return BRAND[f.id];
    const s = BRAND_AUTO[f.id]; return s && s.bg ? { ...s, style: "plain" } : null;
  };
  const SPOT_LAYOUT = { "디스플레이": "poster", "명조": "editorial", "손글씨": "note", "고딕": "grid" };
  const SPOT_LINES = DB ? null : EN ? {
    poster: ["Big Ideas Start Here", "Say It Loud"], editorial: ["Reading is always time well spent", "Seasons pass between quiet sentences"],
    note: ["You did great today, tomorrow will be even better", "Written by hand, sent with love"], grid: ["Clear information, light interface", "Your changes have been saved"],
  } : {
    poster: ["이걸 몰랐다고?", "오늘의 한 줄, 크게"], editorial: ["책을 읽는 시간은 언제나 옳다", "고요한 문장 사이로 계절이 지나간다"],
    note: ["오늘도 수고했어, 내일은 더 괜찮을 거야", "마음을 담아 꾹꾹 눌러 쓴 한 줄"], grid: ["정보는 또렷하게, 화면은 가볍게", "설정이 저장되었습니다"],
  };
  let spotTimer = null, spotTick = null, spotWt = null, spotIdx = 0, spotList = [], spotPaused = false;
  const WNAME = { 100: "Thin", 200: "ExtraLight", 300: "Light", 350: "SemiLight", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
  // 세로획 두께: 'ㅣ'를 200px로 그려 잉크가 칠해진 가로 폭을 잰다(브라우저 측정, 글자 크기 대비 %)
  const stemCache = {};
  async function stemOf(fam, w) {
    const k = fam + "|" + w; if (k in stemCache) return stemCache[k];
    try { await document.fonts.load(`${w} 200px ${fam}`, "ㅣ"); } catch (e) {}
    const c = document.createElement("canvas"); c.width = 260; c.height = 260; const x = c.getContext("2d", { willReadFrequently: true });
    x.font = `${w} 200px ${fam}`; x.textBaseline = "top"; x.fillText("ㅣ", 30, 20);
    const d = x.getImageData(0, 0, 260, 260).data; let best = 0;
    for (const y of [90, 110, 130, 150]) { let run = 0; for (let i = 0; i < 260; i++) { if (d[(y * 260 + i) * 4 + 3] > 128) { run++; best = Math.max(best, run); } else run = 0; } }
    return (stemCache[k] = best ? (best / 200) * 100 : null);
  }
  function stationArt(f) {
    return `<div class="sp-station-art"><img class="sp-station-photo" src="img/hero/busan-dandi-station-blank-v2.webp" width="1672" height="941" alt="바다를 뒤로한 부산 단디 고딕 역. 사람들이 기다리는 승강장 앞으로 오래된 열차가 오른쪽에서 왼쪽으로 들어오는 창작 장면." decoding="async"><span class="sp-station-sign" style="font-family:${f.family};font-weight:700">부산 단디 고딕 역</span></div>`;
  }
  function corridorArt() {
    return `<img class="sp-corridor-photo" src="img/hero/busan-dandi-corridor-v1.webp" width="2172" height="724" alt="역 내부 타일 벽에 걸린 부산 여행 간판과 흐릿하게 지나가는 사람들을 표현한 창작 장면" decoding="async">`;
  }
  function gulimArt(line, sizes, loading) {
    return `<div class="hw-scene"><img src="/img/hero/hs-hwalgong-gulim-stop.webp" srcset="/img/hero/hs-hwalgong-gulim-stop-960.webp 960w, /img/hero/hs-hwalgong-gulim-stop.webp 2172w" sizes="${sizes}" width="2172" height="724" alt="노란 은행잎 아래 벽돌 정류장 너머로 바다와 등대가 보입니다." loading="${loading}" decoding="async">
      <span class="hw-sign" lang="ko" translate="no">${esc(line)}</span></div>`;
  }
  // Reuse the homepage artwork even after the font leaves the rotating list.
  const detailScenes = {
    "k-busan-dandi-gothic": stationArt,
    "k-busan-dandi-handwriting": corridorArt,
    "k-hs-hwalgong-gulim": f => gulimArt(BRAND[f.id].line[0], "(max-width: 700px) 120vw, (max-width: 960px) 100vw, 900px", "eager"),
  };
  function spotHTML(f, k, week) {
    const lay = SPOT_LAYOUT[f.category] || "grid";
    const B = themeOf(f);
    const [bg, fg, ac] = B ? [B.bg, B.fg, B.ac] : SPOT_PAL[(f.mood || []).find((m) => SPOT_PAL[m])] || SPOT_PAL["단정한"];
    const dl = dlFor(f); const L = LICENSE_CATS.filter((c) => c.key !== "ofl");
    const heavy = f.weights[f.weights.length - 1];
    if (B?.scene === "gulim-stop") {
      const weights = f.weights.map(w => `<label><input type="radio" name="gulim-hero-weight" value="${w}"${w === 400 ? " checked" : ""}><span translate="no">${WNAME[w]}</span></label>`).join("");
      return `<article class="sp sp-gulim${k === 0 ? " on" : ""}" data-id="${f.id}" data-k="${k}" style="--bg:${bg};--fg:${fg};--ac:${ac};--hw-face:${f.family};--hw-weight:400" aria-roledescription="slide" aria-label="${k + 1} / ${spotList.length}: ${esc(f.name)}">
        <div class="hw-copy">
          <p class="hw-byline"><span translate="no">${esc(f.designer)}</span><time datetime="${f.released}">${fmtRel(f.released)}</time></p>
          <h2 class="hw-name" lang="ko" translate="no">${esc(f.name)}</h2>
          <p class="hw-description"><span class="hw-ko" lang="ko">1:1에 가까운 글자꼴과 둥근 획</span><span class="hw-en" lang="en">Near-square letters with softly rounded strokes.</span></p>
          <fieldset class="hw-weights"><legend class="sr-only">굵기</legend>${weights}</fieldset>
          <div class="hw-links"><button type="button" data-open="${f.id}">자세히 보기 <span aria-hidden="true">→</span></button>
            <a data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">공식 배포처 <span aria-hidden="true">↗</span></a></div>
          <small class="hw-load-error" role="status" hidden>선택한 굵기를 불러오지 못했습니다.</small>
        </div>
        <figure class="hw-art">
          ${gulimArt(B.line[0], "(max-width: 700px) 100vw, max(60vw, 710px)", k === 0 ? "eager" : "lazy")}
          <figcaption><span class="hw-ko" lang="ko">렛섬 제작 견본</span><span class="hw-en" lang="en">LETSUM specimen</span></figcaption>
        </figure>
      </article>`;
    }
    if (f.id === "k-busan-dandi-gothic") {
      return `<article class="sp sp-station${k === 0 ? " on" : ""}" data-id="${f.id}" data-k="${k}" style="--bg:#132c35;--fg:#fff;--ac:#f3dfad" aria-roledescription="slide" aria-label="${k + 1} / ${spotList.length}: ${esc(f.name)}">
        ${stationArt(f)}
        <div class="wrap sp-station-caption">
          <div><div class="sp-kick">부산의 바다 곁, 잠시 머무는 글자</div>
            <h2 class="sp-station-title" style="font-family:${f.family};font-weight:700">부산단디고딕</h2>
            <p class="sp-type" data-line="바다를 지나, 당신의 문장에 도착합니다."></p></div>
          <div class="sp-cta"><a class="sp-btn" data-open="${f.id}" href="/font/${f.id}.html">자세히 보기</a><a class="sp-btn ac" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">공식 배포처 ↗</a><span class="sp-station-credit">서체를 위한 창작 이미지</span></div>
        </div>
      </article>`;
    }
    if (f.id === "k-busan-dandi-handwriting") {
      return `<article class="sp sp-station sp-corridor${k === 0 ? " on" : ""}" data-id="${f.id}" data-k="${k}" style="--bg:#292824;--fg:#fff;--ac:#d6edf3" aria-roledescription="slide" aria-label="${k + 1} / ${spotList.length}: ${esc(f.name)}">
        ${corridorArt()}
        <div class="wrap sp-station-caption sp-corridor-caption"><div>
          <div class="sp-kick">스쳐 가는 일상에, 부산 한 줄</div>
          <h2 class="sp-station-title" style="font-family:${f.family};font-weight:${heavy}">부산단디손글씨</h2>
          <p class="sp-type" data-line="부산 가서 뭐 하지?"></p>
          <div class="sp-cta"><a class="sp-btn" data-open="${f.id}" href="/font/${f.id}.html">자세히 보기</a><a class="sp-btn ac" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">공식 배포처 ↗</a></div>
          <span class="sp-station-credit">첨부 간판을 활용한 창작 이미지</span>
        </div></div>
      </article>`;
    }
    const nm = [...f.name];
    const title = f.intro
      ? (f.specimen ? `<img class="sp-spec" src="${f.specimen}" alt="${esc(f.name)} 견본">` : `<span class="sp-noprev">${esc(f.name)}</span>`)
      : B && B.split ? `<span class="sp-ac">${esc(nm.slice(0, B.split).join(""))}</span>${esc(nm.slice(B.split).join(""))}` : esc(f.name);
    const line = DB ? (f.typeable ? f.sample : (f.icons || []).slice(0, 12).map((x) => x[0]).join(f.liga ? " " : "")) : B && B.line ? B.line[k % B.line.length] : SPOT_LINES[lay][k % 2];
    return `<article class="sp sp-${lay}${B ? " sp-brand sp-st-" + (B.style || "plain") : ""}${k === 0 ? " on" : ""}" data-id="${f.id}" data-k="${k}" style="--bg:${bg};--fg:${fg};--ac:${ac}${B && B.acInk ? ";--ac-ink:" + B.acInk : ""}" aria-roledescription="slide" aria-label="${k + 1} / ${spotList.length}: ${esc(f.name)}">
      ${lay === "poster" && !f.intro && !DB ? `<div class="sp-marquee" aria-hidden="true" style="font-family:${f.family};font-weight:${heavy}"><span>${esc((f.name + " · ").repeat(8))}</span><span>${esc((f.name + " · ").repeat(8))}</span></div>` : ""}
      <div class="wrap sp-in">
        <div class="sp-main">
          <div class="sp-kick">${week ? '<b class="sp-new">NEW</b>' : ""}${fmtRel(f.released)} 출시 · <span title="출처: ${esc(f.releasedSrc)}">${esc(f.releasedSrc.replace(/\(.*\)/, ""))}</span></div>
          <h2 class="sp-title" style="${f.intro || DB ? "" : `font-family:${f.family};font-weight:${heavy}`}" >${title}</h2>
          <p class="sp-type" style="${f.intro ? "" : `font-family:${f.family}`}" data-line="${esc(f.intro ? f.desc : line)}"></p>
          <div class="sp-cta">
            <a class="sp-btn" data-open="${f.id}" href="/font/${f.id}.html">자세히 보기</a>
            ${dl.ok ? dlBtn(f, dl, "sp-btn ac", "⬇ 퀵다운") : `<a class="sp-btn ac" data-dl="page" data-fid="${f.id}" href="${esc(dl.page)}" target="_blank" rel="noopener">${f.sourceOnly ? "빌드 안내 ↗" : "받기 ↗"}</a>`}
            ${f.intro ? '<span class="sp-chip">소개 전용 · 미리보기 미제공</span>' : ""}
          </div>
        </div>
        <aside class="sp-side">
          ${!f.intro && f.weights.length > 1 ? `<div class="sp-wt" style="--fam:${esc(f.family).replace(/&#39;/g, "'")}">
            <div class="sp-loupe" aria-hidden="true">${f.weights.map((w, j) => `<span class="${j === 0 ? "on" : ""}" style="font-family:${f.family};font-weight:${w}">${esc(g1(f))}</span>`).join("")}</div>
            <div class="sp-wt-info"><div class="sp-wt-name"><b>${WNAME[f.weights[0]] || f.weights[0]}</b> <span>${f.weights[0]}</span></div>
              <div class="sp-wt-stem">세로획 두께 <b>—</b></div>
              <div class="sp-scale">${f.weights.map((w, j) => `<i style="left:${f.weights.length > 1 ? (j / (f.weights.length - 1)) * 100 : 0}%"><em>${w}</em></i>`).join("")}<u></u></div></div>
          </div>` : ""}
          <dl>
            <dt>제작·배포</dt><dd>${esc(f.designer)}</dd>
            <dt>굵기</dt><dd>${f.weightsUnknown ? "배포처 확인" : `${f.weights.length}종 · ${f.weights.map((w) => WNAME[w] || w).join(", ")}`}</dd>
            <dt>글자</dt><dd>${esc(f.glyphs)}</dd>
            <dt>라이선스</dt><dd>${esc(licInfo(f).short)}</dd>
            ${instName(f) ? `<dt>설치 후 이름</dt><dd>${esc(instName(f))}</dd>` : ""}
          </dl>
          <div class="sp-lic">${L.map((c) => `<span class="${f.matrix[c.key]}" title="${licenseHint(f, c.key)}">${c.label}${licIc(f.matrix[c.key])}</span>`).join("")}</div>
          <div class="sp-tags">${f.mood.map((m) => `#${esc(m)}`).join(" ")} · #${esc(f.category)}</div>
        </aside>
      </div>
    </article>`;
  }
  function spotPlay(el) {
    clearInterval(spotTick);
    const p = el.querySelector(".sp-type");
    // 타자 효과
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (p) {
      const s = p.dataset.line || ""; let n = 0;
      p.textContent = reduce ? s : "";
      if (!reduce) spotTick = setInterval(() => { if (n <= s.length) p.textContent = s.slice(0, n++); else clearInterval(spotTick); }, 75);
    }
    // 굵기 돋보기: 2.8초마다 다음 굵기로 천천히 겹쳐 바꾸고, 눈금자 표시를 부드럽게 옮긴다
    clearInterval(spotWt);
    const wt = el.querySelector(".sp-wt"); if (!wt) return;
    const f = FONTS.find((x) => x.id === el.dataset.id); const layers = wt.querySelectorAll(".sp-loupe span");
    const fam = f.family.split(",")[0];
    let j = 0;
    const show = async (k) => {
      j = k; const w = f.weights[k];
      layers.forEach((l, q) => l.classList.toggle("on", q === k));
      wt.querySelector(".sp-wt-name").innerHTML = `<b>${WNAME[w] || w}</b> <span>${w}</span>`;
      wt.querySelectorAll(".sp-scale i").forEach((t, q) => t.classList.toggle("on", q === k));
      wt.querySelector(".sp-scale u").style.left = (f.weights.length > 1 ? (k / (f.weights.length - 1)) * 100 : 0) + "%";
      await ensureFace(f, true, [w]); const st = await stemOf(fam, w); if (j === k) wt.querySelector(".sp-wt-stem b").textContent = st ? `${st.toFixed(1)}%` : "—";
    };
    show(0);
    if (!reduce) spotWt = setInterval(() => show((j + 1) % f.weights.length), 2800);
  }
  function spotGo(i, user) {
    const els = $$("#nbTrack .sp"); if (!els.length) return;
    spotIdx = (i + els.length) % els.length;
    els.forEach((el, k) => { el.classList.toggle("on", k === spotIdx); el.setAttribute("aria-hidden", k === spotIdx ? "false" : "true"); });
    const cur = els[spotIdx], currentFont = idOf(cur);
    const specimenWeight = cur.querySelector(".hw-weights input:checked");
    ensureFace(currentFont, true, specimenWeight ? [...new Set([400, Number(specimenWeight.value)])]
      : [currentFont.weights[0], currentFont.weights[currentFont.weights.length - 1], wOf(currentFont)]);
    ensureFace(idOf(els[(spotIdx + 1) % els.length] || cur));
    const spot = $("#spot"); spot.style.setProperty("--spot-ui", cur.style.getPropertyValue("--fg")); spot.style.setProperty("--spot-bg", cur.style.getPropertyValue("--bg"));
    $$("#spotBars i").forEach((b, k) => { b.className = k < spotIdx ? "done" : k === spotIdx ? "run" : ""; });
    spotPlay(cur);
    clearTimeout(spotTimer); if (!spotPaused && !cur.querySelector(".hw-weights:focus-within")) spotTimer = setTimeout(() => spotGo(spotIdx + 1), 7000);
    if (user) { const bar = $$("#spotBars i")[spotIdx]; if (bar) { bar.className = ""; void bar.offsetWidth; bar.className = spotPaused ? "hold" : "run"; } }
  }
  function renderNew() {
    const track = $("#nbTrack"); if (!track) return;
    const now = new Date(); const day = (now.getDay() + 6) % 7; // 월=0
    const mon = new Date(now); mon.setDate(now.getDate() - day); mon.setHours(0, 0, 0, 0);
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const dot = (s) => s.replace(/-/g, ".");
    const dated = FONTS.filter((f) => f.released).sort((a, b) => b.released.localeCompare(a.released) || b.pop - a.pop);
    const weekAll = dated.filter((f) => f.released >= iso(mon) && f.released <= iso(now));
    const week = weekAll.length > 0;
    // 원 제작사 출시일이 가장 최근인 10종만(새 폰트가 출시되면 가장 오래된 것부터 빠짐).
    // 보여 주는 순서는 접속·새로고침마다 무작위 — 지난번 첫 폰트가 또 첫 번째로 오지 않게(이 브라우저에만 기억)
    spotList = (week ? weekAll : dated).slice(0, 10);
    for (let i = spotList.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spotList[i], spotList[j]] = [spotList[j], spotList[i]]; }
    if (!spotList.length) { $(".newband").style.display = "none"; return; }
    const requested = new URLSearchParams(location.search).get("spot");
    const requestedIndex = spotList.findIndex(f => f.id === requested);
    if (requestedIndex > 0) spotList.unshift(spotList.splice(requestedIndex, 1)[0]);
    try { const k = DB ? "ls_spot0_db" : EN ? "ls_spot0_en" : "ls_spot0"; if (requestedIndex < 0 && spotList.length > 1 && spotList[0].id === localStorage.getItem(k)) spotList.push(spotList.shift()); localStorage.setItem(k, spotList[0].id); } catch (e) {}
    $("#nbLabel").textContent = week ? `이번 주 출시 ${weekAll.length}종` : "최근 출시";
    $("#nbTitle").textContent = week ? `이번 주 출시된 ${DB ? "딩벳" : EN ? "영문" : "한글"} 무료 폰트 ${weekAll.length}종` : `가장 최근 출시된 ${DB ? "딩벳" : EN ? "영문" : "한글"} 무료 폰트`;
    $("#nbMeta").textContent = (week ? `${dot(iso(mon))} 주간` : `이번 주 출시 없음 · 최신 출시 ${dot(dated[0].released)}`) + " · 원 제작사 출시·배포일 기준";
    track.innerHTML = spotList.map((f, k) => spotHTML(f, k, week)).join("");
    $("#spotBars").innerHTML = spotList.map(() => "<i></i>").join("");
    track.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", followDetail));
    const weights = track.querySelector(".hw-weights");
    if (weights) {
      const card = weights.closest(".sp"), font = idOf(card), error = card.querySelector(".hw-load-error");
      weights.addEventListener("focusin", () => clearTimeout(spotTimer));
      weights.addEventListener("focusout", e => {
        if (!weights.contains(e.relatedTarget) && card.classList.contains("on") && !spotPaused) {
          clearTimeout(spotTimer);
          spotTimer = setTimeout(() => spotGo(spotIdx + 1), 7000);
        }
      });
      weights.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
      });
      weights.addEventListener("change", async e => {
        const input = e.target, weight = Number(input.value);
        if (!font.weights.includes(weight)) return;
        error.hidden = true;
        const loaded = await ensureFace(font, true, [weight]);
        if (!input.checked) return;
        if (loaded) card.style.setProperty("--hw-weight", String(weight));
        else {
          weights.querySelector(`[value="${card.style.getPropertyValue("--hw-weight")}"]`).checked = true;
          error.hidden = false;
        }
      });
    }
    const spot = $("#spot");
    const pause = (on) => { spotPaused = on; spot.classList.toggle("paused", on); if (on) clearTimeout(spotTimer); else spotGo(spotIdx, true); };
    let hoverPause = false;
    spot.addEventListener("mouseenter", () => { if (!spotPaused) { hoverPause = true; pause(true); } });
    spot.addEventListener("mouseleave", () => { if (hoverPause) { hoverPause = false; pause(false); } });
    $("#nbPrev").addEventListener("click", () => spotGo(spotIdx - 1, true));
    $("#nbNext").addEventListener("click", () => spotGo(spotIdx + 1, true));
    spot.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") spotGo(spotIdx - 1, true); if (e.key === "ArrowRight") spotGo(spotIdx + 1, true); });
    let x0 = null; // 휴대폰: 좌우로 밀어 넘기기
    track.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    track.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) spotGo(spotIdx + (dx < 0 ? 1 : -1), true); x0 = null; });
    document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(spotTimer); else if (!spotPaused) spotGo(spotIdx); });
    // '동작 줄이기' 설정이어도 자동 넘김은 유지(슬라이드는 원래 부드러운 페이드). 타자 효과만 문장을 한 번에 보여 준다.
    spotGo(0);
  }

  // ---------- 내 프로젝트 (로그인 없이 이 브라우저에 저장 · 파일/링크로 옮기기) ----------
  // 프로젝트 = 이름 + 폰트들(선택 이유 메모 + 담을 때의 사용 조건 스냅숏) + 미리보기 문장.
  // 스냅숏과 지금 데이터를 비교해 라이선스·사용 범위가 바뀌면 '조건 바뀜'으로 알려 준다(즐겨찾기도 같은 방식).
  const LCAT = LICENSE_CATS.map((c) => c.key);
  const snap = (f) => ({ lic: f.license, m: LCAT.map((k) => f.matrix[k]).join(","), st: f.status, v: f.verified });
  const MT = { ok: "가능", no: "불가", cond: "조건부" };
  function diffSnap(f, o) {
    if (!o) return [];
    const d = []; const om = String(o.m || "").split(",");
    if (o.lic !== f.license) d.push(`라이선스 ${o.lic} → ${f.license}`);
    LCAT.forEach((k, i) => { if (om[i] && om[i] !== f.matrix[k]) d.push(`${LICENSE_CATS[i].label} ${MT[om[i]] || om[i]} → ${MT[f.matrix[k]]}`); });
    if (o.st !== f.status) d.push(f.status === "verified" ? "원문 대조 완료됨" : "다시 확인 중으로 바뀜");
    return d;
  }
  const PK = "ls_projects";
  let projects = LS(PK, []);
  if (EN) for (const p of projects) for (const item of p.items || []) item.id = currentId(item.id);
  const saveProjects = () => save(PK, projects);
  const newProject = (name) => { const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name || `새 폴더 ${projects.length + 1}`, created: Date.now(), updated: Date.now(), text: state.text, items: [] }; projects.unshift(p); saveProjects(); return p; };
  function addToProject(p, ids) {
    let n = 0;
    ids.forEach((id) => { const f = FONTS.find((x) => x.id === id); if (!f || p.items.some((x) => x.id === id)) return; p.items.push({ id, note: "", added: Date.now(), snap: snap(f) }); n++; });
    p.updated = Date.now(); if (!p.text) p.text = state.text; saveProjects(); if (n) ev("proj_add"); updateProjBtn(); return n;
  }
  const changedIn = (p) => p.items.filter((it) => { const f = FONTS.find((x) => x.id === it.id); return f && diffSnap(f, it.snap).length; }).length;
  function updateProjBtn() { const b = $("#projBtn"); if (!b) return; const ch = projects.reduce((a, p) => a + changedIn(p), 0); b.innerHTML = `폰트 보관함${projects.length ? ` <small>${projects.length}</small>` : ""}${ch ? ` <em title="사용 조건이 바뀐 폰트">${ch}</em>` : ""}`; }
  // 링크 공유: 이름·폰트·메모·문장만 주소에 담는다(서버 저장 없음)
  const b64u = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64u = (str) => new TextDecoder().decode(Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
  const shareUrl = (p) => `${location.origin}${location.pathname}#p=${b64u(JSON.stringify({ n: p.name, t: p.text || "", i: p.items.map((x) => [x.id, x.note || ""]) }))}`;
  // 보관함을 처음 열었을 때(폴더 없음) 무엇을 하는 곳인지 보여 주는 안내
  const PJ_INTRO = `<div class="pj-intro">
      <p class="pj-lead">작업 이름으로 폴더를 만들고, 쓸 폰트를 모아 두세요. 로그인 없이 이 브라우저에 저장됩니다.</p>
      <ol class="pj-flow">
        <li><b>1</b><strong>폴더 만들기</strong><span>아래 '첫 폴더 만들기'에 작업 이름 입력</span></li>
        <li><b>2</b><strong>폰트 담기</strong><span>폰트 상세의 '＋ 보관함에 담기'</span></li>
        <li><b>3</b><strong>확인·공유</strong><span>라이선스 확인서(PDF), 링크로 공유</span></li>
      </ol>
      <p class="pj-sub">이런 게 편해져요</p>
      <div class="pj-cards">
        <div><b>🔔 조건 바뀜 알림</b><span>담아 둔 폰트의 라이선스·사용 범위가 바뀌면 헤더의 '폰트 보관함'에 표시해 드려요.</span></div>
        <div><b>📑 라이선스 확인서 한 번에</b><span>폴더 속 폰트들의 라이선스 확인서(A4 PDF)를 ZIP으로 받아 클라이언트·회사에 근거로 낼 수 있어요.</span></div>
        <div><b>🔗 링크로 공유</b><span>폰트 목록과 고른 이유를 링크 하나로 동료에게 넘기고, 받은 쪽은 바로 가져와요.</span></div>
      </div>
    </div>`;
  function openProjects(opt) {
    if (needsCatalog()) {
      loadDetailCatalog().then(() => openProjects(opt), () => alert('폰트 목록을 읽지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.'));
      return;
    }
    opt = opt || {};
    modal.className = "modal proj";
    const addIds = opt.addIds || null;
    const chips = (p) => p.items.slice(0, 4).map((it) => { const f = FONTS.find((x) => x.id === it.id); return f ? `<i style="font-family:${f.family}">${esc(f.name)}</i>` : ""; }).join("") + (p.items.length > 4 ? `<i class="more">+${p.items.length - 4}</i>` : "");
    const list = () => `
      <button class="x" id="mx" aria-label="닫기">×</button>
      <div class="m-head"><h2>폰트 보관함</h2><span class="en">작업별 폴더로 폰트 모으기 · 이 브라우저에 저장</span></div>
      ${addIds ? `<div class="pj-adding"><span>담을 폰트</span><div>${addIds.map((id) => { const f = FONTS.find((x) => x.id === id); return f ? `<b style="font-family:${f.family}">${esc(f.name)}</b>` : ""; }).join("")}</div><p>어느 폴더에 담을까요? 폴더를 누르거나 새로 만드세요.</p></div>` : ""}
      ${!projects.length && !addIds ? PJ_INTRO : ""}
      <div class="pj-grid">
        <form class="pj-card pj-newcard" id="pjNew">
          <span class="pj-plus" aria-hidden="true">＋</span>
          <label for="pjNewName">${projects.length ? "새 폴더" : "첫 폴더 만들기"}</label>
          <input id="pjNewName" name="n" maxlength="40" placeholder="작업 이름 (예: 2027 국어 교재)" autocomplete="off">
          <button class="btn sm" type="submit">${addIds ? "만들고 담기" : "만들기"}</button>
        </form>
        ${projects.map((p) => { const ch = changedIn(p); return `<button class="pj-card${addIds ? " pick" : ""}" ${addIds ? `data-pjadd="${p.id}"` : `data-pjopen="${p.id}"`}>
          <span class="pj-ico" aria-hidden="true">📁</span>
          <b class="pj-t"><span translate="no">${esc(p.name)}</span></b>
          <span class="pj-m">${p.items.length}종 · ${new Date(p.updated).toLocaleDateString("ko-KR")}</span>
          ${ch ? `<span class="pj-alert">조건 바뀜 ${ch}</span>` : ""}
          <span class="pj-chips">${chips(p) || '<i class="more">비어 있음</i>'}</span>
          ${addIds ? '<span class="pj-go">여기에 담기 →</span>' : '<span class="pj-go">열기 →</span>'}
        </button>`; }).join("")}
      </div>
      <div class="pj-io"><label class="linklike">📂 파일에서 가져오기<input type="file" id="pjImport" accept="application/json,.json" hidden></label>
        <span class="note">보관함은 이 브라우저에 저장돼 방문 기록을 지우면 사라집니다. 다른 기기로 옮기려면 폴더 안의 '링크 복사'를 쓰세요.</span></div>`;
    const draw = () => {
      modal.innerHTML = list(); $("#mx").addEventListener("click", closeModal);
      $("#pjNew").addEventListener("submit", (e) => { e.preventDefault(); const p = newProject(String(new FormData(e.target).get("n") || "").trim()); if (addIds) addToProject(p, addIds); openProject(p.id); });
      modal.querySelectorAll("[data-pjopen]").forEach((b) => b.addEventListener("click", () => openProject(b.dataset.pjopen)));
      modal.querySelectorAll("[data-pjadd]").forEach((b) => b.addEventListener("click", () => { const p = projects.find((x) => x.id === b.dataset.pjadd); addToProject(p, addIds); openProject(p.id); }));
      $("#pjImport").addEventListener("change", async (e) => {
        const file = e.target.files[0]; if (!file) return;
        try {
          const j = JSON.parse(await file.text()); const arr = Array.isArray(j.projects) ? j.projects : [j];
          arr.forEach((q) => { if (!q || !Array.isArray(q.items)) return; const p = newProject(String(q.name || "가져온 폴더").slice(0, 40)); p.text = String(q.text || "").slice(0, 80); p.items = q.items.filter((x) => x && FONTS.some((f) => f.id === x.id)).map((x) => ({ id: x.id, note: String(x.note || "").slice(0, 300), added: x.added || Date.now(), snap: x.snap && typeof x.snap === "object" ? x.snap : null })); });
          saveProjects(); updateProjBtn(); draw();
        } catch (x) { alert("LETSUM 보관함 파일이 아닙니다."); }
      });
    };
    draw(); overlay.classList.add("open");
  }
  function openProject(pid) {
    const p = projects.find((x) => x.id === pid); if (!p) return openProjects();
    modal.className = "modal proj wide";
    const nChg = p.items.filter((it) => { const f = FONTS.find((x) => x.id === it.id); return f && diffSnap(f, it.snap).length; }).length;
    const rows = p.items.map((it, k) => {
      const f = FONTS.find((x) => x.id === it.id); if (!f) return "";
      const d = diffSnap(f, it.snap);
      return `<div class="pj-item${d.length ? " chg" : ""}">
        <div class="pj-i-font"><button class="linklike pj-fname" data-open="${f.id}" style="font-family:${f.family}">${esc(f.name)}</button><span class="note">${esc(f.category)} · ${esc(f.designer)}</span></div>
        <div class="pj-i-lic"><span class="pj-lic">${esc(licInfo(f).short)}</span><span class="note">${stText(f)} · ${f.verified} 확인</span>
          ${d.length ? `<div class="pj-chg"><b>조건 바뀜</b> ${esc(d.join(" · "))} <button class="linklike" data-ack="${k}">확인했어요</button></div>` : ""}</div>
        <label class="pj-i-note"><span>고른 이유</span><textarea data-note="${k}" maxlength="300" rows="2" placeholder="예: 본문 12pt 가독성 좋음, 인쇄 OK">${esc(it.note || "")}</textarea></label>
        <button class="pj-rmv" data-rmv="${k}" aria-label="${esc(f.name)} 빼기" title="폴더에서 빼기">빼기</button>
      </div>`;
    }).join("");
    const dis = p.items.length ? "" : " disabled";
    modal.innerHTML = `
      <button class="x" id="mx" aria-label="닫기">×</button>
      <button class="linklike pj-back" id="pjBack">← 폰트 보관함</button>
      <div class="m-head pj-head"><span class="pj-ico" aria-hidden="true">📁</span><input class="pj-name" id="pjName" value="${esc(p.name)}" maxlength="40" aria-label="폴더 이름" title="눌러서 이름 바꾸기"><span class="en">${p.items.length}종 · 만든 날 ${new Date(p.created).toLocaleDateString("ko-KR")}</span></div>
      <div class="pj-tools">
        <button class="pj-tool" id="pjCmp"${dis}><b>⇆ 나란히 비교</b><span>최대 4종을 비교 창에서</span></button>
        <button class="pj-tool" id="pjProof"${dis}><b>📑 라이선스 확인서 받기</b><span>${p.items.length > 1 ? `${p.items.length}종 PDF 묶음(ZIP)` : "A4 확인서(PDF)"}</span></button>
        <button class="pj-tool" id="pjShare"${dis}><b>🔗 링크 복사</b><span>동료에게 목록·이유 공유</span></button>
      </div>
      ${nChg ? `<p class="pj-banner">⚠ 담은 뒤 사용 조건이 바뀐 폰트가 <b>${nChg}종</b> 있습니다. 아래 표시를 확인하세요.</p>` : ""}
      ${p.text ? `<p class="note">이 폴더의 미리보기 문장: “${esc(p.text)}” <button class="linklike" id="pjUseText">이 문장으로 보기</button></p>` : ""}
      ${p.items.length ? `<div class="pj-items">${rows}</div>` : `<div class="pj-empty"><b>아직 담은 폰트가 없어요</b><p>폰트 상세에서 <b>＋ 보관함에 담기</b>, 또는 비교함에서 <b>보관함에 저장</b>을 누르면 이 폴더에 들어옵니다.</p><button class="btn sm" id="pjBrowse">폰트 둘러보기</button></div>`}
      <div class="pj-foot"><p class="disclaimer">‘조건 바뀜’은 폰트를 담을 때 LETSUM에 표시돼 있던 사용 조건과 지금을 비교한 결과입니다. 최종 판단은 라이선스 원문으로 하세요.</p><button class="linklike pj-del" id="pjDel">폴더 삭제</button></div>`;
    overlay.classList.add("open");
    const touch = () => { p.updated = Date.now(); saveProjects(); };
    $("#mx").addEventListener("click", closeModal);
    $("#pjBack").addEventListener("click", () => openProjects());
    $("#pjName").addEventListener("change", (e) => { p.name = e.target.value.trim() || p.name; touch(); });
    modal.querySelectorAll("[data-note]").forEach((t) => t.addEventListener("input", () => { p.items[+t.dataset.note].note = t.value; touch(); }));
    modal.querySelectorAll("[data-rmv]").forEach((b) => b.addEventListener("click", () => { p.items.splice(+b.dataset.rmv, 1); touch(); updateProjBtn(); openProject(pid); }));
    modal.querySelectorAll("[data-ack]").forEach((b) => b.addEventListener("click", () => { const it = p.items[+b.dataset.ack]; it.snap = snap(FONTS.find((x) => x.id === it.id)); touch(); updateProjBtn(); openProject(pid); }));
    modal.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", followDetail));
    $("#pjUseText")?.addEventListener("click", () => { useSavedText(p.text); closeModal(); });
    $("#pjBrowse")?.addEventListener("click", closeModal);
    $("#pjCmp").addEventListener("click", () => { cmp.clear(); p.items.slice(0, 4).forEach((x) => cmp.add(x.id)); if (p.text) useSavedText(p.text); renderTray(); render(); openCompare(); });
    $("#pjProof").addEventListener("click", (e) => { ev("record", "project"); saveReport(p.items.map((it) => [FONTS.find((x) => x.id === it.id), it.note]).filter(([f]) => f), p.name, e.currentTarget); });
    $("#pjShare").addEventListener("click", async (e) => { const u = shareUrl(p); ev("proj_share"); try { await navigator.clipboard.writeText(u); const t = e.currentTarget.querySelector("b"); t.textContent = "✓ 복사됨"; setTimeout(() => (t.textContent = "🔗 링크 복사"), 1500); } catch (x) { prompt("이 링크를 복사하세요", u); } });
    $("#pjDel").addEventListener("click", () => { if (!confirm(`'${p.name}' 폴더를 삭제할까요? 되돌릴 수 없습니다.`)) return; projects = projects.filter((x) => x.id !== pid); saveProjects(); updateProjBtn(); openProjects(); });
  }
  // 공유 링크(#p=...)로 들어오면 미리 보고 가져오기
  function openSharedFromHash() {
    const m = location.hash.match(/^#p=([\w-]+)/); if (!m) return;
    let j; try { j = JSON.parse(unb64u(m[1])); } catch (e) { return; }
    const ids = (Array.isArray(j.i) ? j.i : []).filter(Array.isArray).map(([id, note]) => [currentId(id), note]).filter(([id]) => FONTS.some(f => f.id === id)).slice(0, 60);
    modal.className = "modal proj";
    modal.innerHTML = `<button class="x" id="mx" aria-label="닫기">×</button>
      <div class="m-head"><h2>공유받은 폰트 모음</h2><span class="en">${esc(String(j.n || "").slice(0, 40))}</span></div>
      <ul class="pj-shared">${ids.map(([id, note]) => { const f = FONTS.find((x) => x.id === id); return `<li><b style="font-family:${f.family}">${esc(f.name)}</b> <span class="note">${esc(licInfo(f).short)}</span>${note ? `<div class="note">메모: ${esc(String(note).slice(0, 300))}</div>` : ""}</li>`; }).join("")}</ul>
      <div class="pj-acts"><button class="btn sm" id="pjTake">내 보관함으로 가져오기</button><button class="btn sm ghost" id="pjPeek">비교로 보기</button></div>`;
    overlay.classList.add("open");
    $("#mx").addEventListener("click", closeModal);
    $("#pjTake").addEventListener("click", () => { const p = newProject(String(j.n || "공유받은 모음").slice(0, 40)); p.text = String(j.t || "").slice(0, 80); addToProject(p, ids.map((x) => x[0])); ids.forEach(([id, note]) => { const it = p.items.find((x) => x.id === id); if (it) it.note = String(note || "").slice(0, 300); }); saveProjects(); try { history.replaceState(null, "", location.pathname); } catch (e) {} openProject(p.id); });
    $("#pjPeek").addEventListener("click", () => { cmp.clear(); ids.slice(0, 4).forEach(([id]) => cmp.add(id)); if (j.t) useSavedText(String(j.t).slice(0, 80)); renderTray(); render(); openCompare(); });
  }
  // 즐겨찾기: 담을 때의 조건을 기억해 두고, 재방문 때 바뀐 폰트를 알린다
  const FK = "ls_favsnap"; const favSnap = LS(FK, {});
  favs.forEach((id) => { const f = FONTS.find((x) => x.id === id); if (f && !favSnap[id]) favSnap[id] = snap(f); }); save(FK, favSnap);
  function checkFavChanges() {
    const ch = [...favs].map((id) => FONTS.find((x) => x.id === id)).filter((f) => f && diffSnap(f, favSnap[f.id]).length);
    const bar = $("#chgBar"); if (!bar) return;
    if (!ch.length) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `<div class="wrap"><b>즐겨찾기한 폰트 중 ${ch.length}종의 사용 조건이 바뀌었어요.</b> ${ch.map((f) => `<button class="linklike" data-open="${f.id}">${esc(f.name)}</button> <span class="note">(${esc(diffSnap(f, favSnap[f.id]).join(" · "))})</span>`).join(" · ")} <button class="btn sm ghost" id="chgAck">모두 확인함</button></div>`;
    bar.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", followDetail));
    $("#chgAck").addEventListener("click", () => { ch.forEach((f) => (favSnap[f.id] = snap(f))); save(FK, favSnap); checkFavChanges(); });
  }
  $("#projBtn")?.addEventListener("click", () => openProjects());
  $("#trayProj")?.addEventListener("click", () => cmp.size && openProjects({ addIds: [...cmp] }));
  updateProjBtn();

  function detailBackURL() {
    const fallback = DB ? '/dingbat/' : EN ? '/en/' : '/';
    try { const c = JSON.parse(sessionStorage.getItem('ls_detail_context') || 'null');
      if (c?.id === DETAIL_ID && /^\/(?:index\.html|en\/|dingbat\/)?(?:\?[^#]*)?$/.test(c.from)) return c.from;
    } catch (_) {}
    return fallback;
  }
  function updateDetailCoverage() {
    const el = $('#detailCoverage'); if (!el) return;
    const st = covState[DETAIL_ID], miss = coverage[DETAIL_ID] || [];
    el.textContent = st === 'miss' ? `현재 문장에서 누락 ${miss.length}자: ${miss.join(' ')}` : st === 'ok' ? (covChars.length ? '현재 문장의 한글·한자 모두 지원' : '문장에 검사할 한글·한자가 없습니다') : '글자 지원 확인 중';
  }
  if (DETAIL_ID) {
    let focus;
    try { const c = JSON.parse(sessionStorage.getItem('ls_detail_context') || 'null');
      if (c?.id === DETAIL_ID && Date.now() - c.at < 60000) {
        state.weight = Number(c.weight) || 400; focus = c.focus;
        if (c.text) { previewInput.value = c.text; state.text = c.text; typedOwn = true; }
        c.text = ''; c.focus = ''; c.at = 0; sessionStorage.setItem('ls_detail_context',JSON.stringify(c));
      }
    } catch (_) {}
    previewInput.placeholder = sampleText || emptyHint;
    // Start the requested file immediately, including when loading older cached HTML.
    ensureFace(FONTS.find(f=>f.id===DETAIL_ID),true);
    const updateHeader = () => document.documentElement.style.setProperty('--detail-header-height', Math.ceil(document.querySelector('body > header').getBoundingClientRect().height) + 'px');
    new ResizeObserver(updateHeader).observe(document.querySelector('body > header')); updateHeader();
    Promise.allSettled([namesLoad,covLoad]).then(async () => {
      openDetail(DETAIL_ID,focus); renderTray(); await runCoverage(); updateDetailCoverage();
    }).catch(error => { console.error('Font detail enhancement failed',error); });
    return;
  }

  // ---------- 시작 ----------
  // 브랜드 테마를 먼저 받아(최대 0.8초) 히어로를 그린다 — 늦거나 실패하면 기본 색으로
  const getJSON = (u) => fetch(u, { cache: "no-cache" }).then((r) => (r.ok && (r.headers.get("content-type") || "").includes("json") ? r.json() : {})).catch(() => ({}));
  const brandLoad = Promise.all([getJSON("data/brand_auto.json"), getJSON("/api/brand")]).then(([a, b]) => { BRAND_AUTO = a || {}; BRAND_ADMIN = b || {}; });
  Promise.race([Promise.all([brandLoad, namesLoad]), new Promise((r) => setTimeout(r, 800))]).then(renderNew);
  // 이름표가 늦게 오면 카드·열린 상세를 다시 그림
  paidLoad.then(() => { if (state.q) render(); });
  document.addEventListener("ls:ui-language", () => { if (state.q) render(); }); // 검색 안내 문구를 바뀐 화면 언어로
  namesLoad.then(() => { render(); const m = location.hash.match(/^#f=([\w-]+)/); if (m && overlay.classList.contains("open") && $("#nameSec")) openDetail(m[1]); });
  previewInput.value = ""; previewInput.placeholder = sampleText || emptyHint; { const src = $("#textSrc"); if (src) src.textContent = srcLabel(curSample); }
  // 관리자가 고친 예시 문장 목록을 받아 두고(다음 방문용), 이번 방문 문장이 그 목록에 없으면 목록에서 다시 고른다(직접 입력 전일 때만)
  (DB ? new Promise(() => {}) : getJSON("/api/samples" + (EN ? "?lang=en" : ""))).then((j) => { // 딩벳은 예시 문장을 쓰지 않음
    const L = j && Array.isArray(j.items) && j.items.length ? j.items : null;
    const SK = EN ? "ls_samples_en" : "ls_samples";
    try { if (L) localStorage.setItem(SK, JSON.stringify(L)); else localStorage.removeItem(SK); } catch (e) {}
    const next = L || SAMPLE_LINES; const same = JSON.stringify(next) === JSON.stringify(SAMPLES); SAMPLES = next;
    if (!same && !typedOwn && state.text === curSample.t && !SAMPLES.some((x) => x.t === state.text)) { curSample = pickSample(); setText(curSample.t); }
  });
  render();
  renderTray();
  openFromHash(); openSharedFromHash(); checkFavChanges();
  // 다른 페이지 헤더에서 온 검색(?q=)·보관함(#vault)
  const v0 = new URLSearchParams(location.search).get("view"); // 보기 링크: ?view=list|grid|ctx|feed
  setView(["list", "grid", "ctx", "feed"].includes(v0) && !(DB && v0 === "ctx") ? v0 : state.view); // 기본은 피드(딩벳은 '용도' 보기 없음)
  { const tp = new URLSearchParams(location.search).get("topic"); if (tp) applyTopic(tp, false); } // 주제 소개 페이지의 '메인 화면에서 이 목록 보기'
  const q0 = new URLSearchParams(location.search).get("q");
  if (q0) { $("#qTop").value = q0; state.q = q0.trim(); render(); if (window.lsSearch) window.lsSearch(state.q, filtered().length); setTimeout(() => $("#results")?.scrollIntoView({ block: "start" }), 50); }
  if (location.hash === "#vault") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} openProjects(); }
  // Do not download and measure 38 unrelated Korean families on every first visit.
  // Catalogue character maps are local. Run the additional probes on filter demand.
  let detectJob;
  const detectOnDemand = () => detectJob || (detectJob = detectAll().then(render).catch(()=>{ detectJob=null; }));
  $$('[data-cov="old"],[data-cov="hanja"]').forEach(el=>el.addEventListener('click',detectOnDemand));
  $('#coverOnly')?.addEventListener('change',()=>{ if (state.coverOnly) runCoverage(); });
})();
