// Node 20+ and jsdom 26. Run with node --test tools/test_scanner_report.cjs.
// No network: exercise the scanner page, worker and PSD parser with in-memory documents.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const {writePsd} = require('../html/js/vendor/extractor/ag-psd.min.js');
const read = file => fs.readFileSync(path.join(__dirname,'../html',file.split('?')[0]),'utf8');

function psd(name,fonts) {
  const children = fonts.map(font => ({
    name:'private layer name', text:{text:'private body',style:{font:{name:font},fontSize:12}}
  }));
  return new File([writePsd({width:32,height:32,children})],name);
}

function scanner(t, {fail='', edit=()=>{}}={}) {
  const {window:w} = new JSDOM(read('font-extractor.html'), {
    url:'http://localhost/font-extractor.html', runScripts:'outside-only'
  });
  t.after(()=>w.close());
  const doc=w.document, requests=[];
  let blob, filename;
  w.fetch=async url=>{
    const file=url.split('?')[0];
    requests.push(file);
    if (file===fail) return {ok:false};
    const data=JSON.parse(read(file));
    edit(file,data);
    return {ok:true,json:async()=>data};
  };
  w.Worker=class {
    constructor(src) {
      const ctx=vm.createContext({TextDecoder,TextEncoder,postMessage:data=>this.onmessage({data})});
      ctx.self=ctx;
      ctx.importScripts=file=>vm.runInContext(read('js/'+file),ctx);
      vm.runInContext(read(src),ctx);
      this.postMessage=data=>ctx.onmessage({data});
    }
    terminate() {}
  };
  w.Blob=Blob;
  w.URL.createObjectURL=value=>{blob=value;return 'blob:test';};
  w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
  for (const script of ['image-font-local','font-extractor']) w.eval(read('js/'+script+'.js'));
  const button=doc.querySelector('#download-report');
  const picker=doc.querySelector('[data-format="psd"] input');
  return {
    doc,button,requests,
    async scan(...files) {
      Object.defineProperty(picker,'files',{value:files,configurable:true});
      picker.dispatchEvent(new w.Event('change'));
      assert.equal(button.disabled,true);
      for (let n=0;picker.disabled && n<100;n++) await new Promise(r=>setImmediate(r));
      assert.equal(picker.disabled,false);
      assert.match(doc.querySelector('#status').textContent,/분석 완료/);
    },
    async save(expected) {
      assert.equal(button.disabled,false);
      button.click();
      assert.equal(filename,expected);
      assert.equal(blob.type,'text/html;charset=utf-8');
      const html=await blob.text();
      const report=new JSDOM(html);
      t.after(()=>report.window.close());
      const result=report.window.document;
      assert.equal(result.querySelector('meta[charset]').getAttribute('charset'),'utf-8');
      assert.equal(result.querySelector('script,img,iframe,link,input,object'),null);
      assert.doesNotMatch(html,/private body|private layer name|localhost/);
      for(const a of result.links) {
        assert.match(a.getAttribute('href'),/^https:\/\//);
        assert.equal(a.rel,'noopener noreferrer');
      }
      return result;
    }
  };
}

test('PSD names, 24 layers, free and Adobe families, standalone report and reset', async t=>{
  const app=scanner(t);
  const names=Array(24).fill('Cafe24DanjunghaeOTF');
  names[1]='Cafe24DanjunghaeTTF-Regular';
  names[2]='Cafe24Danjunghae-BoldOTF';
  names[3]='Cafe24DangdanghaeOTF';
  names[4]='DunkelSerif-Condensed';
  names[23]='DunkelSerif-Expanded';
  await app.scan(psd('표지.psd',names));
  assert.equal(app.doc.querySelector('#download-fonts').disabled,true);
  const report=await app.save('표지-fonts.html');
  const articles=[...report.querySelectorAll('article')];
  assert.equal(articles.length,3);
  const cafe=articles.find(a=>a.querySelector('h3').textContent==='카페24 단정해');
  assert.match(cafe.textContent,/Cafe24DanjunghaeOTF/);
  assert.match(cafe.textContent,/문자 레이어 23/);
  assert.deepEqual([...cafe.querySelectorAll('a')].map(a=>a.href),
    ['https://letsum.app/font/k-cafe24-danjunghae.html','https://fonts.cafe24.com/']);
  const adobe=articles.find(a=>a.textContent.includes('둥켈세리프'));
  assert.match(adobe.closest('section').querySelector('h2').textContent,/Adobe Fonts/);
  assert.match(adobe.textContent,/DunkelSerif-Expanded · 문자 레이어 24/);
  assert.ok(adobe.querySelector('a[href="https://fonts.adobe.com/fonts/dunkel-serif"]'));
  assert.ok(app.doc.querySelector('#groups a[href="https://fonts.adobe.com/fonts/dunkel-serif"]'));
  assert.ok(adobe.querySelector('a[href^="https://helpx.adobe.com/"]'));
  assert.ok(app.requests.every(p=>p.startsWith('/data/')));
  app.doc.querySelector('#clear-files').click();
  assert.equal(app.button.disabled,true);
  assert.equal(app.doc.querySelector('#results').hidden,true);
});

test('multiple files retain original references, escape names and exclude ZIP alternatives', async t=>{
  const app=scanner(t);
  await app.scan(psd('<img src=x>.psd',['DunkelSerif-Expanded','<script>bad</script>','MalgunGothic']),
    psd('B.psd',['둥켈세리프','KakaoBigSans-Bold','Pretendard-Regular']),new File(['invalid'],'C.psd'));
  const choice=app.doc.querySelector('#groups input[type=checkbox]:not(:disabled)');
  assert.ok(choice);
  choice.click();
  const report=await app.save('LETSUM-fonts.html');
  assert.equal(report.querySelectorAll('article').length,5);
  assert.match(report.body.textContent,/<img src=x>\.psd/);
  assert.match(report.body.textContent,/<script>bad<\/script>/);
  assert.match(report.querySelector('header').textContent,/C.psd · PSD/);
  assert.ok(report.querySelector('a[href^="https://letsum.app/index.html?q="]'));
  const matching=url=>report.querySelector('a[href$="'+url+'"]').closest('section').querySelector('h2').textContent;
  assert.match(matching('kakao-big-sans'),/무료/);
  assert.match(matching('malgun-gothic'),/번들/);
  assert.match(report.querySelector('a[href$="dunkel-serif"]').closest('article').textContent,/B.psd/);
  await app.scan(new File(['invalid'],'broken.psd'));
  assert.equal(app.button.disabled,true);
});

test('a failed Adobe list leaves local matching and HTML export available', async t=>{
  const app=scanner(t,{fail:'/data/adobe-fonts-ko.json'});
  await app.scan(psd('test.psd',['카페24 단정해 OTF','DunkelSerif-Expanded']));
  assert.match(app.doc.querySelector('#status').textContent,/Adobe Fonts/);
  const report=await app.save('test-fonts.html');
  assert.match(report.body.textContent,/카페24 단정해/);
  assert.equal(report.querySelector('a[href$="dunkel-serif"]'),null);
});

test('all reviewed Adobe family links survive the PSD scan and export',async t=>{
  const app=scanner(t);
  const {families}=JSON.parse(read('data/adobe-fonts-ko.json'));
  const names=Object.values(families).map(aliases=>aliases[0]);
  await app.scan(psd('families.psd',names));
  const report=await app.save('families-fonts.html');
  const urls=new Set([...report.links].map(link=>link.href));
  for (const slug of Object.keys(families)) {
    assert.match(slug,/^[a-z0-9-]+$/);
    assert.ok(urls.has('https://fonts.adobe.com/fonts/'+slug),slug);
  }
});

test('all Cafe24 catalogue families keep their own identity with a format suffix',async t=>{
  const app=scanner(t);
  const fonts=JSON.parse(read('data/extractor-catalog.json')).fonts.filter(f=>f.id.startsWith('k-cafe24-'));
  await app.scan(psd('cafe.psd',fonts.flatMap(f=>[f.aliases[0]+'OTF',f.aliases[0]+'TTF'])));
  const report=await app.save('cafe-fonts.html');
  const urls=new Set([...report.links].map(link=>link.href));
  assert.equal(report.querySelectorAll('article').length,fonts.length);
  for (const font of fonts) assert.ok(urls.has('https://letsum.app'+font.detail),font.name);
});

test('exact names win and ambiguous or restricted aliases cannot imply free use', async t=>{
  const app=scanner(t,{edit:(file,data)=>{
    if (!file.endsWith('extractor-catalog.json')) return;
    data.fonts.push({id:'one',name:'NameOTF',verified:true,source:'javascript:alert(1)'},
      {id:'two',name:'Name',verified:true},{id:'a',name:'Same',verified:true},
      {id:'b',name:'Same',verified:true},{id:'restricted',name:'Strict',exactOnly:true,verified:true});
    for (const font of data.fonts) font.aliases ||= [];
  }});
  await app.scan(psd('exact.psd',['NameOTF','SameTTF','StrictOTF','DunkelSerif-WrongStyle']));
  const report=await app.save('exact-fonts.html');
  assert.equal(report.querySelector('h3').textContent,'NameOTF');
  assert.match(report.body.textContent,/같은 이름/);
  assert.equal(report.querySelector('a[href$="dunkel-serif"]'),null);
  assert.match(report.querySelector('section:last-of-type h2').textContent,/확인 필요 \(3\)/);
});
