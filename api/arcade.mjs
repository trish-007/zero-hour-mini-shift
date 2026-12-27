import {kitchen,city} from '../lib/rules.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {database} from '../lib/store.mjs';

const games=new Map([
 ['https://better-half-khaki.vercel.app','kitchen'],
 ['https://zero-hour-mini-shift.vercel.app','city']
]);
const hex=/^[a-f0-9]{32}$/;
const digest=str=>createHash('sha256').update(str).digest('hex');
let schema;
async function prepare(db){
 if(!schema)schema=db.query(`
  create table if not exists zero_hour.arcade_scores(
   game text not null, mode int not null, day date not null, player text not null,
   nickname text not null, points int not null, posted timestamptz not null default now(),
   primary key(game,mode,day,player));
  alter table zero_hour.arcade_scores add column if not exists verified boolean not null default false;
  create table if not exists zero_hour.ranked(
   player text primary key,day date not null,mode int not null,ticket uuid not null,
   started timestamptz not null default now(),seq int not null default 0,
   state jsonb not null default '{}',best jsonb not null default '{}');
  alter table zero_hour.ranked enable row level security;
  revoke all on zero_hour.ranked from public,anon,authenticated;
  create index if not exists arcade_top on zero_hour.arcade_scores(game,mode,day,points desc,posted);
  create table if not exists zero_hour.arcade_invites(
   game text not null, visitor text not null, inviter text not null, played boolean not null,
   arrived timestamptz not null default now(),primary key(game,visitor));
  create index if not exists arcade_ref on zero_hour.arcade_invites(game,inviter);
  alter table zero_hour.arcade_scores enable row level security;
  alter table zero_hour.arcade_invites enable row level security;
  revoke all on zero_hour.arcade_scores,zero_hour.arcade_invites from public,anon,authenticated;
 `).catch(e=>{schema=null;throw e});
 return schema
}
export default async function handler(req,res){
 const origin=req.headers.origin,game=games.get(origin);
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Vary','Origin');
 if(!game)return res.status(403).end();
 res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('Access-Control-Allow-Headers','Content-Type');
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
 res.setHeader('Access-Control-Max-Age','600');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json')||+req.headers['content-length']>20000)return res.status(400).end();
 const {op,key,mode,day,points,name,via,period}=req.body||{};
 const today=new Date().toISOString().slice(0,10);
 if(typeof key!=='string'||!hex.test(key)||!['visit','play','board','post','remove','begin','events'].includes(op))return res.status(400).end();
 const player=digest(game+':'+key),code=player.slice(0,20);
 const invite=op==='visit'||op==='play';
 if(invite&&(typeof via!=='string'||!(/^[a-f0-9]{20}$/).test(via)))return res.status(400).end();
 if(!invite&&!(game==='city'?mode===0:[60,120].includes(mode)))return res.status(400).end();
 if(op==='post'){
  if(day!==today)return res.status(409).end();
  if(points!==undefined||
     typeof name!=='string'||!(/^[\p{L}\p{M}\p{N} _.-]{1,18}$/u).test(name)||!name.trim())return res.status(400).end()
 }
 try{
  const db=database();await prepare(db);
  if(invite){
   if(via!==code)await db.query(`insert into zero_hour.arcade_invites as i(game,visitor,inviter,played) values($1,$2,$3,$4)
    on conflict(game,visitor) do update set played=true where i.inviter=excluded.inviter and excluded.played and not i.played`,[game,player,via,op==='play']);
   return res.status(204).end()
  }
  if(op==='begin'){
   const ticket=randomUUID();
   await db.query(`insert into zero_hour.ranked as r(player,day,mode,ticket) values($1,$2,$3,$4)
    on conflict(player) do update set ticket=excluded.ticket,mode=excluded.mode,started=now(),seq=0,
    state=case when r.day=excluded.day and excluded.mode=0 then r.state else '{}'::jsonb end,
    best=case when r.day=excluded.day then r.best else '{}'::jsonb end,day=excluded.day`,[player,today,mode,ticket]);
   return res.json({ticket})
  }
  if(op==='events'){
   const {ticket,seq,events}=req.body;
   if(points!==undefined||typeof ticket!=='string'||ticket.length!==36||!Number.isSafeInteger(seq)||seq<1||day!==today)return res.status(400).end();
   const {rows:[run]}=await db.query(`select seq,state,extract(epoch from started)*1000 as start,
     extract(epoch from now()-started)*1000 as elapsed from zero_hour.ranked
     where player=$1 and ticket::text=$2 and day=$3 and mode=$4`,[player,ticket,today,mode]);
   if(!run||seq!==run.seq+1||run.state.done)return res.status(409).end();
   let score,state;
   if(mode){
    const {clock}=req.body,prev=run.state.clock||0;
    if(!Number.isSafeInteger(clock)||clock<=prev||clock>mode*100||clock-prev>2400||
       !Array.isArray(events)||events.length>650||+run.elapsed>mode*1000+900000)return res.status(409).end();
    if(+run.elapsed<clock*10)return res.status(425).json({wait:Math.ceil(clock*10-run.elapsed)});
    if(prev&&+run.elapsed-run.state.at<(clock-prev)*10-1800)
     return res.status(425).json({wait:Math.ceil((clock-prev)*10+run.state.at-run.elapsed)});
    const offset=run.state.count||0;
    if(offset>events.length||offset&&digest(JSON.stringify(events.slice(0,offset)))!==run.state.hash||
       events.slice(offset).some(e=>!Array.isArray(e)||e[0]<prev||e[0]>clock))return res.status(422).end();
    const value=kitchen(events,mode);
    state={clock,at:+run.elapsed,count:events.length,hash:digest(JSON.stringify(events)),done:clock===mode*100};
    score=state.done?value:0
   }else{
    if(!Array.isArray(events)||events.some(e=>!Array.isArray(e)||!Number.isSafeInteger(e[0])||e[0]<0))return res.status(400).end();
    const start=Math.floor(+run.start);
    if(events.at(-1)?.[0]>+run.elapsed+15000)return res.status(422).end();
    if(events.at(-1)?.[0]>+run.elapsed+500)return res.status(425).json({wait:Math.ceil(events.at(-1)[0]-run.elapsed)});
    state=city(run.state,events.map(([t,...rest])=>[start+t,...rest]),start+Number(run.elapsed));
    score=state.total
   }
   const saved=await db.query(`update zero_hour.ranked set seq=$3,state=$4,
    best=jsonb_set(best,array[$5::text],to_jsonb(greatest(coalesce((best->>$5::text)::int,0),$6::int)))
    where player=$1 and ticket::text=$2 and seq=$3-1`,[player,ticket,seq,state,String(mode),score]);
   if(!saved.rowCount)return res.status(409).end();
   return res.json({score})
  }
  const {rows:[record]}=await db.query('select best from zero_hour.ranked where player=$1 and day=$2',[player,today]);
  const eligible=record?.best?.[mode]||0;
  if(op==='post'&&!eligible)return res.status(409).end();
  if(op==='post')await db.query(`insert into zero_hour.arcade_scores as s(game,mode,day,player,nickname,points,verified) values($1,$2,$3,$4,$5,$6,true)
    on conflict(game,mode,day,player) do update set verified=true,nickname=excluded.nickname,points=excluded.points,posted=now()
    where not s.verified or excluded.points>s.points`,[game,mode,today,player,name.trim(),eligible]);
  if(op==='remove')await db.query('delete from zero_hour.arcade_scores where game=$1 and player=$2',[game,player]);
  const {rows}=await db.query(`with best as (
    select distinct on (player) player,nickname,points,posted from zero_hour.arcade_scores
    where verified and game=$1 and mode=$2 and ($3::boolean or day=$4) order by player,points desc,posted
  ), ranked as (
    select row_number() over(order by points desc,posted,player)::int as rank,nickname,points,player=$5 as mine from best
  ) select * from ranked where rank<=10 or mine order by rank`,[game,mode,period==='all',today,player]);
  const stats=await db.query('select count(*)::int as visits,count(*) filter(where played)::int as plays from zero_hour.arcade_invites where game=$1 and inviter=$2',[game,code]);
  return res.json({today,eligible,rows,code,...stats.rows[0]})
 }catch(e){if(e instanceof RangeError)return res.status(422).end();console.error('Arcade database',e.code);return res.status(503).end()}
}
