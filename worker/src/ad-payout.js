// Admin-only account totals. No raw payment records, credentials or account IDs.
const PREFIX = 'ad-payout:USD:', LIMIT = 1024, DAY = 86400000;
const fields = ['fetched', 'currency', 'date', 'balance', 'monthToDate', 'rollingTotal', 'reportedDays'];
const kstDate = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
const money = value => Number.isFinite(value) && Math.abs(value) < 1e9;

function validSnapshot(record, now) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== fields.length || !fields.every(key => Object.hasOwn(record, key))) return false;
  const {fetched, currency, date, balance, monthToDate, rollingTotal, reportedDays} = record;
  if (currency !== 'USD' || !Number.isSafeInteger(fetched) || fetched <= 0 || fetched > now + 300000 ||
      date !== kstDate(fetched) || !money(balance) || Math.round(balance * 100) / 100 !== balance ||
      !Number.isInteger(reportedDays) || reportedDays < 0 || reportedDays > 30 ||
      (reportedDays === 0 ? rollingTotal !== null : !money(rollingTotal))) return false;
  // The month through yesterday is always a subset of the last 30 closed days.
  const elapsed = Number(date.slice(-2)) - 1;
  if (elapsed === 0) return monthToDate === 0;
  return monthToDate === null ? reportedDays <= 30 - elapsed : reportedDays > 0 && money(monthToDate);
}

export async function adPayout(req, url, db, json, bad) {
  if (url.origin !== 'https://letsum.app') return bad('렛섬에서만 사용할 수 있습니다.', 403);
  const now = Date.now(), today = kstDate(now), first = kstDate(now - 399 * DAY);
  const statements = [];
  if (req.method === 'POST') {
    if (req.headers.get('origin') !== url.origin) return bad('렛섬 관리자 화면에서 저장해 주세요.', 403);
    if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return bad('JSON만 받습니다.', 415);
    if (Number(req.headers.get('content-length')) > LIMIT) return bad('잔액 자료가 너무 큽니다.', 413);
    const source = await req.text();
    if (source.length > LIMIT) return bad('잔액 자료가 너무 큽니다.', 413);
    let record;
    try { record = JSON.parse(source); } catch { return bad('입력 형식을 확인해 주세요.'); }
    if (!validSnapshot(record, now)) return bad('미지급 잔액과 기간별 USD 집계를 확인해 주세요.');
    if (record.date !== today) {
      return bad('기기 시각을 확인하고 오늘의 잔액을 다시 조회해 주세요.');
    }
    statements.push(
      db.prepare(`INSERT INTO settings (key, data, updated) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated = excluded.updated
        WHERE excluded.updated > settings.updated`)
        .bind(PREFIX + today, JSON.stringify(record), record.fetched),
      db.prepare('DELETE FROM settings WHERE key >= ? AND key < ?').bind(PREFIX, PREFIX + first)
    );
  } else if (req.method !== 'GET') {
    return bad('허용되지 않은 요청입니다.', 405);
  }
  statements.push(db.prepare('SELECT key, data, updated FROM settings WHERE key BETWEEN ? AND ? ORDER BY key')
    .bind(PREFIX + first, PREFIX + today));
  const {results} = (await db.batch(statements)).at(-1);
  const snapshots = results.map(row => {
    const snapshot = JSON.parse(row.data);
    if (!validSnapshot(snapshot, now) || PREFIX + snapshot.date !== row.key || snapshot.fetched !== row.updated) {
      throw new Error('미지급 잔액 기록을 확인할 수 없습니다.');
    }
    return snapshot;
  });
  return json({snapshots});
}
