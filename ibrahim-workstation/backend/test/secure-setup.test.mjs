import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, basename, resolve } from "node:path";
import { createSetupServer, prepareConnection } from "../scripts/secure-setup.mjs";

const ref="abcdefghijklmnopqrst";
const fixture=`postgresql://postgres.${ref}:[YOUR-PASSWORD]@aws-0-ap-northeast-2.pooler.supabase.com:5432/postgres`;

test("setup validates project, connection mode and password encoding",()=>{
  const parsed=new URL(prepareConnection(fixture,"fixture:@/# value",ref));
  assert.equal(decodeURIComponent(parsed.password),"fixture:@/# value");
  assert.equal(parsed.searchParams.get("sslmode"),"verify-full");
  assert.throws(()=>prepareConnection(fixture,"",ref));
  assert.throws(()=>prepareConnection(fixture.replace(":5432",":6543"),"fixture",ref));
  assert.throws(()=>prepareConnection(fixture,"fixture","zyxwvutsrqponmlkjihg"));
  assert.throws(()=>prepareConnection(fixture.replace(".pooler.supabase.com",".untrusted.invalid"),"fixture",ref));
});

test("local form blocks cross-origin/CSRF, saves without echoing and refuses overwrite",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"workstation-setup-"));
  const envFile=join(directory,".env");
  let server;
  try {
    server=createSetupServer({projectRef:ref,envFile});
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    const page=await fetch(base);
    const html=await page.text();
    const csrf=html.match(/name="csrf" value="([a-f0-9]+)"/)[1];
    const body=new URLSearchParams({csrf,connection:fixture,password:"fixture-only"});
    assert.equal((await fetch(base,{method:"POST",headers:{Origin:"https://untrusted.invalid"},body})).status,403);
    assert.equal((await fetch(base,{method:"POST",headers:{Origin:base},body:new URLSearchParams({csrf:"wrong",connection:fixture})})).status,403);
    const saved=await fetch(base,{method:"POST",headers:{Origin:base},body});
    assert.equal(saved.status,200);
    assert.equal((await saved.text()).includes("fixture-only"),false);
    assert.match(await readFile(envFile,"utf8"),/DATABASE_URL=/);
    await new Promise(resolve=>server.close(resolve));
    await writeFile(envFile,"preserve-existing");
    server=createSetupServer({projectRef:ref,envFile});
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    const second=`http://127.0.0.1:${server.address().port}`;
    const secondHtml=await (await fetch(second)).text();
    body.set("csrf",secondHtml.match(/name="csrf" value="([a-f0-9]+)"/)[1]);
    assert.equal((await fetch(second,{method:"POST",headers:{Origin:second},body})).status,409);
    assert.equal(await readFile(envFile,"utf8"),"preserve-existing");
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    assert.equal(dirname(resolve(directory)),resolve(tmpdir()));
    assert.ok(basename(directory).startsWith("workstation-setup-"));
    await rm(directory,{recursive:true,force:true});
  }
});
