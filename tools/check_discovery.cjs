// node tools/check_discovery.cjs [html-root] [site-url]
// Read-only audit, independent of dynamic app state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || path.join(__dirname,'../html'));
const site = process.argv[3] || 'https://letsum.app';
const read = url => fs.readFileSync(path.join(root,url,url.endsWith('/')?'index.html':''),'utf8');
const paths = [...read('/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)]
  .filter(m=>m[1].startsWith(site+'/')).map(m=>m[1].slice(site.length));
const urls = new Set(paths);
const collections = paths.filter(u=>u.startsWith('/collections/'));
const allDetail = paths.filter(u=>/^\/(font\/[\w-]+\.html|(logos|mascots)\/brands\/[\w-]+\/)$/.test(u));
const dirs = allDetail.filter(u=>!u.startsWith('/font/'));
assert.ok(collections.length>=3 && collections.includes('/collections/'));
assert.equal(collections.length,new Set(collections).size,'duplicate collections in sitemap');
assert.ok(dirs.some(u=>u.startsWith('/logos/')) && dirs.some(u=>u.startsWith('/mascots/')));
const hrefs = html=>[...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(m=>m[1]);
const targets = new Map();
let edges = 0;
for(const u of [...allDetail,'/','/en/','/dingbat/','/logos/','/mascots/']) {
  const html = read(u);
  const slots = [...html.matchAll(/<!--LS-DISCOVERY-->([\s\S]*?)<!--\/LS-DISCOVERY-->/g)];
  assert.ok(slots.length<=1, 'duplicate discovery block '+u);
  if(dirs.includes(u)) {
    assert.ok(slots.length && html.indexOf('</article></div>')<slots[0].index,'missing static related links '+u);
    assert.ok(slots[0].index>html.indexOf('<div id="app">'),'misplaced app links '+u);
  }
  const links = hrefs(slots[0]?.[1] || '');
  assert.equal(links.length,new Set(links).size,'duplicate destination '+u);
  for(const dest of links) {
    assert.ok(urls.has(dest) && u!==dest, 'invalid link '+u+' → '+dest);
    edges++;
  }
  targets.set(u,links);
}
for(const u of ['/','/en/','/dingbat/','/logos/','/mascots/'])
  assert.ok(targets.get(u).includes('/collections/'), 'missing collection hub '+u);
const visited = new Set();
for(const u of dirs) {
  const prefix = u.split('/')[1];
  const neighbors = targets.get(u).filter(dest=>dest.startsWith('/'+prefix+'/brands/'));
  assert.ok(neighbors.length,'no in-category peers '+u);
  for(const dest of neighbors) {
    assert.ok(targets.get(dest)?.includes(u), 'missing return path '+u+' → '+dest);
    visited.add(dest);
  }
}
assert.equal(visited.size, dirs.length);
const hub = '/collections/';
const busan = ['/font/k-busan-dandi-gothic.html','/logos/brands/kr-q16520/','/mascots/brands/mc-wdc-busan-rgb/'];
for(const a of busan) for(const b of busan) {
  if(a!==b && urls.has(a) && urls.has(b)) assert.ok(targets.get(a).includes(b), 'Busan assets '+a+' → '+b);
}
assert.ok(!targets.get('/font/k-bitgoeul.html')?.includes('/logos/brands/kr-q42069/'), '광주시 is not 광주광역시');
const titles = new Set(), descriptions = new Set(), members = new Set();
for(const u of collections){
  const html = read(u);
  assert.ok(html.includes('rel="canonical" href="'+site+u+'"'), 'canonical '+u);
  assert.doesNotMatch(html,/noindex/i);
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(!titles.has(title) && !descriptions.has(description),'duplicate SEO metadata '+u);
  titles.add(title); descriptions.add(description);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(ld.url,site+u);
  const body = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  const links = hrefs(body);
  for(const dest of links) assert.ok(dest==='/' || urls.has(dest), 'broken collection link '+dest);
  const cards = [...body.matchAll(/<a class="tp-card" href="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(cards.length,new Set(cards).size,'duplicate card '+u);
  assert.deepEqual(ld.mainEntity.itemListElement.map(e=>e.url),cards.map(c=>site+c));
  assert.equal(ld.mainEntity.numberOfItems,cards.length);
  if(u===hub) {
    assert.deepEqual(new Set(cards),new Set(collections.filter(c=>c!==hub)));
  } else {
    assert.ok(cards.length>=4,'insufficient members '+u);
    for(const dest of cards) {
      assert.ok(targets.get(dest)?.includes(u),'missing member return link '+dest+' → '+u);
      members.add(dest);
    }
  }
}
const directoryStats = prefix=>dirs.filter(u=>u.startsWith('/'+prefix+'/')).length;
const orgFonts = [...targets].filter(([u,links])=>u.startsWith('/font/')&&links.some(l=>dirs.includes(l))).length;
console.log(JSON.stringify({collections:collections.length-1, memberFonts:members.size,
  organizationFonts:orgFonts, logos:directoryStats('logos'),mascots:directoryStats('mascots'), 
  directoriesWithInboundPeers:visited.size, insertedLinksOutsideCollections:edges}));
