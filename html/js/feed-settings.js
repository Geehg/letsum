// Feed settings travel beside the v5 banner config. Cached banner clients validate
// the v5 object strictly and must continue to work throughout a rolling deploy.
export const FEED_UNITS = {
  feedHome:         {path:'/', label:'한글 폰트', slot:'7571696115'},
  feedEnglish:      {path:'/en/', label:'영문 폰트', slot:'2267398547'},
  feedMultilingual: {path:'/multilingual/', label:'다국어 폰트', slot:'8641235200'},
  feedDingbat:      {path:'/dingbat/', label:'딩벳&특수', slot:'9136059221'},
  feedLogos:        {path:'/logos/', label:'로고', slot:'5792931773'},
  feedMascots:      {path:'/mascots/', label:'캐릭터', slot:'3166768434'}
};
export const FEED_LAYOUT = '-6t+ed+2i-1n-4w';
export const FEED_KEYS = Object.keys(FEED_UNITS);
export function feedDefaults(){
  return {enabled:true,interval:8,placements:Object.fromEntries(FEED_KEYS.map(key=>
    [key,{enabled:true,desktop:true,mobile:true,slot:FEED_UNITS[key].slot}]))};
}
function exact(value,keys){
  if(!value || typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length ||
     !keys.every(key=>Object.hasOwn(value,key))) throw new Error('인피드 광고 설정 항목을 확인해 주세요.');
}
export function normalizeFeed(input){
  exact(input,['enabled','interval','placements']);
  exact(input.placements,FEED_KEYS);
  if(typeof input.enabled!=='boolean'||!Number.isInteger(input.interval)||input.interval<4||input.interval>100)
    throw new Error('인피드 광고 간격은 4~100 사이의 정수로 입력해 주세요.');
  const result=feedDefaults();
  result.enabled=input.enabled;
  result.interval=input.interval;
  for(const key of FEED_KEYS){
    const p=input.placements[key];
    exact(p,['enabled','desktop','mobile','slot']);
    if(typeof p.slot!=='string'||!/^\d{10}$/.test(p.slot)) throw new Error('인피드 광고 단위 ID는 숫자 10자리입니다.');
    result.placements[key].slot=p.slot;
    for(const flag of ['enabled','desktop','mobile']){
      if(typeof p[flag]!=='boolean')throw new Error('인피드 광고 사용 여부를 확인해 주세요.');
      result.placements[key][flag]=p[flag];
    }
  }
  return result;
}
