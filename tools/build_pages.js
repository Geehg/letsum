#!/usr/bin/env node
// 폰트별 정적 페이지 생성기 — "폰트명 다운로드" 검색 유입구.
// html/js/data.js를 읽어 html/font/<id>.html, html/sitemap.xml, html/robots.txt를 만든다. 빌드 시 1회, 서버·AI 없음.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "html");
const DETAIL_ASSETS = ['js/main.js','js/font-taxonomy.js','js/report.js','js/pv.js','css/style.css','js/data.js','js/data_en.js','js/data_db.js','js/reviews.js','js/shot.js','css/font-detail-page.css'];
if (fs.existsSync(path.join(ROOT, "js/detail-data.js"))) DETAIL_ASSETS.push("js/detail-data.js");
const assetHashes = Object.fromEntries(DETAIL_ASSETS.map(f => [f,require('crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT,f))).digest('hex').slice(0,10)]));
const assetURLs = h => h.replace(/((?:src|href)="(?:\.\.\/|\/)?)([^"?]+)\?v=[^" ]+/g,(all,prefix,file) => assetHashes[file] ? prefix+file+'?v='+assetHashes[file] : all);

// Asset-only releases must not rebuild catalog content, dates or sitemaps.
if (process.argv.includes("--detail-assets-only")) {
  const dir = path.join(ROOT, "font");
  let updates = 0;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith(".html")) continue;
    const file = path.join(dir, name), before = fs.readFileSync(file, "utf8");
    if (!before.includes('class="font-detail-page"')) continue;
    const after = assetURLs(before);
    if (after !== before) { fs.writeFileSync(file, after); updates++; }
  }
  console.log("Updated detail asset versions:", updates);
  process.exit(0);
}
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "data.js"), "utf8") + "\n" + (fs.existsSync(path.join(ROOT, "js", "data_en.js")) ? fs.readFileSync(path.join(ROOT, "js", "data_en.js"), "utf8") : "const FONTS_EN=[];")
  + "\n" + (fs.existsSync(path.join(ROOT, "js", "data_db.js")) ? fs.readFileSync(path.join(ROOT, "js", "data_db.js"), "utf8") : "const FONTS_DB=[];")
  + "\nthis.FONTS=FONTS;this.FONTS_EN=FONTS_EN;this.FONTS_DB=FONTS_DB;this.LICENSE_CATS=LICENSE_CATS;this.LICENSE_INFO=LICENSE_INFO;this.licInfo=licInfo;this.licenseTable=licenseTable;this.licenseCondition=licenseCondition;", ctx);
const { FONTS, FONTS_EN, FONTS_DB, LICENSE_CATS, LICENSE_INFO, licenseTable, licenseCondition } = ctx; // FONTS_DB: 딩벳 폰트(/dingbat/) — 상세 페이지는 d- 접두사 // FONTS_EN: 영문 폰트(/en/) — 상세 페이지는 같은 font/ 폴더에 e- 접두사로
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

// Regenerate just the usage table and its assets, without changing release data or topic pages.
if (process.argv.includes("--detail-usage-only")) {
  const ui = require("crypto").createHash("sha256").update(fs.readFileSync(path.join(ROOT, "js/ui-language.js")))
    .update(fs.readFileSync(path.join(ROOT, "css/ui-language.css"))).digest("hex").slice(0, 10);
  const refresh = html => assetURLs(html).replace(/((?:js|css)\/ui-language\.(?:js|css)\?v=)[\w]+/g, (_, prefix) => prefix + ui);
  let updates = 0;
  for (const f of [...FONTS, ...FONTS_EN, ...FONTS_DB]) {
    const file = path.join(ROOT, "font", f.id + ".html");
    const before = fs.readFileSync(file, "utf8");
    const table = /<table class="matrix(?: usage-matrix)?">[\s\S]*?<\/table>(?:<div class="usage-sources">[\s\S]*?<\/div>)?/;
    if (!table.test(before)) throw Error("Missing usage table: " + file);
    let after = refresh(before).replace(table, () => licenseTable(f, esc));
    const embed = licenseCondition(f, "embed");
    if (embed) after = after.replace(/<b>웹폰트·앱 임베딩은 조건부입니다\.<\/b> [^<]*? — 직접 호스팅하기 전에 라이선스 원문을 확인하세요\./, () => esc(embed.reason));
    if (after !== before) { fs.writeFileSync(file, after); updates++; }
  }
  for (const page of ["index.html", "en/index.html", "dingbat/index.html"]) {
    const file = path.join(ROOT, page), before = fs.readFileSync(file, "utf8");
    const after = refresh(before);
    if (after !== before) fs.writeFileSync(file, after);
  }
  console.log("Updated detail usage tables and assets:", updates);
  process.exit(0);
}

// 추천 이유(사람이 견본을 보고 쓴 문장) — tools/state/reasons.json → html/data/reasons.json
// 설치 후 보이는 이름(폰트 파일 이름표) — tools/build_names.py → html/data/names.json
const LINK_STATUS = JSON.parse(fs.readFileSync(path.join(ROOT,"data","links.json"),"utf8"));
const EVIDENCE = JSON.parse(fs.readFileSync(path.join(ROOT,"data","evidence.json"),"utf8"));
const NAMES = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "names.json"), "utf8")); } catch (e) { return {}; } })();
const WN = { 100: "Thin", 200: "ExtraLight", 300: "Light", 350: "SemiLight", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
const namesHTML = (f) => { const n = NAMES[f.id]; if (!n) return ""; return `<h2>설치 후 보이는 이름</h2>
  <p class="note">같은 폰트라도 프로그램마다 이름이 다르게 보입니다. 폰트 파일 속 이름표에서 읽은 값입니다.</p>
  <table class="spec"><tr><th>굵기</th><th>Windows 앱 글꼴 목록</th><th>Mac 서체 관리자·포토샵</th><th>포토샵 '글꼴 누락'(PostScript)</th></tr>
  ${Object.entries(n.w || {}).map(([w, v]) => `<tr><td>${WN[w] || w} (${w})</td><td>${esc(v.win)}</td><td>${esc(v.fam)} / ${esc(v.sty)}</td><td>${esc(v.ps)}</td></tr>`).join("\n  ")}</table>
  ${n.file ? `<p class="note">배포처 파일 이름: ${esc(n.file)}</p>` : ""}`; };
// 배포처 형식별 직링크(tools/collect_dl_files.py) — 2개 이상이면 다운로드 버튼이 '형식 골라 받기' 메뉴가 된다
const DL_FILES = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "dl_files.json"), "utf8")); } catch (e) { return {}; } })();
const REASONS = (() => { try { const j = JSON.parse(fs.readFileSync(path.join(__dirname, "state", "reasons.json"), "utf8")); delete j._; return j; } catch (e) { return {}; } })();
fs.writeFileSync(path.join(ROOT, "data", "reasons.json"), JSON.stringify(REASONS));
const taxonomy = require("../html/js/font-taxonomy.js");
assetHashes['js/detail-data.js'] = require('./build_detail_data.cjs')(ROOT,{ko:FONTS,en:FONTS_EN,db:FONTS_DB});
const coverageData = JSON.parse(fs.readFileSync(path.join(ROOT,"data/coverage.json"),"utf8"));
const editorial = require('./font_editorial.cjs')([...FONTS,...FONTS_EN,...FONTS_DB], {root: ROOT, coverage: coverageData});
const SITE = "https://letsum.app";
// 주제별 소개 페이지(검색어 맞춤 목록) — tools/seo_topics.js. 3종 미만인 주제는 만들지 않는다.
const { TOPICS, TOPICS_EN, Q } = require("./seo_topics");
const byPop = (a, b) => (b.pop || 0) - (a.pop || 0) || String(a.name).localeCompare(String(b.name), "ko");
const TOPIC_LISTS = [...TOPICS.map((t) => [t, FONTS.filter(t.filter).sort(byPop)]), ...TOPICS_EN.map((t) => [t, (t.db ? FONTS_DB : FONTS_EN).filter(t.filter).sort(byPop)])].filter(([, l]) => l.length >= 3);
const topicsOf = (f) => TOPIC_LISTS.filter(([, l]) => l.includes(f)).map(([t]) => t)
  .sort((a,b) => Number(!!b.picks) - Number(!!a.picks));
const redirects = require("./state/font_redirects.json");
const searchPicks = TOPIC_LISTS.filter(([t]) => t.picks).map(([t, l]) => ({
  slug:t.slug, label:t.short, queries:t.queries, suggest:t.suggest || [], ids:l.map(f=>f.id)
}));
const jsonData = (id, data) => '<script type="application/json" id="' + id + '">' + JSON.stringify(data).replace(/</g, "\\u003c") + '</script>';
const searchData = kind => kind === "ko" ? jsonData("searchPicks", searchPicks) : kind === "en" ? jsonData("fontRedirects", redirects) : "";
const searchTitles = {
  "k-ayashii-hanguru": "일본의 수상한 한국어 폰트 — 미리보기·라이선스·다운로드",
  "noto-sans-kr": "본고딕 (Noto Sans KR) 다운로드·웹폰트",
  "noto-serif-kr": "본명조 (Noto Serif KR) 다운로드·미리보기",
  "k-suit": "SUIT 수트 폰트 다운로드·굵기별 미리보기",
  "k-pretendard": "프리텐다드 (Pretendard) 다운로드·웹폰트",
  "k-kakao-small-sans": "카카오 작은글씨 다운로드·작은 크기 비교",
  "k-heejoy": "히조이체 (HEEJOY) 손글씨 다운로드·미리보기",
  "k-griun-semfafa": "그리운 셈빠성희 손글씨 견본·사용 제한과 배포처",
  "k-bookend-batang": "북엔드 바탕 견본·사용 조건과 공식 배포처",
  "k-busan-dandi-myeongjo": "부산단디명조 다운로드·굵기별 미리보기",
  "k-busan-dandi-handwriting": "부산단디손글씨 다운로드·이용조건",
  "k-busan-dandi-gothic": "부산단디고딕 다운로드·굵기별 미리보기"
};
// 비슷한 폰트(상세 페이지 아래 링크 8개) — 같은 목록(한글·영문·딩벳) 안에서 분류·태그·분위기가 겹치는 폰트.
// 점수가 같으면 인기순이 아니라 id 해시로 고르게 섞는다(인기 폰트에만 링크가 몰리지 않고, 검색엔진이 모든 상세 페이지를 따라갈 수 있게).
const RELATED_N = 8, RELATED_SAME_HOLDER = 3;
const relHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const relatedOf = (f, list) => {
  const tags = new Set(f.tags || []), mood = new Set(f.mood || []);
  const scored = list.filter((g) => g.id !== f.id).map((g) => ({ g, s: (g.category === f.category ? 3 : 0) + Math.min(3, (g.tags || []).filter((t) => tags.has(t)).length) + Math.min(2, (g.mood || []).filter((m) => mood.has(m)).length), h: relHash(f.id + "|" + g.id) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.h - b.h);
  const out = [], perHolder = {};
  for (const { g } of scored) { if (out.length >= RELATED_N) break; const k = g.holder || ""; if ((perHolder[k] || 0) >= RELATED_SAME_HOLDER) continue; perHolder[k] = (perHolder[k] || 0) + 1; out.push(g); }
  return out;
};

// 한글 글자수 칸에 덧붙이는 "빠진 글자의 예": 완성형 2,350자에 없지만 실제 글에서 만나는 글자 가운데,
// 폰트 파일에서 읽은 글자 목록(coverage.json)에 실제로 없는 것만 보여 준다. 목록이 없거나 다 있으면 아무것도 쓰지 않는다.
const RARE_HANGUL = [["똠", "똠얌꿍"], ["찦", "찦차"], ["샾", "커피샾"], ["됬", "‘됐다’의 오타 ‘됬다’"], ["뙇", ""], ["쌰", "쌰쌰"], ["먄", ""], ["뷁", ""], ["햏", "햏자"]];
const covBits = {};
const covHas = (rec, ch) => { if (!rec.h) return true; const b = covBits[rec.h] || (covBits[rec.h] = Buffer.from(rec.h, "base64")); const i = ch.charCodeAt(0) - 0xAC00; return ((b[i >> 3] >> (i & 7)) & 1) === 1; };
const missingNote = (f) => { const c = coverageData[f.id]; if (!c || f.intro || c.n >= 11172) return "";
  const miss = RARE_HANGUL.filter(([ch]) => !covHas(c, ch)).slice(0, 4); if (!miss.length) return "";
  return ` <span class="note">— 빠진 글자의 예: ${miss.map(([ch, w]) => w ? `${ch}(${w})` : ch).join(", ")}. 빠진 글자는 기기 기본 글꼴로 대신 보입니다.</span>`; };

function page(f, en, db) {
  const gfam = f.en.replace(/ /g, "+");
  const home = db ? "/dingbat/" : en ? "/en/" : "/", kind = db ? "딩벳" : en ? "영문" : "한글";
  const gf = !f.webfont && !f.intro; // Google Fonts 폰트인지, LETSUM 미리보기 웹폰트(공공 안심글꼴)인지
  const dl = Object.assign(gf ? { zip: `https://fonts.google.com/download?family=${gfam}`, page: `https://fonts.google.com/specimen/${gfam}`, srcName: "Google Fonts" } : { zip: null, srcName: "공유마당" }, f.dl || {}); // 원 배포처 링크 우선
  const famName = f.family.split(",")[0].replace(/['"]/g, "").trim();
  const faceCss = !f.webfont ? "" : Object.entries(f.webfont).map(([w, u]) => `@font-face{font-family:"${famName}";src:url("${u}") format("${((v) => /\.otf$/.test(v) ? "opentype" : /\.ttf$/.test(v) ? "truetype" : /\.woff$/.test(v) ? "woff" : "woff2")(u.split("?")[0])}");font-weight:${w};font-display:swap}`).join("");
  const terms = ctx.licInfo(f);
  const allOk = LICENSE_CATS.every((c) => f.matrix[c.key] === "ok");
  const commercial = (f.matrix || {}).print === "ok" || (f.matrix || {}).web === "ok"; // 상업 이용이 원문으로 확인된 폰트만 '상업용 무료'
  const title = f.sourceOnly ? f.name + " 폰트 — 견본·사용 조건·빌드 방법 | 렛섬" : Object.hasOwn(searchTitles, f.id) ? searchTitles[f.id] + " | 렛섬" : `${f.name}${db ? " 딩벳" : ""} 폰트 — ${f.intro ? "견본·사용 조건" : "미리보기·라이선스"}·다운로드 | 렛섬`;
  const desc = f.sourceOnly ? f.name + " 글꼴의 견본과 라이선스, 소스에서 TTF를 만드는 방법을 확인하세요. " + f.desc : `${f.name}${f.en !== f.name ? `(${f.en})` : ""}. ${f.desc} ${f.intro ? "견본과 사용 제한" : "미리보기와 사용 조건"}을 확인하고 공식 배포처에서 다운로드하세요.`;
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: title, description: desc, url: `${SITE}/font/${f.id}.html`,
    mainEntity: { "@type": "CreativeWork", name: f.name, alternateName: [...new Set([f.en, NAMES[f.id]?.fam, NAMES[f.id]?.famEn].filter(n => n && n !== f.name))], author: { "@type": "Organization", name: f.designer }, copyrightHolder: { "@type": "Organization", name: f.holder },
      license: terms.url || dl.page, isAccessibleForFree: true, inLanguage: en || db ? "en" : "ko", keywords: [f.category, ...f.tags, ...f.mood].join(", ") } };
  return assetURLs(`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<base href="/">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}/font/${f.id}.html">
<meta property="og:title" content="${esc(f.name)} — ${commercial ? "상업용 무료" : "무료 배포"} 폰트 | LETSUM"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}/font/${f.id}.html"><meta property="og:type" content="article"><meta property="og:image" content="${SITE}/img/${fs.existsSync(path.join(ROOT, "img/og", f.id + ".png")) ? "og/" + f.id : "og-main"}.png"><meta property="og:image:alt" content="${esc(f.name)} 글꼴 미리보기"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:site_name" content="LETSUM(렛섬)"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "LETSUM", item: SITE + "/" + (db ? "dingbat/" : en ? "en/" : "") }, ...(topicsOf(f)[0] ? [{ "@type": "ListItem", position: 2, name: topicsOf(f)[0].short, item: `${SITE}/topics/${topicsOf(f)[0].slug}.html` }] : []), { "@type": "ListItem", position: topicsOf(f)[0] ? 3 : 2, name: f.name, item: `${SITE}/font/${f.id}.html` }] })}</script>
<script>try{var t=localStorage.getItem("ls_theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=20261028"><link rel="icon" type="image/svg+xml" href="/favicon.svg?v=20261028"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png?v=20261028">
<link rel="stylesheet" href="/css/style.css?v=98">
<link rel="stylesheet" href="/css/font-detail-page.css?v=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@700;800&display=swap" rel="stylesheet">${faceCss ? `\n<noscript><style>${faceCss}</style></noscript>` : ""}${gf ? `<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${gfam}:wght@${f.weights.join(";")}&display=swap"></noscript>` : ""}
</head>
<body class="font-detail-page" data-font-detail="${esc(f.id)}">
<header>
  <div class="wrap hd">
    <a class="logo" href="/"><img src="/img/logo-retro-v1.svg" alt="렛섬 LETSUM" width="652" height="252" style="height:44px;width:auto"></a>
    <nav class="main"><a href="/">한글 폰트</a><a href="/en/">영문 폰트</a><a href="/dingbat/">딩벳 폰트</a><a href="/symbols.html">특수기호</a><a href="/typing.html">필사독서</a><a href="/subset.html">웹폰트 코드</a><button class="nav-proj" id="projBtn" type="button" title="작업별 폴더로 폰트를 모아 두고, 라이선스가 바뀌면 알려 드려요">폰트 보관함</button></nav>
    <div class="sp"></div>
    <form class="hd-search" role="search" action="/"><span aria-hidden="true">⌕</span><input id="qTop" name="q" type="search" placeholder="폰트명 · 포토샵·윈도우에 보이는 이름도 OK" aria-label="폰트 검색 — LETSUM 이름, 설치 후 이름, 포토샵 글꼴 누락 이름, 초성으로 찾기" aria-describedby="qHint" autocomplete="off">
      <span class="q-hint" id="qHint" role="note"><b>프로그램에 보이는 이름으로도 찾아요</b>포토샵 '글꼴 누락' 창 이름 <code>GSHYEJAROUNTTF-Bold</code> · 윈도우 목록 이름 <code>나눔스퀘어 Light</code> · 영문 <code>NanumSquare</code> · 초성 <code>ㄴㄴㅅ</code></span></form>
    <button class="icon-btn" id="themeBtn" type="button" aria-label="밝기 전환" title="밝기 전환">◐</button>
  </div>
</header>
<main class="wrap fp font-detail-layout">
  <nav class="crumb" aria-label="현재 위치"><a href="${home}">홈</a>${topicsOf(f)[0] ? ` › <a href="/topics/${topicsOf(f)[0].slug}.html">${esc(topicsOf(f)[0].short)}</a>` : ""} › <span>${esc(f.name)}</span></nav>
  <div class="detail-preview-editor" hidden><label for="previewText">내 문장으로 미리보기</label><input id="previewText" type="text" maxlength="200" placeholder="문장을 입력해 보세요" autocomplete="off"></div>
  ${jsonData("detailPreviewData", {id:f.id, names:NAMES[f.id], coverage:coverageData[f.id],
    fonts:[{...f,desc:editorial[f.id]}, ...taxonomy.similar(f,3,db?FONTS_DB:en?FONTS_EN:FONTS).map(r=>r.x)],
    extra:{link:LINK_STATUS[f.id], files:DL_FILES[f.id], reason:REASONS[f.id], evidence:EVIDENCE[f.id]}})}
  ${en ? searchData("en") : ""}<article id="fontDetail" class="font-detail" hidden aria-label="${esc(f.name)} 상세"></article>
  <section id="fontFallback">
  <p class="k">${esc(f.category)} · ${esc(f.designer)} · ${f.weightsUnknown ? "굵기 배포처 확인" : `굵기 ${f.weights.length}종`} · ${esc(f.glyphs)}</p>
  <h1>${esc(f.name)} <span style="font-family:var(--mono);font-size:16px;font-weight:500;color:var(--ink3)">${esc(f.en)}</span></h1>
  <p class="sub" data-ui-editorial>${esc(editorial[f.id])}</p>
  ${REASONS[f.id] ? `<div class="why-box"><b>추천 이유</b><p>${esc(REASONS[f.id].why)}</p><p class="note">잘 맞는 곳: ${REASONS[f.id].good.map(esc).join(" · ")}${REASONS[f.id].caution ? `<br>주의: ${esc(REASONS[f.id].caution)}` : ""}</p></div>` : ""}
  ${f.intro ? ctx.griunSpecimen(f, esc, true) || `${f.outline ? `<div class="intro-pv big ol" data-ol-url="${esc(f.outline[Object.keys(f.outline).map(Number).includes(400) ? 400 : Object.keys(f.outline)[0]])}" data-ol-text="책을 읽는 시간은 언제나 옳다\n다람쥐 헌 쳇바퀴에 타고파\n한글 Hangul 2026" data-ol-size="44" data-ol-lines="4">${f.specimen ? `<img src="/${esc(f.specimen)}" alt="${esc(f.name)} 견본">` : ""}<span class="i-cap">원본 폰트 파일로 그린 미리보기(파일 수정 없음)</span></div>` : f.specimen ? `<div class="intro-pv big"><img src="/${esc(f.specimen)}" alt="${esc(f.name)} 견본"><span class="i-cap">${f.sourceOnly ? "소스 빌드 견본" : "원본 폰트 견본 이미지"}</span></div>` : ""}<div class="intro-why"><b>소개 전용 폰트</b> — ${esc(f.introReason || "")}${f.sourceOnly ? "" : " 아래 원 배포처에서 받을 수 있습니다."}</div>` : db ? (f.typeable ? `<div class="sample" style="font-family:${esc(f.family)}"><span class="l">미리보기</span>${esc(f.sample)}</div>` : `<div class="sample db-sample" style="font-family:${esc(f.family)}"><span class="l">견본 기호 · ${esc(f.glyphs)}</span>${(f.icons || []).map((x) => `<i title="${esc(x[1])}">${esc(x[0])}</i>`).join("")}</div>`)
    : en ? `<div class="sample" style="font-family:${esc(f.family)}${Number.isFinite(f.previewLineHeight) ? `;line-height:${Math.max(1.1, Math.min(2.4, f.previewLineHeight))}` : ""}"><span class="l">미리보기</span>The quick brown fox jumps over the lazy dog<br>Reading is always time well spent<br><span style="font-size:28px">ABC abc 0123456789 · $4.50</span></div>`
    : `<div class="sample" style="font-family:${esc(f.family)}"><span class="l">미리보기</span>책을 읽는 시간은 언제나 옳다<br>다람쥐 헌 쳇바퀴에 타고파<br><span style="font-size:28px">한글 Hangul 2026 · ₩4,500</span></div>`}
  <div class="dlrow">
    ${(() => { const files = f.intro ? [] : DL_FILES[f.id] || []; const zip = dl.zip || (files[0] && files[0].url); if (!zip) return "";
      if (files.length < 2) return `<a class="btn" data-dl="zip" href="${esc(zip)}" target="_blank" rel="noopener">⬇ 원 배포처에서 받기 <small>${esc(dl.srcName)} · 자동 다운로드 시작 · TTF/OTF 설치용</small></a>`;
      return `<span class="dlm"><button type="button" class="btn dlm-btn" aria-haspopup="true" aria-expanded="false">⬇ 원 배포처에서 받기 <small>${esc(dl.srcName)} · ${esc([...new Set(files.map((x) => x.fmt.replace(/\(.*\)/, "")))].join("·"))} 중 골라 받기</small><span class="dlm-car" aria-hidden="true">▾</span></button><span class="dlm-list" role="menu" hidden><span class="dlm-h">${esc(dl.srcName)} · 형식 골라 받기</span>${files.map((x) => `<a role="menuitem" data-dl="zip" href="${esc(x.url)}" target="_blank" rel="noopener"><b>${esc(x.fmt)}${x.w ? ` · ${esc(x.w)}` : ""}</b><small>${esc(x.file || "")}</small></a>`).join("")}</span></span>`; })()}
    <a class="btn${dl.zip || (!f.intro && DL_FILES[f.id]) ? " ghost" : ""}" data-dl="page" href="${esc(dl.page)}" target="_blank" rel="noopener">${f.sourceOnly ? "빌드 안내 ↗" : dl.zip || (!f.intro && DL_FILES[f.id]) ? "원 배포처 페이지 ↗" : `⬇ ${esc(dl.srcName)}에서 받기 ↗ <small>이용 범위 확인 후 다운로드</small>`}</a>
    <a class="btn ghost" href="${home}#f=${f.id}">${f.intro ? "홈에서 보기 →" : "홈에서 테스트·비교 →"}</a>
  </div>
  <p class="note" style="margin-top:8px">${f.sourceOnly ? "" : "파일은 LETSUM이 아니라 원 배포처에서 내려받습니다. "}${f.downloadNote ? esc(f.downloadNote) : "이용 조건은 배포처 원문을 따릅니다."}${dl.mirror ? ` 배포처 링크가 열리지 않으면 <a href="${esc(dl.mirror)}" class="linklike">LETSUM 보관본(원본 그대로)</a>을 받을 수 있습니다.` : ""} 설치·PPT 적용 방법은 홈의 상세 보기에 있습니다.</p>
  <h2>사용 범위 (라이선스 매트릭스)</h2>
  <p>${allOk ? "<b>상업용 무료</b> · " : ""}<span>${esc(terms.full)}</span> — <span>${esc(terms.note)}</span>${f.attribution ? ` · 출처 표시 예: ${esc(f.attribution)}` : ""} · 검토 상태 ${f.status === "verified" ? "원문 대조 완료" : "확인 중"} (최근 확인일 ${f.verified})</p>
  ${licenseTable(f, esc)}
  ${namesHTML(f)}
  <h2>사양</h2>
  <table class="spec">
    <tr><th>굵기</th><td>${f.weightsUnknown ? "배포처 확인" : f.weights.join(" · ")}</td></tr>
    <tr><th>출시·배포일</th><td>${f.released ? `${f.released.length === 4 ? f.released + "년" : f.released.length === 7 ? f.released.slice(0, 4) + "년 " + (+f.released.slice(5)) + "월" : f.released.replace(/-/g, ".")} <span class="note">— 출처: <a href="${esc(f.releasedUrl)}" target="_blank" rel="noopener">${esc(f.releasedSrc)}</a></span>` : "원 출시일 확인 중"}</td></tr>
    <tr><th>형식</th><td>${f.formats.join(", ")}</td></tr>
${!en && !db ? `<tr><th>한자 지원 여부</th><td>${taxonomy.hanja(f, coverageData)} <span class="note">${taxonomy.note}</span></td></tr>` : ""}
    <tr><th>${db ? "수록 기호" : en ? "지원 문자" : "한글 글자수"}</th><td>${esc(f.glyphs)}${!en && !db ? missingNote(f) : ""}</td></tr>
    <tr><th>저작권자</th><td>${esc(f.holder)}</td></tr>
    <tr><th>태그</th><td>${[...f.tags, ...f.mood].map(esc).join(", ")}</td></tr>
  </table>
  ${f.intro ? "" : gf || (en && f.dl && f.dl.srcName === "Google Fonts") ? `<h2>웹폰트</h2>
  <pre class="code">&lt;link href="https://fonts.googleapis.com/css2?family=${gfam}:wght@${f.weights.join(";")}&amp;display=swap" rel="stylesheet"&gt;
font-family: ${esc(f.family)};</pre>` : `<h2>웹사이트·앱에 쓸 때</h2><p>${f.matrix.embed === "ok" ? "원 배포처에서 받은 파일을 직접 호스팅하세요(라이선스상 웹 임베딩 허용)." : f.matrix.embed === "no" ? "<b>이 폰트는 웹폰트·앱 임베딩이 허용되지 않습니다.</b> 이미지·인쇄물·영상 등 위 표에서 허용된 방식으로만 쓰세요." : esc(licenseCondition(f, "embed")?.reason || terms.note)} 이 페이지의 미리보기 웹폰트는 LETSUM 미리보기 전용입니다.</p>`}
  <p class="disclaimer">※ 위 사용 범위는 참고용으로, 정확한 사용 범위는 이용 전 폰트 저작권자에게 확인하시기 바랍니다. 모든 폰트의 저작권은 각 저작권자에게 있으며, 다운로드는 원 배포처로 연결합니다.</p>
</section>
<nav class="font-discovery" aria-label="관련 폰트와 주제">
  ${(() => { const rel = relatedOf(f, db ? FONTS_DB : en ? FONTS_EN : FONTS); return rel.length ? `<h2>비슷한 폰트</h2>\n  <p class="tp-links rel-links">${rel.map((g) => `<a href="/font/${g.id}.html">${esc(g.name)} <span>${esc(g.category)}</span></a>`).join("")}</p>\n  ` : ""; })()}${topicsOf(f).length ? `<h2>이 폰트가 포함된 목록</h2>\n  <p class="tp-links">${topicsOf(f).map((t) => `<a href="/topics/${t.slug}.html">${esc(t.short)}</a>`).join("")}</p>` : ""}
</nav>
</main>
<footer><div class="wrap"><p class="fine">LETSUM(렛섬) — 상업용 무료 ${kind} 폰트 · <a href="${home}">전체 폰트 보기</a> · <a href="/guide.html">라이선스 가이드</a> · <a href="/notice.html">저작권·라이선스 고지</a></p></div></footer>
<script type="application/json" id="instData">${JSON.stringify((() => { const n = NAMES[f.id] || {}; const w = (n.w || {})[400] || Object.values(n.w || {})[0] || {}; return { name: f.name, fam: n.fam || "", win: w.win || "", ps: w.ps || "", gf: /fonts\.google\.com/.test(dl.page || "") }; })()).replace(/</g, "\\u003c")}</script>
<div class="tray" id="tray"><div class="wrap"><b>비교할 폰트</b><div id="trayNames"></div><button class="btn sm" id="cmpOpen" type="button">비교 보기</button><button class="tbtn" id="trayProj" type="button">보관함에 추가</button><button class="tbtn" id="trayClear" type="button">비우기</button></div></div>
<div class="overlay" id="overlay"><div class="modal" id="modalBox" role="dialog" aria-label="폰트 도구" aria-modal="true"></div></div>
<script>window.LS_LANG=${JSON.stringify(db ? "db" : en ? "en" : "ko")};</script>
<script src="/js/detail-data.js?v=1" defer></script>
<script src="/js/report.js?v=6" defer></script>
<script src="/js/reviews.js?v=1"></script><script src="/js/shot.js?v=1"></script><script src="/js/font-taxonomy.js?v=3"></script>
<script src="/js/main.js?v=1" defer></script>${f.outline ? `\n<script src="/js/outline-preview.js?v=42ed738f7f" data-lib="/js/vendor/opentype-1.3.4.min.js" defer></script>` : ""}
<script src="/js/pv.js?v=2" defer></script>
</body>
</html>
`);
}

const out = path.join(ROOT, "font"); fs.mkdirSync(out, { recursive: true });
FONTS.forEach((f) => fs.writeFileSync(path.join(out, f.id + ".html"), page(f)));
FONTS_EN.forEach((f) => fs.writeFileSync(path.join(out, f.id + ".html"), page(f, true)));
FONTS_DB.forEach((f) => fs.writeFileSync(path.join(out, f.id + ".html"), page(f, false, true)));

// 홈 소개(h1·설명·주제 바로가기)와 전체 폰트 이름 목록 — 검색엔진과 처음 온 사람용. index.html의 SEO 표시 사이를 채운다.
const KO_TOPICS = TOPIC_LISTS.filter(([t]) => TOPICS.includes(t));
// 소개(안 3): 한 줄 제목 + '주제로 보기' 버튼, 아래에 묶음별 주제 목록(기본 펼침 — 접으면 이 브라우저에 기억, main.js)
const INTRO_GROUPS = {
  ko: [["분류", [["free-gothic-fonts", "고딕"], ["free-myeongjo-fonts", "명조"], ["free-handwriting-fonts", "손글씨"], ["free-display-title-fonts", "제목용"]]],
    ["분위기", [["cute-fonts", "귀여운"], ["pretty-aesthetic-fonts", "예쁜 감성"], ["retro-pixel-fonts", "레트로·픽셀"], ["calligraphy-brush-fonts", "캘리그라피"]]],
    ["용도", [["youtube-thumbnail-fonts", "유튜브 썸네일"], ["presentation-ppt-fonts", "PPT"], ["logo-bi-ci-fonts", "로고(BI/CI)"], ["free-korean-webfonts", "웹폰트"]]],
    ["추천 모음", searchPicks.map(t => [t.slug, t.label])],
    ["캘리·서예", taxonomy.groups.map(g => [g.slug, g.name])],
    ["글자·라이선스", [["full-hangul-11172-fonts", "11,172자"], ["hanja-support-fonts", "한자"], ["old-hangul-fonts", "옛한글"], ["coding-monospace-fonts", "코딩"], ["ofl-korean-fonts", "OFL"], ["kogl-public-fonts", "공공누리"]]]],
  en: [["분류", [["english-sans-serif-fonts", "산세리프"], ["english-serif-fonts", "세리프"], ["english-script-handwriting-fonts", "필기체·손글씨"], ["english-display-logo-fonts", "제목·로고"]]],
    ["특징", [["english-variable-fonts", "가변 폰트"], ["english-monospace-coding-fonts", "코딩(고정폭)"], ["english-multilingual-fonts", "다국어 지원"]]]],
  db: [["종류", [["free-icon-fonts", "아이콘"], ["free-barcode-fonts", "바코드"], ["emoji-symbol-fonts", "이모지·기호"], ["placeholder-data-fonts", "시안·데이터"]]]],
};
function seoIntro(kind) {
  const n = kind === "db" ? FONTS_DB.length : kind === "en" ? FONTS_EN.length : FONTS.length;
  const h = kind === "db" ? `무료 딩벳 폰트 <b>${n}</b>종` : kind === "en" ? `무료 영문 폰트 <b>${n}</b>종` : `무료 한글 폰트 <b>${n}</b>종`;
  const sub = kind === "db" ? "아이콘·이모지·기호·바코드 · 상업용 무료 · 제작사 공식 배포본" : kind === "en" ? "상업적 이용 가능 · Google Fonts 공식 OFL·Apache · 무료 다운로드" : "상업적 이용 가능 · 라이선스 원문 확인 · 원 배포처 다운로드";
  const has = new Set(TOPIC_LISTS.map(([t]) => t.slug));
  const groups = INTRO_GROUPS[kind].map(([g, L]) => [g, L.filter(([sl]) => has.has(sl))]).filter(([, L]) => L.length);
  return `${searchData(kind)}<section class="seo-intro"><div class="wrap"><details class="si-d" open><summary><span class="si-h"><h1>${h}</h1><span class="si-sub">${sub}</span></span><span class="si-btn">주제로 보기</span></summary>`
    + `<nav class="seo-topics si-idx" aria-label="주제별 무료 폰트">${groups.map(([g, L]) => `<div class="si-g${g === "글자·라이선스" ? " si-g-wide" : ""}"><b>${g}</b><p>${L.map(([sl, l]) => `<a href="topics/${sl}.html">${esc(l)}</a>`).join('<i aria-hidden="true">·</i>')}</p></div>`).join("")}</nav></details></div></section>`;
}
function seoDir(kind) {
  const L = (kind === "db" ? FONTS_DB : kind === "en" ? FONTS_EN : FONTS).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), "ko"));
  const label = kind === "db" ? "딩벳" : kind === "en" ? "영문" : "한글";
  const key = kind === "db" ? "dingbat" : kind;
  const {pages} = require("./build_font_directory.cjs").paginate(key, label, L);
  const recent = L.filter(f => f.released).sort((a,b) => String(b.released).localeCompare(String(a.released))).slice(0,8);
  const links = recent.map(f => `<a href="/font/${f.id}.html">${esc(f.name)}</a>`).join("");
  const ranges = pages.map((p,i) => `<a href="/fonts/${key}-${i+1}.html">${esc(p[0].name)} – ${esc(p.at(-1).name)}</a>`).join("");
  return `<nav class="wrap browse-index" aria-label="${label} 폰트 바로가기"><a class="new-catalog-link" href="/new.html">렛섬 신규 등록 보기 →</a><strong>최근 출시·배포된 ${label} 폰트</strong><div>${links}</div><details><summary>${label} 폰트 이름순으로 찾아보기</summary><div>${ranges}</div></details></nav>`
    + `<section class="seo-dir"${kind === "ko" ? ' data-korean-font-directory hidden' : ""}><div class="wrap"><details><summary>전체 ${kind === "db" ? "딩벳" : kind === "en" ? "영문" : "한글"} 폰트 이름으로 찾기 (${L.length}종)</summary><ul>${L.map((f) => `<li><a href="font/${f.id}.html">${esc(f.name)}</a></li>`).join("")}</ul></details></div></section>`;
}
const fillSeo = (h, kind) => h.replace(/<!--SEO:INTRO-->[\s\S]*?<!--\/SEO:INTRO-->/, `<!--SEO:INTRO-->${seoIntro(kind)}<!--/SEO:INTRO-->`).replace(/<!--SEO:DIR-->[\s\S]*?<!--\/SEO:DIR-->/, `<!--SEO:DIR-->${seoDir(kind)}<!--/SEO:DIR-->`);
{
  const ip = path.join(ROOT, "index.html"); let h = fs.readFileSync(ip, "utf8");
  h = assetURLs(fillSeo(h, "ko"));
  fs.writeFileSync(ip, h);
}
// 영문 폰트 홈(/en/index.html) — 한글 홈(index.html)을 바탕으로 만든다(손으로 고치지 말 것).
// <base href="/">로 모든 상대 주소를 사이트 루트 기준으로 두고, LS_LANG="en"이면 data_en.js가 FONTS를 영문 목록으로 바꾼다.
{
  let h = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const R = (a, b) => { if (!h.includes(a)) throw new Error("영문 홈 생성: 찾지 못함 " + a.slice(0, 60)); h = h.split(a).join(b); };
  R('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="/">\n<!-- 자동 생성: tools/build_pages.js가 index.html로 만든다. 직접 고치지 말 것 -->');
  h = fillSeo(h, "en").replace(/<title>[^<]*<\/title>/, `<title>무료 영문 폰트 · 상업용 무료 영어 폰트 ${FONTS_EN.length}종 다운로드 | LETSUM(렛섬)</title>`).replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="LETSUM(렛섬) — 상업용 무료 영문 폰트 ${FONTS_EN.length}종">`);
  R("상업용 무료 한글 폰트", "상업용 무료 영문 폰트");
  R("최근 출시된 한글 무료 폰트", "최근 출시된 영문 무료 폰트");
  h = h.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="상업용 무료 영문 폰트(Google Fonts 공식 OFL·Apache)를 내 문장으로 바로 비교하고, 굵기·지원 문자·라이선스 사용 범위를 한 화면에서 확인합니다.">');
  h = h.replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="상업용 무료 영문 폰트를 내 문장으로 바로 비교하고 라이선스 사용 범위까지 확인합니다.">');
  R('<link rel="canonical" href="https://letsum.app/">', '<link rel="canonical" href="https://letsum.app/en/">');
  R('<meta property="og:url" content="https://letsum.app/">', '<meta property="og:url" content="https://letsum.app/en/">');
  h = h.replace('<a href="/" class="on">한글 폰트</a><a href="en/">영문 폰트</a>', '<a href="/">한글 폰트</a><a href="en/" class="on">영문 폰트</a>');
  R('<a class="logo" href="/">', '<a class="logo" href="en/">');
  h = h.replace(/<script src="js\/data\.js\?v=([\w.-]+)"><\/script>/, (m) => '<script>window.LS_LANG="en"</script>\n' + m + '\n<script src="js/data_en.js?v=' + require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, "js", "data_en.js"))).digest("hex").slice(0, 8) + '"></script>');
  if (!h.includes('window.LS_LANG="en"') || !h.includes('src="js/data_en.js?')) throw new Error("en 목록 데이터 연결 누락");
  // 한글 전용 필터(완성형·옛한글·한자, 입력 문장 글자 지원)는 뺀다
  h = h.replace(/\s*<button class="fbtn" data-cov="(11172|old|hanja)">[^<]*<\/button>/g, "");
  h = h.replace(/<label class="fcheck"[^>]*><input type="checkbox" id="coverOnly">[\s\S]*?<\/label>/, '<input type="checkbox" id="coverOnly" hidden>');
  fs.mkdirSync(path.join(ROOT, "en"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "en", "index.html"), h);
}
// 딩벳 폰트 홈(/dingbat/index.html) — 영문 홈과 같은 방식. LS_LANG="db"이면 data_db.js가 FONTS를 딩벳 목록으로 바꾼다.
{
  let h = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const R = (a, b) => { if (!h.includes(a)) throw new Error("딩벳 홈 생성: 찾지 못함 " + a.slice(0, 60)); h = h.split(a).join(b); };
  R('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="/">\n<!-- 자동 생성: tools/build_pages.js가 index.html로 만든다. 직접 고치지 말 것 -->');
  h = fillSeo(h, "db").replace(/<title>[^<]*<\/title>/, `<title>무료 딩벳 폰트 · 아이콘 폰트 ${FONTS_DB.length}종 — 상업용 무료 | LETSUM(렛섬)</title>`).replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="LETSUM(렛섬) — 무료 딩벳·아이콘 폰트 ${FONTS_DB.length}종">`);
  R("상업용 무료 한글 폰트", "상업용 무료 딩벳 폰트");
  R("최근 출시된 한글 무료 폰트", "최근 출시된 딩벳 무료 폰트");
  h = h.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="상업용 무료 딩벳·아이콘·기호 폰트(Google Fonts·제작사 공식 배포)를 견본 기호로 비교하고, 수록 아이콘 수·라이선스 사용 범위를 한 화면에서 확인합니다.">');
  h = h.replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="상업용 무료 딩벳·아이콘·기호 폰트를 견본 기호로 비교하고 라이선스 사용 범위까지 확인합니다.">');
  R('<link rel="canonical" href="https://letsum.app/">', '<link rel="canonical" href="https://letsum.app/dingbat/">');
  R('<meta property="og:url" content="https://letsum.app/">', '<meta property="og:url" content="https://letsum.app/dingbat/">');
  h = h.replace('<a href="/" class="on">한글 폰트</a><a href="en/">영문 폰트</a><a href="dingbat/">딩벳 폰트</a>', '<a href="/">한글 폰트</a><a href="en/">영문 폰트</a><a href="dingbat/" class="on">딩벳 폰트</a>');
  R('<a class="logo" href="/">', '<a class="logo" href="dingbat/">');
  h = h.replace(/<script src="js\/data\.js\?v=([\w.-]+)"><\/script>/, (m) => '<script>window.LS_LANG="db"</script>\n' + m + '\n<script src="js/data_db.js?v=' + require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, "js", "data_db.js"))).digest("hex").slice(0, 8) + '"></script>');
  if (!h.includes('window.LS_LANG="db"') || !h.includes('src="js/data_db.js?')) throw new Error("db 목록 데이터 연결 누락");
  h = h.replace(/\s*<button class="fbtn" data-cov="(11172|old|hanja)">[^<]*<\/button>/g, "");
  h = h.replace(/<label class="fcheck"[^>]*><input type="checkbox" id="coverOnly">[\s\S]*?<\/label>/, '<input type="checkbox" id="coverOnly" hidden>');
  fs.mkdirSync(path.join(ROOT, "dingbat"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "dingbat", "index.html"), h);
}
// 폰트 조합(pairing.html)·딩벳 등 정적 페이지의 데이터 파일 주소에 내용 해시를 붙인다(데이터가 바뀌면 새로 받게)
{
  const md5 = (f) => require("crypto").createHash("md5").update(fs.readFileSync(path.join(ROOT, "js", f))).digest("hex").slice(0, 8);
  const pp = path.join(ROOT, "pairing.html");
  if (fs.existsSync(pp)) fs.writeFileSync(pp, fs.readFileSync(pp, "utf8").replace(/js\/data\.js\?v=[\w.-]+/, "js/data.js?v=" + md5("data.js")).replace(/js\/data_en\.js\?v=[\w.-]+/, "js/data_en.js?v=" + md5("data_en.js")));
}
// Match Korean first-publication dates even for daily releases before 09:00.
const recent = require("./build_recent.cjs");
const today = recent.koreanDay();
function topicPage(t, list) {
  const n = list.length, url = `${SITE}/topics/${t.slug}.html`, title = `${t.title(n)} | LETSUM`;
  const others = TOPIC_LISTS.filter(([o]) => o !== t);
  const okTxt = (f) => [["print", "인쇄"], ["web", "웹"], ["video", "영상"], ["bici", "BI/CI"]].filter(([k]) => (f.matrix || {})[k] === "ok").map(([, l]) => l).join("·");
  const card = (f) => { const og = fs.existsSync(path.join(ROOT, "img/og", f.id + ".png"));
    return `<a class="tp-card" href="../font/${f.id}.html">${og ? `<img src="../img/og/${f.id}.png" alt="${esc(f.name)} 글꼴 견본" loading="lazy" width="600" height="315">` : `<span class="tp-noimg">${esc(f.name)}</span>`}<b>${esc(f.name)}</b>${t.picks ? `<span class="tp-lic">${esc(t.picks[f.id])}</span>` : ""}<span>${esc(f.category)} · ${f.weightsUnknown ? "굵기 배포처 확인" : `굵기 ${f.weights.length}종`} · ${esc(f.glyphs || "")}</span>${!t.db && !TOPICS_EN.includes(t) ? `<span title="${taxonomy.note}">${taxonomy.hanja(f, coverageData)}${taxonomy.group(f) ? " · " + taxonomy.group(f).name : ""}</span>` : ""}<span class="tp-lic">${esc(((LICENSE_INFO[f.license] || {}).short) || f.license)}${okTxt(f) ? ` · ${okTxt(f)} 가능` : ""}</span></a>`; };
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: t.title(n), description: t.desc(n), url, inLanguage: "ko",
      mainEntity: { "@type": "ItemList", numberOfItems: n, itemListElement: list.slice(0, 100).map((f, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/font/${f.id}.html`, name: f.name })) } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "LETSUM", item: SITE + "/" }, { "@type": "ListItem", position: 2, name: t.short, item: url }] }];
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(t.desc(n))}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(t.title(n))}"><meta property="og:description" content="${esc(t.desc(n))}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${SITE}/img/og-main.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:site_name" content="LETSUM(렛섬)"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`).join("\n")}
<script>try{var t=localStorage.getItem("ls_theme");if(t)document.documentElement.setAttribute("data-theme",t)}catch(e){}</script>
<link rel="icon" type="image/png" sizes="32x32" href="../favicon-32.png?v=20261028"><link rel="icon" type="image/svg+xml" href="../favicon.svg?v=20261028"><link rel="apple-touch-icon" href="../img/apple-touch-icon.png?v=20261028">
<link rel="stylesheet" href="../css/style.css?v=98">
</head>
<body>
<header>
  <div class="wrap hd">
    <a class="logo" href="/"><img src="../img/logo-retro-v1.svg" alt="렛섬 LETSUM" width="652" height="252" style="height:44px;width:auto"></a>
    <nav class="main"><a href="/">한글 폰트</a><a href="../en/">영문 폰트</a><a href="../dingbat/">딩벳 폰트</a><a href="../symbols.html">특수기호</a><a href="../typing.html">필사독서</a><a href="../subset.html">웹폰트 코드</a><button class="nav-proj" id="projBtn" type="button" title="작업별 폴더로 폰트를 모아 두고, 라이선스가 바뀌면 알려 드려요">폰트 보관함</button></nav>
    <div class="sp"></div>
    <form class="hd-search" role="search" action="/"><span aria-hidden="true">⌕</span><input id="qTop" name="q" type="search" placeholder="폰트명 · 포토샵·윈도우에 보이는 이름도 OK" aria-label="폰트 검색" autocomplete="off"></form>
    <button class="icon-btn" id="themeBtn" type="button" aria-label="밝기 전환" title="밝기 전환">◐</button>
  </div>
</header>
<main class="wrap tp">
  <nav class="crumb" aria-label="현재 위치"><a href="../${t.db ? "dingbat/" : TOPICS_EN.includes(t) ? "en/" : ""}">홈</a> › <span>${esc(t.short)}</span></nav>
  <h1>${esc(t.h1)} <span class="tp-n">${n}종</span></h1>
  <p class="tp-go"><a class="btn" href="../${t.db ? "dingbat/" : TOPICS_EN.includes(t) ? "en/" : ""}?topic=${t.slug}">메인 화면에서 이 목록 보기 →</a><span class="note">내 문장으로 미리보기·비교·필터를 함께 쓸 수 있습니다</span></p>
${t.slug === 'calligraphy-brush-fonts' || taxonomy.groups.some(g => g.slug === t.slug) ? `<nav class="tp-links" aria-label="캘리그라피 세부 분류"><a href="calligraphy-brush-fonts.html">전체 붓글씨</a>${taxonomy.groups.map(g => `<a href="${g.slug}.html">${g.name}</a>`).join('')}</nav><p class="note">${taxonomy.note}</p>` : ''}
  <p class="lead" data-ui-editorial>${esc(t.lead)}</p>
${t.source ? `  <p class="tp-links"><a href="${esc(t.source[0])}">${esc(t.source[1])} →</a></p>\n` : ""}  <p class="note">라이선스 원문 대조 · 다운로드는 원 배포처로 연결 · 목록 갱신 ${today} · 견본 이미지를 누르면 상세 정보와 내 문장 미리보기로 갑니다.</p>
  <div class="tp-grid">${list.map(card).join("")}</div>
  <h2>자주 묻는 질문</h2>
  <div class="tp-faq">${t.faq.map((k) => `<div><h3>${esc(Q[k][0])}</h3><p>${esc(Q[k][1])}</p></div>`).join("")}</div>
  <h2>다른 무료 폰트 목록</h2>
  <p class="tp-links"><a href="/new.html">신규 등록 보기 →</a>${others.map(([o, l]) => `<a href="${o.slug}.html">${esc(o.short)} <span>${l.length}</span></a>`).join("")}</p>
  <p class="disclaimer">※ 사용 범위는 참고용이며, 정확한 범위는 이용 전 저작권자의 원문 라이선스로 확인하세요. 모든 폰트의 저작권은 각 저작권자에게 있습니다.</p>
</main>
<footer><div class="wrap"><p class="fine">LETSUM(렛섬) — 상업용 무료 폰트 · <a href="/">전체 한글 폰트</a> · <a href="../en/">영문 폰트</a> · <a href="../dingbat/">딩벳 폰트</a> · <a href="../guide.html">라이선스 가이드</a> · <a href="../notice.html">저작권·라이선스 고지</a></p></div></footer>
<script src="../js/common.js?v=2" data-base="../"></script>
<script src="../js/pv.js?v=2" defer></script>
</body>
</html>
`;
}
// 홈의 주제 바로가기가 페이지 이동 없이 목록만 거르도록: 주제 → 폰트 id 목록
fs.writeFileSync(path.join(ROOT, "data", "topics.json"), JSON.stringify(Object.fromEntries(TOPIC_LISTS.map(([t, l]) => [t.slug, { name: t.short, ids: l.map((f) => f.id), lines: t.lines || [], home: t.db ? "/dingbat/" : TOPICS_EN.includes(t) ? "/en/" : "/" }]))));
// 필사독서(typing.html) 글꼴 목록 — 표지에 쓴 폰트 + 분류별 인기 상위(소개 전용 제외). 원문·필사 글꼴 고르기와 표지에 쓴다.
{
  const tp = path.join(ROOT, "data", "typing", "index.json");
  if (fs.existsSync(tp)) {
    const idx = JSON.parse(fs.readFileSync(tp, "utf8")); const cover = new Set(idx.themes.flatMap((t) => t.books.map((b) => b.font)));
    const pick = (L, n) => L.filter((f) => !f.intro).sort(byPop).slice(0, n);
    const uniq = (L) => [...new Map(L.map((f) => [f.id, f])).values()];
    const ko = uniq([...FONTS.filter((f) => cover.has(f.id)), ...pick(FONTS.filter((f) => f.category === "손글씨"), 16), ...pick(FONTS.filter((f) => f.category === "명조"), 10), ...pick(FONTS.filter((f) => f.category === "고딕"), 8), ...pick(FONTS.filter((f) => f.category === "디스플레이"), 6)]);
    const en = uniq([...FONTS_EN.filter((f) => cover.has(f.id)), ...pick(FONTS_EN.filter((f) => f.category === "손글씨"), 8), ...pick(FONTS_EN.filter((f) => f.category === "명조"), 8), ...pick(FONTS_EN.filter((f) => f.category === "고딕"), 6)]);
    const row = (f) => ({ id: f.id, name: f.name, cat: f.category, family: f.family.split(",")[0].replace(/['"]/g, "").trim(), gen: f.family.split(",").slice(1).join(",").trim() || "serif", weights: f.weights, ...(f.webfont ? { wf: f.webfont } : { gf: f.en }) });
    fs.writeFileSync(path.join(ROOT, "data", "typing", "fonts.json"), JSON.stringify({ ko: ko.map(row), en: en.map(row) }));
  }
}
// 필사독서 별도 사이트(type.letsum.app): tools/typing_app.html(필사 화면 원본)로 html/type/index.html을 만든다.
// letsum.app/typing.html 은 type.letsum.app 소개·링크 페이지(손으로 고침, 숫자·대표 작품만 여기서 채움).
// nginx가 type.letsum.app/ 에 이 파일을 내주고, css·js·data/typing·img는 letsum.app과 같은 파일을 쓴다(데이터 중복 없음).
{
  const TS = "https://type.letsum.app";
  let t = fs.readFileSync(path.join(__dirname, "typing_app.html"), "utf8");
  const head = t.slice(0, t.indexOf("<header>")), body = t.slice(t.indexOf("</header>") + 9);
  let h = head
    .replace(/<title>[^<]*<\/title>/, "<title>필사독서 — 명작을 따라 쓰는 타이핑 독서 | LETSUM</title>")
    .replace(/https:\/\/letsum\.app\/typing\.html/g, TS + "/")
    .replace('content="필사독서 — LETSUM(렛섬)"', 'content="필사독서 — 명작을 따라 쓰는 타이핑 독서"')
    .replace('<meta property="og:site_name" content="LETSUM(렛섬)">', '<meta property="og:site_name" content="LETSUM 필사독서">')
    .replace(/(href|src)="(?!https?:|\/|#|mailto:)/g, '$1="/');
  const hdr = `<header>
  <div class="wrap hd">
    <a class="logo tb-logo" href="https://letsum.app/" aria-label="렛섬 LETSUM 메인으로"><img src="/img/logo-retro-v1.svg" alt="렛섬 LETSUM" width="652" height="252" style="height:44px;width:auto"><span class="tb-brand">필사독서</span></a>
    <nav class="main"><a href="#/" class="on">서가</a><a href="#/studio" data-studio-nav="true">화방</a><a href="#/dot-retro" data-dot-nav="true">도트레트로</a></nav>
    <div class="sp"></div>
    <button class="icon-btn" id="themeBtn" type="button" aria-label="밝기 전환" title="밝기 전환">◐</button>
  </div>
</header>`;
  let b = body
    .replace(/<a href="(privacy|terms|notice)\.html">/g, '<a href="https://letsum.app/$1.html">')
    .replace(/\s*<script src="js\/pv\.js[^"]*" defer><\/script>/, "")
    .replace('data-base=""', 'data-base="https://letsum.app/"')
    .replace(/(href|src)="(?!https?:|\/|#|mailto:)/g, '$1="/');
  fs.mkdirSync(path.join(ROOT, "type"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "type", "index.html"), (h + hdr + b).replace("<html lang=\"ko\">", "<html lang=\"ko\">\n<!-- 자동 생성(tools/build_pages.js) — tools/typing_app.html을 고칠 것 -->"));
  // 소개 페이지(letsum.app/typing.html)의 숫자·대표 작품
  const ip = path.join(ROOT, "typing.html"), idx = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "typing", "index.json"), "utf8"));
  if (fs.existsSync(ip)) {
    const all = [...new Map([...idx.themes.flatMap((x) => x.books), ...(idx.library || [])].map((x) => [x.id, x])).values()];
    const lit = all.filter((x) => x.author !== "필사독서 예문"), ko = lit.filter((x) => x.lang !== "en"), en = lit.filter((x) => x.lang === "en");
    const chars = all.reduce((n, x) => n + (x.chars || 0), 0), authors = new Set(all.map((x) => x.author).filter((a) => a !== "필사독서 예문")).size;
    const stats = [[all.length.toLocaleString(), "권", "서가의 작품"], [Math.round(chars / 1e4).toLocaleString(), "만 자", "필사할 수 있는 본문"], [authors, "명", "작가"], [`${ko.length}·${en.length}`, "", "한국 근대문학 · 영어 고전"]]
      .map(([v, u, k]) => `<div><b>${v}<small>${u}</small></b><span>${k}</span></div>`).join("");
    const picks = idx.themes.flatMap((x) => x.books).filter((x) => x.author !== "필사독서 예문")
      .map((x) => x.cover
        ? `<a class="ti-book has-img" href="https://type.goyoseoga.com/#/read/${encodeURIComponent(x.id)}" style="--c:${x.color}" aria-label="${esc(x.title)} — ${esc(x.author)}"><img src="img/typing/${encodeURIComponent(x.id)}.webp?v=${x.cover}" alt="" loading="lazy"><span class="ti-hv"><b>${esc(x.title)}</b><span>${esc(x.author)}</span></span></a>`
        : `<a class="ti-book" href="https://type.goyoseoga.com/#/read/${encodeURIComponent(x.id)}" style="--c:${x.color};--ci:${x.ink || "#fff"}"><b>${esc(x.title)}</b><span>${esc(x.author)}</span></a>`).join("");
    let page = fs.readFileSync(ip, "utf8");
    page = page.replace(/<!--TI:STATS-->[\s\S]*?<!--\/TI:STATS-->/, `<!--TI:STATS-->${stats}<!--/TI:STATS-->`).replace(/<!--TI:PICKS-->[\s\S]*?<!--\/TI:PICKS-->/, `<!--TI:PICKS-->${picks}<!--/TI:PICKS-->`);
    fs.writeFileSync(ip, page);
  }
  fs.writeFileSync(path.join(ROOT, "type", "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${TS}/</loc><lastmod>${today}</lastmod></url>\n</urlset>\n`);
}
fs.mkdirSync(path.join(ROOT, "topics"), { recursive: true });
TOPIC_LISTS.forEach(([t, l]) => fs.writeFileSync(path.join(ROOT, "topics", t.slug + ".html"), topicPage(t, l)));
const fontDirectoryUrls = require("./build_font_directory.cjs").build({root: ROOT, site: SITE, picks:searchPicks, groups: [["ko", "한글", FONTS], ["en", "영문", FONTS_EN], ["dingbat", "딩벳", FONTS_DB]]});
const urls = [...fontDirectoryUrls, `${SITE}/contact.html`, `${SITE}/about.html`, `${SITE}/`, `${SITE}/en/`, `${SITE}/multilingual/`, `${SITE}/dingbat/`, `${SITE}/symbols.html`, `${SITE}/guide.html`, `${SITE}/font-extractor.html`, `${SITE}/subset.html`, `${SITE}/notice.html`, ...FONTS.map((f) => `${SITE}/font/${f.id}.html`), ...FONTS_EN.map((f) => `${SITE}/font/${f.id}.html`), ...FONTS_DB.map((f) => `${SITE}/font/${f.id}.html`), ...TOPIC_LISTS.map(([t]) => `${SITE}/topics/${t.slug}.html`)];
fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`);
// robots.txt: 검색엔진·링크 미리보기는 허용, AI 학습용 수집기·대량 수집 봇은 금지.
// 봇 목록은 tools/state/ai_bots.json 하나에서만 관리한다(build_ai_block.py와 같은 형식으로 쓴다 — 여기에 봇 이름을 적지 말 것).
const AI_BOT_GROUPS = JSON.parse(fs.readFileSync(path.join(__dirname, "state", "ai_bots.json"), "utf8")).groups;
const AI_BOT_RULES = AI_BOT_GROUPS.map((g) => `# ${g.label}\n` + g.bots.map((b) => `User-agent: ${b}\nDisallow: /\n\n`).join("")).join("");
fs.writeFileSync(path.join(ROOT, "robots.txt"), `# LETSUM(렛섬) — 검색엔진(구글·네이버·다음·빙)과 링크 미리보기(카카오톡 등)는 허용합니다.
# AI 학습용 데이터 수집과 대량 수집 봇은 허용하지 않습니다.

${AI_BOT_RULES}User-agent: *
Allow: /
Disallow: /admin.html
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
Sitemap: ${SITE}/sitemap-fonts.xml
Sitemap: ${SITE}/sitemap-logos.xml
Sitemap: ${SITE}/sitemap-recent.xml
`);
// type.letsum.app 도 같은 규칙, 사이트맵만 자기 것
fs.writeFileSync(path.join(ROOT, "type", "robots.txt"), fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8")
  .replace(/^Sitemap: .*\n/gm, "").replace("# LETSUM(렛섬)", "# LETSUM 필사독서(type.letsum.app)")
  + "Sitemap: https://type.letsum.app/sitemap.xml\n");
console.log(`font pages ${FONTS.length} + 영문 ${FONTS_EN.length} + 딩벳 ${FONTS_DB.length} + 주제 ${TOPIC_LISTS.length}(${TOPIC_LISTS.map(([t, l]) => t.short + " " + l.length).join(", ")}), sitemap ${urls.length} urls`);

require("./build_typing_site.js").build();
require("./build_multilingual.js");
require("./build_extractor_catalog.cjs");
require("./build_navigation.js").build();
// Keep UI translations on generated font, topic and catalogue pages.
require("./build_ui_language.js");
// Logo pages copy the finished home header, footer and stylesheets, so they are built last.
require("node:child_process").execFileSync(process.execPath, [path.join(__dirname,"build_logos.mjs")], {stdio:"inherit"});
require("node:child_process").execFileSync(process.execPath, [path.join(__dirname,"build_mascots.mjs")], {stdio:"inherit"});

const recentURLs = recent.build({root:ROOT, site:SITE, today, fonts:[...FONTS,...FONTS_EN,...FONTS_DB]});
require('./build_discovery.cjs').build({root:ROOT,site:SITE,fonts:[...FONTS,...FONTS_EN,...FONTS_DB]});
// Collections are emitted after the normal UI/ads pass. Include old files to strip stale placements.
require('./build_adsense.js').build(ROOT,fs.readdirSync(path.join(ROOT,'collections'))
  .filter(file=>/^[a-z0-9-]+\.html$/.test(file)).map(file=>'collections/'+file));

// 사이트맵 lastmod = 그 페이지 내용이 실제로 바뀐 날. 빌드할 때마다 전부 '오늘'로 찍으면 검색엔진이 날짜를 믿지 않는다.
// 모든 빌드(로고·내비게이션·언어)가 끝난 최종 파일의 해시를 tools/state/sitemap_lastmod.json에 두고, 해시가 바뀐 페이지만 오늘 날짜로 바꾼다.
// 처음 보는 페이지: 작업 트리에서 바뀌지 않았으면 그 파일의 마지막 커밋 날짜, 바뀌었거나 새 파일이면 오늘.
{
  const cp = require("node:child_process"), crypto = require("crypto");
  const SP = path.join(__dirname, "state", "sitemap_lastmod.json");
  const prev = (() => { try { return JSON.parse(fs.readFileSync(SP, "utf8")); } catch (e) { return {}; } })();
  const repo = path.join(__dirname, "..");
  const git = (args) => { try { return cp.execFileSync("git", args, { cwd: repo, encoding: "utf8", maxBuffer: 1 << 28 }); } catch (e) { return null; } };
  // 캐시 무효화 꼬리표(?v=…)와 주제 페이지의 '목록 갱신 날짜'는 내용 변경으로 보지 않는다
  const norm = (s) => s
    // A routine successful download recheck alone does not change the article.
    .replace(/(<script type="application\/json" id="detailPreviewData">)([^<]+)(<\/script>)/g,(_,a,raw,b)=>{
      const row=JSON.parse(raw);
      if(row.extra?.link)delete row.extra.link.checked;
      return a+JSON.stringify(row)+b;
    })
    .replace(/\?v=[\w.-]+/g, "").replace(/목록 갱신 \d{4}-\d{2}-\d{2}/g, "")
    // 저장한 폰트의 이전 ID를 변환하는 설정은 상세 본문과 무관하다.
    .replace(/<script type="application\/json" id="fontRedirects">[^<]*<\/script>/g, "");
  const fileOf = (u) => { const p = u.replace(SITE + "/", ""); return "html/" + (p === "" || p.endsWith("/") ? p + "index.html" : p); };
  const mp = path.join(ROOT, "sitemap.xml"); let xml = fs.readFileSync(mp, "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  let seed = null; // 처음 보는 페이지가 있을 때만 git 기록을 한 번 읽는다
  const seedDate = (rel) => {
    if (!seed) {
      seed = { dirty: new Set(), last: {} };
      const st = git(["status", "--porcelain", "--untracked-files=all", "--", "html"]);
      if (st === null) seed.nogit = true; else st.split("\n").filter(Boolean).forEach((l) => seed.dirty.add(l.slice(3).replace(/^"|"$/g, "")));
      const lg = seed.nogit ? null : git(["log", "--format=@%cs", "--name-only", "--", "html"]);
      let d = null; (lg || "").split("\n").forEach((l) => { if (l.startsWith("@")) d = l.slice(1); else if (l && d && !(l in seed.last)) seed.last[l] = d; });
    }
    return !seed.nogit && !seed.dirty.has(rel) && seed.last[rel] ? seed.last[rel] : today;
  };
  const next = {}; let changed = 0, kept = 0, fresh = 0;
  for (const u of locs) {
    const rel = fileOf(u), fp = path.join(repo, rel); if (!fs.existsSync(fp)) continue;
    const normalized = norm(fs.readFileSync(fp, "utf8"));
    // 한 로고의 변경으로 모든 상세 페이지가 참조하는 공통 번들 이름이 바뀐다.
    const content = rel.startsWith("html/logos/brands/")
      ? normalized.replace(/(\/logos\/shared-)[0-9a-f]{12}(\.(?:js|css)")/g, "$1$2")
      : normalized;
    const digest = text => crypto.createHash("sha1").update(text).digest("hex").slice(0, 16);
    const h = digest(content);
    const p = prev[u];
    if (p && (p[0] === h || (normalized !== content && p[0] === digest(normalized)))) {
      next[u] = [h, p[1]]; kept++;
    } else if (p) { next[u] = [h, today]; changed++; } else { next[u] = [h, seedDate(rel)]; fresh++; }
  }
  xml = xml.replace(/<url><loc>([^<]+)<\/loc>(?:<lastmod>[^<]*<\/lastmod>)?<\/url>/g, (m, u) => next[u] ? `<url><loc>${u}</loc><lastmod>${next[u][1]}</lastmod></url>` : `<url><loc>${u}</loc></url>`);
  fs.writeFileSync(mp, xml);
  fs.writeFileSync(SP, JSON.stringify(Object.fromEntries(Object.keys(next).sort().map((k) => [k, next[k]])), null, 0).replace(/\],"/g, '],\n"') + "\n");
  console.log(`sitemap lastmod: 그대로 ${kept} · 내용 바뀜 ${changed} · 처음 기록 ${fresh}`);
}

recent.writeMap(ROOT,recentURLs);
// Keep the canonical URLs and content dates of the main sitemap, including its review exclusions.
{
  const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  const rows = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)];
  for (const [group, pattern] of [["fonts", /^\/fonts?\//], ["logos", /^\/logos\/brands\/[^/]+\/$/]]) {
    const entries = rows.filter(([, url]) => url.startsWith(SITE + "/") && pattern.test(url.slice(SITE.length)));
    if (!entries.length || new Set(entries.map(m => m[1])).size !== entries.length)
      throw new Error("Missing or duplicate sitemap URLs: " + group);
    fs.writeFileSync(path.join(ROOT, "sitemap-" + group + ".xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.map(m => m[0]).join("\n")}\n</urlset>\n`);
  }
}

// A legacy bookmark should resolve even with JS disabled, without introducing a second indexable page.
for (const [alias, id] of Object.entries(redirects)) {
  const f = FONTS_EN.find(font => font.id === id);
  if (!/^e-[a-z0-9-]+$/.test(alias) || !f || FONTS_EN.some(font => font.id === alias) || Object.hasOwn(redirects,id))
    throw new Error("Invalid English font redirect: " + alias);
  const url = SITE + "/font/" + id + ".html";
  fs.writeFileSync(path.join(out, alias + ".html"), `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(f.name)} 상세 페이지로 이동 | 렛섬</title>
<link rel="canonical" href="${url}"><meta http-equiv="refresh" content="0;url=${url}">
</head><body><a href="${url}">${esc(f.name)} 상세 페이지로 이동</a></body></html>
`);
}
