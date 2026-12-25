// Server-side only. Vercel's Upstash integration supplies these credentials.
const endpoint=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL;
const token=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN;
const prefix='zero-hour:v1:';
const auth=prefix+'admin', events=prefix+'events', baseline=prefix+'baseline';
const month=30*86400;

export async function redis(...command){
  if(!endpoint?.startsWith('https://')||!token)throw Error('Redis is not configured');
  const r=await fetch(endpoint,{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(command),signal:AbortSignal.timeout(6500),cache:'no-store'
  });
  if(!r.ok)throw Error('Redis HTTP '+r.status);
  const body=await r.json();
  if(body.error)throw Error('Redis operation failed');
  return body.result;
}

export const readAdmin=()=>redis('GET',auth);
export const initAdmin=data=>redis('SET',auth,JSON.stringify(data),'NX');
export async function saveAdmin(previous,data){
  const ok=await redis('EVAL',`
    if redis.call('GET',KEYS[1]) ~= ARGV[1] then return 0 end
    redis.call('SET',KEYS[1],ARGV[2])
    return 1`,1,auth,previous,JSON.stringify(data));
  if(ok!==1)throw Error('Admin record changed');
}
export const saveBaseline=data=>redis('SET',baseline,JSON.stringify(data),'EX',month);

// The sorted set contains one member per page load or play session.
// Replace checkpoints atomically, ignoring delayed or duplicate submissions.
export async function record(row){
  const time=Date.now();
  const key=row.round?prefix+'round:'+row.round:events;
  await redis('EVAL',`
    if KEYS[1] ~= KEYS[2] then
      local prev=redis.call('GET',KEYS[2])
      if prev then
        local p=cjson.decode(prev)
        local n=cjson.decode(ARGV[1])
        if p.playerId~=n.playerId or p.seconds>n.seconds or
          (p.seconds==n.seconds and p.total>=n.total) then return 0 end
        redis.call('ZREM',KEYS[1],prev)
      end
      redis.call('SET',KEYS[2],ARGV[1],'EX',ARGV[3])
    end
    redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[4])
    redis.call('ZADD',KEYS[1],ARGV[2],ARGV[1])
    redis.call('EXPIRE',KEYS[1],ARGV[3])
    return 1`,2,events,key,JSON.stringify({...row,time}),time,month,time-month*1000);
}

let snapshot,expires=0;
export async function load(){
  const at=Date.now(),games=[],views=[];
  const size=1000;
  for(let offset=0;;offset+=size){
    const page=await redis('ZRANGEBYSCORE',events,at-month*1000,at,'LIMIT',offset,size);
    for(const raw of page){
      const row=JSON.parse(raw);
      (row.round?games:views).push(row);
    }
    if(page.length<size)break;
  }
  // The historical snapshot only changes on import, not on each refresh.
  if(at>=expires){
    snapshot=JSON.parse(await redis('GET',baseline));
    expires=at+600000;
  }
  return {at,games,views,baseline:snapshot};
}
