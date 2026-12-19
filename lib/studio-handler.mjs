import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
const COOKIE = 'Chromatique.Session';
const AGE = 14 * 24 * 60 * 60;
const validHex = x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
const validId = x => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const equal = (a,b) => a.length === b.length && timingSafeEqual(a,b);
const accountId = email => createHash('sha256').update(email).digest('hex');
const hashPassword = async (password, salt) => (await derive(password, salt, 32, {N:32768,r:8,p:1,maxmem:64*1024*1024})).toString('hex');
class HttpError extends Error { constructor(status, message) { super(message); this.status=status; } }
const fail = (status, text) => { throw new HttpError(status,text); };
const reply = (data,status=200,headers={}) => Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
function cookie(request,value,age=AGE) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(request.url).protocol==='https:' || process.env.VERCEL ? '; Secure' : ''}`;
}
function sign(account, secret) {
  const payload=Buffer.from(JSON.stringify({id:account.id,name:account.name,exp:Math.floor(Date.now()/1000)+AGE})).toString('base64url');
  return payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');
}
function session(request, secret) {
  try {
    const value=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
    if(!value || value.length>1000) return null;
    const [payload,mac,extra]=value.split('.'); if(!payload||!mac||extra) return null;
    if(!equal(Buffer.from(mac,'base64url'),createHmac('sha256',secret).update(payload).digest())) return null;
    const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
    return /^[a-f0-9]{64}$/.test(data.id) && typeof data.name==='string' && data.exp>Math.floor(Date.now()/1000) ? data : null;
  } catch { return null; }
}
async function body(request) {
  if(!request.headers.get('content-type')?.startsWith('application/json')) fail(415,'JSON request required.');
  // Only small account/collection records, never uploaded photographs.
  if(Number(request.headers.get('content-length'))>16384) fail(413,'Request too large.');
  const value=await request.text(); if(value.length>16384) fail(413,'Request too large.');
  try {const data=JSON.parse(value); if(!data||typeof data!=='object'||Array.isArray(data)) throw Error(); return data;}
  catch {fail(400,'Invalid data.');}
}
function credentials(input,register) {
  const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
  const name=typeof input.name==='string'?input.name.trim():'';
  const password=typeof input.password==='string'?input.password:'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||password.length<8||password.length>128||(register&&(name.length<2||name.length>80)))
    fail(400,register?'Use a name, valid email and password of 8–128 characters.':'Incorrect email or password.');
  return {email,name,password};
}
function swatch(input) {
  const {kind,colors}=input, total=Number(input.total??100);
  if(!['mix','palette'].includes(kind)||!Array.isArray(colors)||colors.length<1||colors.length>6||!colors.every(validHex)||(kind==='mix'&&colors.length!==1)||!Number.isFinite(total)||total<1||total>100000) fail(400,'Invalid swatch.');
  const title=(typeof input.title==='string'?input.title.trim():'').slice(0,100)|| (kind==='mix'?'Paint mix':'Image palette');
  return {id:randomUUID(),kind,title,colors:colors.map(c=>c.toUpperCase()),total,created:new Date().toISOString()};
}
export function createHandler({store=null,secret='' }={}) {
  return async function handler(request) {
    try {
      const url=new URL(request.url), action=url.searchParams.get('action')||'', method=request.method;
      const cloud=!!store&&secret.length>=32;
      if(action==='me'&&method==='GET') return reply({mode:cloud?'cloud':'browser',name:cloud?session(request,secret)?.name||null:null});
      if(!cloud) fail(503,'Cloud storage is not configured. Save locally in this browser.');
      if(method!=='GET' && request.headers.get('origin') && request.headers.get('origin')!==url.origin) fail(403,'Cross-site request blocked.');
      if(action==='register'&&method==='POST') {
        const {email,name,password}=credentials(await body(request),true), id=accountId(email), salt=randomBytes(16).toString('hex');
        const account={id,name,email,salt,passwordHash:await hashPassword(password,salt)};
        if(!await store.createAccount(id,account)) fail(409,'That email is already registered.');
        return reply({name},201,{'Set-Cookie':cookie(request,sign(account,secret))});
      }
      if(action==='login'&&method==='POST') {
        const {email,password}=credentials(await body(request),false), account=await store.findAccount(accountId(email));
        const computed=await hashPassword(password,account?.salt||'0123456789abcdef0123456789abcdef');
        if(!account || !equal(Buffer.from(computed,'hex'),Buffer.from(account.passwordHash,'hex'))) fail(401,'Incorrect email or password.');
        return reply({name:account.name},200,{'Set-Cookie':cookie(request,sign(account,secret))});
      }
      if(action==='logout'&&method==='POST') return reply({ok:true},200,{'Set-Cookie':cookie(request,'',0)});
      const user=session(request,secret); if(!user) fail(401,'Please sign in first.');
      if(action==='history'&&method==='GET') return reply(await store.history(user.id));
      if(action==='history'&&method==='POST') {
        const item=swatch(await body(request)); if((await store.history(user.id)).length>=100) fail(409,'Your collection is full. Remove an item first.');
        return reply(await store.add(user.id,item),201);
      }
      if(action.startsWith('history/')&&method==='DELETE') { const id=action.slice(8); if(!validId(id)) fail(400,'Invalid swatch.'); await store.remove(user.id,id); return reply({ok:true}); }
      fail(404,'Page not found.');
    } catch (error) {
      if(error instanceof HttpError) return reply({error:error.message},error.status);
      console.error('Chromatique request failed:',error?.name||'Error');
      return reply({error:'Cloud storage is temporarily unavailable. Try again.'},503);
    }
  };
}
