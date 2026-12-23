from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlparse
import xml.etree.ElementTree as ET,json,collections,subprocess,re
r=Path(__file__).resolve().parents[1]/'html'
class Page(HTMLParser):
 def __init__(self,s):
  super().__init__();self.links=[];self.refresh=[];self.canonical=[];self.robots=[];self.jsonld=[];self.titles=[];self.title=False;self.ld=False;self.buf='';self.h1=0;self.feed(s)
 def handle_starttag(self,t,a):
  a=dict(a)
  if t=='a' and a.get('href'):self.links.append(a['href'])
  if t=='link' and a.get('rel')=='canonical':self.canonical.append(a.get('href'))
  if t=='meta' and a.get('name')=='robots':self.robots.append(a.get('content',''))
  if t=='meta' and (a.get('http-equiv') or '').lower()=='refresh':self.refresh.append(a.get('content'))
  if t=='h1':self.h1+=1
  if t=='title':self.title=True;self.buf=''
  if t=='script' and a.get('type')=='application/ld+json':self.ld=True;self.buf=''
 def handle_data(self,d):
  if self.title or self.ld:self.buf+=d
 def handle_endtag(self,t):
  if t=='title' and self.title:self.titles.append(self.buf);self.title=False
  if t=='script' and self.ld:self.jsonld.append(json.loads(self.buf));self.ld=False
xml=ET.parse(r/'sitemap.xml');urls=[n.text for n in xml.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')];errors=[];titles=collections.defaultdict(list);docs={}
aliases=json.loads((r.parent/'tools/state/font_redirects.json').read_text())
def detail(fid):return 'https://letsum.app/font/'+fid+'.html'
redirects={detail(alias):detail(fid) for alias,fid in aliases.items()}
metadata={k:json.loads((r/'data'/(name+'.json')).read_text()) for k,name in
          [('link','links'),('files','dl_files'),('reason','reasons'),('evidence','evidence')]}
for d in ['font','fonts']:
 for f in (r/d).glob('*.html'):
  rel=str(f.relative_to(r));url='https://letsum.app/'+(rel[:-10] if rel.endswith('index.html') else rel);p=Page(f.read_text())
  if url in redirects:
   target=redirects[url]
   if p.canonical!=[target] or p.refresh!=['0;url='+target] or p.links!=[target] or url in urls:errors.append([rel,'invalid redirect'])
   continue
  if p.refresh:errors.append([rel,'unexpected redirect'])
  if d=='font':
   raw=f.read_text().partition('id="detailPreviewData">')[2].partition('</script>')[0]
   data=json.loads(raw or '{}')
   if data.get('id')!=f.stem or data.get('extra')!={k:v[f.stem] for k,v in metadata.items() if f.stem in v}:
    errors.append([rel,'stale inline font metadata'])
  docs[url]=p
  if p.canonical!=[url]:errors.append([rel,'canonical',p.canonical])
  if any('noindex' in n for n in p.robots):errors.append([rel,'noindex'])
  if url not in urls:errors.append([rel,'missing sitemap'])
  if len(p.titles)!=1 or p.h1!=1:errors.append([rel,'title/h1'])
  if not p.jsonld:errors.append([rel,'missing JSON-LD'])
  for title in p.titles:titles[title].append(rel)
for alias,target in redirects.items():
 if not (r/urlparse(alias).path[1:]).is_file() or target not in docs:errors.append([alias,'missing redirect or target'])
for title,paths in titles.items():
 if len(paths)>1:errors.append(['duplicate title',title,paths])
# Every font must be reachable from directory hub using visible, ordinary links in <=2 hops.
hub='https://letsum.app/fonts/';seen={hub:0};q=collections.deque([hub])
while q:
 u=q.popleft()
 for link in docs[u].links:
  v=urljoin(u,link).split('#')[0].split('?')[0]
  if v in docs and v not in seen:seen[v]=seen[u]+1;q.append(v)
fonturls=[u for u in docs if '/font/' in u]
for u in fonturls:
 if u not in seen or seen[u]>2:errors.append([u,'not reachable within 2 links',seen.get(u)])
home=Page((r/'index.html').read_text())
# Validate real navigation, named collections and recommendations on JS-enabled details.
topics=json.loads((r/'data/topics.json').read_text())
for slug in ['human-myeongjo-alternatives','baemin-fonts','small-korean-ui-fonts','busan-dandi-fonts']:
 url='https://letsum.app/topics/'+slug+'.html'
 p=Page((r/'topics'/(slug+'.html')).read_text())
 if p.canonical!=[url] or p.h1!=1 or not p.jsonld or urls.count(url)!=1:errors.append([slug,'topic metadata'])
 for parent in (home,docs[hub]):
  if url not in [urljoin(hub if parent is docs[hub] else 'https://letsum.app/',v) for v in parent.links]:errors.append([slug,'topic not linked'])
 ids=topics[slug]['ids']
 if len(ids)<3 or len(ids)!=len(set(ids)):errors.append([slug,'invalid choices'])
 for fid in ids:
  target=detail(fid)
  if target not in docs or target not in [urljoin(url,v) for v in p.links] or url not in [urljoin(target,v) for v in docs[target].links]:errors.append([slug,fid,'missing reciprocal link'])
if '/fonts/' not in home.links:errors.append(['home missing directory link'])
# Visible directory navigation must work even without the client application.
recent_nav={}
for path in ['','en/','dingbat/','logos/','mascots/']:
 html=(r/path/'index.html').read_text()
 marker='<nav class="wrap browse-index"'
 if marker not in html or '{search_term_string}' in html:
  errors.append([path,'missing browse links or stale search template']);continue
 nav=html.split(marker,1)[1].split('</nav>',1)[0]
 row=re.findall(r'<!--LS-RECENT-->(.*?)<!--/LS-RECENT-->',nav,re.S)
 if len(row)>1:errors.append([path,'duplicate latest section'])
 recent_nav[path]=Page(''.join(row)).links
 links=set(Page(re.sub(r'<!--LS-RECENT-->.*?<!--/LS-RECENT-->','',nav,flags=re.S)).links)
 if '/new.html' not in links:errors.append([path,'missing recent catalog'])
 links.discard('/new.html')
 if '/collections/' not in links or 'https://letsum.app/collections/' not in urls:errors.append([path,'missing collections'])
 links.discard('/collections/')
 if path in ('logos/','mascots/'):
  expected={urlparse(u).path for u in urls if urlparse(u).path.startswith('/'+path+'brands/')}
  if not expected or links!=expected:errors.append([path,'directory sitemap mismatch',len(links ^ expected)])
 else:
  prefix='/fonts/'+(path.strip('/') or 'ko')+'-'
  pages={urlparse(u).path for u in urls if urlparse(u).path.startswith(prefix)}
  recent=links-pages
  if not pages or not pages<=links or not recent or not recent<={urlparse(u).path for u in fonturls}:errors.append([path,'broken font browse links'])
# User-requested hidden Korean footer toggle remains hidden.
if 'data-korean-font-directory hidden' not in (r/'index.html').read_text():errors.append(['Korean footer toggle visibility regressed'])
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
def sitemap_entries(name):
 return {u.find('s:loc',ns).text:u.find('s:lastmod',ns).text for u in ET.parse(r/name).findall('s:url',ns)}
main=sitemap_entries('sitemap.xml'); focused=sitemap_entries('sitemap-fonts.xml')
logos=sitemap_entries('sitemap-logos.xml')
logo_urls=set()
for file in (r/'logos/brands').glob('*/index.html'):
 url='https://letsum.app/logos/brands/'+file.parent.name+'/'
 page=Page(file.read_text().partition('</head>')[0])
 if any('noindex' in tag.lower() for tag in page.robots) or page.canonical!=[url]:continue
 logo_urls.add(url)
if not logo_urls or set(logos)!=logo_urls or {u for u in main if '/logos/brands/' in u}!=logo_urls:
 errors.append(['logo sitemap coverage mismatch'])
if len(logos)!=len(ET.parse(r/'sitemap-logos.xml').findall('s:url',ns)) or any(main.get(u)!=date for u,date in logos.items()):
 errors.append(['logo sitemap duplicate or lastmod mismatch'])
recent=sitemap_entries('sitemap-recent.xml')
first_listed=json.loads((r.parent/'tools/state/detail_first_listed.json').read_text())
for u,modified in main.items():
 path=urlparse(u).path
 if path in first_listed and modified<first_listed[path]:errors.append([path,'lastmod predates publication'])
new='https://letsum.app/new.html'
listing=Page((r/'new.html').read_text())
recent_links={urljoin(new,x) for x in listing.links if x.startswith(('/font/','/logos/brands/','/mascots/brands/'))}
if not recent_links or recent_links|{new}!=set(recent) or any(main.get(k)!=v for k,v in recent.items()):errors.append(['recent sitemap mismatch'])
for u in urls:
 path=urlparse(u).path
 if path.startswith(('/fonts/','/topics/','/collections/','/multilingual/')):
  page=docs.get(u) or Page((r/path.lstrip('/')/('index.html' if path.endswith('/') else '')).read_text())
  if '/new.html' not in page.links:errors.append([path,'missing new catalog navigation'])
for section,links in recent_nav.items():
 if len(set(links))!=len(links) or any(urljoin(new,v) not in recent_links for v in links):
  errors.append([section,'invalid latest links'])
 if section in ('en/','dingbat/','logos/','mascots/'):
  prefix={'en/':'/font/e-', 'dingbat/':'/font/d-', 'logos/':'/logos/brands/', 'mascots/':'/mascots/brands/'}[section]
  if any(not v.startswith(prefix) for v in links):errors.append([section,'wrong latest category'])
for prefix in ('/font/','/logos/brands/','/mascots/brands/'):
 if any(urlparse(u).path.startswith(prefix) for u in recent_links) and not any(x.startswith(prefix) and urljoin(new,x) in recent_links for x in home.links):
  errors.append([prefix,'missing home shortcut'])
if listing.canonical!=[new] or listing.h1!=1 or listing.robots:errors.append(['recent page metadata'])
if set(focused)!=set(docs):errors.append(['font sitemap coverage mismatch'])
if any(main.get(u)!=date for u,date in focused.items()):errors.append(['sitemap lastmod mismatch'])
from urllib.robotparser import RobotFileParser
robots=RobotFileParser();robots.parse((r/'robots.txt').read_text().splitlines())
for bot in ['Googlebot','Google-InspectionTool','bingbot','Yeti']:
 for url in [hub,*fonturls]:
  if not robots.can_fetch(bot,url):errors.append([bot,url,'robots denied'])
if 'https://letsum.app/sitemap-recent.xml' not in (robots.site_maps() or []):errors.append(['missing recent sitemap in robots'])
if 'https://letsum.app/sitemap-fonts.xml' not in (robots.site_maps() or []):errors.append(['missing font sitemap in robots'])
if 'https://letsum.app/sitemap-logos.xml' not in (robots.site_maps() or []):errors.append(['missing logo sitemap in robots'])
if 'sitemap-logos.xml' in (r/'type/robots.txt').read_text():errors.append(['logo sitemap on typing subdomain'])
d={'fontPages' :len(fonturls),'directoryPages':len(docs)-len(fonturls),'sitemapUrls':len(urls),'maxDirectoryLinkDepth':max(seen.get(u,999) for u in fonturls),'errors':errors}
print(json.dumps(d,ensure_ascii=False));assert not errors
