import {createHash} from 'node:crypto';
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
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json')||+req.headers['content-length']>1200)return res.status(400).end();
 const {op,key,mode,day,points,name,via,period}=req.body||{};
 const today=new Date().toISOString().slice(0,10);
 if(typeof key!=='string'||!hex.test(key)||!['visit','play','board','post','remove'].includes(op))return res.status(400).end();
 const player=digest(game+':'+key),code=player.slice(0,20);
 const invite=op==='visit'||op==='play';
 if(invite&&(typeof via!=='string'||!(/^[a-f0-9]{20}$/).test(via)))return res.status(400).end();
 if(!invite&&!(game==='city'?mode===0:[60,120].includes(mode)))return res.status(400).end();
 if(op==='post'){
  if(day!==today)return res.status(409).end();
  if(!Number.isSafeInteger(points)||points<=0||points%50||points>(game==='city'?10000000:mode*1500)||
     typeof name!=='string'||!(/^[\p{L}\p{M}\p{N} _.-]{1,18}$/u).test(name)||!name.trim())return res.status(400).end()
 }
 try{
  const db=database();await prepare(db);
  if(invite){
   if(via!==code)await db.query(`insert into zero_hour.arcade_invites as i(game,visitor,inviter,played) values($1,$2,$3,$4)
    on conflict(game,visitor) do update set played=true where i.inviter=excluded.inviter and excluded.played and not i.played`,[game,player,via,op==='play']);
   return res.status(204).end()
  }
  if(op==='post')await db.query(`insert into zero_hour.arcade_scores as s(game,mode,day,player,nickname,points) values($1,$2,$3,$4,$5,$6)
    on conflict(game,mode,day,player) do update set nickname=excluded.nickname,points=excluded.points,posted=now()
    where excluded.points>s.points`,[game,mode,today,player,name.trim(),points]);
  if(op==='remove')await db.query('delete from zero_hour.arcade_scores where game=$1 and player=$2',[game,player]);
  const {rows}=await db.query(`with best as (
    select distinct on (player) player,nickname,points,posted from zero_hour.arcade_scores
    where game=$1 and mode=$2 and ($3::boolean or day=$4) order by player,points desc,posted
  ), ranked as (
    select row_number() over(order by points desc,posted,player)::int as rank,nickname,points,player=$5 as mine from best
  ) select * from ranked where rank<=10 or mine order by rank`,[game,mode,period==='all',today,player]);
  const stats=await db.query('select count(*)::int as visits,count(*) filter(where played)::int as plays from zero_hour.arcade_invites where game=$1 and inviter=$2',[game,code]);
  return res.json({today,rows,code,...stats.rows[0]})
 }catch(e){console.error('Arcade database',e.code);return res.status(503).end()}
}
