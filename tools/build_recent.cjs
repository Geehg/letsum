// First appearance in our public sitemap, separate from release and lastmod dates.
// Initial history: first <loc> in first-parent git log -p -- html/sitemap.xml (KST).
const fs = require('node:fs'), path = require('node:path');
const read = file => fs.readFileSync(file, 'utf8');
const state = path.join(__dirname,'state/detail_first_listed.json');
exports.koreanDay = (time = Date.now()) => new Date(time+9*3600e3).toISOString().slice(0,10);
const esc = s => String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const detail = /^\/(?:font\/[\w-]+\.html|(?:logos|mascots)\/brands\/[\w-]+\/)$/;
function select(xml, site, dates, today) {
  const entries=[];
  for(const [,loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)){
    if(!loc.startsWith(site+'/'))continue;
    const url=loc.slice(site.length);
    if(!detail.test(url))continue;
    dates[url]??=today;
    entries.push({url,date:dates[url]});
  }
  entries.sort((a,b)=>b.date.localeCompare(a.date)||a.url.localeCompare(b.url));
  const since = Date.parse(entries[0].date)-13*86400000;
  return entries.filter(x=>Date.parse(x.date)>=since).slice(0,500);
}
// Select from the same public URLs as /new.html. A font's first listing on
// LETSUM is independent of its publisher's release date and last modification.
function showRecent(root, entries, names) {
  const sections = [
    ['', '렛섬에 새로 등록된 자료', {'한글 폰트':3,'영문 폰트':3,'딩벳':1,'로고':2,'캐릭터':2}],
    ['en', '새로 등록된 영문 폰트', {'영문 폰트':8}],
    ['dingbat', '새로 등록된 딩벳', {'딩벳':8}],
    ['logos', '새로 등록된 로고', {'로고':6}],
    ['mascots', '새로 등록된 캐릭터', {'캐릭터':6}]
  ];
  for (const [dir,title,slots] of sections) {
    const file = path.join(root,dir,'index.html');
    const raw = read(file);
    const clean = raw.replace(/<!--LS-RECENT-->[\s\S]*?<!--\/LS-RECENT-->/g,'');
    const anchor = /<nav class="wrap browse-index"[^>]*>[\s\S]*?<a class="new-catalog-link" href="\/new\.html">[^<]*<\/a>/;
    const nav = clean.match(/<nav class="wrap browse-index"[^>]*>[\s\S]*?<\/nav>/)?.[0];
    if (!nav || !anchor.test(nav)) throw Error('Missing recent navigation in '+file);
    // Skip links already visible in the release-date row. The alphabetical
    // directory in collapsed details stays complete.
    const used = new Set([...nav.split('<details>')[0].matchAll(/href="([^"]+)"/g)].map(m=>m[1]));
    const links = [];
    for (const {url} of entries) {
      const [name,,kind] = names.get(url);
      if (!slots[kind] || used.has(url)) continue;
      slots[kind]--;
      used.add(url);
      const label = dir ? '' : '<small>'+esc(kind)+'</small> ';
      links.push('<a href="'+esc(url)+'">'+label+esc(name)+'</a>');
    }
    const row = links.length ? '<!--LS-RECENT--><strong>'+title+'</strong><div>'+links.join('')+'</div><!--/LS-RECENT-->' : '';
    const next = clean.replace(anchor, match=>match+row);
    if (next !== raw) fs.writeFileSync(file,next);
  }
}
exports.select=select;
exports.build=({root,site,fonts,today=exports.koreanDay()})=>{
  const dates=JSON.parse(read(state));
  const map=path.join(root,'sitemap.xml'), xml=read(map);
  const entries=select(xml,site,dates,today);
  const names=new Map(fonts.map(f=>['/font/'+f.id+'.html',[f.name,f.designer,f.id.startsWith('e-')?'영문 폰트':f.id.startsWith('d-')?'딩벳':'한글 폰트']]));
  for(const kind of ['logo','mascot']){
    const catalog=JSON.parse(read(path.join(__dirname,kind+'-app/data/catalog.json')));
    for(const r of catalog.records)names.set('/'+kind+'s/brands/'+r.id+'/',[r.name,r.organization_name,kind==='logo'?'로고':'캐릭터']);
  }
  showRecent(root,entries,names);
  const home=read(path.join(root,'index.html'));
  const header=home.match(/<header>[\s\S]*?<\/header>/)[0].replace(' class="on" aria-current="page"','').replace('<label class="hd-search">','<form class="hd-search" action="/">').replace('</label>','</form>').replace('id="qTop"','id="qTop" name="q"');
  const footer=home.match(/<footer>[\s\S]*?<\/footer>/)[0];
  const days=new Map();
  for(const {url,date} of entries){
    const [name,source,label]=names.get(url);
    if(!days.has(date))days.set(date,[]);
    days.get(date).push(`<li><a href="${esc(url)}"><small>${label}</small><b>${esc(name)}</b><span>${esc(source||'')}</span></a></li>`);
  }
  const body=[...days].map(([date,rows])=>`<section><h2><time datetime="${date}">${date.replaceAll('-','. ')}</time> <small>${rows.length}건</small></h2><ul>${rows.join('')}</ul></section>`).join('\n');
  const css=`.new-list{padding-block:40px 64px}.new-list h1{font-size:clamp(26px,4vw,40px);margin:12px 0}.new-list h2{border-bottom:2px solid var(--ink);padding-bottom:10px;margin-top:36px;font-size:20px}.new-list p,.new-list small,.new-list span{font-size:14px;color:var(--ink2);line-height:1.6}.new-list small{font-weight:500}.new-list ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:0 24px;list-style:none;margin:0;padding:0}.new-list li{border-bottom:1px solid var(--rule2)}.new-list a{display:grid;gap:4px;padding:16px 0;text-decoration:none;overflow-wrap:anywhere}.new-list b{font-size:18px}.new-list a:hover b{text-decoration:underline}`;
  fs.writeFileSync(path.join(root,'new.html'),`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>최근 등록한 폰트·로고·캐릭터 | 렛섬</title>
<meta name="description" content="렛섬에 새로 등록한 폰트와 로고, 캐릭터를 날짜별로 살펴보세요. 상세 페이지에서 사용 조건과 공식 출처를 확인할 수 있습니다.">
<link rel="canonical" href="${site}/new.html">${home.match(/<link rel="stylesheet" href="css\/style\.css[^>]*>/)[0]}
${(home.match(/<link rel="stylesheet" href="\/css\/(?:header-brand|family-sites)[^>]*>/g)||[]).join('')}
<style>${css}</style></head><body>${header}
<main class="wrap new-list"><h1>최근 등록한 폰트·로고·캐릭터</h1>
<p>렛섬에 공개한 날짜순으로 모았습니다. 각 항목에서 사용 조건과 공식 출처를 확인하세요.</p>
${body}<nav aria-label="다른 자료 찾기"><a href="/fonts/">폰트 이름으로 찾기 →</a><a href="/collections/">제작사·용도별 폰트 모음 →</a></nav></main>${footer}<script src="/js/common.js" defer></script></body></html>\n`);
  fs.writeFileSync(state,JSON.stringify(Object.fromEntries(Object.keys(dates).sort().map(k=>[k,dates[k]])),null,2)+'\n');
  fs.writeFileSync(map,xml.replace('</urlset>',`  <url><loc>${site}/new.html</loc></url>\n</urlset>`));
  return new Set(['/new.html',...entries.map(e=>e.url)].map(u=>site+u));
};
exports.writeMap=(root,urls)=>{
  const xml=read(path.join(root,'sitemap.xml'));
  const rows=[...xml.matchAll(/<url><loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)].filter(m=>urls.has(m[1])).map(m=>m[0]);
  if(rows.length!==urls.size)throw Error('Missing or duplicate recent URLs');
  fs.writeFileSync(path.join(root,'sitemap-recent.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`);
};

