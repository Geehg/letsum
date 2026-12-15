// First appearance in our public sitemap, separate from release and lastmod dates.
// Initial history: first <loc> in first-parent git log -p -- html/sitemap.xml (KST).
const fs = require('node:fs'), path = require('node:path');
const read = file => fs.readFileSync(file, 'utf8');
const state = path.join(__dirname,'state/detail_first_listed.json');
const stamp = () => new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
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
exports.select=select;
exports.build=({root,site,fonts})=>{
  const dates=JSON.parse(read(state));
  const map=path.join(root,'sitemap.xml'), xml=read(map);
  const entries=select(xml,site,dates,stamp());
  const names=new Map(fonts.map(f=>['/font/'+f.id+'.html',[f.name,f.designer,f.id.startsWith('e-')?'영문 폰트':f.id.startsWith('d-')?'딩벳':'한글 폰트']]));
  for(const kind of ['logo','mascot']){
    const catalog=JSON.parse(read(path.join(__dirname,kind+'-app/data/catalog.json')));
    for(const r of catalog.records)names.set('/'+kind+'s/brands/'+r.id+'/',[r.name,r.organization_name,kind==='logo'?'로고':'캐릭터']);
  }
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
${body}</main>${footer}<script src="/js/common.js" defer></script></body></html>\n`);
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

