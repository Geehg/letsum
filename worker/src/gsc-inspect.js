// Read-only URL Inspection. Use only after admin authentication.
const prefix = "https://letsum.app/";
const allowed = /^https:\/\/letsum\.app\/(?:font\/[A-Za-z0-9_-]+\.html|(?:logos|mascots)\/brands\/[A-Za-z0-9_-]+\/)$/;
export async function inspectDetails(payload, env, getToken, fetcher = fetch) {
  const urls = payload?.urls;
  if (!Array.isArray(urls) || !urls.length || urls.length > 30 ||
      urls.some(u => typeof u !== "string" || u.length > 320 || !allowed.test(u)) ||
      new Set(urls).size !== urls.length) return {error:"렛섬 상세 URL을 중복 없이 1~30개 입력하세요."};
  if (!env.GSC_SA || (env.GSC_SITE && env.GSC_SITE !== prefix)) return {error:"서치콘솔 속성 설정을 확인하세요."};
  let token;
  try { token = await getToken(JSON.parse(env.GSC_SA), "https://www.googleapis.com/auth/webmasters.readonly"); }
  catch { return {error:"서치콘솔 읽기 인증 실패"}; }
  const rows = [];
  let stop = "";
  async function check(url) {
    try {
      const resp = await fetcher("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
        method:"POST", redirect:"manual", headers:{authorization:"Bearer " + token,"content-type":"application/json"},
        body:JSON.stringify({inspectionUrl:url, siteUrl:prefix, languageCode:"ko-KR"})
      });
      if (!resp.ok) {
        const problem = await resp.json().catch(()=>({}));
        const quota = resp.status === 429 || /quota|rateLimit|dailyLimit/i.test(JSON.stringify(problem));
        stop = quota ? "검사 할당량 제한" : "Google 검사 실패 " + resp.status;
        return;
      }
      const r = (await resp.json()).inspectionResult?.indexStatusResult;
      if (!r?.verdict) { stop = "색인 판정 없음"; return; }
      const row = {url, checked:new Date().toISOString()};
      for (const k of ["verdict","coverageState","robotsTxtState","indexingState","pageFetchState","lastCrawlTime","googleCanonical","userCanonical"])
        if (typeof r[k] === "string") row[k] = r[k];
      rows.push(row);
    } catch { stop = "Google 검사 연결 오류"; }
  }
  // Keep below the free plan subrequest and concurrent connection limits.
  for (let n=0; n<urls.length && !stop; n+=5) await Promise.all(urls.slice(n,n+5).map(check));
  return {rows,stop};
}

