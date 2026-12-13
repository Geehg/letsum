import test from "node:test";
import assert from "node:assert/strict";
import {inspectDetails} from "../src/gsc-inspect.js";
import worker from "../src/index.js";
const origin="https://letsum.app", env={GSC_SA:"{}"}, urls=["font/k-a.html","logos/brands/a/","mascots/brands/m-a/"].map(p=>origin+"/"+p);
const login=async (_,scope)=>{assert.match(scope,/webmasters\.readonly$/);return "example"};
test("only admins can inspect", async()=>{
 const r=await worker.fetch(new Request(origin+"/api/admin/gsc-inspect",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({urls})}),env);
 assert.equal(r.status,401);
});
test("reject invalid submissions before authentication with Google",async()=>{
 for(const u of [[origin+"/admin.html"],["https://example.org/font/a.html"],[urls[0]+"?x"],[urls[0],urls[0]],[],Array(31).fill("x").map((_,i)=>origin+"/font/"+i+".html")]){
  let called=false;assert.ok((await inspectDetails({urls:u},env,()=>{called=true})).error);assert.equal(called,false);
 }
});
test("report only inspection fields",async()=>{
 const result=await inspectDetails({urls},env,login,async (url,opt)=>{
  assert.equal(opt.redirect,"manual");
  assert.equal(url,"https://searchconsole.googleapis.com/v1/urlInspection/index:inspect");
  const body=JSON.parse(opt.body);assert.equal(body.siteUrl,origin+"/");assert.ok(urls.includes(body.inspectionUrl));
  return Response.json({inspectionResult:{indexStatusResult:{verdict:"PASS",irrelevant:"private"}}});
 });
 assert.equal(result.rows.length,3);assert.equal(result.rows[0].irrelevant,undefined);
});
test("quota returns partial results and stops",async()=>{
 let n=0;const result=await inspectDetails({urls:Array.from({length:30},(_,i)=>origin+"/font/"+i+".html")},env,login,async()=>++n===3?new Response("",{status:429}):Response.json({inspectionResult:{indexStatusResult:{verdict:"FAIL"}}}));
 assert.equal(n,5);assert.equal(result.rows.length,4);assert.match(result.stop,/할당량/);
});
