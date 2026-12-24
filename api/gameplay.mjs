import { put } from '@vercel/blob';

const names = ['Coast run','City taxi','Express','Speed test','Park tour','Courier','Cleanup',
  'Power','First aid','Photo walk','Water run','Radio relay','Police chase','Roadside repair'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).end();
  if(req.headers.origin!=='https://zero-hour-mini-shift.vercel.app')return res.status(403).end();
  if(!req.headers['content-type']?.startsWith('application/json') ||
     Number(req.headers['content-length'])>1024)return res.status(400).end();
  const {playerId,round,seconds,wins}=req.body||{};
  if(typeof playerId!=='string'||!uuid.test(playerId)||typeof round!=='string'||!uuid.test(round)||
     !Number.isSafeInteger(seconds)||seconds<0||seconds>604800||!wins||typeof wins!=='object'||
     Array.isArray(wins)||Object.entries(wins).some(([k,v])=>!names.includes(k)||!Number.isSafeInteger(v)||v<1||v>10000))
    return res.status(400).end();
  // Cumulative checkpoints tolerate retries and late arrivals. Only the newest
  // totals in each round are included in the report.
  const total=Object.values(wins).reduce((a,b)=>a+b,0);
  const key='play/v1/'+round+'/'+seconds+'-'+total+'.json';
  try{
    await put(key,JSON.stringify({playerId,round,seconds,wins}),{
      access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:true,ttlDays:30
    });
    return res.status(204).end();
  }catch{
    return res.status(503).end();
  }
}
