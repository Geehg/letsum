// Loaded only by the gated build, on explicitly allowed editorial pages.
(() => {
  'use strict';
  if (location.hostname !== 'letsum.app' || location.search || location.hash || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  const placements = Array.from(document.querySelectorAll('.ls-ad'));
  if (!placements.length) return;
  const started = new Set();
  let scriptStarted = false;
  function fits(placement) {
    const space = placement.querySelector('.ls-ad-space');
    if (!space) return false;
    const rect = space.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    if (placement.classList.contains('ls-ad--rail')) {
      const article = placement.closest('main').getBoundingClientRect();
      // A second guard protects against future wider content, scrollbar width and browser zoom.
      if (rect.left < article.right + 24 || rect.right > document.documentElement.clientWidth - 24) return false;
    }
    return rect.bottom > -300 && rect.top < window.innerHeight + 300;
  }
  function start(placement) {
    if (started.has(placement) || !fits(placement)) return;
    const template = placement.querySelector('template');
    if (!template) return;
    const unit = template.content.firstElementChild.cloneNode(true);
    template.replaceWith(unit);
    started.add(placement);
    if (!scriptStarted) {
      scriptStarted = true;
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + unit.dataset.adClient;
      // Google's published CMP handles applicable consent; no homemade consent bypass.
      document.head.appendChild(script);
    }
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) start(entry.target);
        if (started.has(entry.target)) observer.unobserve(entry.target);
      }
    }, {rootMargin:'300px'});
    placements.forEach(placement => observer.observe(placement));
  } else {
    placements.forEach(start);
    window.addEventListener('scroll', () => placements.forEach(start), {passive:true});
  }
  // Revealing a previously hidden rail can request it once; resizing never refreshes an existing ad.
  window.addEventListener('resize', () => placements.forEach(start), {passive:true});
})();
