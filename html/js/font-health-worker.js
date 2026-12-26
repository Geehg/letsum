// One disposable worker per batch. Read files sequentially, return only display metadata and issue codes.
'use strict';
const MB = 1024 * 1024;
const MAX_FONT = 64 * MB, MAX_TOTAL = 200 * MB, MAX_FILES = 24;
const fontExt = /\.(?:otf|ttf|woff2?|ttc|otc)$/i;
function check(ok, code) { if (!ok) throw new Error(code); }
function tag(d, i) { return String.fromCharCode(d.getUint8(i),d.getUint8(i+1),d.getUint8(i+2),d.getUint8(i+3)); }
function kind(d) {
  if (d.byteLength < 4) return '';
  if (d.getUint32(0) === 0x10000) return 'TTF';
  return ({true:'TTF', OTTO:'OTF', wOFF:'WOFF', wOF2:'WOFF2', ttcf:'TTC', 'PK\x03\x04':'ZIP', 'PK\x05\x06':'ZIP'})[tag(d,0)] || '';
}
function tableSum(d, head) {
  let sum = 0, i = 0;
  for (; i + 4 <= d.byteLength; i += 4) {
    if (!head || i !== 8) sum = (sum + d.getUint32(i)) >>> 0;
  }
  for (; i < d.byteLength; i++) sum = (sum + (d.getUint8(i) << (24 - 8*(i%4)))) >>> 0;
  return sum;
}
function namesOf(d) {
  const count = d.getUint16(2), start = d.getUint16(4);
  check(d.getUint16(0) <= 1 && 6+count*12 <= start && start <= d.byteLength, 'names');
  const best = new Map();
  const unicode = new TextDecoder('utf-16be', {fatal:true});
  let roman;
  for (let i=6; i<6+count*12; i+=12) {
    const platform=d.getUint16(i), enc=d.getUint16(i+2), lang=d.getUint16(i+4), id=d.getUint16(i+6);
    const len=d.getUint16(i+8), at=start+d.getUint16(i+10);
    check(at+len <= d.byteLength, 'names');
    if (![1,2,5,6,16,17].includes(id) || !len || len>1024) continue;
    if (platform!==0 && platform!==3 && !(platform===1 && enc===0)) continue;
    const locale = platform===3 && (lang & 1023)===18 ? 'ko'
      : platform===3 && (lang & 1023)===9 || platform===1 && lang===0 ? 'en' : 'other';
    if (best.has(locale+id)) continue;
    try {
      const decoder=platform===1 ? (roman ||= new TextDecoder('macintosh')) : unicode;
      const value=decoder.decode(new Uint8Array(d.buffer,d.byteOffset+at,len))
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,240);
      if (value) best.set(locale+id,value);
    } catch { /* A legacy name may use an unsupported encoding. Try the other records. */ }
  }
  const get = (...ids) => {
    for (const id of ids) for (const locale of ['ko','en','other']) {
      if (best.has(locale+id)) return best.get(locale+id);
    }
    return '';
  };
  return {fam:get(16,1), famEn:best.get('en16') || best.get('en1'), win:get(1,16),
    winEn:best.get('en1'), sty:get(17,2), ps:best.get('en6') || get(6), version:get(5).split(';')[0].trim()};
}
function inspectTables(d, result) {
  check(d.byteLength>=12, 'truncated');
  const count = d.getUint16(4), first = 12+16*count;
  check(count>0 && count<=512 && first<=d.byteLength, 'directory');
  const tables = new Map(), spans=[];
  for (let i=12;i<first;i+=16) {
    const key=tag(d,i), offset=d.getUint32(i+8), length=d.getUint32(i+12);
    check(!tables.has(key) && offset>=first && offset+length<=d.byteLength,'directory');
    if (length) spans.push([offset,offset+length]);
    tables.set(key, {view:new DataView(d.buffer,d.byteOffset+offset,length),sum:d.getUint32(i+4)});
  }
  spans.sort((a,b)=>a[0]-b[0]);
  for (let i=1;i<spans.length;i++) check(spans[i-1][1]<=spans[i][0],'overlap');
  const read=(key,min)=>{
    const view=tables.get(key)?.view;
    check(view && view.byteLength>=min,'missing');
    return view;
  };
  const head=read('head',54), maxp=read('maxp',6);
  check(head.getUint32(12)===0x5f0f3cf5 && head.getUint16(18)>=16 && head.getUint16(18)<=16384,'header');
  const glyphs=maxp.getUint16(4), metrics=read('hhea',36).getUint16(34);
  check(glyphs && metrics>0 && metrics<=glyphs,'metrics');
  read('hmtx',2*(glyphs+metrics));
  const cmap=read('cmap',4), subtables=cmap.getUint16(2);
  check(subtables && 4+8*subtables<=cmap.byteLength,'cmap');
  for (let i=0;i<subtables;i++) check(cmap.getUint32(8+8*i)+2<=cmap.byteLength,'cmap');
  if (tables.has('glyf')) {
    const mode=head.getInt16(50);
    check(mode===0 || mode===1,'outlines');
    const loca=read('loca',(glyphs+1)*(mode?4:2)), limit=read('glyf',0).byteLength;
    let last=0;
    for(let i=0;i<=glyphs;i++){
      const at=mode ? loca.getUint32(i*4) : 2*loca.getUint16(i*2);
      check(at>=last && at<=limit,'outlines');
      last=at;
    }
  } else if (!tables.has('CFF ') && !tables.has('CFF2')) {
    check(tables.has('sbix') || tables.has('CBDT') || tables.has('SVG '),'outlines');
  }
  const meta=namesOf(read('name',6));
  check(meta.fam,'names');
  result.meta={...meta, glyphs, variable:tables.has('fvar'), weight:tables.get('OS/2')?.view.byteLength>=6
    ? tables.get('OS/2').view.getUint16(4) : null};
  if (!meta.ps || !/^[!-~]{1,63}$/.test(meta.ps) || /[\[\](){}<>%/]/.test(meta.ps)) result.warnings.push('postscript');
  if (!meta.sty || !tables.has('OS/2') || !tables.has('post')) result.warnings.push('metadata');
  for (const [key,{view,sum}] of tables) {
    if (sum!==tableSum(view,key==='head')) { result.warnings.push('checksum'); break; }
  }
  result.structural=true;
}
async function inspectBuffer(buffer, name) {
  const d=new DataView(buffer);
  const result={name, size:d.byteLength, format:kind(d), warnings:[]};
  const ext=name.split('.').pop().toUpperCase();
  if (!d.byteLength) return {...result,error:'empty'};
  if (['WOFF','WOFF2'].includes(result.format)) return {...result,error:'web'};
  if (result.format==='TTC') return {...result,format:ext==='OTC'?'OTC':'TTC',error:'collection'};
  if (!['TTF','OTF'].includes(result.format)) return {...result,error:'unknown'};
  if (!['TTF','OTF'].includes(ext) || (result.format==='OTF' && ext==='TTF')) result.warnings.push('extension');
  try { inspectTables(d,result); }
  catch (e) { return {...result,error:e instanceof RangeError ? 'truncated' : e.message}; }
  // Use the browser's own font decoder, without adding anything to the document or OS.
  if (typeof FontFace!=='function') result.warnings.push('noDecoder');
  else {
    try {
      const face = new FontFace('LETSUM_Check',buffer);
      await face.load();
      result.decoded=true;
    } catch { result.warnings.push('decode'); result.decoded=false; }
  }
  return result;
}

// Bound both the claimed sizes and the actual decompressed bytes. Never extract paths to disk.
async function readArchive(file, accept) {
  if (!self.zip) importScripts('vendor/extractor/zip-native.min.js');
  class LocalReader extends zip.BlobReader {
    readUint8Array(offset,length) {
      check(length<=8*MB,'archive');
      return super.readUint8Array(offset,length);
    }
  }
  const reader=new zip.ZipReader(new LocalReader(file),{useWebWorkers:false});
  let count=0, found=0;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      check(++count<=4096,'archive');
      const path=entry.filename.replace(/\\/g,'/'), leaf=path.split('/').pop();
      if (entry.directory || /(^|\/)(__MACOSX\/|\._)/i.test(path) || !fontExt.test(leaf)) continue;
      found++;
      const name=file.name+' / '+leaf;
      const size=entry.uncompressedSize;
      await accept(name,size,async()=>{
        check(!entry.encrypted,'encrypted');
        check(entry.compressedSize<=MAX_FONT+MB,'archive');
        const bytes=new Uint8Array(size);
        let n=0;
        await entry.getData(new WritableStream({write(data) {
          check(n+data.length<=size,'archive');
          bytes.set(data,n); n+=data.length;
        }}),{checkSignature:true});
        check(n===size,'archive');
        return bytes.buffer;
      });
    }
    check(found,'noFonts');
  } finally { await reader.close(); }
}

self.onmessage=async ({data:files})=>{
  let remaining=MAX_TOTAL, count=0;
  const report=result=>self.postMessage({result});
  async function accept(name,size,read) {
    check(++count<=MAX_FILES,'limit');
    if (!Number.isSafeInteger(size) || size<0 || size>MAX_FONT) return report({name,error:'oversize'});
    check(size<=remaining,'limit');
    remaining-=size;
    try { report(await inspectBuffer(await read(),name)); }
    catch(e) { report({name,error:e.message==='encrypted'?'encrypted':'read'}); }
  }
  for (const file of files) {
    self.postMessage({current:file.name});
    try {
      check(file.size<=MAX_TOTAL,'limit');
      const archive=kind(new DataView(await file.slice(0,4).arrayBuffer()))==='ZIP';
      if (archive) await readArchive(file,accept);
      else await accept(file.name,file.size,()=>file.arrayBuffer());
    } catch(e) {
      if(e.message==='limit') { self.postMessage({stopped:'limit'}); return; }
      report({name:file.name,error:e.message==='noFonts'?'noFonts':'archive'});
    }
  }
  self.postMessage({done:true});
};
