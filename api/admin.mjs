import {createHash,createHmac,timingSafeEqual,randomBytes,scrypt} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {promisify} from 'node:util';
import {list,get,put} from '@vercel/blob';

const origin='https://zero-hour-mini-shift.vercel.app';
const secret=process.env.SHIFT_ADMIN_HASH?.trim();
const path='auth/admin-v1.json';
const derive=promisify(scrypt);
async function digest(password,salt){
  return (await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex');
}
const sign=(t,salt)=>createHmac('sha256',secret).update('admin:'+salt+':'+t).digest('hex');
const same=(a,b)=>a.length===64&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const attempts=new Map();
const fingerprint=value=>createHash('sha256').update(value).digest('hex');
const save=(etag,data)=>put(path,JSON.stringify(data),{
  access:'private',addRandomSuffix:false,contentType:'application/json',ifMatch:etag,allowOverwrite:true
});
async function requestLink(email,record,etag,res){
  const to=process.env.SHIFT_RECOVERY_EMAIL?.trim(),key=process.env.RESEND_API_KEY?.trim();
  if(!to||!key)return res.status(503).end();
  const now=Date.now();
  const requests=(record.requests||[]).filter(r=>r.at>now-3600000);
  // Keep prior links valid until expiry. Requests cannot invalidate an email in transit.
  if(typeof email==='string'&&email.length<=254&&
     same(fingerprint(email.trim().toLowerCase()),fingerprint(to.toLowerCase()))&&
     requests.length<4&&!requests.some(r=>r.at>now-180000)){
    const token=randomBytes(32).toString('hex');
    requests.push({at:now,id:fingerprint(token)});
    try{
      await save(etag,{...record,requests});
      const response=await fetch('https://api.resend.com/emails',{
        method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(8000),
        body:JSON.stringify({from:process.env.SHIFT_RECOVERY_FROM||'Zero Hour <onboarding@resend.dev>',to:[to],
          subject:'Reset your Zero Hour admin password',
          text:'Use this link within 15 minutes to choose a new admin password.\n\n'+origin+'/admin#reset='+token+
            '\n\nThis link works once. If you did not request a reset, ignore this email. Your password has not changed.'})
      });
      if(!response.ok)console.error('Recovery delivery rejected',response.status);
      else console.info('Recovery message accepted');
    }catch{console.error('Recovery request could not be processed')}
  }
  // Same public response for unknown addresses, throttled requests and delivery failures.
  await wait(Math.max(0,2200-(Date.now()-now)));
  return res.status(202).end();
}
export default async function admin(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(!/^[a-f0-9]{64}$/.test(secret||'')||req.headers.host!==new URL(origin).host)return res.status(403).end();
  const match=req.headers.cookie?.match(/(?:^|;\s*)__Host-shift=(\d{13})\.([a-f0-9]{64})(?:;|$)/);
  const changing=req.method==='POST'&&req.body?.action==='change';
  if(req.method!=='POST'&&req.method!=='GET')return res.status(405).end();
  if(req.method==='POST'&&(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json')))return res.status(403).end();
  if((req.method==='GET'||changing)&&(!match||+match[1]<=Date.now()))return res.status(401).end();
  const cookie=(value,age)=>res.setHeader('Set-Cookie','__Host-shift='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age);
  if(req.method==='POST'&&req.body?.logout===true){cookie('',0);return res.status(204).end()}
  // Read from origin on every authenticated request so rotation revokes old sessions.
  let salt,hash,etag,data;
  try{
    const record=await get(path,{access:'private',useCache:false});
    if(record?.statusCode!==200||!record.blob.etag)throw Error();
    etag=record.blob.etag;
    data=await new Response(record.stream).json();
    ({salt,hash}=data);
    if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{64}$/.test(hash))throw Error();
  }catch{return res.status(503).end()}
  if((req.method==='GET'||changing)&&!same(match[2],sign(match[1],salt)))return res.status(401).end();
  if(req.method==='POST'){
    if(req.body?.action==='forgot')return requestLink(req.body.email,data,etag,res);
    if(req.body?.action==='reset'){
      const {token,newPassword}=req.body;
      if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||
         !data.requests?.some(r=>r.at>Date.now()-900000&&same(fingerprint(token),r.id)))
        return res.status(410).end();
      if(typeof newPassword!=='string'||newPassword.length>128||Array.from(newPassword).length<15||
         !newPassword.trim()||same(await digest(newPassword,salt),hash))return res.status(400).end();
      const fresh=randomBytes(16).toString('hex');
      try{
        // The conditional write consumes all outstanding tokens and revokes every session atomically.
        await save(etag,{salt:fresh,hash:await digest(newPassword,fresh)});
      }catch{return res.status(409).end()}
      cookie('',0);
      return res.status(204).end();
    }
    const key=req.headers['x-real-ip']||'default';
    const minute=Math.floor(Date.now()/60000);
    if(attempts.size>2000)attempts.clear();
    const hit=attempts.get(key);
    const n=hit?.minute===minute?hit.n+1:1;
    if(n>8)return res.status(429).end();
    const p=req.body?.password;
    if(typeof p!=='string'||p.length>128||!same(await digest(p,salt),hash)){
      attempts.set(key,{minute,n});
      return res.status(changing?403:401).end();
    }
    attempts.delete(key);
    if(changing){
      const next=req.body.newPassword;
      if(typeof next!=='string'||Array.from(next).length<15||next.length>128||!next.trim()||next===p)return res.status(400).end();
      salt=randomBytes(16).toString('hex');
      try{
        await save(etag,{salt,hash:await digest(next,salt)});
      }catch{return res.status(503).end()}
    }
    const expiry=Date.now()+8*3600000;
    cookie(expiry+'.'+sign(expiry,salt),28800);
    return res.status(204).end();
  }
  try{
    if(!pending||Date.now()-updated>15000){updated=Date.now();pending=load()}
    const data=await pending;
    const days=Number(req.query.days);
    return res.json(summary(data,[1,7,30].includes(days)?days:30));
  }catch{pending=null;return res.status(503).end()}
}

let pending,updated,cache=new Map();
async function inventory(prefix){
  const items=[];
  let cursor;
  do{
    const page=await list({prefix,cursor,limit:1000});
    items.push(...page.blobs);
    cursor=page.hasMore?page.cursor:null;
  }while(cursor);
  return items;
}
async function load(){
  const [play,traffic]=await Promise.all([inventory('play/v1/'),inventory('traffic/')]);
  const rounds=new Map();
  for(const b of play){
    const m=b.pathname.match(/^play\/v1\/([a-f0-9-]+)\/(\d+)-(\d+)\.json$/);
    if(!m)continue;
    const [,id,s,w]=m,prior=rounds.get(id);
    if(!prior||+s>prior.s||(+s===prior.s&&+w>prior.w))rounds.set(id,{s:+s,w:+w,b});
  }
  const queue=traffic.concat([...rounds.values()].map(r=>r.b));
  const next=new Map(),result={at:Date.now(),games:[],views:[]};
  async function worker(){
    while(queue.length){
      const b=queue.pop(),path=b.pathname,time=+new Date(b.uploadedAt);
      let row=cache.get(path);
      if(!row||row.time!==time){
        const blob=await get(path,{access:'private',useCache:false});
        if(!blob||blob.statusCode!==200)throw Error('read');
        row={...await new Response(blob.stream).json(),time};
      }
      next.set(path,row);
      if(path==='traffic/initial.json')result.baseline=row;
      else if(path.startsWith('play/'))result.games.push(row);
      else result.views.push(row);
    }
  }
  await Promise.all(Array.from({length:8},worker));
  cache=next;
  return result;
}
function summary({at,games,views,baseline},days){
  const since=at-days*86400000;
  const recent=views.filter(v=>v.time>=since);
  const unique=a=>new Set(a.map(v=>v.visitor)).size;
  const rank=m=>[...m].sort((a,b)=>b[1]-a[1]);
  function breakdown(field){
    const m=new Map();
    for(const v of recent)m.set(v[field],1+(m.get(v[field])||0));
    return rank(m);
  }
  const players=new Map(),wins=new Map(),active=new Set();
  let sessions=0,seconds=0,total=0;
  for(const g of games){
    if(g.time<since)continue;
    if(at-g.time<60000)active.add(g.playerId);
    sessions++;seconds+=g.seconds;
    const p=players.get(g.playerId)||{seconds:0,sessions:0,wins:0};
    p.seconds+=g.seconds;p.sessions++;
    players.set(g.playerId,p);
    for(const [name,count] of Object.entries(g.wins)){
      const m=wins.get(name)||{count:0,players:new Set()};
      m.count+=count;m.players.add(g.playerId);wins.set(name,m);
      total+=count;p.wins+=count;
    }
  }
  return {at,baseline,views:recent.length,visitors:unique(recent),active:active.size,
    lastFive:unique(recent.filter(v=>at-v.time<300000)),
    countries:breakdown('country'),devices:breakdown('device'),sources:breakdown('source'),
    sessions,seconds,total,players:[...players.values()].sort((a,b)=>b.seconds-a.seconds),
    missions:[...wins].map(([name,m])=>[name,m.count,m.players.size]).sort((a,b)=>b[1]-a[1])};
}
