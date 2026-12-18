// Mounted behind admin authorization. Persist only per-site daily USD totals.
// Visits stay in traffic, whose 400-day lifetime follows the site's privacy notice.
const START = '2026-12-05', LETSUM = 'letsum.app', TISTORY = 'tistory.com';
const prefix = site => 'ad-outlook:' + site + ':USD:';
const DAY = 86400000, LIMIT = 32768;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const kst = ms => ms + 9 * 3600000;
const fields = ['site', 'currency', 'zone', 'fetched', 'days'];
const metrics = ['date', 'earnings', 'impressions', 'clicks'];
const exact = (v, names) => !!v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === names.length && names.every(k => Object.hasOwn(v, k));
const count = n => Number.isSafeInteger(n) && n >= 0;
function validRow(row, end) {
  if (!exact(row, metrics)) return false;
  const {date, earnings, impressions, clicks} = row;
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= START && date <= end &&
    Number.isFinite(Date.parse(date)) && iso(Date.parse(date)) === date &&
    Number.isFinite(earnings) && Math.abs(earnings) < 1e9 && count(impressions) && count(clicks);
}

export async function adOutlook(req, url, db, json, bad) {
  if (url.origin !== 'https://letsum.app') return bad('렛섬에서만 사용할 수 있습니다.', 403);
  const now = Date.now(), end = iso(kst(now) - DAY), statements = [];
  if (req.method === 'POST') {
    if (req.headers.get('origin') !== url.origin) return bad('렛섬 관리자 화면에서 저장해 주세요.', 403);
    if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return bad('JSON만 받습니다.', 415);
    if (Number(req.headers.get('content-length')) > LIMIT) return bad('일별 자료가 너무 큽니다.', 413);
    const source = await req.text();
    if (source.length > LIMIT) return bad('일별 자료가 너무 큽니다.', 413);
    let body;
    try { body = JSON.parse(source); } catch { return bad('입력 형식을 확인해 주세요.'); }
    if (!exact(body, fields) || ![LETSUM, TISTORY].includes(body.site) || body.currency !== 'USD' ||
        body.zone !== 'Asia/Seoul' || !Array.isArray(body.days) || body.days.length > 190) {
      return bad('렛섬 또는 티스토리의 한국 시간 기준 일별 USD 집계를 최대 190일까지 저장할 수 있습니다.');
    }
    const {fetched, days} = body;
    if (!Number.isSafeInteger(fetched) || fetched < now - DAY || fetched > now + 300000) {
      return bad('기기 시각을 확인하고 보고서를 다시 조회해 주세요.');
    }
    const closed = iso(kst(Math.min(fetched, now)) - DAY);
    if (!days.every(row => validRow(row, closed)) || new Set(days.map(row => row.date)).size !== days.length) {
      return bad('마감된 날짜별 수익과 노출수, 클릭수를 확인해 주세요.');
    }
    // One statement for the whole report. Absent days and older responses cannot
    // clear a newer day. A newer correction can replace it, including with zero.
    if (days.length) statements.push(db.prepare(`
      INSERT INTO settings (key, data, updated)
      SELECT ? || json_extract(value, '$.date'), value, ? FROM json_each(?) WHERE 1
      ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated = excluded.updated
      WHERE excluded.updated > settings.updated
    `).bind(prefix(body.site), fetched, JSON.stringify(days)));
  } else if (req.method !== 'GET') {
    return bad('허용되지 않은 요청입니다.', 405);
  }

  const from = iso(kst(now) - 400 * DAY);
  const select = site => db.prepare('SELECT key, data, updated FROM settings WHERE key BETWEEN ? AND ?')
    .bind(prefix(site) + START, prefix(site) + end);
  statements.push(
    select(LETSUM), select(TISTORY),
    db.prepare("SELECT day, dim, SUM(n) n FROM traffic WHERE dim IN ('visit', 'pv') AND day BETWEEN ? AND ? GROUP BY day, dim")
      .bind(from < START ? START : from, end)
  );
  const [letsum, tistory, traffic] = (await db.batch(statements)).slice(-3);
  return json({
    ...dailySeries(LETSUM, end, letsum.results, traffic.results),
    tistory:dailySeries(TISTORY, end, tistory.results)
  });
}

function dailySeries(site, end, ads, traffic = []) {
  const calendar = new Map();
  const last = Date.parse(end);
  for (let ms = Date.parse(START); ms <= last; ms += DAY) {
    const date = iso(ms);
    calendar.set(date, {date, visits:null, views:null, earnings:null, impressions:null, clicks:null});
  }
  let updated = null;
  for (const row of ads) {
    const result = JSON.parse(row.data);
    if (!validRow(result, end) || prefix(site) + result.date !== row.key || !count(row.updated)) {
      throw new Error('일별 수익 기록을 확인할 수 없습니다.');
    }
    Object.assign(calendar.get(result.date), result);
    updated = Math.max(updated || 0, row.updated);
  }
  for (const {day, dim, n} of traffic) {
    if (calendar.has(day)) calendar.get(day)[dim === 'visit' ? 'visits' : 'views'] = n;
  }
  return {days:[...calendar.values()], updated};
}
