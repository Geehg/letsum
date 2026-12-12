#!/usr/bin/env node
// Run after build_pages.js. Check both the static fallback and the browser's shared renderer.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..", "html");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const ctx = vm.createContext({});
for (const name of ["data", "data_en", "data_db"]) vm.runInContext(read("js/" + name + ".js"), ctx);
const { fonts, cats, condition, table } = vm.runInContext(
  "({fonts:[...FONTS,...FONTS_EN,...FONTS_DB],cats:LICENSE_CATS,condition:licenseCondition,table:licenseTable})", ctx);
const esc = text => String(text).replace(/[&<>"']/g, m => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const dictionary = JSON.parse(read("js/ui-language-en.json"));
let affected = 0, count = 0;
for (const font of fonts) {
  const html = read("font/" + font.id + ".html");
  const markup = table(font, esc);
  assert(html.includes(markup), "Stale usage table: " + font.id);
  const rows = cats.filter(c => font.matrix[c.key] === "cond");
  if (rows.length) {
    affected++;
    assert(markup.includes('class="usage-sources"'), "Missing license source: " + font.id);
  }
  assert.equal((markup.match(/class="st-cond"/g) || []).length, rows.length);
  for (const {key} of cats) {
    const rule = condition(font, key);
    if (font.matrix[key] !== "cond") {
      assert.equal(rule, null);
      continue;
    }
    count++;
    const id = font.id + "/" + key;
    assert(rule && rule.label && rule.label !== "조건부" && rule.reason.length > 12, id);
    for (const text of [rule.label, rule.reason]) {
      assert(markup.includes(esc(text)), id);
      assert(dictionary[text], "Missing en translation: " + text);
    }
  }
}
const jgh = fonts.filter(f => f.license === "장곡고 우리마을 나눔폰트 이용조건");
assert(jgh.length >= 3);
for (const f of jgh) {
  assert.match(condition(f, "embed").reason, /앱·게임·전자책.*장곡고등학교.*허가/);
  assert.match(condition(f, "web").reason, /이미지.*웹폰트.*확인/);
  assert.match(condition(f, "bici").reason, /상표.*확인/);
  assert.match(condition(f, "package").reason, /포장.*확인/);
  assert.match(table(f, esc), /janggok-h\.goesh\.kr.*daonfont\.com/);
}
for (const [license, key, label] of [
  ["온글잎 무료폰트 이용조건", "ofl", "원본만 배포"],
  ["여기어때 잘난체 라이선스", "bici", "상표 등록 금지"],
  ["GS혜자로운체 이용조건", "embed", "웹폰트만"],
  ["어비폰트 무료 배포 라이선스", "ofl", "수정본 확인"],
  ["귀염발랄체 이용조건", "video", "출처 표시"]
]) assert.equal(condition(fonts.find(f => f.license === license), key).label, label);
for (const {key} of cats) {
  const rule = condition({license:"unknown",matrix:{[key]:"cond"}}, key);
  assert.match(rule.reason, /배포처에 확인/);
}
assert.match(condition({...jgh[0], licenseNote:"individual terms"}, "embed").reason, /배포처에 확인/);
console.log(`Checked ${fonts.length} pages, ${affected} with conditions, ${count} actionable rows.`);
