'use strict';
const $=id=>document.getElementById(id);
const regions=new Intl.DisplayNames(['en'],{type:'region'});
const country=code=>/^[A-Z]{2}$/.test(code)?regions.of(code):'Unknown';
function el(tag,text){
  const e=document.createElement(tag);
  if(text!=null)e.textContent=text;
  return e;
}
function time(n){
  n=Math.round(n);
  if(n>=3600)return Math.floor(n/3600)+'h '+Math.floor(n/60)%60+'m';
  return n>=60?Math.floor(n/60)+'m '+n%60+'s':n+'s';
}
function card(name,value){
  const box=el('article');
  box.append(el('small',name),el('strong',value));
  return box;
}
function table(title,columns,rows,bars=true){
  const box=el('article'),wrap=el('div'),t=el('table'),head=t.createTHead().insertRow();
  wrap.className='scroll';
  columns.forEach(h=>head.append(el('th',h)));
  const body=t.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    row.forEach(v=>tr.insertCell().textContent=v);
    if(bars&&rows[0][1])tr.style.setProperty('--w',100*row[1]/rows[0][1]+'%');
  }
  box.append(el('h2',title),wrap);
  wrap.append(rows.length?t:el('p','No activity in this period.'));
  return box;
}
function traffic(id,places,devices,sources){
  $(id).replaceChildren(table('Countries',['Country','Views'],places.map(([c,v])=>[country(c),v])),
    table('Devices',['Type','Views'],devices),table('Referrals',['Source','Views'],sources));
}
function render(d){
  $('metrics').replaceChildren(...[
    ['Players · last minute',d.active],['Daily visitors summed',d.visitors],['Page views',d.views],
    ['Unique players',d.players.length],['Play sessions',d.sessions],['Active playtime',time(d.seconds)],
    ['Average session',time(d.seconds/(d.sessions||1))],['Missions completed',d.total]
  ].map(pair=>card(...pair)));
  $('recent').textContent=d.lastFive+' visitors in the last 5 minutes · Average playtime per player '+time(d.seconds/(d.players.length||1));
  traffic('traffic',d.countries,d.devices,d.sources);
  const referrals=[['kitchen','Better Half'],['city','Zero Hour']].map(([key,title])=>{
    const r=d.invites?.find(item=>item.game===key);
    return [title,r?.sharers||0,r?.opens||0,r?.plays||0,r?.opens?Math.round(100*r.plays/r.opens)+'%':'—']
  });
  $('invites').replaceChildren(d.invites?
    table('Game invites · first open in selected period',['Game','Referrers','Unique opens','Played','Conversion'],referrals,false):
    el('p','Invite data is unavailable.'));
  $('games').replaceChildren(table('Mission completions',['Mission','Wins','Players'],d.missions),
    table('Player activity',['Browser','Time','Sessions','Wins'],d.players.map((p,i)=>['#'+(i+1),time(p.seconds),p.sessions,p.wins]),false));
  const b=d.baseline;
  $('history').hidden=!b;
  if(b){
    $('period').textContent=b.visitors+(b.visitors===1?' visitor':' visitors')+' · '+b.pageviews+' views through '+new Date(b.until).toLocaleString()+'. One-time snapshot, separate from the live counts.';
    const pairs=k=>b[k].map(r=>[r[k]||'Direct',r.pageviews]);
    traffic('past',pairs('country'),pairs('deviceType'),pairs('referrerHostname'));
  }
  $('pulse').className='';
  $('pulse').textContent='● Updated '+new Date(d.at).toLocaleTimeString();
  $('panel').hidden=false;
  $('login').hidden=true;
}
let seq=0;
function lock(){
  seq++;
  security(false);
  $('panel').hidden=true;
  $('login').hidden=false;
  $('login').reset();
  for(const id of ['metrics','traffic','invites','games','past','period','recent','pulse'])$(id).replaceChildren();
}
async function refresh(){
  const token=++seq;
  try{
    const r=await fetch('/api/admin?days='+$('days').value,{cache:'no-store',signal:AbortSignal.timeout(18000)});
    if(token!==seq)return;
    if(r.status===401){
      if(!$('panel').hidden)lock();
      return;
    }
    if(!r.ok)throw Error();
    const data=await r.json();
    if(token===seq)render(data);
  }catch{
    if(token!==seq)return;
    $('pulse').className='bad';
    $($('panel').hidden?'error':'pulse').textContent='Update failed. Data may be stale. Please retry.';
  }
}
const post=data=>fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
$('login').onsubmit=async e=>{
  e.preventDefault();
  seq++;
  $('error').className='';
  const button=$('login').querySelector('button');
  button.disabled=$('forgot').disabled=true;
  $('error').textContent='Signing in…';
  try{
    const r=await post({password:$('password').value});
    $('password').value='';
    if(r.status===429)return $('error').textContent='Too many attempts. Wait one minute.';
    if(r.status===401)return $('error').textContent='Incorrect password.';
    if(!r.ok)throw Error();
    $('error').textContent='';
    await refresh();
  }catch{$('error').textContent='Sign in failed. Please retry.'}
  finally{button.disabled=$('forgot').disabled=false}
};
$('logout').onclick=async()=>{
  lock();
  try{if(!(await post({logout:true})).ok)throw Error()}
  catch{$('error').textContent='Sign out failed. Reconnect and reload to retry.'}
};
$('refresh').onclick=$('days').onchange=refresh;
function security(open){
  $('security').reset();
  $('security').hidden=!open;
  $('change').setAttribute('aria-expanded',String(open));
  $('notice').textContent=$('feedback').textContent='';
  if(open)$('current').focus();
}
$('change').onclick=()=>security($('security').hidden);
$('cancel').onclick=()=>security(false);
$('security').onsubmit=async e=>{
  e.preventDefault();
  const password=$('current').value,newPassword=$('next').value,out=$('feedback');
  if(newPassword!==$('confirm').value)return out.textContent='New passwords do not match.';
  if(password===newPassword)return out.textContent='Choose a different password.';
  if(!newPassword.trim()||Array.from(newPassword).length<15)return out.textContent='Use at least 15 characters.';
  seq++;
  const buttons=['change','save','cancel','logout','refresh','days'];
  buttons.forEach(id=>$(id).disabled=true);
  out.textContent='Saving…';
  try{
    const r=await post({action:'change',password,newPassword});
    if(r.status===401){lock();$('error').textContent='Session expired. Sign in again.';return}
    if(r.status===403){$('current').value='';return out.textContent='Incorrect current password.'}
    if(r.status===429)return out.textContent='Too many attempts. Wait one minute.';
    if(!r.ok)throw Error();
    security(false);
    $('notice').textContent='Password changed. Other sessions have been signed out.';
  }catch{out.textContent='Could not confirm the change. Check your connection and sign in again.'}
  finally{buttons.forEach(id=>$(id).disabled=false)}
};
function poll(){if(!document.hidden&&!$('panel').hidden&&!$('save').disabled)refresh()}
document.addEventListener('visibilitychange',poll);
setInterval(poll,20000);
let token=new URLSearchParams(location.hash.slice(1)).get('reset');
function showForm(id){
  seq++;
  if(id!=='resetForm')token=null;
  for(const name of ['login','recover','resetForm']){
    const form=$(name);
    form.hidden=name!==id;
    form.reset();
    form.querySelector('output').textContent='';
  }
}
if(token){
  history.replaceState(null,'',location.pathname);
  showForm('resetForm');
}
$('forgot').onclick=()=>showForm('recover');
for(const button of document.querySelectorAll('#recover .secondary,#resetForm .secondary')){
  button.onclick=()=>showForm('login');
}
async function submitRecovery(form,payload,handle){
  const out=form.querySelector('output');
  const buttons=form.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  out.className='';
  out.textContent='Please wait…';
  try{
    const r=await post(payload);
    if(!form.hidden)handle(r,out);
  }catch{out.textContent='Connection failed. Please try again.'}
  finally{buttons.forEach(b=>b.disabled=false)}
}
$('recover').onsubmit=e=>{
  e.preventDefault();
  submitRecovery(e.target,{action:'forgot',email:$('email').value},(r,out)=>{
    if(r.status!==202)return out.textContent='Email recovery is currently unavailable. Please try again later.';
    out.className='success';
    out.textContent='If the address matches, check your inbox and spam folder. Links expire in 15 minutes. Wait 3 minutes before requesting another.';
  });
};
$('resetForm').onsubmit=e=>{
  e.preventDefault();
  const newPassword=$('replacement').value;
  if(newPassword!==$('repeat').value)return $('resetMessage').textContent='Passwords do not match.';
  submitRecovery(e.target,{action:'reset',token,newPassword},(r,out)=>{
    if(r.status===410)return out.textContent='This link is invalid or expired. Go back to sign in and request a new one.';
    if(r.status===400)return out.textContent='Choose a different password with at least 15 characters.';
    if(r.status!==204)return out.textContent='Reset failed. Please retry or request another link.';
    showForm('login');
    $('error').className='success';
    $('error').textContent='Password reset. Sign in with your new password.';
  });
};
window.addEventListener('pagehide',()=>{lock();showForm('login')});
window.addEventListener('pageshow',()=>{if(!token)refresh()});
