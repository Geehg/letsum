(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const input = byId('documents'), drop = byId('drop'), status = byId('status');
  const filesList = byId('file-list'), results = byId('results'), groups = byId('groups');
  const batch = byId('download-fonts'), downloadStatus = byId('download-status');
  const saveReport = byId('download-report');
  const imageBatch = byId('im-download-fonts'), imageTray = byId('im-bundle'), imageStatus = byId('im-download-status');
  const msg = (ko,en) => document.documentElement.lang === 'en' ? en : ko;
  const formatCards = [...document.querySelectorAll('.ex-format[data-format]')];
  const formats = new Set(formatCards.map(card => card.dataset.format));
  const extensionOf = file => /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const wrongFormat = '카드와 다른 형식입니다. 맞는 카드를 선택하거나 여러 형식 함께 스캔을 이용하세요.';
  const MB = 1024*1024;
  let catalogue, catalogueRequest, findings = [], documentRows = [], busy = false;
  const adobeGroup = 'Adobe Fonts · 이용권 확인';
  const groupsByName = new Map([
    ['무료 · 이용조건 확인','Free fonts · Check terms'],
    [adobeGroup,'Adobe Fonts · Check access'],
    ['유료·번들 확인','Commercial or bundled fonts'],
    ['확인 필요','Needs review']
  ]);
  const detected = new Map();
  const selected = new Map();
  const imageSelected = new Map();
  const element = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\s._-]+/g,'');
  // Some real font files use placeholders or only a style in their name table.
  const placeholder = /^(?:untitled(?:font)?\d*|unknown(?:font)?|unnamed(?:font)?|newfont\d*|font\d*|(?:extra|ultra|semi|demi)?(?:bold|light)|regular|medium|italic|oblique|bolditalic|thin|normal|black|book|보통|굵게|기본)$/;
  const variants = name => {
    const n = norm(name);
    // PostScript foundry/style suffixes appear frequently in PDFs and PSDs.
    const style = /(?:ps)?(?:extrabold|semibold|demibold|bold|light|medium|regular|black|thin)?(?:italic|oblique)?(?:psmt|mt)?$/;
    const keys = new Set([n, n.replace(/(?:psmt|mt)$/, ''), n.replace(style, '')]);
    // Keep exact names first. Some Photoshop names put the format on either side of the style.
    for (const key of [...keys]) {
      if (!/(?:otf|ttf)$/.test(key)) continue;
      const base = key.slice(0, -3);
      for (const candidate of [base, base.replace(style, '')]) {
        if (candidate.length >= 2 && !placeholder.test(candidate)) keys.add(candidate);
      }
    }
    return [...keys].filter(Boolean);
  };
  function addLink(parent,text,href,base=location.href) {
    if (!href) return;
    let url;
    try { url = new URL(href,base); } catch { return; }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.origin === new URL(base).origin)) return;
    const link = element('a',text); link.href=url.href; link.target='_blank'; link.rel='noopener noreferrer'; parent.append(link);
  }
  function addFontLinks(parent, row, base) {
    const name = row.names.values().next().value;
    const count = parent.childElementCount;
    addLink(parent, msg('사용 조건','Usage terms'), row.paid?.terms || row.font?.detail || (row.group === adobeGroup && row.adobe.terms), base);
    addLink(parent, row.rule?.vendor || msg('공식 배포처','Official source'), row.rule?.url || row.font?.source, base);
    if (row.adobe) addLink(parent,'Adobe Fonts',row.adobe.url,base);
    if (parent.childElementCount === count) {
      addLink(parent, msg('렛섬에서 이름 검색','Search LETSUM'), '/index.html?' + new URLSearchParams({q:name}), base);
      addLink(parent, msg('Adobe Fonts 한글 목록','Korean fonts on Adobe Fonts'), catalogue?.adobe?.source, base);
    }
  }

  function adobeIndex({families,source,terms}) {
    const index = new Map();
    for (const [slug,aliases] of Object.entries(families)) {
      const family = {slug, name:aliases[0], url:'https://fonts.adobe.com/fonts/'+slug, terms};
      for (const alias of [slug,...aliases]) {
        const key = norm(alias);
        // A shared identifier cannot safely pick one provider page.
        if (index.has(key) && index.get(key) !== family) index.set(key,null);
        else index.set(key,family);
      }
    }
    return {index,source,count:Object.keys(families).length};
  }
  function adobeFamily(keys) {
    const index = catalogue.adobe?.index;
    if (!index) return;
    // Width variants belong to the Adobe family only. Never use them to infer a free licence.
    for (const key of [...keys, ...keys.map(k => k.replace(/(?:semi|extra|ultra)?(?:expanded|condensed)$/,''))]) {
      if (index.has(key)) return index.get(key);
    }
  }
  async function loadCatalogue() {
    async function get(url,version=document.querySelector('.extractor').dataset.catalogVersion) {
      const res=await fetch(url+'?v='+version,{cache:'force-cache'}); if (!res.ok) throw Error('카탈로그를 불러오지 못했습니다.');
      return res.json();
    }
    const [data,paid,adobe]=await Promise.all([
      get('/data/extractor-catalog.json'),get('/data/paid_fonts.json'),
      get('/data/adobe-fonts-ko.json','1').then(adobeIndex).catch(() => null)
    ]);
    const names = new Map();
    for (const f of data.fonts) f.note=data.notes[f.n];
    for (const f of data.fonts) for (const a of [f.name,...f.aliases]) {
      const k=norm(a); if (!k || placeholder.test(k)) continue;
      if (!names.has(k)) names.set(k,new Set());
      names.get(k).add(f);
    }
    const rules = paid.rules.map(r=>({...r,pattern:new RegExp(r.re,'i')}));
    for (const entry of paid.bundleGuidance.patterns.filter(e=>e.id!=='software')) {
      const src=paid.bundleGuidance.sources[entry.id==='microsoft'?1:0];
      rules.push({id:entry.id,pattern:new RegExp(entry.re,'i'),note:'제품에 포함될 수 있는 글꼴입니다. 보유한 제품과 사용 목적에 따라 허용 범위가 달라집니다.',vendor:src.label,url:src.url});
    }
    const byFontId = new Map(data.fonts.map(font => [font.id, font]));
    const alternatives = (data.alternatives || []).map(group => ({
      ...group,
      pattern: group.re && new RegExp(group.re, 'i'),
      fonts: group.ids.map(id => byFontId.get(id)).filter(font => font?.verified && data.bundles[font.bundle])
    }));
    return {...data,names,rules,alternatives,adobe,notices:paid.notices};
  }
  function ensureCatalogue() {
    catalogueRequest ||= loadCatalogue().then(data => (catalogue = data))
      .catch(error => { catalogueRequest = null; throw error; });
    return catalogueRequest;
  }
  function identify(name) {
    if (!catalogue) return {group:'확인 필요',note:'카탈로그를 불러오지 못했습니다.'};
    const keys=variants(name);
    const adobe=adobeFamily(keys);
    for (const k of keys) {
      const entries=catalogue.names.get(k);
      if (!entries) continue;
      const matches = k === keys[0] ? entries : new Set([...entries].filter(f => !f.exactOnly));
      if (!matches.size) continue;
      if (matches.size>1 && !(new Set([...matches].map(f=>f.bundle || f.id)).size===1)) return {group:'확인 필요',note:'같은 이름의 카탈로그 항목이 여러 개입니다.'};
      const [font]=matches;
      return {group:font.verified?'무료 · 이용조건 확인':'확인 필요',font,adobe,note:font.note || font.license};
    }
    const local = window.ImageFontLocal;
    const paid = local?.identify({names:[name]}, local.paidFamilies);
    if (paid) return {group:'유료·번들 확인',adobe,note:'유료 서체입니다. 사용하려는 매체와 보유한 이용권의 허용 범위를 확인하세요.',
      rule:{id:paid.id, vendor:'공식 서체 소개', url:paid.source}, paid};
    const rule=catalogue.rules.find(r=>keys.some(k=>r.pattern.test(k)));
    if (adobe && !rule) return {group:adobeGroup, adobe, note:msg(
      'Adobe Fonts 한국어 목록과 패밀리명이 일치합니다. 문서를 편집할 분은 본인 계정에서 해당 스타일을 이용할 수 있는지 확인하세요.',
      'Name matched in the Adobe Fonts Korean list. Each editor should check access to this style in their own account.')};
    if (rule) return {group:'유료·번들 확인',adobe,note:rule.id==='myfonts'
      ? '상용 서체 계열에 해당하는 이름입니다. 보유한 라이선스와 문서·웹·앱 등 사용 범위를 확인하세요.' : rule.note,rule};
    const notice=catalogue.notices.find(r=>keys.some(k=>new RegExp(r.re,'i').test(k)));
    return {group:'확인 필요',note:notice?.note || msg('등록된 이름과 일치하지 않습니다. 문서 표기로 검색해 배포처와 이용조건을 확인하세요.',
      'No matching entry. Search the document name to check the source and terms.')};
  }
  function downloadFonts() {
    return new Map([...imageSelected, ...selected, ...detected]);
  }
  function syncDownload() {
    saveReport.disabled = busy || !documentRows.length;
    const total = downloadFonts().size;
    for (const button of [batch, imageBatch]) {
      button.disabled = busy || total === 0;
      button.textContent = msg('무료 폰트 일괄받기', 'Download free fonts') + ' (' + total + ')';
    }
    const count = msg('일괄받기 가능한 문서 글꼴 ' + detected.size + '종 · 선택한 대체 글꼴 ' + (total - detected.size) + '종',
      'Document fonts ' + detected.size + ' · Selected alternatives ' + (total - detected.size));
    byId('download-count').textContent = count;
    byId('im-download-count').textContent = count;
    for (const box of document.querySelectorAll('.ex-alternatives input[data-bundle]')) {
      const included = detected.has(box.dataset.bundle);
      box.checked = included || selected.has(box.dataset.bundle) || imageSelected.has(box.dataset.bundle);
      box.disabled = busy || included;
    }
  }

  function showAlternatives(card, name, group, choices) {
    if (!group?.fonts.length) return false;
    const panel = element('fieldset', '');
    panel.className = 'ex-alternatives';
    const legend = element('legend', msg('상업용 무료 대체 폰트', 'Free alternatives for commercial use'));
    legend.setAttribute('aria-label', name + ' · ' + legend.textContent);
    panel.append(legend, element('p', msg(group.reason, group.reason_en || group.reason)));
    for (const font of group.fonts) {
      const option = element('div', '');
      option.className = 'ex-option';
      const label = element('label', '');
      const box = element('input', '');
      box.type = 'checkbox';
      box.dataset.bundle = font.bundle;
      box.addEventListener('change', () => {
        if (box.checked) choices.set(font.bundle, font);
        else { selected.delete(font.bundle); imageSelected.delete(font.bundle); }
        downloadStatus.textContent = '';
        imageStatus.textContent = '';
        syncDownload();
      });
      label.append(box, element('span', font.name));
      if (detected.has(font.bundle)) label.append(element('small', msg('이미 ZIP에 포함', 'Already included')));
      option.append(label);
      addLink(option, msg('견본·이용조건', 'Sample and licence'), font.detail);
      panel.append(option);
    }
    card.classList.add('ex-with-alternatives');
    card.append(panel);
    return true;
  }

  window.FontScannerAlternatives = {
    async attach(card, row) {
      try {
        const data = await ensureCatalogue();
        if (!card.isConnected) return;
        const group = data.alternatives.find(item => item.id === row.alternativeGroup);
        if (showAlternatives(card, row.name, group, imageSelected)) {
          imageTray.hidden = false;
          syncDownload();
        }
      } catch {
        if (!card.isConnected) return;
        const retry = element('button', msg('무료 대체 폰트 다시 불러오기', 'Retry loading free alternatives'));
        retry.type = 'button';
        retry.onclick = () => { retry.remove(); this.attach(card, row); };
        card.append(retry);
      }
    },
    reset() {
      imageSelected.clear();
      imageTray.hidden = true;
      imageStatus.textContent = '';
      syncDownload();
    }
  };

  function referenceText({file,ref}, showName) {
    const places = ref.refs.map(place => place.replace(/^문자 레이어 /, msg('문자 레이어 ', 'Text layer ')));
    const more = ref.count - places.length;
    return [file, showName && ref.name, places.join(', ')].filter(Boolean).join(' · ') +
      (more > 0 ? msg(' 외 '+more+'곳', ' and '+more+' more') : '');
  }

  function fontTitle(row) {
    return row.font?.name || row.adobe?.name || row.names.values().next().value;
  }
  function coverageNote() {
    return catalogue?.adobe
      ? msg('Adobe Fonts는 공식 한국어 목록 중 '+catalogue.adobe.count+'개 패밀리와 대조했습니다. 계정의 구독 상태는 확인하지 않습니다.',
        'Checked against '+catalogue.adobe.count+' Korean families on Adobe Fonts. Account access was not checked.')
      : msg('Adobe Fonts 목록을 불러오지 못했습니다.','The Adobe Fonts list was unavailable.');
  }
  function fontMetadata(row) {
    const names = [...row.names].filter(name => name !== fontTitle(row));
    const meta = [row.font?.license];
    if (names.length) meta.push(msg('문서 표기 ','Document name ')+names.join(' · '));
    if (!row.includeDocumentFont) meta.push(msg('글꼴 표·스타일에만 등록된 후보','Declared in a font table or style only'));
    else if (!row.documentRef) meta.push(msg('테마·레이아웃·마스터에서만 확인','Theme, layout or master only'));
    return meta.filter(Boolean).join(' · ');
  }

  function render() {
    groups.replaceChildren();
    const rows = new Map();
    for (const f of findings) for(const ref of f.fonts || []) {
      const result=identify(ref.name);
      const key=result.font?.id || (result.group === adobeGroup ? 'adobe:'+result.adobe.slug : 'raw:'+norm(ref.name));
      if (!rows.has(key)) rows.set(key,{...result,names:new Set(),refs:[]});
      const row=rows.get(key);
      row.adobe ||= result.adobe;
      row.names.add(ref.name);
      if (!ref.declarationOnly) row.includeDocumentFont=true;
      if (!ref.declarationOnly && ref.refs.some(x=>!/ (마스터|레이아웃|테마 후보)$/.test(x))) row.documentRef=true;
      row.refs.push({file:f.name, ref});
    }
    documentRows = [...rows.values()];
    detected.clear();
    for (const {font,includeDocumentFont} of rows.values()) {
      if (includeDocumentFont && font?.bundle) detected.set(font.bundle, font);
    }
    for (const [group,english] of groupsByName) {
      const list=documentRows.filter(r=>r.group===group);
      if (!list.length) continue;
      const section=element('section','');
      section.append(element('h3',msg(group,english)+' ('+list.length+')'));
      for (const row of list) {
        const card=element('article',''), meta=element('div',''), links=element('div','');
        const info=element('div','');
        info.append(element('h4',fontTitle(row)));
        meta.className='ex-meta'; meta.textContent=fontMetadata(row);
        if (meta.textContent) info.append(meta);
        info.append(element('p',row.note));
        if (detected.has(row.font?.bundle)) links.append(element('span','ZIP 포함'));
        addFontLinks(links,row);
        links.className='ex-links'; info.append(links);
        const refs=element('details',''); refs.append(element('summary','문서 내 참조 위치'));
        for (const where of row.refs) refs.append(element('p',referenceText(where,row.names.size > 1)));
        info.append(refs); card.append(info);
        if (row.rule) {
          const name = [...row.names][0];
          const fallback = row.rule.id === 'myfonts' ? 'general-en' : 'general-ko';
          const group = catalogue.alternatives.find(g => g.id === row.paid?.alternativeGroup) ||
            catalogue.alternatives.find(g => g.pattern?.test(norm(name))) ||
            catalogue.alternatives.find(g => g.id === fallback);
          showAlternatives(card, name, group, selected);
        }
        section.append(card);
      }
      groups.append(section);
    }
    if (documentRows.length) groups.append(element('small',coverageNote()));
    results.hidden=!findings.length;
    syncDownload();
  }
  let worker;
  function releaseWorker() {
    if (worker) worker.terminate();
    worker=null;
  }
  function inspect(file) {
    return new Promise(resolve=>{
      worker ||= new Worker('/js/font-extractor-worker.js?v=5');
      const finish=result=>{clearTimeout(timeout);resolve(result);};
      const timeout=setTimeout(()=>{releaseWorker();finish({error:'분석 시간이 초과되었습니다. 문서를 나누어 다시 시도해 주세요.'});},120000);
      worker.onmessage=e=>{
        if (file.size > 8*MB) releaseWorker();
        finish(e.data);
      };
      worker.onerror=()=>{releaseWorker();finish({error:'분석기를 실행할 수 없습니다. 새로고침 후 다시 시도해 주세요.'});};
      worker.postMessage({file});
    });
  }
  function lock(on) {
    busy=on; input.disabled=on; byId('clear-files').disabled=on;
    for (const card of formatCards) card.querySelector('input').disabled = on;
    drop.setAttribute('aria-busy',String(on));
    syncDownload();
  }
  async function analyze(files, format) {
    if (busy || !files.length) return;
    if (!format && window.FontHealth) {
      const fonts = files.filter(FontHealth.accepts);
      if (fonts.length) {
        files = files.filter(file => !FontHealth.accepts(file));
        FontHealth.scan(fonts, !files.length);
        if (!files.length) return;
      }
    }
    if (files.length>12) {status.textContent='한 번에 12개까지 선택해 주세요.';return;}
    if (format && files.every(file => extensionOf(file) !== format)) {
      status.textContent = wrongFormat;
      return;
    }
    lock(true); selected.clear();findings=[];filesList.replaceChildren();render();downloadStatus.textContent='';
    try {

      status.textContent='문서의 글꼴 참조를 읽고 있습니다…';
      for (const file of files) {
        const li=element('li',file.name+' · 분석 중'); filesList.append(li);
        let result;
        const extension = extensionOf(file);
        if (format && extension !== format) result = {error:wrongFormat};
        else if (!formats.has(extension)) result={error:'지원하지 않는 파일 형식입니다.'};
        else if (file.size > 2048*MB) result={error:'파일당 최대 2 GB까지 분석할 수 있습니다.'};
        else result=await inspect(file);
        findings.push({name:file.name,...result});
        li.textContent=file.name+' · '+(result.error || (result.fonts.length ? '글꼴 이름 '+result.fonts.length+'개' : '읽을 수 있는 글꼴 이름이 없습니다.'));
      }
      releaseWorker();
      const hasNames=findings.some(r=>r.fonts?.length);
      if (hasNames && !catalogue) {try {await ensureCatalogue();} catch {}}
      render();status.textContent='분석 완료'+(!hasNames?'':!catalogue?' · 카탈로그 조회 실패. 다시 시도해 주세요.':
        !catalogue.adobe?' · Adobe Fonts 목록을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.':'');
    } catch {status.textContent='분석을 마치지 못했습니다. 파일을 다시 선택해 주세요.';render();}
    finally {releaseWorker();lock(false);}
  }
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    document.body.append(link);
    try { link.click(); }
    finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  }

  // Build a standalone document from the scan, never from the live page or the ZIP selection.
  function reportHTML() {
    const title = msg('문서에 쓰인 폰트', 'Document fonts');
    const doc = document.implementation.createHTMLDocument(title);
    doc.documentElement.lang = msg('ko','en');
    const encoding = doc.createElement('meta');
    encoding.setAttribute('charset','utf-8');
    doc.head.prepend(encoding);
    doc.head.append(
      Object.assign(doc.createElement('meta'), {name:'viewport', content:'width=device-width, initial-scale=1'}),
      Object.assign(doc.createElement('meta'), {httpEquiv:'Content-Security-Policy', content:"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}),
      element('style', `
        *{box-sizing:border-box}
        body{max-width:960px;margin:0 auto;padding:clamp(20px,5vw,56px);font:15px/1.6 system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1c251e;overflow-wrap:anywhere}
        header{border-top:4px solid;padding-top:16px}
        header b{font-size:13px;letter-spacing:.06em;background:#dcfc80;padding:4px 8px}
        h1,h2,h3,p{margin:0}
        h1{margin:20px 0 8px;font-size:clamp(26px,5vw,40px);letter-spacing:-.04em;line-height:1.25}
        h2{border-bottom:2px solid;padding-bottom:8px;font-size:18px;margin-top:32px;break-after:avoid}
        h3{font-size:19px;letter-spacing:-.02em}
        article{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 20px;padding:18px 0;border-bottom:1px solid #ced5cc;break-inside:avoid}
        article p,footer,header p{color:#505b54;font-size:14px}
        header p{margin-top:6px}strong{display:block;margin-top:12px}
        .locations{grid-column:1/-1;border-left:2px solid #ced5cc;padding-left:10px}
        .locations p{font-size:13px}
        .links{display:flex;align-items:start;gap:6px 16px;flex-wrap:wrap}
        a{font-weight:650;color:#146044;text-underline-offset:3px}
        footer{margin-top:26px}
        @media(max-width:640px){article{grid-template-columns:1fr}.links{grid-row:3}}
        @page{size:A4;margin:16mm}
        @media print{body{padding:0;font-size:10pt}h1{font-size:22pt}h2{margin-top:16px}article{padding:10px 0}a{color:inherit}}
      `)
    );
    const header = element('header','');
    const count = findings.length, total = documentRows.length;
    header.append(element('b',msg('LETSUM  /  폰트 스캐너','LETSUM  /  FONT SCANNER')),
      element('h1',title), element('strong',msg('파일 '+count+'개 · 글꼴 '+total+'종',count+' files · '+total+' fonts')));
    for (const file of findings) {
      const warning = file.error || (!file.fonts?.length && msg('읽을 수 있는 글꼴이 없습니다.','No readable font names.'));
      header.append(element('p',file.name + (warning ? ' · '+warning : '')));
    }
    doc.body.append(header);
    for (const [group,english] of groupsByName) {
      const rows = documentRows.filter(row => row.group === group);
      if (!rows.length) continue;
      const section = element('section','');
      section.append(element('h2',msg(group,english)+' ('+rows.length+')'));
      for (const row of rows) {
        const item = element('article',''), info = element('div','');
        info.append(element('h3',fontTitle(row)));
        const metadata = fontMetadata(row);
        if (metadata) info.append(element('p',metadata));
        if (!row.font?.verified) info.append(element('p',window.LSUI?.t(row.note) || row.note));
        const links = element('div',''), refs = element('div','');
        links.className = 'links';
        addFontLinks(links,row,'https://letsum.app/');
        refs.className = 'locations';
        for (const where of row.refs) refs.append(element('p',referenceText(where,row.names.size > 1)));
        item.append(info,links,refs);
        section.append(item);
      }
      doc.body.append(section);
    }
    const footer = element('footer','');
    footer.append(element('p',coverageNote()));
    if (findings.some(f => extensionOf(f) === 'psd')) {
      footer.append(element('p',msg('PSD의 문자 레이어 번호는 편집 가능한 문자 레이어를 읽은 순서입니다. 이미지나 윤곽선으로 바뀐 글자는 제외됩니다.',
        'PSD numbers follow the order in which editable text layers were read. Rasterized and outlined text is excluded.')));
    }
    footer.append(element('p',msg('글꼴 이름을 기준으로 대조했습니다. 사용할 버전과 이용조건은 각 배포처에서 확인하세요.',
      'Matches are based on font names. Check the version and usage terms with each provider.')));
    doc.body.append(footer);
    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  }

  saveReport.onclick = () => {
    if (busy || !documentRows.length) return;
    const stem = findings.length === 1 ? findings[0].name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,60) : 'LETSUM';
    try {
      saveBlob(new Blob([reportHTML()], {type:'text/html;charset=utf-8'}), (stem || 'LETSUM')+'-fonts.html');
      downloadStatus.textContent = msg('폰트 목록 HTML 저장을 요청했습니다.', 'Font list download requested.');
    } catch {
      downloadStatus.textContent = msg('HTML을 만들지 못했습니다. 다시 시도해 주세요.', 'Could not create the HTML file. Please try again.');
    }
  };
  async function download() {
    const ready = [...downloadFonts().values()];
    if (busy || !ready.length) return;
    lock(true);
    function report(text) { downloadStatus.textContent = text; imageStatus.textContent = text; }
    try {
      if (!window.JSZip) await import('/js/jszip.min.js');
      const zip=new JSZip(), failed=[]; let included=0, total=0;
      for (const font of ready) {
        const files=catalogue.bundles[font.bundle];
        const size=Object.values(files).reduce((a,b)=>a+b,0);
        if (total+size>150*MB) {failed.push(font.name+' (150 MB 한도)');continue;}
        report(msg(font.name+' 원본과 라이선스를 받는 중…', 'Downloading '+font.name+' and its licence…'));
        const contents=[];
        try {
          for (const [file,expected] of Object.entries(files)) {
            const base=catalogue.directBases[font.bundle] || 'https://raw.githubusercontent.com/google/fonts/'+catalogue.revision+'/ofl/'+font.bundle+'/';
            const url=base+file.split('/').map(encodeURIComponent).join('/');
            const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
            if (!response.ok) throw Error();
            const bytes=await response.arrayBuffer();
            if (bytes.byteLength!==expected) throw Error();
            contents.push([file,bytes]);
          }
          for (const [name,bytes] of contents) zip.file(font.bundle+'/'+name.split('/').pop(),bytes);
          included++;total+=size;
        } catch {failed.push(font.name+' (공식 원본 수신 실패)');}
      }
      if (included) {
        const blob=await zip.generateAsync({type:'blob',compression:'STORE'});
        saveBlob(blob,'LETSUM-fonts.zip');
      }
      report((included?msg('ZIP 생성 완료 · '+included+'종', 'ZIP ready · '+included+' families'):msg('ZIP을 만들 수 없습니다.', 'Could not create the ZIP.'))+(failed.length?msg(' · 제외 ', ' · Excluded ')+failed.join(', '):''));
    } catch {report(msg('ZIP 생성에 실패했습니다. 공식 배포처 링크를 이용해 주세요.', 'Could not create the ZIP. Use the official source link.'));}
    finally {lock(false);}
  }
  function bindFileZone(zone, picker, format) {
    picker.addEventListener('change', () => {
      const files = [...picker.files];
      picker.value = '';
      analyze(files, format);
    });
    for (const type of ['dragenter', 'dragover']) {
      zone.addEventListener(type, event => {
        event.preventDefault();
        if (!busy) zone.dataset.drag = 'on';
      });
    }
    zone.addEventListener('dragleave', event => {
      if (!zone.contains(event.relatedTarget)) delete zone.dataset.drag;
    });
    zone.addEventListener('drop', event => {
      event.preventDefault();
      delete zone.dataset.drag;
      const files = Array.from(event.dataTransfer.files);
      if (!format && files.length === 1 && window.ImageFontFinder?.acceptDrop(files[0])) return;
      analyze(files, format);
    });
  }
  input.accept = [...formats].map(format => '.' + format).join(',');
  function updateLanguage() {
    for (const node of document.querySelectorAll('.ex-format [data-ko], #results [data-ko]')) {
      node.textContent = msg(node.dataset.ko,node.dataset.en);
    }
    if (documentRows.length) render();
  }
  document.addEventListener('ls:ui-language',updateLanguage);
  updateLanguage();
  if (window.FontHealth) input.accept += ',' + byId('fh-files').accept;
  bindFileZone(drop, input);
  for (const card of formatCards) bindFileZone(card, card.querySelector('input'), card.dataset.format);
  byId('clear-files').onclick=()=>{if(busy)return; selected.clear();findings=[];filesList.replaceChildren();input.value='';status.textContent='';downloadStatus.textContent='';render();};
  batch.onclick=download;
  imageBatch.onclick=download;
})();
