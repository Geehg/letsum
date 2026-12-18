// Readable, paginated font directory. Every detail page has a normal HTML link.
const fs = require('node:fs'), path = require('node:path');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
exports.paginate = (key, label, fonts) => {
  const sorted = [...fonts].sort((a,b) => a.name.localeCompare(b.name, key === 'en' ? 'en' : 'ko') || a.id.localeCompare(b.id));
  return {key,label,total:sorted.length,pages:Array.from({length:Math.ceil(sorted.length/100)}, (_,i)=>sorted.slice(i*100,(i+1)*100))};
};
exports.build = ({root, site, groups, picks=[]}) => {
  const dir = path.join(root, 'fonts'); fs.mkdirSync(dir, {recursive:true});
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const rooted = html => html.replace(/\b(href|src|action)="(?![a-z]+:|\/|#)([^"]+)"/gi, (_,attr,url) => `${attr}="/${url}"`);
  const header = rooted(home.match(/<header[\s\S]*?<\/header>/)[0]);
  const footer = rooted(home.match(/<footer[\s\S]*?<\/footer>/)[0]);
  const urls = [], chunks = groups.map(([key, label, fonts]) => exports.paginate(key, label, fonts));
  const href = (g,i) => `/fonts/${g.key}-${i+1}.html`;
  const pageLinks = (g, current) => `<nav class="fd-pages" aria-label="${g.label} 목록 페이지">${g.pages.map((p,i)=>`<a href="${href(g,i)}"${i===current?' aria-current="page"':''} title="${esc(p[0].name)}부터 ${esc(p.at(-1).name)}까지">${i+1}</a>`).join('')}</nav>`;
  const style = `.font-directory{padding-top:36px;padding-bottom:64px}.font-directory h1{font-size:clamp(26px,4vw,42px);margin:20px 0 12px}.fd-lead{color:var(--ink2);max-width:760px;line-height:1.7}.fd-groups{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0}.fd-groups a,.fd-pages a{border:1px solid var(--line,#ccc);padding:10px 14px;border-radius:6px;text-decoration:none}.fd-pages{display:flex;gap:8px;flex-wrap:wrap;margin:24px 0}.fd-pages a[aria-current]{background:var(--ink);color:var(--bg,#fff)}.fd-section{margin:30px 0;border-top:1px solid var(--line,#ccc);padding-top:20px}.fd-list{list-style:none;margin:24px 0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}.fd-list li{border-bottom:1px solid var(--line,#ccc);padding:16px 0;min-width:0}.fd-list a{display:block;font-size:18px;font-weight:700;overflow-wrap:anywhere}.fd-list small{display:block;color:var(--ink2);margin-top:6px;overflow-wrap:anywhere}.fd-list span{display:block;font-size:13px;margin-top:6px}.fd-range{font-weight:600;overflow-wrap:anywhere}@media(max-width:640px){.fd-list{grid-template-columns:1fr}.font-directory{padding-top:20px}.fd-pages a{min-width:38px;text-align:center}}`;
  const write = (file,title,desc,body,items=[]) => {
    const url = site+'/fonts/'+(file==='index.html'?'':file); urls.push(url);
    const ld = {'@context':'https://schema.org','@type':'CollectionPage',name:title,url,description:desc,inLanguage:'ko',mainEntity:{'@type':'ItemList',numberOfItems:items.length,itemListElement:items.map((f,i)=>({'@type':'ListItem',position:i+1,name:f.name,url:site+'/font/'+f.id+'.html'}))}};
    fs.writeFileSync(path.join(dir,file),`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | 렛섬</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${site}/img/og-main.png"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/css/style.css?v=98"><style>${style}</style><script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script></head><body>${header}<main class="wrap font-directory"><nav class="crumb" aria-label="현재 위치"><a href="/">렛섬</a> › ${file==='index.html'?'폰트 이름 목록':'<a href="/fonts/">폰트 이름 목록</a>'}</nav><h1>${esc(title)}</h1><p class="fd-lead">${esc(desc)}</p>${body}</main>${footer}<script src="/js/common.js?v=1" defer></script></body></html>`);
  };
  const nav = `<nav class="fd-groups" aria-label="폰트 찾기"><a href="/new.html">신규 등록 보기 →</a>${chunks.map(g=>`<a href="${href(g,0)}">${g.label} ${g.total.toLocaleString()}종</a>`).join('')}</nav>`;
  const topics = `<nav class="fd-groups" aria-label="추천 글꼴 모음">${picks.map(t=>`<a href="/topics/${t.slug}.html">${esc(t.label)}</a>`).join('')}</nav>`;
  write('index.html','폰트 이름으로 찾기','한글·영문·딩벳 폰트를 이름순으로 찾아보세요. 상세 페이지에서 견본, 설치 이름, 사용 조건과 공식 다운로드를 확인할 수 있습니다.',nav+topics+chunks.map(g=>`<section class="fd-section"><h2>${g.label} 폰트 ${g.total.toLocaleString()}종</h2><p>페이지당 최대 100종 · 이름순</p>${pageLinks(g)}</section>`).join(''));
  for(const g of chunks) g.pages.forEach((fonts,i)=> {
    const title = `${g.label} 폰트 이름 목록 ${i+1}/${g.pages.length}`;
    const range = `${fonts[0].name}부터 ${fonts.at(-1).name}까지`;
    write(`${g.key}-${i+1}.html`,title,`${range} ${fonts.length}종. 폰트명과 영문 이름을 확인하고 견본·라이선스·공식 배포처를 찾아보세요.`,nav+`<p class="fd-range">${esc(range)}</p>`+pageLinks(g,i)+`<ul class="fd-list">${fonts.map(f=>`<li><a href="/font/${f.id}.html">${esc(f.name)}</a>${f.en!==f.name?`<small lang="en">${esc(f.en)}</small>`:''}<span>${esc(f.category)} · ${esc(f.holder)} · ${esc(f.license)}${f.intro?' · 소개 전용':''}</span></li>`).join('')}</ul>`+pageLinks(g,i),fonts);
  });
  console.log(`Font directory: ${urls.length} pages, ${groups.reduce((n,g)=>n+g[2].length,0)} detail links`);
  return urls;
};
