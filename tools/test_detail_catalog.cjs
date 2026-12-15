// Check initial render data, optional full list and shared UI against the actual source catalogs.
const fs = require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert = require('node:assert/strict');
const root = path.join(__dirname,'..','html');
const read = rel => fs.readFileSync(path.join(root,rel),'utf8');
const common = read('js/detail-data.js');
const hash = source => require('node:crypto').createHash('sha256').update(source).digest('hex').slice(0,10);
const short = hash(common);
const editorial = require('./font_editorial.cjs');
const descriptions = editorial(['ko','en','db'].flatMap(l => JSON.parse(read('data/detail-catalog-'+l+'.json'))));
assert(!/ADMIN_ACCOUNT|pwHash/.test(common));
for(const lang of ['ko','en','db']){
  const source = read('js/data.js') + (lang==='ko' ? '' : '\n'+read('js/data_'+lang+'.js'));
  const data=read('data/detail-catalog-'+lang+'.json');
  const rows=JSON.parse(data),ids=new Set(rows.map(f=>f.id));
  const page = id=>read('font/'+id+'.html');
  function extract(html) {
    return html.split('id="detailPreviewData">')[1].split('</script>')[0];
  }
  const ctx = {window:{LS_LANG:lang},document:{getElementById:()=>({textContent:extract(page(rows[0].id))})}};
  const ui = '\nJSON.stringify([LICENSE_CATS,LICENSE_INFO,SAMPLE_LINES,TEXT_PRESETS,COLLECTIONS,WIZARD_NEEDS,ALTERNATIVES]);';
  const original = vm.createContext({...ctx});
  assert.equal(vm.runInNewContext(common+ui,ctx),vm.runInContext(source+ui,original));
  assert.equal(vm.runInContext('JSON.stringify(FONTS)',original),data);
  assert.equal(vm.runInNewContext(common+'\nDETAIL_CATALOG;',{...ctx}),'/data/detail-catalog-'+lang+'.json?v='+hash(data));
  for(const f of rows) {
    const html=page(f.id);
    assert(html.includes('src="/js/detail-data.js?v='+short+'" defer'),f.id);
    assert(!/src="\/js\/data(?:_en|_db)?\.js/.test(html),f.id);
    const {fonts}=JSON.parse(extract(html));
    assert.equal(fonts[0].id,f.id);
    assert.deepEqual({...fonts[0],desc:f.desc},f);
    assert.equal(fonts[0].desc,descriptions[f.id],f.id);
    assert(fonts.length<=4 && new Set(fonts.map(x=>x.id)).size===fonts.length && fonts.every(x=>ids.has(x.id)),f.id);
  }
  console.log(lang, rows.length,'full',Buffer.byteLength(source),'detail common',Buffer.byteLength(common));
}
