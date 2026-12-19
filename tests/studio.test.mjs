import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import engine from '../wwwroot/colour-engine.js';
import { createHandler } from '../lib/studio-handler.mjs';
import { createBlobStore } from '../lib/cloud-store.mjs';
import production from '../api/studio.mjs';

test('paint engine preserves proportions, quantities and deterministic results',()=>{
  for(const value of ['#C47E65','#FFFFFF','#000000','#FF00FF','#789ABC','#F1C40F']){
    const mix=engine.mix(value,250);
    assert.ok(Math.abs(mix.paints.reduce((n,p)=>n+p.percent,0)-100)<.0001);
    assert.ok(Math.abs(mix.paints.reduce((n,p)=>n+p.amount,0)-250)<.002);
    assert.ok(mix.paints.every(p=>p.amount>0));assert.match(mix.predictedHex,/^#[0-9A-F]{6}$/);
    assert.deepEqual(engine.mix(value,250),mix);
  }
  assert.throws(()=>engine.mix('#BAD',100));assert.throws(()=>engine.mix('#ABCDEF',0));
});
test('palette extraction recognises distinct colours, monocromes, and invalid input',()=>{
  const pixels=[196,126,101,196,126,101,30,90,140,30,90,140,240,200,100,240,200,100];
  const result=engine.analyse(pixels,3);
  assert.equal(result.length,3);
  assert.deepEqual(new Set(result.map(c=>c.hex)),new Set(['#C47E65','#1E5A8C','#F0C864']));
  assert.deepEqual(engine.analyse(pixels,3),result);
  assert.equal(engine.analyse([30,90,140,30,90,140],5).length,1);
  assert.throws(()=>engine.analyse([999,0,0],5));
});
test('browser storage saves, persists, deletes and never transmits image or pigment inputs',async()=>{
  const data=new Map();let requests=0;
  const script=await readFile(new URL('../wwwroot/storage.js',import.meta.url),'utf8');
  const make=()=>{const context=vm.createContext({ChromatiqueColour:engine,localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},fetch:async()=>{requests++;return Response.json({mode:'browser',name:null});}});vm.runInContext(script,context);return context.ChromatiqueService;};
  const service=make(); assert.equal((await service.ready).mode,'browser');
  await service.request('mix','POST',{hex:'#C47E65',total:100}); await service.request('analyse','POST',{pixels:[10,20,30,20,30,40],count:3});
  assert.equal(requests,1);
  const first=await service.request('history','POST',{kind:'mix',colors:['#C47E65'],title:'Test',total:100});
  assert.equal((await make().request('history'))[0].id,first.id);
  await service.request('history/'+first.id,'DELETE'); assert.equal((await service.request('history')).length,0);
});
test('unconfigured Vercel function returns browser mode',async()=>{
  const response=await createHandler()(new Request('https://example.org/api/studio?action=me'));
  assert.deepEqual(await response.json(),{mode:'browser',name:null});
  assert.equal(response.headers.get('cache-control'),'no-store');
  if(!process.env.BLOB_READ_WRITE_TOKEN&&!process.env.CHROMATIQUE_SESSION_SECRET) assert.equal((await production.fetch(new Request('https://example.org/api/studio?action=me'))).status,200);
});
test('cloud accounts and private collection logic, using a simulated Blob store',async()=>{
  const files=new Map();
  const blob={
    async put(path,value,options){assert.equal(options.access,'private');if(files.has(path))throw Error('exists');files.set(path,value);},
    async get(path,options){assert.equal(options.access,'private');return files.has(path)?{statusCode:200,stream:new Response(files.get(path)).body}:null;},
    async list({prefix}){return {blobs:[...files.keys()].filter(k=>k.startsWith(prefix)).map(pathname=>({pathname}))};},
    async del(path){files.delete(path);}
  };
  const handler=createHandler({store:createBlobStore(blob),secret:'test-secret-with-at-least-thirty-two-characters'});
  const call=(action,method='GET',data,cookie='',origin='https://example.org')=>handler(new Request('https://example.org/api/studio?action='+encodeURIComponent(action),{method,headers:{...(data?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{}),origin},body:data?JSON.stringify(data):undefined}));
  assert.equal((await call('me')).status,200); assert.equal((await call('history')).status,401);
  const a={name:'Test Artist',email:'a@example.org',password:'TestPassword123!'};
  const b={name:'Another Artist',email:'b@example.org',password:'DifferentPassword123!'};
  const register=await call('register','POST',a);assert.equal(register.status,201);
  const c1=register.headers.get('set-cookie').split(';')[0];assert.match(register.headers.get('set-cookie'),/HttpOnly; SameSite=Strict.*Secure/);
  assert.equal((await call('register','POST',a)).status,409);
  assert.equal((await call('login','POST',{email:a.email,password:'WrongPassword'})).status,401);
  const login=await call('login','POST',a);assert.equal(login.status,200);
  const second=await call('register','POST',b);const c2=second.headers.get('set-cookie').split(';')[0];
  const saved=await call('history','POST',{kind:'palette',title:'Sunset',colors:['#C47E65','#FFCC00'],total:100},c1);assert.equal(saved.status,201);const item=await saved.json();
  assert.equal((await (await call('history','GET',undefined,c1)).json()).length,1);
  assert.equal((await (await call('history','GET',undefined,c2)).json()).length,0);
  await call('history/'+item.id,'DELETE',undefined,c2);assert.equal((await (await call('history','GET',undefined,c1)).json()).length,1);
  assert.equal((await call('history','POST',{kind:'mix',colors:['#FFFFFF']},c1,'https://evil.example')).status,403);
  await call('history/'+item.id,'DELETE',undefined,c1);assert.equal((await (await call('history','GET',undefined,c1)).json()).length,0);
  assert.ok([...files.values()].every(v=>!v.includes(a.password)&&!v.includes(b.password)));
  assert.equal((await call('history','GET',undefined,c1+'tampered')).status,401);
  assert.match((await call('logout','POST',undefined,c1)).headers.get('set-cookie'),/Max-Age=0/);
});
