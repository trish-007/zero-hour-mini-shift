import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {list,get} from '@vercel/blob';

const origin='https://zero-hour-mini-shift.vercel.app';
const secret=process.env.SHIFT_ADMIN_HASH?.trim();
const sign=t=>createHmac('sha256',secret).update('admin:'+t).digest('hex');
const same=(a,b)=>a.length===64&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const attempts=new Map();
export default async function admin(req,res){
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(!/^[a-f0-9]{64}$/.test(secret||'')||req.headers.host!==new URL(origin).host)return res.status(403).end();
  if(req.method==='POST'){
    if(req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return res.status(403).end();
    const cookie=(value,age)=>res.setHeader('Set-Cookie','__Host-shift='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age);
    if(req.body?.logout===true){cookie('',0);return res.status(204).end()}
    const key=req.headers['x-real-ip']||'default';
    const minute=Math.floor(Date.now()/60000);
    if(attempts.size>2000)attempts.clear();
    const hit=attempts.get(key);
    const n=hit?.minute===minute?hit.n+1:1;
    if(n>8)return res.status(429).end();
    const p=req.body?.password;
    if(typeof p!=='string'||p.length>128||!same(createHash('sha256').update(p).digest('hex'),secret)){
      attempts.set(key,{minute,n});
      return res.status(401).end();
    }
    attempts.delete(key);
    const expiry=Date.now()+8*3600000;
    cookie(expiry+'.'+sign(expiry),28800);
    return res.status(204).end();
  }
  if(req.method!=='GET')return res.status(405).end();
  const match=req.headers.cookie?.match(/(?:^|;\s*)__Host-shift=(\d{13})\.([a-f0-9]{64})(?:;|$)/);
  if(!match||+match[1]<=Date.now()||!same(match[2],sign(match[1])))return res.status(401).end();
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
