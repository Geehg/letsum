// Review verification is independent of serving ads. Never auto-enable after a date.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
function canServe(c, now = Date.now()) {
  return c.adsEnabled === true && c.siteApproved === true && c.cmpPublished === true &&
    Number.isFinite(Date.parse(c.privacyEffectiveAt)) && now >= Date.parse(c.privacyEffectiveAt);
}
function placement(publisher, slot, type) {
  if (!/^\d+$/.test(slot)) throw new Error('Invalid slot');
  const banner = type === 'rail' ? 'side' : 'bottom';
  // Keep unrequested units inert: an off-screen or hidden rail must not consume a bottom ad's push.
  return `<!--ADSENSE--><aside class="ls-ad ls-ad--${type}" aria-label="광고"><small>광고</small><div class="ls-ad-space"><template><ins class="adsbygoogle LETSUM_${banner}_banner" style="display:block;margin:0 auto" data-ad-client="${publisher}" data-ad-slot="${slot}"></ins></template></div></aside><!--/ADSENSE-->`;
}
function build(root, files) {
  const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'state/adsense.json')));
  if (!/^ca-pub-\d{16}$/.test(c.publisher)) throw new Error('Invalid AdSense publisher');
  if (c.adsEnabled && !canServe(c)) throw new Error('Approval, CMP and privacy notice gates must be complete before ads');
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/adsense.js'))).update(fs.readFileSync(path.join(root,'css/adsense.css'))).digest('hex').slice(0,10);
  for (const name of files) {
    const file = path.join(root,name); if (!fs.existsSync(file)) continue;
    let s = fs.readFileSync(file,'utf8').replace(/<!--ADSENSE-->[\s\S]*?<!--\/ADSENSE-->/g,'');
    if (c.verificationEnabled && name !== '404.html') s = s.replace('</head>', `<!--ADSENSE--><meta name="google-adsense-account" content="${c.publisher}"><!--/ADSENSE--></head>`);
    const slot = c.placements[name], sideSlot = (c.sidePlacements || {})[name];
    if (sideSlot && (!slot || !(name === 'guide.html' || /^(font|topics)\/[a-z0-9-]+\.html$/.test(name)))) throw new Error('Side placement requires an approved editorial page: ' + name);
    if (canServe(c) && slot) {
      // Preserve the centered 860/900px articles and the 1280px topic grid. The rail uses their outer gutter only.
      const railMinWidth = name.startsWith('topics/') ? 1760 : 1360;
      const railStyle = sideSlot ? `main.wrap{position:relative}.LETSUM_side_banner,.ls-ad--rail .ls-ad-space{width:160px;height:600px}.ls-ad--rail{display:none}@media(min-width:${railMinWidth}px){.ls-ad--rail{display:block}main.wrap{min-height:700px}}` : '';
      s = s.replace('</head>', `<!--ADSENSE--><link rel="stylesheet" href="/css/adsense.css?v=${hash}"><style>.LETSUM_bottom_banner,.ls-ad--bottom .ls-ad-space{width:320px;max-width:100%;height:100px}@media(min-width:500px){.LETSUM_bottom_banner,.ls-ad--bottom .ls-ad-space{width:468px;height:60px}}@media(min-width:800px){.LETSUM_bottom_banner,.ls-ad--bottom .ls-ad-space{width:728px;height:90px}}${railStyle}@media print{.ls-ad{display:none!important}}</style><script defer src="/js/adsense.js?v=${hash}"></script><!--/ADSENSE--></head>`);
      if (sideSlot) s = s.replace(/<main\b[^>]*>/, opening => opening + placement(c.publisher, sideSlot, 'rail'));
      s = s.replace('</main>', placement(c.publisher, slot, 'bottom') + '</main>');
    }
    fs.writeFileSync(file,s);
  }
  console.log(`AdSense verification ${c.verificationEnabled ? 'on' : 'off'}; serving ${canServe(c) ? 'on' : 'off'}`);
}
module.exports = {canServe,build};
