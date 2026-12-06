// Opt-in development verification. Creates one temporary account and always
// attempts to remove its sessions/account. No owner credentials are invented.
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../dist/generated/prisma/client.js";
import { createApp } from "../dist/app.js";
import { parseServerEnvironment } from "../dist/lib/env.js";
import { hashPassword } from "../dist/auth/password.js";
import { bootstrapFirstAdmin } from "../dist/auth/admin-bootstrap.js";
import { AuthService } from "../dist/auth/auth.service.js";

config({path:fileURLToPath(new URL("../.env",import.meta.url)),quiet:true});
let client,app,userId;
let rateKeyHash;
const tokenHashes=new Set();
let cookie="";
try{
  if(!process.argv.includes("--allow-temporary-user")||process.env.NODE_ENV==="production")throw new Error();
  const connection=new URL(process.env.DATABASE_URL);
  if(decodeURIComponent(connection.username)!=="postgres.wibcujrwfzbawiybbarp")throw new Error();
  process.env.NODE_ENV="development";
  client=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:10000}),log:[]});
  const password=randomBytes(32).toString("base64url");
  const email=randomUUID()+"@verification.invalid";
  const user=await client.user.create({data:{name:"Temporary auth verification",email,passwordHash:await hashPassword(password),role:"MEMBER"}});
  userId=user.id;
  app=await createApp(parseServerEnvironment(process.env));
  await app.listen(0,"127.0.0.1");const base=(await app.getUrl())+"/api";
  const rateKey="verification:"+randomUUID();
  rateKeyHash=createHash("sha256").update(rateKey).digest("hex");
  const limits=await Promise.allSettled(Array.from({length:12},()=>app.get(AuthService).limit(rateKey,10)));
  if(limits.filter(result=>result.status==="fulfilled").length!==10||limits.filter(result=>result.status==="rejected"&&result.reason.getStatus?.()===429).length!==2)throw new Error();
  console.log("PASS: database-backed rate limits remain atomic under parallel requests.");
  async function request(path,method="GET",body,csrf){
    const headers={Origin:process.env.FRONTEND_ORIGIN};if(cookie)headers.Cookie=cookie;if(csrf)headers["x-csrf-token"]=csrf;if(body)headers["Content-Type"]="application/json";
    const response=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});
    const set=response.headers.getSetCookie()[0];if(set){cookie=set.split(";")[0];const value=decodeURIComponent(cookie.split("=").slice(1).join("="));if(value.startsWith("s:"))tokenHashes.add(createHash("sha256").update(value.slice(2).split(".")[0]).digest("hex"));}
    return{status:response.status,body:response.status===204?null:await response.json()};
  }
  if((await request("/auth/me")).status!==401)throw new Error();
  const initial=await request("/auth/csrf");const initialCookie=cookie;
  const login=await request("/auth/login","POST",{email,password},initial.body.csrfToken);
  if(login.status!==200||login.body.user.id!==userId||cookie===initialCookie||JSON.stringify(login.body).includes("passwordHash"))throw new Error();
  if((await request("/auth/me")).status!==200)throw new Error();
  const sessions=await client.authSession.count({where:{userId}});if(sessions!==1)throw new Error();
  let closed=false;try{await bootstrapFirstAdmin(client,{name:"Not created",email:"not-created@verification.invalid",password});}catch(error){closed=error.message==="Bootstrap is closed because an account already exists.";}if(!closed)throw new Error();
  const csrf=login.body.csrfToken;
  if((await request("/auth/logout","POST",undefined,csrf)).status!==204)throw new Error();
  if((await request("/auth/me")).status!==401)throw new Error();
  console.log("PASS: live PostgreSQL sessions, normalized login, session rotation, protected identity, logout, and closed bootstrap.");
}catch{
  console.error("Live authentication verification failed; sensitive details suppressed.");process.exitCode=1;
}finally{
  if(client){try{
    await client.authSession.deleteMany({where:{OR:[...(userId?[{userId}]:[]),{tokenHash:{in:[...tokenHashes]}}]}});
    if(userId)await client.user.delete({where:{id:userId}});
    if(rateKeyHash)await client.authThrottle.deleteMany({where:{keyHash:rateKeyHash}});
    console.log("Temporary verification account and its session records removed.");
  }catch{console.error("Verification cleanup requires attention; no secrets printed.");process.exitCode=1;}}
  if(app)await app.close();if(client)await client.$disconnect();
}
