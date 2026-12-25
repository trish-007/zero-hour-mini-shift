import pg from 'pg';
import {readFileSync} from 'node:fs';

// Only server functions and the private reporting scripts import this module.
let pool;
export function database(){
  if(!pool){
    const url=new URL(process.env.POSTGRES_URL||process.env.SUPABASE_DB_URL||process.env.DATABASE_URL);
    // Use certificate validation even when the supplied URL requests weaker TLS.
    url.search='';
    const ca=readFileSync(new URL('./supabase-ca.crt',import.meta.url),'utf8');
    pool=new pg.Pool({connectionString:url.toString(),ssl:{ca,rejectUnauthorized:true},
      max:2,idleTimeoutMillis:5000,connectionTimeoutMillis:8000,allowExitOnIdle:true});
    pool.on('error',()=>console.error('Idle Postgres connection closed'));
  }
  return pool;
}
const query=(sql,values)=>database().query(sql,values);

export async function readAdmin(){
  const {rows}=await query('select state::text as state from zero_hour.admin where singleton');
  return rows[0]?.state;
}
export async function initAdmin(data){
  await query('insert into zero_hour.admin(state) values($1) on conflict do nothing',[data]);
}
export async function saveAdmin(previous,data){
  // A concurrent change or used reset link must never overwrite a newer record.
  const {rowCount}=await query('update zero_hour.admin set state=$1 where singleton and state=$2::jsonb',[data,previous]);
  if(rowCount!==1)throw Error('Admin record changed');
}
export async function saveBaseline(data){
  await query(`insert into zero_hour.analytics(kind,id,payload) values ('baseline','vercel',$1)
    on conflict (kind,id) do update set payload=excluded.payload, recorded_at=now()`,[data]);
}

export async function record(row){
  // Replace only advancing checkpoints from the same player. Ignore delayed retries.
  await query(`with expired as (
      delete from zero_hour.analytics where recorded_at < now()-interval '30 days'
    )
    insert into zero_hour.analytics as old(kind,id,payload) values ($1,$2,$3)
    on conflict (kind,id) do update set payload=excluded.payload, recorded_at=now()
    where old.kind='game' and old.payload->>'playerId'=excluded.payload->>'playerId'
      and ((old.payload->>'seconds')::int,(old.payload->>'total')::int)
        < ((excluded.payload->>'seconds')::int,(excluded.payload->>'total')::int)`,
    [row.round?'game':'visit',row.round||row.id,row]);
}

export async function load(){
  const {rows}=await query(`select kind,recorded_at,payload from zero_hour.analytics
    where recorded_at >= now()-interval '30 days'`);
  const data={at:Date.now(),games:[],views:[]};
  for(const {kind,recorded_at,payload} of rows){
    if(kind==='baseline')data.baseline=payload;
    else (kind==='game'?data.games:data.views).push({...payload,time:recorded_at.getTime()});
  }
  return data;
}
