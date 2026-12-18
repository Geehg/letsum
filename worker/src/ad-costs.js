// One manually entered daily total per currency. No Google reports or tokens in D1.
// Called only after the existing admin authorization and JSON origin checks.
const prefix = currency => 'ad-cost:letsum.app:' + currency + ':';
const validCurrency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value) &&
  Intl.supportedValuesOf('currency').includes(value);
function validDay(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
// Preserve the decimal string. A full 366-day sum in ten-thousandths fits in a safe integer.
const validAmount = value => typeof value === 'string' && /^(0|[1-9]\d{0,8})(\.\d{1,4})?$/.test(value);
const fields = ['currency', 'date', 'amount', 'updated'];

export async function adCosts(req, url, db, json, bad) {
  if (url.origin !== 'https://letsum.app') return bad('렛섬에서만 사용할 수 있습니다.', 403);
  if (req.method === 'GET') {
    const q = url.searchParams, currency = q.get('currency'), start = q.get('start'), end = q.get('end');
    if (!validCurrency(currency) || !validDay(start) || !validDay(end) ||
        end < start || Date.parse(end) - Date.parse(start) > 365 * 86400000) {
      return bad('운영비 통화와 조회 기간을 확인해 주세요. 최대 366일까지 조회할 수 있습니다.');
    }
    const key = prefix(currency);
    const {results} = await db.prepare('SELECT key, data, updated FROM settings WHERE key BETWEEN ? AND ? ORDER BY key')
      .bind(key + start, key + end).all();
    const items = results.map(row => {
      const date = row.key.slice(key.length), amount = JSON.parse(row.data);
      if (!validDay(date) || !validAmount(amount) || !Number.isSafeInteger(row.updated) || row.updated <= 0) {
        throw new Error('운영비 기록을 확인할 수 없습니다.');
      }
      return {date, amount, updated: row.updated};
    });
    return json({items});
  }
  if (req.method !== 'POST') return bad('허용되지 않은 요청입니다.', 405);
  if (req.headers.get('origin') !== url.origin) return bad('렛섬 관리자 화면에서 저장해 주세요.', 403);
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return bad('JSON만 받습니다.', 415);
  if (Number(req.headers.get('content-length')) > 1024) return bad('운영비 입력값이 너무 큽니다.', 413);
  const source = await req.text();
  if (source.length > 1024) return bad('운영비 입력값이 너무 큽니다.', 413);
  let body;
  try { body = JSON.parse(source); } catch { return bad('입력 형식을 확인해 주세요.'); }
  if (!body || Object.keys(body).length !== fields.length || !fields.every(name => Object.hasOwn(body, name))) {
    return bad('날짜, 통화, 운영비, 변경 버전을 확인해 주세요.');
  }
  const {currency, date, amount, updated} = body;
  if (!validCurrency(currency) || !validDay(date) || !Number.isSafeInteger(updated) || updated < 0 ||
      updated >= Number.MAX_SAFE_INTEGER || (amount === null && updated === 0)) {
    return bad('운영비를 저장할 날짜와 통화, 변경 버전을 확인해 주세요.');
  }
  if (amount !== null && !validAmount(amount)) return bad('운영비는 정수 9자리, 소수 4자리 이내의 0 이상 금액으로 입력해 주세요.');

  const key = prefix(currency) + date, next = Math.max(Date.now(), updated + 1);
  let stmt;
  if (amount === null) {
    stmt = db.prepare('DELETE FROM settings WHERE key = ? AND updated = ?').bind(key, updated);
  } else if (updated === 0) {
    stmt = db.prepare('INSERT INTO settings (key,data,updated) VALUES (?,?,?) ON CONFLICT(key) DO NOTHING')
      .bind(key, JSON.stringify(amount), next);
  } else {
    stmt = db.prepare('UPDATE settings SET data = ?, updated = ? WHERE key = ? AND updated = ?')
      .bind(JSON.stringify(amount), next, key, updated);
  }
  const result = await stmt.run();
  if (result.meta.changes !== 1) return bad('다른 창에서 운영비가 변경됐습니다. 다시 조회한 뒤 저장해 주세요.', 409);
  return json({item: amount === null ? null : {date, amount, updated: next}});
}
