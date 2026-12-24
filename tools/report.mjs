import { list, get } from '@vercel/blob';
import { writeFile } from 'node:fs/promises';

const latest=new Map();
let cursor;
do {
  const page=await list({prefix:'play/v1/',limit:1000,cursor});
  for(const blob of page.blobs){
    const parts=blob.pathname.match(/^play\/v1\/([a-f0-9-]+)\/(\d+)-(\d+)\.json$/);
    if(!parts)continue;
    const [,id,s,w]=parts,seconds=Number(s),count=Number(w);
    const prior=latest.get(id);
    if(!prior||seconds>prior.seconds||(seconds===prior.seconds&&count>prior.count))
      latest.set(id,{seconds,count,path:blob.pathname});
  }
  cursor=page.hasMore?page.cursor:null;
}while(cursor);

const players=new Map(),missions=new Map();
let total=0;
const queue=[...latest.values()];
async function read(){
  while(queue.length){
    const entry=queue.pop();
    const blob=await get(entry.path,{access:'private',useCache:false});
    if(!blob||blob.statusCode!==200)throw Error('Could not read a session. Retry the report.');
    const {playerId,seconds,wins}=await new Response(blob.stream).json();
    total+=seconds;
    const p=players.get(playerId)||{time:0,visits:0,wins:0};
    p.time+=seconds;p.visits++;
    players.set(playerId,p);
    for(const [name,n] of Object.entries(wins)){
      if(!/^[A-Za-z ]+$/.test(name))continue;
      const row=missions.get(name)||{count:0,players:new Set()};
      row.count+=n;row.players.add(playerId);p.wins+=n;missions.set(name,row);
    }
  }
}
await Promise.all(Array.from({length:5},read));
function duration(n){
  n=Math.round(n);
  return Math.floor(n/3600)+'h '+Math.floor(n/60)%60+'m '+n%60+'s';
}
const rows=[...missions].sort((a,b)=>b[1].count-a[1].count).map(([mission,m])=>[mission,m.count,m.players.size]);
function table(headings,records){
  return '<table><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr>'+
    records.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
}
const scores=[...players.values()].sort((a,b)=>b.time-a.time).map((p,i)=>['Player '+(i+1),duration(p.time),p.visits,p.wins]);
const stats=[['Players',players.size],['Play sessions',latest.size],['Total playtime',duration(total)],
  ['Average per player',duration(total/(players.size||1))],['Average session',duration(total/(latest.size||1))]];
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zero Hour | Gameplay</title>'+
'<style>body{font:16px/1.5 system-ui;color:#eef6ff;background:#0c192a;max-width:900px;margin:auto;padding:4vw}h1{color:#ffd44d}h2{color:#80defe}td,th{padding:9px;border-bottom:1px solid #344b61;text-align:right}td:first-child,th:first-child{text-align:left}table{width:100%;background:#13253b}p{color:#c1d8ee}</style>'+
'<h1>Zero Hour · Gameplay</h1><p>Private snapshot · '+new Date().toISOString()+' · 30-day storage window</p>'+
table(['Activity','Recorded'],stats)+'<h2>Mission completions</h2>'+
(rows.length?table(['Mission','Completions','Players'],rows):'<p>No missions completed yet.</p>')+
'<h2>Active time by player</h2>'+table(['Browser','Active time','Sessions','Missions'],scores)+
'<p>One player represents one browser profile. Numbers are assigned by playtime for this report only. Sessions start with gameplay input and exclude menus, hidden tabs and inactivity after 15 seconds. Only sessions with remaining checkpoints are included.</p>';
await writeFile('gameplay-report.html',html);
console.table(stats);console.table(rows);
