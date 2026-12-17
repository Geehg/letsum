// These dedicated units are never used for the legacy menu IDs or side/bottom
// banners. Preserve the mapping for historical reports when stopping a test.
export const FEED_VARIANTS = [
  ['native', 8, '5524853366'],
  ['native',12, '8913434032'],
  ['native',16, '2240214476'],
  ['display', 8, '2100613671'],
  ['display',12, '7161368667'],
  ['display',16, '8600920338']
].map(([format,interval,slot])=>({
  id:format+interval, format, interval, slot,
  label:(format==='native'?'인피드':'반응형 디스플레이')+' · '+interval+'개'
}));

export function normalizeFeedMode(value) {
  if(value==='standard'||value==='compare'||FEED_VARIANTS.some(v=>v.id===value))return value;
  throw new Error('피드 광고 운영 방식을 확인해 주세요.');
}

export function checkReservedUnits(config,feed) {
  for(const p of [...Object.values(config.placements),...Object.values(feed.placements)]) {
    if(FEED_VARIANTS.some(v=>v.slot===p.slot))throw new Error('피드 비교 전용 ID는 다른 위치에서 사용할 수 없습니다.');
  }
}

// Choose once per document. No storage, persistent identifier or user targeting.
export function chooseFeedVariant(mode,random=Math.random) {
  if(mode==='compare')return FEED_VARIANTS[Math.floor(random()*FEED_VARIANTS.length)];
  return FEED_VARIANTS.find(v=>v.id===mode);
}
