import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Controller, Get } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../dist/app.module.js";
import { configureApp } from "../dist/app.js";
import { PrismaService } from "../dist/prisma/prisma.service.js";
import { Roles } from "../dist/auth/auth.decorators.js";
import { hashPassword, verifyPassword } from "../dist/auth/password.js";
import { parseServerEnvironment } from "../dist/lib/env.js";
import { bootstrapFirstAdmin } from "../dist/auth/admin-bootstrap.js";

const secret="test-only-session-secret-".repeat(4);
const password="A long test-only passphrase 123!";
const hash=value=>createHash("sha256").update(value).digest("hex");

function fakeDatabase(user) {
  const sessions=new Map(),counters=new Map();
  return { sessions,counters, client:{
    user:{
      findUnique:async({where})=>where.email===user.email?{...user}:null,
      findFirst:async({where})=>where.id===user.id&&user.isActive&&!user.archivedAt?{id:user.id,name:user.name,email:user.email,role:user.role}:null,
      findMany:async()=>[{id:user.id,name:user.name,email:user.email,role:user.role,isActive:user.isActive,createdAt:new Date(),updatedAt:new Date()}],
    },
    authSession:{
      findUnique:async({where})=>sessions.get(where.tokenHash)??null,
      upsert:async({where,create,update})=>{const row=sessions.has(where.tokenHash)?{...sessions.get(where.tokenHash),...update}:create;sessions.set(where.tokenHash,structuredClone(row));return row;},
      deleteMany:async({where})=>{sessions.delete(where.tokenHash);return{count:1};},
      updateMany:async({where,data})=>{if(sessions.has(where.tokenHash))Object.assign(sessions.get(where.tokenHash),data);return{count:1};},
    },
    workspaceSettings:{
      findUniqueOrThrow:async()=>({timeZone:"Asia/Dhaka",updatedAt:new Date("2026-12-07T00:00:00.000Z")}),
      update:async({data})=>({timeZone:data.timeZone,updatedAt:new Date()}),
    },
    $queryRaw:async(_sql,key)=>{const count=(counters.get(key)??0)+1;counters.set(key,count);return[{attempts:count}];},
  }};
}

class AdminProbe { check(){return{allowed:true};} }
Controller("test-admin")(AdminProbe);
Get()(AdminProbe.prototype,"check",Object.getOwnPropertyDescriptor(AdminProbe.prototype,"check"));
Roles("ADMIN")(AdminProbe.prototype,"check",Object.getOwnPropertyDescriptor(AdminProbe.prototype,"check"));

test("password hashing uses unique salts, rejects wrong values and malformed hashes",async()=>{
  const first=await hashPassword(password),second=await hashPassword(password);
  assert.notEqual(first,second);assert.ok(!first.includes(password));
  assert.equal(await verifyPassword(password,first),true);
  assert.equal(await verifyPassword(password+"wrong",first),false);
  assert.equal(await verifyPassword(password,"malformed"),false);
});

test("bootstrap validates credentials and serializes the first account decision",async()=>{
  const events=[];let created;
  const tx={ $executeRaw:async()=>events.push("lock"),user:{count:async()=>0,create:async({data,select})=>{created=data;assert.ok(!select.passwordHash);return{id:randomUUID(),name:data.name,email:data.email,role:data.role};}} };
  const prisma={$transaction:async fn=>fn(tx)};
  await assert.rejects(bootstrapFirstAdmin(prisma,{name:"Owner",email:"owner@example.invalid",password:"short"}));
  const user=await bootstrapFirstAdmin(prisma,{name:"Owner",email:" OWNER@EXAMPLE.INVALID ",password});
  assert.deepEqual(events,["lock"]);assert.equal(user.role,"ADMIN");assert.equal(created.email,"owner@example.invalid");
  assert.equal(await verifyPassword(password,created.passwordHash),true);
  tx.user.count=async()=>1;
  await assert.rejects(bootstrapFirstAdmin(prisma,{name:"Owner",email:"owner@example.invalid",password}),/Bootstrap is closed/);
});

test("authentication HTTP security and session lifecycle",async(t)=>{
  const user={id:randomUUID(),name:"Test admin",email:"admin@example.invalid",role:"ADMIN",isActive:true,archivedAt:null,passwordHash:await hashPassword(password)};
  const db=fakeDatabase(user);
  const testingModule=await Test.createTestingModule({imports:[AppModule],controllers:[AdminProbe]}).overrideProvider(PrismaService).useValue(db).compile();
  const app=testingModule.createNestApplication();
  configureApp(app,parseServerEnvironment({NODE_ENV:"test",SESSION_SECRET:secret}));
  await app.listen(0,"127.0.0.1");const base=await app.getUrl();
  function browser(initial=""){
    return {cookie:initial,lastSetCookie:"",async request(path,{method="GET",body,csrf,origin="http://localhost:3000",raw}={}){
      const headers={Origin:origin};if(this.cookie)headers.Cookie=this.cookie;if(csrf)headers["x-csrf-token"]=csrf;
      if(body!==undefined||raw!==undefined)headers["Content-Type"]="application/json";
      const response=await fetch(base+"/api"+path,{method,headers,body:raw??(body===undefined?undefined:JSON.stringify(body))});
      const cookies=response.headers.getSetCookie();if(cookies.length){this.lastSetCookie=cookies[0];this.cookie=cookies[0].split(";")[0];}
      return {status:response.status,body:response.status===204?null:await response.json(),headers:response.headers};
    }};
  }
  const client=browser();let csrf;
  async function login(){const token=await client.request("/auth/csrf");csrf=token.body.csrfToken;const result=await client.request("/auth/login",{method:"POST",csrf,body:{email:user.email,password}});assert.equal(result.status,200);csrf=result.body.csrfToken;return result;}
  try{
    await t.test("default deny and CSRF/origin checks",async()=>{
      assert.equal((await client.request("/auth/me")).status,401);
      assert.equal((await client.request("/projects")).status,401);
      assert.equal((await client.request("/developers")).status,401);
      assert.equal((await client.request("/daily-work")).status,401);
      assert.equal((await client.request("/performance")).status,401);
      assert.equal((await client.request("/projects/81a22b74-9581-4f4e-9e2b-5fae10eb2128/assignments")).status,401);
      const token=await client.request("/auth/csrf");csrf=token.body.csrfToken;
      assert.match(csrf,/^[a-f0-9]{64}$/);assert.match(client.lastSetCookie,/HttpOnly/i);assert.match(client.lastSetCookie,/SameSite=Lax/i);
      assert.equal((await client.request("/auth/login",{method:"POST",body:{email:user.email,password}})).status,403);
      assert.equal((await client.request("/auth/login",{method:"POST",csrf,origin:"https://untrusted.example",body:{email:user.email,password}})).status,403);
      assert.equal((await client.request("/auth/login",{method:"POST",csrf:"é".repeat(64),body:{email:user.email,password}})).status,403);
      assert.equal((await client.request("/auth/login",{method:"POST",csrf,raw:"{"})).status,400);
    });
    await t.test("strict input, generic failures, ID rotation, and secret-free responses",async()=>{
      assert.equal((await client.request("/auth/login",{method:"POST",csrf,body:{email:user.email,password,role:"ADMIN"}})).status,400);
      const bad=await client.request("/auth/login",{method:"POST",csrf,body:{email:user.email,password:"incorrect"}});
      const missing=await client.request("/auth/login",{method:"POST",csrf,body:{email:"missing@example.invalid",password}});
      assert.equal(bad.status,401);assert.deepEqual(bad.body,missing.body);
      const originalCookie=client.cookie;
      const loggedIn=await login();assert.notEqual(client.cookie,originalCookie);assert.ok(!JSON.stringify(loggedIn.body).includes("passwordHash"));
      assert.equal((await browser(originalCookie).request("/auth/me")).status,401);
      assert.equal((await client.request("/auth/me")).status,200);
      assert.equal((await client.request("/daily-work/start",{method:"POST",body:{}})).status,403);
      assert.equal((await browser(client.cookie+"tampered").request("/auth/me")).status,401);
      assert.equal((await client.request("/settings/profile")).status,200);
      const workspace=await client.request("/settings/workspace");
      assert.equal(workspace.status,200);assert.equal(workspace.body.timeZone,"Asia/Dhaka");
      const accounts=await client.request("/settings/accounts");
      assert.equal(accounts.status,200);assert.ok(!JSON.stringify(accounts.body).includes("passwordHash"));
      assert.ok([...db.sessions.keys()].every(key=>/^[a-f0-9]{64}$/.test(key)));
    });
    await t.test("roles are rechecked and inactive accounts lose the current session",async()=>{
      assert.equal((await client.request("/test-admin")).status,200);
      user.role="MEMBER";assert.equal((await client.request("/test-admin")).status,403);
      assert.equal((await client.request("/projects")).status,403);
      assert.equal((await client.request("/developers")).status,403);
      assert.equal((await client.request("/performance")).status,403);
      assert.equal((await client.request("/projects/81a22b74-9581-4f4e-9e2b-5fae10eb2128/assignments")).status,403);
      assert.equal((await client.request("/settings/accounts")).status,403);
      assert.equal((await client.request("/auth/me")).body.user.role,"MEMBER");
      user.role="ADMIN";user.isActive=false;assert.equal((await client.request("/auth/me")).status,401);
      user.isActive=true;assert.equal((await client.request("/auth/me")).status,401);
      await login();
    });
    await t.test("idle/absolute expiry and logout reject replayed cookies",async()=>{
      const rawId=decodeURIComponent(client.cookie.split("=").slice(1).join("=")).slice(2).split(".")[0];
      db.sessions.get(hash(rawId)).data.authenticatedAt=Date.now()-25*60*60*1000;
      assert.equal((await client.request("/auth/me")).status,401);
      await login();const oldCookie=client.cookie;
      assert.equal((await client.request("/auth/logout",{method:"POST",csrf})).status,204);
      assert.equal((await browser(oldCookie).request("/auth/me")).status,401);
      await login();const sid=decodeURIComponent(client.cookie.split("=").slice(1).join("=")).slice(2).split(".")[0];
      db.sessions.get(hash(sid)).expiresAt=new Date(0);
      assert.equal((await client.request("/auth/me")).status,401);
    });
    await t.test("login throttling and bounded JSON input",async()=>{
      const token=await client.request("/auth/csrf");csrf=token.body.csrfToken;
      db.counters.set(hash("ip:127.0.0.1"),30);
      assert.equal((await client.request("/auth/login",{method:"POST",csrf,body:{email:user.email,password}})).status,429);
      assert.equal((await client.request("/auth/login",{method:"POST",csrf,body:{email:user.email,password:"x".repeat(9000)}})).status,413);
    });
  }finally{await app.close();}
});

test("production cookies require HTTPS and use Secure/HttpOnly with a fixed trusted proxy",async()=>{
  const db=fakeDatabase({});
  const testingModule=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(PrismaService).useValue(db).compile();
  const app=testingModule.createNestApplication();
  configureApp(app,parseServerEnvironment({NODE_ENV:"production",SESSION_SECRET:secret,TRUST_PROXY_HOPS:1}));
  await app.listen(0,"127.0.0.1");
  try {
    const url=(await app.getUrl())+"/api/auth/csrf";
    const insecure=await fetch(url);
    assert.equal(insecure.headers.get("set-cookie"),null);
    const secure=await fetch(url,{headers:{"X-Forwarded-Proto":"https"}});
    assert.match(secure.headers.get("set-cookie"),/; Secure/i);
    assert.match(secure.headers.get("set-cookie"),/; HttpOnly/i);
  }finally{await app.close();}
});
