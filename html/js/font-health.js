// This panel is independent of document downloads, image matching and the public board.
(() => {
  'use strict';
  const panel=document.getElementById('font-health');
  const get=id=>document.getElementById('fh-'+id);
  const t=(ko,en)=>document.documentElement.lang==='en'?en:ko;
  const put=(id,text)=>{get(id).textContent=text;};
  const input=get('files');
  const accepts=file=>/\.(?:ttf|otf|ttc|otc|woff2?|zip)$/i.test(file.name);
  const make=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text) node.textContent=text;
    return node;
  };
  // Only static issue codes, never a parser exception, become instructions.
  const advice={
    empty:['파일이 비어 있어요. 공식 배포처에서 다시 받으세요.','Empty file. Download it again from the publisher.'],
    unknown:['설치용 폰트 형식으로 읽을 수 없어요. 다운로드가 끝났는지 확인하고 공식 TTF·OTF를 다시 받으세요.','Unrecognized format. Check whether the download finished and get a fresh TTF or OTF.'],
    web:['웹용 파일입니다. 확장자를 바꾸지 말고 배포처에서 설치용 TTF·OTF를 받으세요.','Web font. Get a desktop TTF or OTF from the source instead of renaming the file.'],
    collection:['여러 서체가 든 컬렉션은 개별 검사할 수 없어요. 서체 관리자에서 확인하거나 낱개 파일을 받으세요.','Font collections are not checked here. Use Font Book or get individual files.'],
    archive:['ZIP을 읽지 못했어요. 압축을 직접 풀고 글꼴 파일을 선택하세요.','Could not read the archive. Unzip it and choose the fonts.'],
    noFonts:['ZIP 안에서 글꼴을 찾지 못했어요. 중첩된 압축 파일은 먼저 풀어 주세요.','No fonts found. Unpack nested archives first.'],
    encrypted:['암호로 보호된 ZIP입니다. 직접 압축을 푼 뒤 검사하세요.','Unpack password-protected archives before checking.'],
    read:['파일을 읽지 못했어요. 압축을 풀거나 원본을 다시 받아 선택하세요.','Cannot read this file. Unzip it or select a fresh copy.'],
    oversize:['글꼴 하나가 64 MB를 넘어서 검사를 건너뛰었어요. 기기의 글꼴 관리 도구로 확인하세요.','Font exceeds 64 MB. Check it in your system font manager.'],
    limit:['검사 한도에 도달해 나머지 파일은 검사하지 않았습니다. 파일을 나눠서 선택하세요.','Limit reached. Some files were skipped. Select a smaller batch.'],
    timeout:['검사 시간이 초과됐어요. 남은 파일을 나눠서 검사하세요.','Timed out. Check the remaining files separately.'],
    worker:['검사기를 시작하거나 실행할 수 없어요. 새로고침 후 다시 시도하세요.','The checker could not run. Refresh and retry.'],
    directory:['글꼴 표가 잘렸거나 위치 정보가 잘못됐어요.','Font tables are truncated or out of bounds.'],
    truncated:['파일 일부가 잘렸어요.','File is truncated.'],
    overlap:['파일 안의 글꼴 표가 서로 겹쳐요.','Font tables overlap.'],
    missing:['필수 글꼴 정보가 누락됐거나 불완전해요.','A required font table is missing or incomplete.'],
    header:['글꼴 기본 정보가 올바르지 않아요.','Invalid font header.'],
    names:['내부 글꼴 이름을 읽을 수 없어요.','Font names are unreadable.'],
    metrics:['글자 폭 정보가 유효하지 않아요.','Invalid glyph metrics.'],
    cmap:['문자와 글리프의 연결 정보가 불완전해요.','Character mapping data is incomplete.'],
    outlines:['글자 윤곽선의 위치 정보가 유효하지 않아요.','Invalid glyph outline offsets.'],
    checksum:['내부 표의 검사값이 일치하지 않아요. 설치를 보류하고 공식 원본과 비교하세요.','Table checksum mismatch. Get a fresh copy before installing.'],
    extension:['확장자와 실제 형식이 다를 수 있어요. 원래 배포 파일을 확인하세요.','File extension may not match its contents. Check the original file.'],
    postscript:['PostScript 이름이 없거나 규격과 달라요. 앱에서 다른 이름으로 표시될 수 있습니다.','PostScript name is missing or unusual. The font may appear under a different name.'],
    metadata:['굵기나 스타일 정보가 불완전해요. 배포처에서 최신 버전을 확인하세요.','Incomplete style information. Check for a newer version.'],
    decode:['브라우저가 이 폰트를 읽지 못했어요. Mac에서는 서체 관리자에서 파일 유효성을 확인하세요.','Browser decoding failed. On Mac, validate the file in Font Book.'],
    noDecoder:['이 브라우저에서는 호환성 검사를 할 수 없어요. 기기의 글꼴 관리 도구에서 확인하세요.','Browser decoding unavailable. Check in the system font manager.']
  };
  const issue=code=>t(...(advice[code]||advice.read));
  const structuralErrors=new Set(['directory','truncated','overlap','missing','header','names','metrics','cmap','outlines']);
  let batch=[], worker=null, timeout, current='', stopped='', local=null, compareState='';
  const psOf=r=>r.meta?.ps && !r.warnings.includes('postscript') ? r.meta.ps : '';
  const installedSupported=typeof window.queryLocalFonts==='function' && window.isSecureContext;
  const hasInstalled=r=>local?.has(psOf(r));
  function compareLabel() {
    const labels={
      pending:t('브라우저에서 접근 허용 여부를 확인하세요.','Check the browser permission prompt.'),
      denied:t('접근이 허용되지 않았어요. 기기의 글꼴 목록에서 아래 이름을 직접 찾아보세요.','Access unavailable. Check the font names below in your system font manager.'),
      done:t('브라우저가 확인해 준 PostScript 이름만 비교했습니다.','Compared only the PostScript names visible to this browser.')
    };
    put('permission',labels[compareState]||t('허용하면 이 기기에서 일치하는 PostScript 이름만 확인합니다.','With permission, checks for matching PostScript names on this device.'));
    get('compare').disabled=compareState==='pending';
  }
  get('compare').onclick=async()=>{
    const rows=batch;
    const postscriptNames=[...new Set(rows.map(psOf).filter(Boolean))];
    if (!postscriptNames.length || worker || !installedSupported || compareState==='pending') return;
    compareState='pending'; compareLabel();
    try {
      const matches=await window.queryLocalFonts({postscriptNames});
      if(rows!==batch) return;
      local=new Set(matches.map(f=>f.postscriptName).filter(n=>postscriptNames.includes(n)));
      compareState='done';
    } catch {
      if(rows!==batch) return;
      local=null; compareState='denied';
    }
    render();
  };

  function showResult(r, repeats) {
    const blocked=structuralErrors.has(r.error);
    const warn=r.error || r.warnings.length || repeats || hasInstalled(r);
    const card=make('article','', 'fh-result');
    card.dataset.state=blocked?'error':warn?'warn':'ok';
    const head=make('div','','fh-row');
    head.append(make('h4',r.name),make('span', blocked?t('구조 오류','Invalid structure')
      : r.error ? t('검사 제외','Not checked') : warn ? t('확인 필요','Check needed') : t('기본 검사 통과','Basic checks passed'),'fh-verdict'));
    card.append(head);
    if (r.error) {
      const reason=issue(r.error)+(blocked?t(' 설치하지 말고 공식 배포처에서 다시 받으세요.',' Do not install. Download a fresh copy from the source.'):'');
      card.append(make('p',(r.format?r.format+' · ':'')+reason));
      return card;
    }
    const m=r.meta;
    const line=make('div','','fh-identity');
    line.append(make('strong',m.fam),make('span',[r.format,m.sty,m.weight || '',m.variable?t('가변','Variable'):''].filter(Boolean).join(' · ')));
    card.append(line);
    const stats=make('dl');
    function detail(key,v) {
      const wrap=make('div');
      wrap.append(make('dt',key),make('dd',v));
      stats.append(wrap);
    }
    detail('PostScript',m.ps || '—');
    detail(t('내부 구조','Structure'),r.warnings.includes('checksum')?t('검사값 불일치','Checksum mismatch'):t('기본 표 확인','Tables readable'));
    detail(t('브라우저 호환성','Browser decoding'),r.decoded?t('읽기 성공','Passed'):r.decoded===false?t('읽기 실패','Failed'):t('미지원','Unavailable'));
    detail(t('선택 파일 간 중복','Within this batch'),!psOf(r)?t('이름 확인 불가','Unknown'):repeats?t('동일한 이름','Same name'):t('일치 없음','No match'));
    if (local && psOf(r)) detail(t('기기 내 같은 이름','Installed name'),hasInstalled(r)?t('발견','Found'):t('조회 범위 내 없음','No visible match'));
    card.append(stats);
    for (const code of r.warnings) card.append(make('p',issue(code),'fh-warning'));
    if (repeats || hasInstalled(r)) card.append(make('p',t('같은 PostScript 이름이 있어요. 버전을 비교하고 한 가지만 설치하세요.', 'Matching PostScript name found. Compare versions and install only one copy.'),'fh-warning'));
    const foot=make('div','','fh-row');
    foot.append(make('span',[m.version, m.glyphs.toLocaleString()+t('개 글리프',' glyphs')].filter(Boolean).join(' · ')));
    const help=make('button',t('설치 도움','Installation help'));
    help.type='button';
    help.setAttribute('aria-haspopup','dialog');
    help.onclick=async()=>{
      try {
        const mod=await import('/js/font-install.js?v=1');
        mod.openInstall({name:m.fam,names:{w:{[m.weight||400]:m}},formats:[r.format],fromScanner:true});
      } catch { location.href='/guide.html#install'; }
    };
    foot.append(help);
    card.append(foot);
    return card;
  }
  function render() {
    const counts=new Map();
    for (const row of batch) {
      const ps=psOf(row);
      if(ps) counts.set(ps,(counts.get(ps)||0)+1);
    }
    const items=batch.map(r=>showResult(r,counts.get(psOf(r))>1));
    const pass=items.filter(i=>i.dataset.state==='ok').length;
    const skip=batch.filter(r=>r.error && !structuralErrors.has(r.error)).length;
    const warn=batch.length-pass-skip;
    put('status',worker?t('검사 중 · ','Checking · ')+current:
      t('검사 결과','Results')+' · '+t('통과 ','Passed ')+pass+' · '+t('확인 필요 ','Review ')+warn+(skip?' · '+t('제외 ','Skipped ')+skip:''));
    put('note',stopped?issue(stopped):t('브라우저 기준의 사전 검사입니다. 실제 설치 여부는 기기의 서체 관리 도구에서 확인하세요.', 'These are preliminary checks. Confirm installation in your system font manager.'));
    get('local').hidden=!!worker || !counts.size;
    get('compare').hidden=!installedSupported;
    if (installedSupported) compareLabel();
    else put('permission',t('이 브라우저는 설치 목록 조회를 지원하지 않아요. 기기에서 PostScript 이름을 직접 확인하세요.', 'This browser cannot list installed fonts. Check PostScript names manually.'));
    put('clear',worker?t('검사 중지','Stop'):t('결과 지우기','Clear results'));
    get('results').replaceChildren(...items);
  }
  function language() {
    put('title',t('폰트 건강검진','Font health check'));
    put('prompt',t('TTF · OTF · ZIP 파일을 놓으면 설치 오류와 중복 가능성을 확인해요.','Drop TTF, OTF or ZIP files to check for installation issues and duplicates.'));
    put('label',t('폰트 파일 선택','Choose font files'));
    put('limits',t('폰트당 64 MB · 압축 해제 후 최대 24개, 총 200 MB','64 MB per font · Up to 24 fonts and 200 MB uncompressed'));
    put('private',t('이 기기에서만 검사 · 게시판 기록 없음','Only on this device · No public posts'));
    put('compare',t('설치된 폰트와 비교','Compare with installed fonts'));
    if (!get('output').hidden) render();
  }
  function finish(code='') {
    clearTimeout(timeout);
    worker?.terminate();
    worker=null; current=''; stopped=code;
    panel.removeAttribute('aria-busy');
    if (!get('output').hidden) render();
  }
  function clear() {
    get('output').hidden=true;
    finish();
    batch=[]; local=null; compareState=''; input.value='';
    get('results').replaceChildren();
    put('status',''); put('note',''); put('permission','');
  }
  function scan(files, reveal=true) {
    if (!files.length) return;
    clear();
    get('output').hidden=false;
    if(reveal) panel.scrollIntoView({block:'start'});
    if (files.length>24 || files.reduce((sum,f)=>sum+f.size,0)>200*1024*1024) return finish('limit');
    try {
      const task=new Worker('/js/font-health-worker.js?v=1');
      worker=task;
      panel.setAttribute('aria-busy','true');
      current=files[0].name;
      render();
      task.onerror=()=>{if(worker===task)finish('worker');};
      task.onmessage=({data})=>{
        if(worker!==task) return;
        if (data.done || data.stopped) { finish(data.stopped); return; }
        if (data.current) current=data.current;
        if (data.result) batch.push(data.result);
        put('status',t('검사 중 · ','Checking · ')+current+' ('+batch.length+')');
      };
      timeout=setTimeout(()=>finish('timeout'),90000);
      task.postMessage(files);
    } catch { finish('worker'); }
  }
  get('clear').onclick=()=>{clear();input.focus({preventScroll:true});};
  input.onchange=()=>scan([...input.files]);
  for (const type of ['dragenter','dragover']) panel.addEventListener(type,e=>{
    e.preventDefault();
    panel.dataset.drag='on';
    e.dataTransfer.dropEffect='copy';
  });
  panel.ondragleave=e=>{if(!panel.contains(e.relatedTarget))delete panel.dataset.drag;};
  panel.ondrop=e=>{
    e.preventDefault();
    delete panel.dataset.drag;
    scan([...e.dataTransfer.files]);
  };
  document.addEventListener('ls:ui-language',language);
  language();
  window.FontHealth={scan,accepts};
})();
