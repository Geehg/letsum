// node tools/test_font_editorial.cjs [repository root]
const assert = require('node:assert/strict');
const path = require('node:path');
const build = require('./font_editorial.cjs');
const metrics = require('./state/font_measures.json');
const fonts = build.readCatalog(process.argv[2] || path.resolve(__dirname, '..'));
const jobs = build.plans(fonts);
const result = build(fonts);
assert.deepEqual(result, build([...fonts].reverse()));
assert.equal(Object.keys(result).length, fonts.length);
const originals = new Map(), uses = new Set(), rendered = new Set();
let count = 0;
for (const f of fonts) {
  const desc = result[f.id];
  assert.ok(desc && !desc.includes('undefined') && !desc.includes('NaNpx'), f.id);
  if (!f.id.startsWith('e-flow-')) assert.ok(desc.startsWith(f.desc), f.id);
  originals.set(f.desc, (originals.get(f.desc) || 0) + 1);
  assert.ok(!rendered.has(desc), 'Duplicate introduction for ' + f.id);
  rendered.add(desc);
  const job = jobs.get(f.id);
  if (!job) continue;
  assert.ok(desc.includes(job.hint) && desc.includes(job.phrase), f.id);
  const use = JSON.stringify([f.desc, job.phrase]);
  assert.ok(!uses.has(use), 'Same source copy and example for ' + f.id);
  uses.add(use);
  if (!metrics[f.id]) continue;
  const [signature, w, width, height] = metrics[f.id];
  assert.ok(job.weights.some(([weight, digest])=>weight === w && signature === digest), 'Stale metrics for ' + f.id);
  assert.ok(width > 0 && height > 0 && desc.includes(width + 'px') && desc.includes(height + 'px'), f.id);
  count++;
}
// A new source must not inherit cached numbers from a different file.
const original = fonts.find(f=>f.id === 'nanum-gothic');
const changed = {...original, webfont:{[metrics[original.id][1]]:'replacement.woff2'}};
assert.ok(!build([changed])[changed.id].includes('한 줄 폭은 약'));
assert.ok(result['e-clicker-script'].includes('With love, Lucy'));
assert.ok(result['k-intendard'].includes('등호'));
assert.ok(result['k-caskoding'].includes('IO_01.log'));
assert.ok(result['k-busan-dandi-gothic'].includes('부산역 2번 출구'));
const formerlyRepeated = [...originals.values()].filter(n=>n>1).reduce((a,b)=>a+b, 0);
console.log({fonts:fonts.length, formerlyRepeated, unique:rendered.size, measured:count});
