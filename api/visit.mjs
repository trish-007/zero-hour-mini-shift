import {put} from '@vercel/blob';
import {randomUUID} from 'node:crypto';

export default async function visit(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='POST')return res.status(405).end();
  if(req.headers.origin!=='https://zero-hour-mini-shift.vercel.app')return res.status(403).end();
  const {visitor,source,device}=req.body||{};
  if(!req.headers['content-type']?.startsWith('application/json')||
    typeof visitor!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(visitor)||
    typeof source!=='string'||!/^[a-zA-Z0-9.-]{0,253}$/.test(source)||
    !['Mobile','Desktop','Tablet'].includes(device))return res.status(400).end();
  const country=req.headers['x-vercel-ip-country']||'ZZ';
  try{
    await put('traffic/v1/'+randomUUID()+'.json',JSON.stringify({visitor,device,country,
      source:source===req.headers.host?'Internal':source||'Direct'}),{
      access:'private',addRandomSuffix:false,contentType:'application/json',ttlDays:30});
    res.status(204).end();
  }catch{res.status(503).end()}
}
