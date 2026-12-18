// Run after the three catalogs and the main sitemap are written. Only public
// canonical entries participate. Do not infer usage rights from a producer.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(file, 'utf8');
const esc = value => String(value).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
const ko = new Intl.Collator('ko', {numeric: true});
const byName = (a,b) => ko.compare(a.name,b.name) || a.url.localeCompare(b.url);
const link = ({url,name}) => `<a href="${esc(url)}">${esc(name)}</a>`;
const links = (heading, items) => items.length ? `<h2>${esc(heading)}</h2><p class="tp-links">${items.map(link).join('')}</p>` : '';
const maker = (slug,name,orgs,lead,phrase,tip) => ({
  slug,name,lead,phrase,tip,group:'제작사·기관별',orgs,
  test: f => orgs.includes(f.holder) || orgs.includes(f.designer)
});
const use = (slug,name,tags,lead,phrase,tip,medium='print') => ({
  slug,name,lead,phrase,tip,group:'사용 목적별',
  test: f => !/^(e|d)-/.test(f.id) && f.matrix?.[medium] === 'ok' && tags.some(t => f.tags?.includes(t)),
  selection: `‘${tags.join('’ 또는 ‘')}’ 태그가 있는 한글 폰트 중 ${medium === 'video' ? '영상' : '인쇄'} 용도로 사용 가능하다고 표시된 글꼴을 모았습니다.`
});

// Each entry has its own comparison prompt and a test that readers can
// perform on a detail page. Keep topics already covered by /topics/ there.
const collections = [
  maker('naver','네이버 폰트 모음 · 나눔글꼴과 마루부리',['네이버','(재)네이버문화재단 · 네이버'],
    '나눔고딕과 나눔명조로 본문의 인상을 먼저 정하고, 나눔스퀘어와 나눔스퀘어 라운드로 제목의 모서리를 비교해 보세요.',
    '봄을 읽는 시간, 책장 너머의 작은 정원',
    '같은 크기에서 ‘봄’의 받침과 ‘작은’의 글자 사이를 보세요. 손글씨를 찾을 때는 한 줄에 들어가는 글자 수도 함께 비교하면 좋습니다.'),
  maker('school-safe','학교안심 글꼴과 케리스 서체 모음',['한국교육학술정보원','한국교육학술정보원(KERIS)','KERIS'],
    '한국교육학술정보원(KERIS) 글꼴을 모았습니다. 학습지에서는 단원 제목의 표정과 문제를 읽을 때 숫자가 잘 구별되는지 따로 살펴보세요.',
    '3단원. 16개 중 8개를 나누어 봅시다.',
    '학교안심 꼬꼬마와 학교안심 리코더에서 ‘3’과 ‘8’의 안쪽 여백을 확인해 보세요. 시험지라면 괄호 안에 답을 쓸 공간도 남겨 두세요.'),
  maker('cafe24','카페24 폰트 모음',['카페24'],
    '카페24 당당해와 단정해로 상품 제목을 바꿔 보고, 짧은 할인 문구에는 클래식타입을 대입해 보세요.',
    '여름 한정 20% 할인 · 29,900원',
    '숫자와 한글의 높이를 비교한 뒤 가격이 다음 줄로 밀리지 않는지 확인하세요. 천 단위 쉼표가 작은 화면에서 뭉개지는지도 보세요.'),
  maker('nexon','넥슨 게임 폰트 모음',['넥슨'],
    '넥슨 Lv.1 고딕과 Lv.2 고딕으로 게임 안내문을 비교하고, 메이플스토리와 비트비트로 짧은 시작 문구를 시험해 보세요.',
    'Lv.12 달빛 숲에서 열쇠 3개 찾기',
    '영문과 숫자가 만나는 ‘Lv.12’를 작게 줄여 보세요. 다음으로 제목 크기까지 키워 ‘숲’ 아래 획이 옆 글자와 붙어 보이는지 살펴보세요.'),
  maker('kyobo','교보문고 손글씨 폰트 모음',['교보문고'],
    '교보 손글씨를 연도와 이름으로 찾아보세요. 같은 문장을 써 보면 서로 다른 필체의 기울기와 글줄 높이가 드러납니다.',
    '책갈피에 네가 좋아할 한 줄을 남겼어.',
    '‘책갈피’처럼 받침이 이어지는 부분에서 글자의 바닥선을 비교하세요. 마지막 마침표까지 한 줄에 놓고 문장 끝의 리듬도 보세요.'),
  maker('seoul','서울시 서체 모음',['서울특별시'],
    '서울남산체와 서울한강체를 비교하고, 표지 폭이 좁을 때는 서울남산장체와 서울한강장체에 같은 안내 문구를 넣어 보세요.',
    '서울역 1번 출구에서 남대문시장까지',
    '글자 크기와 자간을 고정한 뒤 ‘남대문시장’까지 들어가는 폭을 비교하세요. 숫자와 한글의 구분은 서울알림체에서도 확인할 수 있습니다.'),
  maker('binggrae','빙그레 폰트 모음',['빙그레'],
    '빙그레체와 빙그레체Ⅱ의 차이를 살펴보고, 메로나체와 싸만코체에는 짧은 상품 이름을 넣어 보세요.',
    '한입 가득 달콤한 여름',
    '‘달콤’ 속 모서리와 ‘여름’의 둥근 획을 비교해 보세요. 작은 가격표와 큰 진열대 문구에서 같은 인상을 주는지 크기를 바꿔 살펴보세요.'),
  maker('uhbee','어비 손글씨 폰트 모음',['어비(송태민)'],
    '어비 마이센체와 어비 세현체처럼 이름이 다른 어비 글꼴의 견본을 한곳에서 비교할 수 있습니다.',
    '오늘의 기록, 맑다가 소나기!',
    '‘맑’의 겹받침과 느낌표를 기준으로 필압과 획의 방향을 비교하세요. 일기 본문으로 쓸 때는 문장을 두 줄로 나눠 행간도 조절해 보세요.'),
  maker('kcc','한국저작권위원회 KCC 폰트 모음',['한국저작권위원회'],
    'KCC 글꼴 중 이름으로 기억하는 서체를 찾아보세요. KCC김훈체와 KCC손기정체를 같은 크기로 놓으면 획의 굵기와 방향을 비교하기 좋습니다.',
    '걸음을 멈추고 오래된 편지를 펼쳤다.',
    '‘걸음’과 ‘편지’에서 가로획이 올라가는 정도를 살펴보세요. 인용문에서는 따옴표가 본문과 잘 어울리는지도 확인하세요.'),
  maker('github-monaspace','GitHub Monaspace 영문 코딩 폰트 비교',['GitHub'],
    'Monaspace Neon, Argon, Xenon, Radon, Krypton의 기본 글자 모양을 같은 코드로 비교해 보세요.',
    'if (id !== 0) return list[1] || "OlI";',
    '숫자 0과 영문 O, 소문자 l과 대문자 I를 비교하세요. 편집기의 합자 설정에 따라 연산자 모양은 달라질 수 있습니다.'),
  maker('google','Google 서체와 기호 글꼴 모음',['Google'],
    '제작사나 저작권자가 Google로 등록된 글꼴을 모았습니다. 영문 본문용 Noto Sans와 Noto Serif, 화면에 쓰는 Material 기호를 구분해 살펴보세요.',
    'Your trip starts here. 10:45 AM',
    '영문은 대문자와 숫자의 높이를 비교하세요. 기호 글꼴을 고를 때는 각 상세 페이지에서 지원하는 기호와 사용 방법을 따로 확인하세요.'),
  maker('mapo','마포구 Mapo 서체 모음',['서울시 마포구','마포구'],
    '마포구의 배낭여행, 꽃섬, 금빛나루 등 지역 이름과 이야기를 담은 서체를 모았습니다.',
    '합정에서 망원까지, 한강 산책길',
    '‘합정’처럼 받침이 연달아 나오는 지명과 쉼표 주변의 간격을 보세요. 지도에 쓸 때는 지명만 남겨 작은 글씨로도 비교해 보세요.'),
  use('subtitles','영상 자막용 한글 폰트',['자막'],
    '한두 줄의 대사를 짧게 보여 주는 영상에서는 자막이 바뀔 때 생기는 줄 길이의 차이도 중요합니다.',
    '잠깐만요, 다음 역에서 내려요!',
    '쉼표에서 줄을 바꾼 경우와 한 줄로 이어 쓴 경우를 비교하세요. 반전 기능으로 어두운 바탕의 흰 글씨도 살펴보세요.','video'),
  use('books','책 본문과 출판용 한글 폰트',['책','출판'],
    '한 페이지를 오래 읽는 산문과 짧은 문단이 이어지는 잡지는 글줄 밀도가 다릅니다. 실제 원고의 문장부호를 넣어 비교해 보세요.',
    '“다음 장을 넘기면,” 그는 잠시 말을 멈췄다.',
    '장문 미리보기에서 행간을 바꿔 가며 다음 줄 첫 글자로 시선이 자연스럽게 이어지는지 확인하세요. 전자책에 파일을 넣으려면 임베딩 조건도 살펴보세요.'),
  use('wayfinding','안내문과 안내판용 한글 폰트',['안내문','안내판'],
    '공간 이름과 숫자를 함께 적은 안내판은 멀리서도 방향과 위치가 구분되어야 합니다. 목적지가 긴 문구로 먼저 확인해 보세요.',
    '2층 자료실 · 1층 안내 데스크',
    '‘2층’과 ‘1층’의 숫자가 한눈에 들어오는지 보세요. 작은 층별 안내문에서는 가운데점이 사라져 보이지 않는지도 확인하세요.'),
  use('store-signs','매장 간판용 한글 폰트',['간판'],
    '가게 이름을 크게 키우면 획 끝과 자간이 먼저 눈에 띕니다. 세로로 긴 돌출 간판과 가로 간판을 따로 시험해 보세요.',
    '을지로 작은빵집',
    '가로쓰기와 세로쓰기를 번갈아 보며 ‘빵집’의 겹자음이 뭉치지 않는지 살펴보세요. 상표로 등록할 이름은 BI/CI 이용 범위를 별도로 확인하세요.'),
  use('documents','보고서와 인쇄 문서용 한글 폰트',['문서'],
    '표와 본문이 섞인 보고서는 숫자와 한글의 균형이 중요합니다. 날짜와 단위가 붙은 실제 표 제목으로 비교해 보세요.',
    '표 2. 월별 이용자 수 12,540명 (단위 1명)',
    '작은 크기 비교에서 숫자 1과 4가 구별되는지, 괄호가 표 안에서 너무 작지 않은지 살펴보세요. 파일을 포함해 배포할 때는 임베딩 조건도 확인하세요.'),
  use('worksheets','어린이 학습지용 한글 폰트',['교육','어린이'],
    '저학년 학습지에는 자음과 모음의 위치가 분명하고 받침을 쉽게 알아볼 수 있는 글꼴을 골라 보세요.',
    '가방 속 색연필을 한 자루씩 꺼내요.',
    '‘가방’과 ‘한’의 받침 위치를 비교하세요. 학습지 제목에 쓰고 싶을 때는 ‘색연필’ 세 글자만 크게 확대해 보세요.'),
  use('posters','공연과 전시 포스터용 한글 폰트',['포스터'],
    '포스터 제목은 굵기와 함께 두 줄로 꺾이는 위치가 인상을 바꿉니다. 제목 뒤에 짧은 일정도 붙여 보세요.',
    '밤의 미술관 10.18 개막',
    '제목을 한 줄로 먼저 맞춘 뒤 두 줄로 나눠 보세요. 날짜의 마침표가 보이는 최소 크기를 찾아 두면 하단 일정표에 쓸 글꼴을 고르기 좋습니다.'),
  use('letters','손편지와 감사 카드용 한글 폰트',['손편지','편지'],
    '감사 카드에는 받는 사람의 이름과 마지막 인사를 직접 넣어 보세요. 짧은 첫 줄만 봐도 필체가 주는 인상을 비교할 수 있습니다.',
    '늘 곁을 지켜 줘서 고마워. 지윤 드림',
    '이름의 받침과 ‘드림’의 마지막 획을 비교해 보세요. 편지지에 인쇄할 때는 두 줄 이상을 입력하고 줄 간격도 맞춰 보세요.'),
  use('menus','식당 메뉴판용 한글 폰트',['메뉴판'],
    '메뉴 이름이 길면 가격과 설명을 놓을 폭이 줄어듭니다. 가장 긴 메뉴에 숫자와 단위를 붙여서 비교해 보세요.',
    '수제 들깨칼국수 11,000원',
    '‘깨’의 쌍자음과 천 단위 쉼표가 작은 크기에서도 읽히는지 확인하세요. 실제 메뉴판에서도 가격 끝자리를 나란히 맞춰 보세요.')
];

// Deliberate identities, not fuzzy search. 광주시 (경기) must not match
// 빛고을광주체 (광주광역시). Review new names before broadening this list.
const organizations = new Set([
  '서울특별시','네이버','카카오','한국수력원자력','GitHub','Microsoft','Google','대구가톨릭대학교',
  '삼육대학교','구미시','김포시','마포구','부산광역시','순천시','양평군','원주시','인제군',
  '인천광역시교육청','칠곡군','횡성군','강원랜드','국립공원공단','한국전기안전공사','한국토지주택공사','고양시'
]);
const aliases = new Map([
  ['(재)네이버문화재단 · 네이버','네이버'],['서울시 마포구','마포구'],
  ['부산광역시 · 2028 세계디자인수도 부산','부산광역시'],['고양특례시','고양시']
]);
function orgKey(name) {
  const key = aliases.get(name) || name;
  return organizations.has(key) ? key : null;
}
function groupBy(items, key) {
  const buckets = new Map();
  for(const item of items) {
    const group = key(item);
    if(!buckets.has(group)) buckets.set(group,[]);
    buckets.get(group).push(item);
  }
  return buckets;
}

// Stable neighbours within an editorial subcategory. For a lone item,
// connect it both ways to peers in its parent category.
function neighbors(records) {
  const connect = (a,b) => {
    if(a !== b) { a.peers.add(b); b.peers.add(a); }
  };
  for(const group of groupBy(records, r=>r.group).values()){
    group.sort(byName);
    for(const sub of groupBy(group, r=>r.sub).values()){
      if(sub.length > 1){
        sub.forEach((r,i) => connect(r,sub[(i+1)%sub.length]));
      } else if(group.length > 1){
        const index = group.indexOf(sub[0]);
        connect(sub[0],group[(index+1)%group.length]);
        connect(sub[0],group[(index+group.length-1)%group.length]);
      }
    }
  }
  // A lone public entry in a category still needs a reciprocal link within its directory.
  const ordered = [...records].sort(byName);
  ordered.forEach((record,i)=>{
    if(!record.peers.size) connect(record,ordered[(i+1)%ordered.length]);
  });
}
function directory(kind,tools,publicURLs) {
  const data = name => JSON.parse(read(path.join(tools,kind+'-app/data',name+'.json')));
  const {assign,groups} = data('groups');
  const records = [];
  for(const r of data('catalog').records) {
    const url = `/${kind}s/brands/${r.id}/`;
    if(!publicURLs.has(url)) continue;
    const [group, sub] = (assign[r.id] || '').split('/');
    const category = groups.find(x=>x.id === group);
    if(!category?.subs.some(x=>x.id === sub)) throw Error('Missing discovery category '+r.id);
    // The directory has one municipal and one public-service mascot.
    const publicMascot = kind === 'mascot' && ['local','public'].includes(group);
    records.push({
      name:r.name, url, org:orgKey(r.organization_name), peers:new Set(),
      group:publicMascot ? 'civic' : group, sub,
      label:publicMascot ? '공공 분야' : category.label
    });
  }
  neighbors(records);
  return records;
}
const marker = /<!--LS-DISCOVERY-->[\s\S]*?<!--\/LS-DISCOVERY-->/g;
function insert(file, pattern, content) {
  const raw = read(file), clean = raw.replace(marker,'');
  if(content && !pattern.test(clean)) throw Error('Missing discovery anchor '+file);
  const next = content ? clean.replace(pattern, match=>match+'<!--LS-DISCOVERY-->'+content+'<!--/LS-DISCOVERY-->') : clean;
  if(raw !== next) fs.writeFileSync(file,next);
}
function frame(home) {
  const absolute = markup => markup.replace(/(src|href)="(?!\/|#|[a-z]+:)/gi,'$1="/');
  const header = absolute(home.match(/<header>[\s\S]*?<\/header>/)[0])
    .replace(' class="on" aria-current="page"','')
    .replace('<label class="hd-search">','<form class="hd-search" action="/">')
    .replace('</label>','</form>').replace('id="qTop"','id="qTop" name="q"');
  const footer = absolute(home.match(/<footer>[\s\S]*?<\/footer>/)[0]);
  const assets = absolute(home.match(/<link rel="stylesheet" href="\/?css\/(?:style|header-brand|family-sites|ui-language|contact)\.css[^>]*>|<script src="\/?js\/ui-language\.js[^>]*><\/script>|<script>try\{var t=localStorage[^<]*<\/script>/g).join('\n'));
  const pv = absolute(home.match(/<script src="\/?js\/pv\.js[^>]*><\/script>/)?.[0] || '');
  return {header,footer,assets,pv};
}
function page(site, layout, doc, items, body) {
  const url = site+doc.url;
  const data = {'@context':'https://schema.org','@type':'CollectionPage', name:doc.name,
    url,inLanguage:'ko',description:doc.lead,mainEntity:{
      '@type':'ItemList', numberOfItems:items.length,
      itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,name:item.name,url:site+item.url}))
    }};
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.name)} | 렛섬</title>
<meta name="description" content="${esc(doc.lead)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(doc.name)}">
<meta property="og:description" content="${esc(doc.lead)}"><meta property="og:url" content="${esc(url)}">
<script type="application/ld+json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>
${layout.assets}</head><body>${layout.header}
<main class="wrap tp">
<nav aria-label="현재 위치" class="crumb"><a href="/">홈</a> › ${doc.slug ? '<a href="/collections/">제작사·용도별 폰트</a> › ' : ''}${esc(doc.name)}</nav>
<h1>${esc(doc.name)} <span class="tp-n">${items.length}${doc.slug?'종':'개 모음'}</span></h1>
<p class="lead">${esc(doc.lead)}</p>
${body}
<p class="tp-links"><a href="/new.html">신규 등록 보기 →</a></p>
</main>${layout.footer}<script src="/js/common.js" data-base="/" defer></script>${layout.pv}</body></html>
`;
}
function collectionBody(doc,root,assets) {
  const card = f => {
    const preview = fs.existsSync(path.join(root,'img/og',f.id+'.png'))
      ? `<img src="/img/og/${esc(f.id)}.png" alt="${esc(f.name)} 글꼴 견본" width="600" height="315" loading="lazy" decoding="async">`
      : `<span class="tp-noimg">${esc(f.name)}</span>`;
    const weight = f.weightsUnknown || !f.weights?.length ? '굵기 배포처 확인' : `굵기 ${f.weights.length}종`;
    return `<a class="tp-card" href="${esc(f.url)}">${preview}<b>${esc(f.name)}</b><span>${esc(f.category)} · ${weight}</span><span class="tp-lic">${esc(f.designer || f.holder || '')}</span></a>`;
  };
  return `<h2>이 문장으로 비교해 보세요</h2>
<p><strong>${esc(doc.phrase)}</strong></p>
<p class="lead">${esc(doc.tip)}</p>
<h2>글꼴 견본</h2>
<p class="note">${doc.selection ? esc(doc.selection)+' ' : ''}견본을 누르면 글꼴별 사용 조건과 원 배포처를 확인할 수 있습니다.</p>
<div class="tp-grid">${doc.members.map(card).join('\n')}</div>
${links('관련 로고·캐릭터',assets)}
<p class="tp-links"><a href="/collections/">제작사·용도별 폰트 전체 보기 →</a></p>`;
}

exports.build = function build({root,site,fonts,tools=__dirname}) {
  const map = path.join(root,'sitemap.xml');
  const xml = read(map);
  const publicURLs = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(m=>m[1]).filter(u=>u.startsWith(site+'/')).map(u=>u.slice(site.length)));
  const records = fonts.map(f=>({...f,url:'/font/'+f.id+'.html',org:orgKey(f.holder)||orgKey(f.designer)}))
    .filter(f=>publicURLs.has(f.url));
  const logos = directory('logo',tools,publicURLs), mascots = directory('mascot',tools,publicURLs);
  const agencyAssets = groupBy([...logos,...mascots].filter(x=>x.org),x=>x.org);
  const agencyFonts = groupBy(records.filter(x=>x.org),x=>x.org);
  const docs = collections.map(doc=>({
    ...doc, url:'/collections/'+doc.slug+'.html',
    members:records.filter(doc.test).sort(byName),
    org:doc.orgs?.map(orgKey).find(Boolean)
  })).filter(doc=>doc.members.length>=4);
  const membership = new Map();
  for(const doc of docs) for(const f of doc.members) {
    if(!membership.has(f)) membership.set(f,[]);
    membership.get(f).push(doc);
  }
  const layout = frame(read(path.join(root,'index.html')));
  const index = {
    url:'/collections/', name:'제작사·용도별 폰트 찾기',
    lead:'제작사와 기관이 공개한 글꼴을 한곳에서 찾아보세요. 자막, 책, 간판 등 작업에 맞는 예문으로 글꼴을 비교할 수 있습니다.'
  };
  const output = path.join(root,'collections');
  fs.mkdirSync(output,{recursive:true});
  const groups = groupBy(docs,d=>d.group);
  const list = [...groups].map(([group,entries])=>
    `<h2>${esc(group)}</h2><div class="tp-grid">${entries.map(d=>`<a class="tp-card" href="${d.url}"><b>${esc(d.name)} · ${d.members.length}종</b><span>${esc(d.lead)}</span></a>`).join('')}</div>`).join('\n');
  fs.writeFileSync(path.join(output,'index.html'),page(site,layout,index,docs,list));
  for(const d of docs){
    const body = collectionBody(d,root,agencyAssets.get(d.org)||[]);
    fs.writeFileSync(path.join(output,d.slug+'.html'),page(site,layout,d,d.members,body));
  }

  for(const f of records){
    const related = links('제작사·용도별 폰트 모음',membership.get(f)||[]) +
      links('관련 로고·캐릭터',agencyAssets.get(f.org)||[]);
    insert(path.join(root,'font',f.id+'.html'),/<nav class="font-discovery"[^>]*>[\s\S]*?(?=<\/nav>)/,related);
  }
  for(const recordsOfKind of [logos,mascots]){
    const isLogo = recordsOfKind === logos;
    const kind = isLogo ? '로고' : '캐릭터';
    for(const r of recordsOfKind) {
      const fonts = agencyFonts.get(r.org)||[];
      const others = (agencyAssets.get(r.org)||[]).filter(x=>!recordsOfKind.includes(x));
      const related = links('관련 폰트',[
        ...fonts.slice(0,6), ...docs.filter(d=>d.org && d.org===r.org && fonts.length>6)
      ]) + links('관련 '+(isLogo?'캐릭터':'로고'),others) +
        links(([...r.peers].some(p=>p.group!==r.group)?'다른':r.label)+' '+kind+' 더 보기',[...r.peers].sort(byName));
      const nav = related ? `<nav class="font-discovery" style="margin:28px 0;font-size:13px" aria-label="함께 볼 자료">${related}</nav>` : '';
      // Render outside #app so hydration keeps the same links for everyone.
      insert(path.join(root,r.url,'index.html'),/<div id="app">[\s\S]*?<\/article>\s*<\/div>/,nav);
    }
  }
  for(const dir of ['','en','dingbat','logos','mascots']){
    insert(path.join(root,dir,'index.html'),/<a class="new-catalog-link" href="\/new\.html">[^<]*<\/a>/,
      '<a class="new-catalog-link" style="margin-inline:12px" href="/collections/">제작사·용도별 폰트 →</a>');
  }
  // Dates are supplied by the normal lastmod pass in build_pages.js.
  const urls = [index,...docs].map(x=>site+x.url);
  const append = urls.filter(url=>!publicURLs.has(url.slice(site.length)))
    .map(url=>`  <url><loc>${url}</loc></url>\n`).join('');
  if(append) fs.writeFileSync(map,xml.replace('</urlset>',append+'</urlset>'));
  return {urls,fonts:membership.size,logos:logos.length,mascots:mascots.length};
};
