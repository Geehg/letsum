// Review verification is independent of serving ads. Never auto-enable after a date.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
function canServe(c, now = Date.now()) {
  return c.adsEnabled === true && c.siteApproved === true && c.cmpPublished === true &&
    Number.isFinite(Date.parse(c.privacyEffectiveAt)) && now >= Date.parse(c.privacyEffectiveAt);
}
function placement(publisher, slot, type, group) {
  if (!/^\d+$/.test(slot)) throw new Error('Invalid slot');
  const banner = type === 'rail' ? 'side' : 'bottom';
  // Keep unrequested units inert: an off-screen or hidden rail must not consume a bottom ad's push.
  return `<!--ADSENSE--><aside class="ls-ad ls-ad--${type}" aria-label="광고" data-page-group="${group}" hidden><small>광고</small><div class="ls-ad-space"><template><ins class="adsbygoogle LETSUM_${banner}_banner" style="display:block;margin:0 auto" data-ad-client="${publisher}" data-ad-slot="${slot}"></ins></template></div></aside><!--/ADSENSE-->`;
}
function build(root, files) {
  const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'state/adsense.json')));
  if (!/^ca-pub-\d{16}$/.test(c.publisher)) throw new Error('Invalid AdSense publisher');
  if (c.adsEnabled && !canServe(c)) throw new Error('Approval, CMP and privacy notice gates must be complete before ads');
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/adsense.js'))).update(fs.readFileSync(path.join(root,'css/adsense.css'))).update(fs.readFileSync(path.join(root,'js/ad-settings.js'))).digest('hex').slice(0,10);
  const feedHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'css/feed-ads.css'))).digest('hex').slice(0,10);
  const feeds={'index.html':'feedHome','en/index.html':'feedEnglish','dingbat/index.html':'feedDingbat',
    'multilingual/index.html':'feedMultilingual','logos/index.html':'feedLogos','mascots/index.html':'feedMascots'};
  for (const name of files) {
    const file = path.join(root,name); if (!fs.existsSync(file)) continue;
    let s = fs.readFileSync(file,'utf8').replace(/<!--ADSENSE-->[\s\S]*?<!--\/ADSENSE-->/g,'');
    if (c.verificationEnabled && name !== '404.html') s = s.replace('</head>', `<!--ADSENSE--><meta name="google-adsense-account" content="${c.publisher}"><!--/ADSENSE--></head>`);
    const directory = /^(logos|mascots)\/brands\/[a-z0-9-]+\/index\.html$/.exec(name)?.[1];
    const slot = c.placements[name] || (directory ? '4846262752' : null), sideSlot = (c.sidePlacements || {})[name] || (directory ? '5771110425' : null);
    const listing = {'index.html':'home','en/index.html':'english','multilingual/index.html':'multilingual'}[name];
    if (sideSlot && !listing && !directory && (!slot || !(name === 'guide.html' || /^(font|topics)\/[a-z0-9-]+\.html$/.test(name)))) throw new Error('Side placement requires an approved editorial page: ' + name);
    const feed=feeds[name];
    if (canServe(c) && (feed || slot || (listing && sideSlot))) {
      const group = directory || listing || ( name === 'guide.html' ? 'guide' : name.startsWith('topics/') ? 'topics' : 'fonts');
      const extra=feed?`<link rel="stylesheet" href="/css/feed-ads.css?v=${feedHash}">`:'';
      const attr=feed?' data-ls-feed="'+feed+'"':'';
      s = s.replace('</head>', `<!--ADSENSE--><link rel="stylesheet" href="/css/adsense.css?v=${hash}">${extra}<style>.ls-ad[hidden]{display:none!important}</style><script type="module" src="/js/adsense.js?v=${hash}"${attr}></script><!--/ADSENSE--></head>`);
      if (listing && sideSlot) {
        const anchor=group==='multilingual'?'<section class="wrap ml-directory" aria-label="다국어 폰트 찾기">':'<div class="wrap body">';
        if(!s.includes(anchor)) throw new Error('Listing ad requires the font-list wrapper');
        s=s.replace(anchor,anchor+placement(c.publisher,sideSlot,'rail',group));
      } else if (slot) {
        if (sideSlot) s = s.replace(/<main\b[^>]*>/, opening => opening + placement(c.publisher, sideSlot, 'rail', group));
        s = s.replace('</main>', placement(c.publisher, slot, 'bottom', group) + '</main>');
      }
    }
    fs.writeFileSync(file,s);
  }
  console.log(`AdSense verification ${c.verificationEnabled ? 'on' : 'off'}; serving ${canServe(c) ? 'on' : 'off'}`);
}
module.exports = {canServe,build};
