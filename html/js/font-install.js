// Shared by font details, multilingual previews and the file checker. No font file access.
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = '/css/font-install.css?v=1';
// Wait for the stylesheet before showing the dialog, even on the first uncached visit.
await new Promise((resolve, reject) => {
  sheet.onload = resolve;
  sheet.onerror = reject;
  document.head.append(sheet);
});

const t = (ko, en) => document.documentElement.lang === 'en' ? en : ko;
function platform() {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'mobile';
  return /Windows/.test(ua) ? 'win' : 'mac';
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function copyLine(label, value) {
  const box = el('div', '', 'fi-copy');
  if (label) box.append(el('span', label));
  const code = el('code', value);
  const copy = el('button', t('복사', 'Copy'));
  copy.type = 'button';
  copy.setAttribute('aria-label', (label || t('경로', 'Path')) + t(' 복사',' · Copy'));
  const status = el('span');
  status.setAttribute('role','status');
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = t('복사했습니다', 'Copied');
    } catch {
      const selected = window.getSelection();
      selected.selectAllChildren(code);
      status.textContent = t('선택한 내용을 직접 복사하세요', 'Copy the selection manually');
    }
  };
  box.append(code, copy, status);
  return box;
}

export function openInstall({name, formats = [], names = {}, selected, sourceOnly, fromScanner = false}) {
  if (document.querySelector('dialog.font-install[open]')) return;
  const dlg = el('dialog', '', 'font-install');
  dlg.setAttribute('aria-labelledby', 'fi-title');
  dlg.translate = false;
  const top = el('div', '', 'fi-top');
  const title = el('h2', t('폰트 설치 도우미','Font installation help'));
  title.id = 'fi-title';
  const close = el('button','×','fi-close');
  close.setAttribute('aria-label', t('닫기','Close'));
  close.onclick = () => dlg.close();
  top.append(title, close);
  const body = el('div','','fi-body');
  const desktop = [...new Set(formats.map(x => x.toUpperCase()).filter(x => ['TTF','OTF','TTC','OTC'].includes(x)))];
  const typeHint = sourceOnly ? t('소스만 제공됩니다. 배포처에서 설치 파일 빌드 방법을 확인하세요.', 'Source only. See the publisher’s build instructions.')
    : desktop.length ? desktop.join(' / ') + (desktop.length > 1
      ? t(' 중 같은 굵기는 한 형식만 설치하세요.', ' · Install one format per weight.')
      : t(' 형식의 설치 파일을 사용하세요.', ' · Use this desktop font format.'))
    : t('배포처에서 설치용 TTF 또는 OTF 제공 여부를 확인하세요.', 'Check the source for desktop TTF or OTF files.');
  body.append(el('p', name, 'fi-font'), el('p', typeHint, 'fi-hint'));
  const nav = el('div','','fi-platforms'), steps = el('div');
  nav.setAttribute('role','group');
  nav.setAttribute('aria-label', t('설치할 기기','Device'));
  const tabs = {mac:'Mac',win:'Windows',mobile:t('모바일','Mobile')};
  let os = platform();
  const weights = Object.keys(names.w || {});
  let weight = weights.includes(String(selected)) ? String(selected) : (weights.includes('400') ? '400' : weights[0]);
  const namePanel = el('div','','fi-names');
  function showNames() {
    namePanel.replaceChildren();
    const face = names.w?.[weight] || {};
    const family = face.fam || names.fam;
    const displayName = os === 'win' ? (face.win || family) : family;
    const latin = os === 'win' ? (face.winEn || face.famEn || names.famEn) : (face.famEn || names.famEn);
    if (!displayName && !face.ps) return;
    const heading = el('div','','fi-names-head');
    heading.append(el('h3', t('앱에서 찾을 이름', 'Names to look for in apps')));
    if (weights.length > 1) {
      const select = el('select');
      select.setAttribute('aria-label', t('굵기 선택','Select weight'));
      for (const w of weights) select.add(new Option([w,names.w[w].sty].filter(Boolean).join(' · '),w));
      select.value = weight;
      select.onchange = () => {
        weight = select.value;
        showNames();
        namePanel.querySelector('select').focus({preventScroll:true});
      };
      heading.append(select);
    }
    namePanel.append(heading);
    if (displayName) namePanel.append(copyLine(os === 'win' ? 'Windows' : t('글꼴 목록','Font menu'), displayName));
    if (latin && latin !== displayName) namePanel.append(copyLine(t('영문 이름','English'), latin));
    if (face.ps) namePanel.append(copyLine('PostScript', face.ps));
  }
  function showSteps(next) {
    os = next;
    for (const b of nav.children) b.setAttribute('aria-pressed', String(b.dataset.os === os));
    const list = el('ol');
    const step = (ko,en) => list.append(el('li',t(ko,en)));
    steps.replaceChildren(list);
    if (os !== 'mobile') step('ZIP 파일은 먼저 압축을 푸세요. WOFF·WOFF2는 웹용입니다.', 'Unzip archives first. WOFF and WOFF2 are web formats.');
    if (os === 'mac') {
      step('서체 관리자에서 파일 → 파일 유효성 확인을 선택하세요. 빨간 오류가 뜨면 설치를 멈추고 공식 원본을 다시 받으세요.', 'In Font Book, choose File → Validate File. If a red error appears, stop and get a fresh copy from the publisher.');
      step('검사를 통과한 파일을 서체 관리자에 드래그해 설치하세요. 중복 경고는 파일 → 중복 해결에서 버전을 직접 비교하세요.', 'Drag validated files into Font Book. Use File → Resolve Duplicates to compare versions before replacing any.');
      const manual = el('div','','fi-manual');
      manual.append(el('h3',t('더블클릭이 안 되면 수동 설치','If double-clicking fails')),
        el('p',t('Finder에서 ⇧⌘G를 누르고 아래 경로를 여세요. 검사를 통과한 파일만 복사하고 기존 파일은 덮어쓰지 마세요.', 'Press ⇧⌘G in Finder and open this folder. Copy only validated files. Do not overwrite existing files.')),
        copyLine('', '~/Library/Fonts/'));
      steps.append(manual);
    } else if (os === 'win') {
      step('글꼴 파일을 마우스 오른쪽 버튼으로 클릭하고 설치를 선택하세요. 메뉴가 짧게 나오면 더 많은 옵션 표시를 누르세요.', 'Right-click the font file and select Install. If needed, choose Show more options first.');
      step('또는 설정 → 개인 설정 → 글꼴에서 파일을 끌어 놓으세요. 이미 설치된 이름이 있다면 버전을 확인하고 중복 설치를 건너뛰세요.', 'Or drop the files in Settings → Personalization → Fonts. Check existing versions and skip duplicates.');
    } else {
      step('iPhone·iPad에서는 서체 설치를 지원하는 앱을 이용하세요. 설치한 서체는 지원하는 앱에서만 보입니다.', 'On iPhone or iPad, use a font installer. Fonts appear in compatible apps only.');
      step('Android에서는 사용 중인 앱의 글꼴 가져오기 메뉴를 확인하세요. 기기마다 지원 범위가 달라요.', 'On Android, look for Import fonts in the app you use. Support varies by device.');
    }
    const note = el('p',t('설치 후 포토샵이나 PowerPoint를 완전히 종료한 뒤 다시 열고 글꼴 이름으로 검색하세요.', 'Quit and reopen Photoshop or PowerPoint, then search by font name.'),'fi-hint');
    if (os !== 'mobile') {
      const link = el('a',os === 'mac' ? t('Apple 설치 안내 ↗','Apple guide ↗') : t('Microsoft 설치 안내 ↗','Microsoft guide ↗'));
      link.href = os === 'mac' ? 'https://support.apple.com/ko-kr/guide/font-book/fntbk1000/mac' : 'https://support.microsoft.com/ko-kr/windows/experience/personalization/manage-fonts-in-windows';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      note.append(' ', link);
      steps.append(note);
    }
    showNames();
  }
  for (const [key,label] of Object.entries(tabs)) {
    const b = el('button', label);
    b.dataset.os = key;
    b.onclick = () => showSteps(key);
    nav.append(b);
  }
  showSteps(os);
  body.append(nav, steps, namePanel);
  dlg.append(top, body);
  if (!fromScanner) {
    const check = el('a', t('설치 오류가 계속되면 폰트 건강검진 →','Still having trouble? Check your font →'), 'fi-check');
    check.href = '/font-extractor.html#font-health';
    dlg.append(check);
  }
  dlg.onclose = () => dlg.remove();
  dlg.onclick = e => {
    if (e.target !== dlg) return;
    const b = dlg.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dlg.close();
  };
  document.body.append(dlg);
  dlg.showModal();
}
