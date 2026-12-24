// One-time import before enabling the dashboard. Only aggregate counts are stored.
import {execFileSync} from 'node:child_process';
import {put} from '@vercel/blob';
const [cli,scope,id]=process.argv.slice(2);
const now=new Date(),until=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)).toISOString();
const since=new Date(Date.parse(until)-28*864e5).toISOString();
function query(by){
  const args=['projectId='+id,'since='+since,'until='+until];
  if(by)args.push('by='+by,'limit=100');
  return JSON.parse(execFileSync(process.execPath,[cli,'api','/v1/query/web-analytics/visits/'+
    (by?'aggregate':'count'),...args.flatMap(x=>['-q',x]),'--scope',scope],{encoding:'utf8'})).data;
}
const data={since,until:now.toISOString(),...query()};
for(const by of ['country','deviceType','referrerHostname'])data[by]=query(by);
await put('traffic/initial.json',JSON.stringify(data),{access:'private',allowOverwrite:true,addRandomSuffix:false,ttlDays:30});
console.log(data.visitors,data.pageviews);

