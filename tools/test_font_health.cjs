'use strict';
// Regression checks for the browser-only font checker. No font files or installed fonts needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../html/js/font-health-worker.js'),'utf8');

function checker(overrides={}) {
  const messages=[];
  const ctx=vm.createContext({
    self:{postMessage:message=>messages.push(message)}, TextDecoder, WritableStream, Uint8Array,
    DataView, RangeError, ...overrides
  });
  vm.runInContext(source,ctx);
  return {...ctx,messages};
}
function array(b) { return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength); }
function file(name,data) { return Object.assign(new Blob([data]),{name}); }
function nameTable() {
  const records=[[1,0x409,'Sample'],[16,0x412,'예시'],[2,0x409,'Regular'],[6,0x409,'Sample-Regular']];
  const start=6+12*records.length, header=Buffer.alloc(start), strings=[];
  header.writeUInt16BE(records.length,2);
  header.writeUInt16BE(start,4);
  let off=0;
  records.forEach(([id,lang,value],index)=>{
    const buf=Buffer.from(value,'utf16le').swap16();
    [3,1,lang,id,buf.length,off].forEach((v,i)=>header.writeUInt16BE(v,6+12*index+i*2));
    strings.push(buf); off+=buf.length;
  });
  return Buffer.concat([header,...strings]);
}
// Minimal structural fixture for the parser. It is not used as a real, installable font.
function fixture() {
  const tables={head:Buffer.alloc(54),maxp:Buffer.alloc(6),hhea:Buffer.alloc(36),hmtx:Buffer.alloc(4),
    cmap:Buffer.alloc(14),glyf:Buffer.alloc(8),loca:Buffer.alloc(4),name:nameTable(),'OS/2':Buffer.alloc(6),post:Buffer.alloc(32)};
  tables.head.writeUInt32BE(0x5f0f3cf5,12);
  tables.head.writeUInt16BE(1000,18);
  tables.maxp.writeUInt16BE(1,4);
  tables.hhea.writeUInt16BE(1,34);
  tables.cmap.writeUInt16BE(1,2);
  tables.cmap.writeUInt32BE(12,8);
  tables.loca.writeUInt16BE(4,2);
  tables['OS/2'].writeUInt16BE(400,4);
  const items=Object.entries(tables), header=Buffer.alloc(12+16*items.length);
  header.writeUInt32BE(0x10000);
  header.writeUInt16BE(items.length,4);
  const offsets={}, parts=[header];
  let offset=header.length;
  items.forEach(([key,buf],i)=>{
    const at=12+16*i, padded=Buffer.concat([buf,Buffer.alloc((4-buf.length%4)%4)]);
    let sum=0;
    for (let j=0;j<padded.length;j+=4) sum=(sum+padded.readUInt32BE(j))>>>0;
    header.write(key,at);
    header.writeUInt32BE(sum,at+4);
    header.writeUInt32BE(offset,at+8);
    header.writeUInt32BE(buf.length,at+12);
    offsets[key]=offset;
    parts.push(padded); offset+=padded.length;
  });
  return {buffer:Buffer.concat(parts),offsets};
}

test('Actual signature takes priority over the filename',async()=>{
  const {inspectBuffer}=checker();
  for (const [tag,error] of [['wOFF','web'],['wOF2','web'],['ttcf','collection'],['OTTO','truncated'],['','empty'],['html','unknown']]) {
    assert.equal((await inspectBuffer(array(Buffer.from(tag)),'test.ttf')).error,error);
  }
});
test('Korean and Windows names, PostScript name and weight are available offline',async()=>{
  const {inspectBuffer}=checker();
  const row=await inspectBuffer(array(fixture().buffer),'test.ttf');
  assert.ok(row.structural);
  assert.equal(row.meta.fam,'예시');
  assert.equal(row.meta.win,'Sample');
  assert.equal(row.meta.ps,'Sample-Regular');
  assert.equal(row.meta.weight,400);
  assert.deepEqual([...row.warnings],['noDecoder']);
});
test('Structural failures are reported before any browser decoding',async()=>{
  let attempts=0;
  const {inspectBuffer}=checker({FontFace:class {async load(){attempts++;}}});
  for (const [err,mutate] of [
    ['directory',b=>b.writeUInt32BE(b.length,20)],
    ['overlap',(b,o)=>b.writeUInt32BE(o.head,36)],
    ['header',(b,o)=>b.writeUInt16BE(0,o.head+18)],
    ['names',(b,o)=>b.writeUInt16BE(65535,o.name+14)],
    ['metrics',(b,o)=>b.writeUInt16BE(2,o.hhea+34)],
    ['cmap',(b,o)=>b.writeUInt32BE(15,o.cmap+8)],
    ['outlines',(b,o)=>b.writeUInt16BE(5,o.loca+2)]
  ]) {
    const {buffer,offsets}=fixture();
    mutate(buffer,offsets);
    assert.equal((await inspectBuffer(array(buffer),'bad.ttf')).error,err);
  }
  assert.equal(attempts,0);
});
test('A bad checksum and a decoder failure both require attention',async()=>{
  const {inspectBuffer}=checker({FontFace:class {async load(){throw new Error('unreadable');}}});
  const {buffer,offsets}=fixture();
  buffer[offsets.glyf]=7;
  const row=await inspectBuffer(array(buffer),'font.woff');
  assert.equal(row.decoded,false);
  assert.deepEqual([...row.warnings],['extension','checksum','decode']);
});
test('Reject oversized input before reading its contents and stop at 24 fonts',async()=>{
  const {self,messages}=checker();
  const oversized={name:'huge.ttf',size:65*1024*1024,slice:()=>new Blob(['OTTO'])};
  await self.onmessage({data:[oversized,...Array.from({length:24},(_,i)=>file(i+'.ttf',''))]});
  const rows=messages.filter(m=>m.result);
  assert.equal(rows.length,24);
  assert.equal(rows[0].result.error,'oversize');
  assert.equal(messages.at(-1).stopped,'limit');
});
test('ZIP skips metadata, handles protected files and limits real output bytes',async()=>{
  let closed=false;
  const entry={uncompressedSize:3,compressedSize:3,getData:async writer=>writer.getWriter().write(new Uint8Array(5))};
  const zip={BlobReader:class {},ZipReader:class {
    async *getEntriesGenerator(){
      for (const filename of ['__MACOSX/a.ttf','fonts/._a.otf','readme.txt','fonts/a.ttf']) yield {...entry,filename};
      yield {...entry,filename:'b.otf',encrypted:true};
    }
    close(){closed=true;}
  }};
  // The classic worker exposes zip.js on its global scope.
  const ctx=checker({zip});
  ctx.self.zip=zip;
  await ctx.self.onmessage({data:[file('test.zip','PK\x03\x04')]});
  assert.deepEqual(ctx.messages.filter(m=>m.result).map(m=>m.result.error),['read','encrypted']);
  assert.ok(closed);
});
