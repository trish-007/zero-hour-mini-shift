// Server-side scoring. Only replay actions, never import client point totals.
const valid=x=>{if(!x)throw new RangeError('Invalid play sequence')};
const int=Number.isSafeInteger;
const dishes=["LGL","LGTL","LGTLL","LGTGL","LGGTLL","LGTL","LGLL","LGTTL","LGTTL","LGTL","LGTL","LGTGTL","LGTLL","LGTTL","LGTTLL","LGLT","LGTTL","LGTTL","LGLLT","LGT","LGLT","LGT"];
export function kitchen(events,seconds){
 valid(Array.isArray(events)&&events.length<=650&&[60,120].includes(seconds));
 let score=0,last=0,next=0,combo=0,five=-250,grill,flip,hand,pass,recipe,index,prep,chops;
 const taps=[-100,-100];
 for(const e of events){
  valid(Array.isArray(e)&&e.length===3);
  const [t,k,id]=e;
  valid(int(t)&&t>=last&&t<=seconds*100&&int(k)&&int(id));
  last=t;
  if(k===0){
   valid(!recipe&&t>=next&&id>=0&&id<dishes.length);
   recipe=dishes[id];index=0;pass=[];prep=-1;grill=flip=hand=null;
   continue
  }
  if(k===1){
   valid((id===0||id===1)&&t-five>=249&&t>=next-155);
   taps[id]=t;
   if(Math.abs(taps[0]-taps[1])<=60){five=t;score+=50;taps.fill(-100)}
   continue
  }
  valid(recipe);
  const need=recipe[index];
  switch(k){
   case 2: // 20+slot is pickup, 10+slot is chop, slot is pass
    if(id>=20){
     const slot=id-20;
     valid(prep===-1&&recipe[slot]==='L'&&slot>=index&&!pass[slot]);
     prep=slot;chops=0;break
    }
    if(id>=10){valid(prep===id-10&&prep>0&&++chops<=3);break}
    valid(id===prep&&(id===0||chops===3));prep=-1;
    valid(recipe[id]==='L'&&id>=index&&!pass[id]&&!(id===index&&hand));
    pass[id]=t+1;break;
   case 3:valid(grill===null&&recipe.slice(index).includes('G')&&!hand);grill=t;break;
   case 4:valid(grill!==null&&flip===null&&t-grill>=89&&!hand);flip=t;break;
   case 5:
    valid(!hand&&need==='L'&&pass[index]);
    if(t-pass[index]+1<=200){combo=Math.min(3,combo+1);score+=100*combo}else combo=0;
    hand=true;break;
   case 6:valid(!hand&&need==='G'&&flip!==null&&t-flip>=89);hand=true;grill=flip=null;break;
   case 7:valid(!hand&&need==='T');hand=true;break;
   case 8:valid(hand&&need);hand=false;index++;break;
   case 9:valid(index===recipe.length);score+=250;recipe=null;next=t+205;break;
   default:valid(false)
  }
 }
 return score
}

const V=[860,1520,2220,2940],H=[480,1140,1800,2420],tokens=[];
for(const x of V)for(let y=180;y<2700;y+=220)tokens.push([x-20,y]);
for(const y of H)for(let x=1060;x<3500;x+=220)if(V.every(v=>Math.abs(v-20-x)>105))tokens.push([x,y+35]);
for(let y=185;y<2700;y+=200)tokens.push([595,y,1]);
for(const y of H)for(const x of [1280,1940,2620,3220])tokens.push([x,y-108,1]);
const routes=[
 [800,[0,0],[1,0],[1,1]],[1100,[1,2],[2,2]],[1500,[2,3],[3,3],[3,2],[3,1]],
 [1600,[3,0],[2,0],[1,0]],[1800,[1,1],[0,1],[0,2]]
];
const jobs=[
 [600,[680,1290],[525,1450]],[850,[510,1580],[660,1750],[510,1930]],
 [1200,[705,2080],[525,2320]],[1300,[670,2510],[495,2140]],
 [900,[485,1900],[690,1640],[485,1400]],[1400,[670,1150],[495,920],[650,670]],
 [1600,[670,410],[505,740],[670,1030]]
];
export function city(s,events,elapsed){
 valid(Array.isArray(events)&&events.length>0&&events.length<=128);
 s.cool??={};s.tasks??={};s.total??=0;
 for(const e of events){
  valid(Array.isArray(e)&&e.length===5&&e.every(int));
  const [t,k,i,j,r]=e;
  valid(t>=(s.t||0)&&t<=elapsed+2000&&t>=elapsed-60000&&i>=0&&j>=0&&r>=0&&r<4);
  let x,y,award=0;
  if(k===0){
   valid(i<tokens.length&&j===0&&r===0);
   const item=tokens[i];[x,y]=item;
   if(t>=(s.cool[i]||0)){
    s.cool[i]=t+34900;award=item[2]?250:100;
    if(!s.chain||t-s.first>25000){s.first=t;s.chain=0}
    if(++s.chain===5){s.chain=0;award+=500}
   }
  }else{
   valid(k===1||k===2);
   const job=(k===1?routes:jobs)[i],key=k+'-'+i;
   valid(job&&j<job.length-1);
   [x,y]=job[j+1];
   if(k===1){x=V[r%2?3-x:x];y=H[r>=2?3-y:y]}
   else if(r%2)x=1180-x;
   if(j===0)s.tasks[key]={step:0,r,start:t};
   const task=s.tasks[key];
   if(task&&task.r===r&&task.step===j){
    if(++task.step===job.length-1){
     const duration=t-task.start;
     const limit=k===1?(i===2?22000:Infinity):({3:14000,5:18000}[i]||Infinity);
     if(duration>=(k===1?450:500)&&duration<=limit+1500)award=job[0];
     delete s.tasks[key]
    }
   }
  }
  // Allow pickup radii and network jitter, reject impossible travel.
  const travel=s.x==null?0:Math.hypot(x-s.x,y-s.y);
  const radius=k===0?45:100;
  valid(travel<=radius+(s.radius||100)+12+1.05*(t-(s.t||0)));
  s.radius=radius;
  s.x=x;s.y=y;s.t=t;s.total+=award
 }
 return s
}
