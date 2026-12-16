'use strict';
const $=id=>document.getElementById(id), can=$('pitch'), game=$('game'), scene=window.Derby3D.create(can,$('pitchFallback'));
game.dataset.renderer=scene.backend;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), mix=(a,b,t)=>a+(b-a)*t;
const teams=[['صقور القاهرة','#df3850'],['نجوم مدريد','#e8f6f8'],['برق برشلونة','#7259fb'],['هلال الرياض','#36a2ff'],['نسور الدار البيضاء','#28de88']];
const zones=[{id:'match',label:'المباراة',ico:'⚽',x:-15,z:24,c:'#d8ff52'},{id:'penalty',label:'ركلات الجزاء',ico:'◎',x:0,z:-23,c:'#ff9975'},{id:'train',label:'التدريب',ico:'⌁',x:-19,z:-5,c:'#7be0ff'},{id:'rest',label:'الاستراحة',ico:'♨',x:19,z:-5,c:'#ffcb7a'},{id:'shop',label:'المتجر',ico:'◆',x:15,z:24,c:'#c3acff'}];
const defaults={coins:120,goals:0,wins:0,rank:1,xp:0,team:0,pace:0,power:0,control:0,rest:0,trainBest:0};
function restore(){try{const saved=JSON.parse(localStorage.getItem('derbyNight:v1')||'{}');const o={...defaults};for(const k in o)if(Number.isFinite(saved[k])&&saved[k]>=0)o[k]=saved[k];o.team=clamp(o.team|0,0,teams.length-1);for(const k of ['pace','power','control'])o[k]=clamp(o[k]|0,0,4);return o}catch{return {...defaults}}}
let profile=restore(),mode='intro',last=0,sim=0,worldTime=0,toastEnd=0;
let player,actors=[],ball,match,pen,train,charge=null,aim=0,zoneLock='',enterAfter=0,muted=true,audio,particles=[],kickFlash=0,paused=false;
const keys=new Set(),control={x:0,z:0,run:false};
const padVector={x:0,z:0,run:false};
const coarse=matchMedia('(any-pointer:coarse)');
let screenControls=coarse.matches, shotInput=null, online=null;
const overlay=()=>$('dialog').open||$('onlineDialog').open;
function refreshControls(){
  $('touch').hidden=!screenControls||mode==='intro';
  $('controlsToggle').hidden=mode==='intro'||coarse.matches;
  $('controlsToggle').setAttribute('aria-pressed',String(screenControls));
  $('pass').hidden=mode!=='match'&&mode!=='online';$('shot').hidden=mode!=='match'&&mode!=='online'&&mode!=='penalty';$('run').hidden=mode==='penalty';
  $('shot').textContent=(mode==='match'||mode==='online')?'تسديد / قطع':'تسديد';
  $('pad').setAttribute('aria-label',mode==='penalty'?'عصا التصويب':'عصا الحركة');
  $('skill').hidden=!['match','train','online'].includes(mode);
  game.dataset.controls=String(screenControls&&mode!=='intro');
}
const markers=new Map();
function write(){try{localStorage.setItem('derbyNight:v1',JSON.stringify(profile));$('saved').textContent='محفوظ على جهازك'}catch{$('saved').textContent='الحفظ المحلي غير متاح'}$('coins').textContent=profile.coins;$('goals').textContent=profile.goals;$('level').textContent=String(profile.rank).padStart(2,'0');$('club').textContent='الفريق';$('club').title=teams[profile.team][0]}
function reward(coins,xp,goals=0){profile.coins+=coins;profile.goals+=goals;profile.xp+=xp;while(profile.xp>=profile.rank*90){profile.xp-=profile.rank*90;profile.rank++;profile.coins+=35}write()}
function announce(t){$('toast').textContent=t;$('toast').classList.add('show');toastEnd=worldTime+2.4}
function beep(freq=440,dur=.10,type='sine',volume=.06){if(muted)return;try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});const a=audio.createOscillator(),v=audio.createGain();a.type=type;a.frequency.setValueAtTime(freq,audio.currentTime);a.frequency.exponentialRampToValueAtTime(Math.max(45,freq*.7),audio.currentTime+dur);v.gain.setValueAtTime(volume,audio.currentTime);v.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);a.connect(v);v.connect(audio.destination);a.start();a.stop(audio.currentTime+dur)}catch{}}
function stars(x,z,c,n=20){for(let i=0;i<n;i++){const a=Math.random()*6.283,v=5+Math.random()*18;particles.push({x,z,y:.3,vx:Math.cos(a)*v,vz:Math.sin(a)*v,vy:3+Math.random()*9,c,t:.4+Math.random()*.9})}}
function make(x,z,n,side=0){return {x,z,fx:0,fz:side?1:-1,side,n,step:0,kick:0}}
function base(){player=make(0,6,10);actors=[player];ball={x:0,z:4.72,y:.46,vx:0,vz:0,vy:0,last:0,owner:player}}
function setMode(next){mode=next;game.dataset.mode=next;const hub=next==='hub',active=['hub','match','train','penalty','online'].includes(next);
$('intro').hidden=next!=='intro';$('markers').hidden=!hub;$('scorebar').hidden=!active||hub;$('hint').hidden=!active||hub;
resetInputs();refreshControls();$('nav').hidden=next==='intro'||next==='online';$('onlineBar').hidden=next!=='online';
$('league').textContent=({hub:'طور المسيرة / الموسم الأول',intro:'طور المسيرة / الموسم الأول',match:'ليلة المباراة / ٢ ضد ٢',online:'ماتش تعاوني / مباشر',train:'الأكاديمية / المراوغة',penalty:'التحدي / ركلات الجزاء'})[next];
for(const [id,b] of markers) b.hidden=!hub;
if(next!=='intro')can.focus({preventScroll:true});
document.querySelectorAll('[data-zone]').forEach(b=>b.setAttribute('aria-current',b.dataset.zone===next?'true':'false'));
}
function hub(){base();charge=null;paused=false;keys.clear();control.x=control.z=0;enterAfter=worldTime+.75;zoneLock='';setMode('hub')}
function openZone(id){if(mode==='intro')hub();if($('dialog').open)$('dialog').close();if(mode!=='hub'&&mode!==id)hub();zoneLock=id;
if(id==='match')startMatch();else if(id==='penalty')startPen();else if(id==='train')startTrain();else if(id==='shop')shop();else if(id==='rest')rest()}
function card(title,text,rows,actions=[]){
const wrap=$('dialogContent');wrap.replaceChildren();const head=document.createElement('header'),h=document.createElement('h2'),exit=document.createElement('button');h.textContent=title;exit.textContent='إغلاق';exit.onclick=()=>$('dialog').close();head.append(h,exit);wrap.append(head);
if(text){const p=document.createElement('p');p.textContent=text;wrap.append(p)}
for(const row of rows){const a=document.createElement('div');a.className='row';const l=document.createElement('div'),b=document.createElement('b');b.textContent=row[0];if(row[4]){const s=document.createElement('i');s.className='swatch';s.style.setProperty('--tone',row[4]);l.append(s)}l.append(b);if(row[1]){const sm=document.createElement('small');sm.textContent=row[1];l.append(sm)}const btn=document.createElement('button');btn.textContent=row[2];btn.onclick=row[3];btn.disabled=!!row[5];a.append(l,btn);wrap.append(a)}
if(actions.length){const e=document.createElement('div');e.className='end';for(const [name,fn] of actions){const b=document.createElement('button');b.className='primary';b.textContent=name;b.onclick=()=>{$('dialog').close();fn()};e.append(b)}wrap.append(e)}
if(!$('dialog').open){resetInputs();$('dialog').showModal()}
}
const upgrades=[['pace','السرعة','تحرك أسرع واهرب من المدافع'],['power','قوة التسديد','زِد سرعة الكرة بعد التسديد'],['control','التحكم','وسّع مساحة التوقيت المثالي']];
function shop(){card('متجر اللاعب','ترقيات دائمة لمسيرتك. رصيدك: '+profile.coins,upgrades.map(([k,name,d])=>{const n=profile[k],price=75+n*70;return [name,d+' · '+n+'/4',n>=4?'أقصى مستوى':price+' عملة',()=>{if(profile[k]<4&&profile.coins>=price){profile.coins-=price;profile[k]++;write();beep(740);shop()}},null,n>=4||profile.coins<price]}))}
function rest(){const ready=Date.now()>=profile.rest;
card('استراحة المدرجات',ready?'خد استراحة سريعة واستلم مكافأة العودة للملعب.':'الاستراحة متاحة تاني بعد '+Math.max(1,Math.ceil((profile.rest-Date.now())/1000))+' ثانية.',[['مكافأة الاستراحة','٢٥ عملة + ١٠ خبرة',ready?'استلم':'قريبًا',()=>{if(Date.now()<profile.rest)return;profile.rest=Date.now()+90000;reward(25,10);$('dialog').close();announce('+25 عملة · استراحة موفقة');beep(650)},null,!ready]])}
function club(){card('اختار فريقك','غيّر القميص اللي بتلعب بيه. الاختيار محفوظ تلقائيًا.',teams.map(([name,c],i)=>[name,'ألوان قميص الفريق',profile.team===i?'الفريق الحالي':'اختيار',()=>{profile.team=i;write();club();beep(580)},c,profile.team===i]))}
function kickoff(side=0){player=make(-5,12,10);const mate=make(8,7,7),e1=make(4,-5,9,1),e2=make(-8,-16,4,1);actors=[player,mate,e1,e2];
const o=side?e1:player;ball={x:o.x,z:o.z,y:.43,vx:0,vz:0,vy:0,owner:o,last:1.2};charge=null;$('meter').hidden=true}
function startMatch(){kickoff();match={for:0,against:0,time:64,wait:0,ai:0,done:false};setMode('match');announce('صافرة البداية');beep(970,.19,'triangle')}
function startPen(){base();player.z=13;ball.z=10;ball.owner=null;pen={taken:0,goals:0,anim:null,delay:0,done:false,kx:0,hit:false};actors=[player,make(0,-34,1,1)];aim=0;charge=null;setMode('penalty');announce('اختار زاوية التسديد')}
const gates=[[-14,16],[13,8],[-12,-2],[14,-12],[0,-23]];
let soloDash=0,soloDashCD=0;
function dribble(){
  if(overlay())return;
  if(mode==='online'){online?.skill();return}
  if((mode==='train'||mode==='match')&&soloDashCD<=0&&ball.owner===player){
    soloDash=.30;soloDashCD=1.03;player.dash=.30;ball.last=Math.max(ball.last,.38);
    announce('مراوغة سريعة');beep(330,.10,'triangle',.035);
  }
}
function startTrain(){base();player.z=27;train={gate:0,time:34,done:false};setMode('train');announce('راوغ بالكرة بين البوابات')}
function moveInput(){let x=control.x+padVector.x+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),z=control.z+padVector.z+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);const mag=Math.hypot(x,z);if(mag>1){x/=mag;z/=mag}return{x,z}}
function move(a,x,z,s,dt){let v=Math.hypot(x,z);if(v<.04)return;if(v>1){x/=v;z/=v}a.x=clamp(a.x+x*s*dt,-30,30);a.z=clamp(a.z+z*s*dt,-35,35);a.fx=x;a.fz=z;a.step+=s*dt*.53}
function chase(a,x,z,s,dt){const dx=x-a.x,dz=z-a.z,h=Math.hypot(dx,dz);if(h>.5)move(a,dx/h,dz/h,Math.min(s,h*3),dt)}
function kick(owner,targetX,targetZ,power,lift=.6){if(ball.owner!==owner)return false;const x=targetX-owner.x,z=targetZ-owner.z,mag=Math.hypot(x,z)||1;ball.x=owner.x+x/mag*1.3;ball.z=owner.z+z/mag*1.3;ball.y=.44;ball.vx=x/mag*power;ball.vz=z/mag*power;ball.vy=lift;ball.last=.23;ball.owner=null;ball.receiver=null;owner.kick=.27;beep(172,.105,'triangle');stars(ball.x,ball.z,'#e5f8cf',6);return true}
function phasePower(){return charge===null?0:clamp((performance.now()-charge)/800,0,1)}
function cancelShot(){charge=null;shotInput=null;$('meter').hidden=true}
function downShot(input){
  if(overlay()||shotInput!==null)return;
  if(mode==='match'&&!match.done&&!match.wait&&ball.owner!==player){
    if(ball.owner?.side===1&&dist(ball.owner,player)<3.4){ball.owner=player;ball.receiver=null;ball.last=.46;announce('قطعت الكرة');beep(252)}
    else if(ball.owner===actors[1])announce('الكرة مع زميلك. اضغط E أو تمرير يبعتهالك.');
    else announce('قرّب من الكرة عشان تستحوذ عليها.');
    return;
  }
  if((mode==='online'&&online?.canPlay())||(mode==='match'&&!match.wait&&!match.done)||(mode==='penalty'&&!pen.anim&&!pen.delay&&!pen.done)){
    shotInput=input;charge=performance.now();$('meter').hidden=false;
    $('meterTitle').textContent='قوة التسديدة';
  }
}
function upShot(input){
  if(shotInput!==input||charge===null)return;
  const held=performance.now()-charge, p=held<165?(mode==='penalty'?.63:.50):phasePower();
  cancelShot();
  if(mode==='online'){online?.shoot(p);return}
  if(mode==='match'&&!match.done&&!match.wait){
    if(ball.owner!==player){announce('الكرة خرجت من رجلك قبل التسديدة.');return}
    const turn=moveInput().x,aimX=clamp(-player.x*.24+turn*6.1+player.fx*2,-8.8,8.8),perfect=p>.47&&p<.80;
    kick(player,aimX,-39,26+22*p+profile.power*3.8+(perfect?5:0),1.8+p);kickFlash=.13;
    announce('تسديدة!');
  }
  if(mode==='penalty'&&!pen.anim&&!pen.delay&&!pen.done)takePen(p);
}
function pass(){
  if(overlay())return;if(mode==='online'){online?.pass();return}
  if(mode!=='match'||match.wait||match.done)return;
  const mate=actors[1],from=ball.owner,receiver=from===player?mate:from===mate?player:null;
  if(!receiver){announce('لازم الكرة تكون مع فريقك عشان تمرّر.');return}
  cancelShot();
  const v=moveInput(),lead=receiver===player?.11:0;
  if(kick(from,receiver.x+v.x*lead*12,receiver.z+v.z*lead*12,clamp(dist(from,receiver)*2.3,19,39),.12)){
    ball.receiver=receiver;ball.passTime=1.1;announce(from===player?'تمريرة لزميلك':'زميلك مرّر لك');
  }
}
function takePen(p){const targetX=aim*8.4,keeper=Math.sin(worldTime*1.6)*7.6;const accuracy=1-Math.abs(p-.63),good=accuracy>=.79-profile.control*.022;const target=targetX+(good?0:(p>.63?1:-1)*(3+9*Math.abs(p-.63)));
const goal=good&&Math.abs(target)<9.5&&(Math.abs(target-keeper)>2.1||accuracy>=.965-profile.control*.012);
pen.anim={t:0,x:target,k:keeper,goal,p};pen.hit=false;player.kick=.26;beep(179,.13,'triangle')}
function resultPen(){pen.done=true;const n=pen.goals;reward(n*28+8,n*20+16,n);
card('نتيجة ركلات الجزاء','سجلت '+n+' من ٥ ركلات. كسبت '+(n*28+8)+' عملة.',[],[['إعادة التحدي',startPen],['عودة للملعب',hub]])}
function score(team){if(match.wait||match.done)return;const good=team===0;match[good?'for':'against']++;match.wait=1.75;cancelShot();kickFlash=.33;stars(ball.x,ball.z,good?'#ddff68':'#ff9577',42);announce(good?'جوووول!':'هدف للفريق المنافس');beep(good?870:265,.28,'triangle')}
function endMatch(){match.done=true;const win=match.for>match.against,draw=match.for===match.against;if(win)profile.wins++;
const pay=win?95:draw?55:32;reward(pay,win?85:42,match.for);
card(win?'الديربي ليك!':draw?'تعادل مثير':'صافرة النهاية',match.for+' — '+match.against+' · كسبت '+pay+' عملة ورفعت خبرتك.',[],[['مباراة تانية',startMatch],['عودة للملعب',hub]])}
function endTrain(won){train.done=true;const pay=won?55:10;const best=won?Math.round((34-train.time)*10)/10:0;if(won&&(!profile.trainBest||best<profile.trainBest))profile.trainBest=best;reward(pay,won?55:16);
card(won?'تمرين متقن':'الوقت خلص',won?'أنهيت المراوغة في '+best+' ث. أفضل وقت: '+profile.trainBest+' ث.':'اعبر البوابات بالترتيب قبل ما يخلص الوقت.',[],[['تمرين تاني',startTrain],['عودة للملعب',hub]])}
function update(dt){worldTime+=dt;if(worldTime>toastEnd)$('toast').classList.remove('show');
kickFlash=Math.max(0,kickFlash-dt);for(const p of particles){p.t-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=24*dt}particles=particles.filter(x=>x.t>0&&x.y>-.3);
for(const a of actors){a.kick=Math.max(0,a.kick-dt);a.dash=Math.max(0,(a.dash||0)-dt)}
soloDash=Math.max(0,soloDash-dt);soloDashCD=Math.max(0,soloDashCD-dt);
if(overlay()||mode==='intro'||mode==='online')return;
sim+=dt;const v=moveInput(),run=keys.has('shift')||control.run||padVector.run;
if(mode==='hub'||mode==='train'||mode==='match'&&!match.wait&&!match.done)move(player,soloDash>0&&Math.hypot(v.x,v.z)<.08?player.fx:v.x,soloDash>0&&Math.hypot(v.x,v.z)<.08?player.fz:v.z,(14+profile.pace*1.18)*(soloDash>0?1.49:run?1.37:1),dt);
if(mode==='hub'){const z=zones.find(c=>dist(player,c)<4.3);if(!z)zoneLock='';if(z&&z.id!==zoneLock&&worldTime>enterAfter)openZone(z.id)}
if(mode==='train'&&!train.done){train.time-=dt;if(train.time<=0){endTrain(false);return}const [x,z]=gates[train.gate];if(dist(player,{x,z})<3.9){stars(x,z,'#a2f9ff',14);beep(656);train.gate++;if(train.gate===gates.length){endTrain(true);return}}}
if(mode==='penalty'&&!pen.done){
   if(!pen.anim&&!pen.delay&&charge===null)aim=clamp(aim+v.x*dt*1.2,-1,1);
   if(pen.anim){const a=pen.anim;a.t+=dt;const u=clamp(a.t/.65,0,1),h=Math.sin(u*Math.PI)*4;ball.x=mix(0,a.x,u);ball.z=mix(10,-38,u);ball.y=.44+h;actors[1].x=mix(actors[1].x,a.goal?a.k:a.x,.16);actors[1].kick=.12;
     if(u===1&&!pen.hit){pen.hit=true;pen.taken++;if(a.goal){pen.goals++;announce('هدف!');stars(a.x,-37,'#dfff69',34);beep(880,.24)}else{announce('ضاعت!');beep(206,.18)}pen.delay=1.2;pen.anim=null}
   }else if(pen.delay>0){pen.delay=Math.max(0,pen.delay-dt);if(!pen.delay){if(pen.taken>=5)resultPen();else{ball.x=0;ball.z=10;ball.y=.44;pen.hit=false}}}
   else actors[1].x=Math.sin(worldTime*1.6)*7.6;
}
if(mode==='match'&&!match.done){
 match.time-=dt;if(match.time<=0){endMatch();return}
 if(match.wait>0){match.wait=Math.max(0,match.wait-dt);if(!match.wait)kickoff(match.for>match.against?1:0);return}
 const [,mate,d1,d2]=actors; match.ai=Math.max(0,match.ai-dt);ball.last=Math.max(0,ball.last-dt);
 const own=ball.owner;
 if(ball.receiver){ball.passTime-=dt;if(ball.passTime<=0)ball.receiver=null}
 if(own===mate){chase(mate,mate.x*.94,-34,11.5,dt);if(mate.z<-23&&match.ai===0){kick(mate,clamp(-mate.x*.22,-6,6),-42,41,1.3);match.ai=.9}}
 else if(ball.receiver===mate)chase(mate,ball.x+ball.vx*.12,ball.z+ball.vz*.12,7.4,dt);
 else chase(mate,own===player?player.x*.42+8:ball.x*.8,own===player?player.z-8:ball.z-4,9.2,dt);
 let guard=d1;
 if(!own||own.side===0)guard=dist(d1,ball)<dist(d2,ball)?d1:d2;
 for(const a of [d1,d2]){
  if(own===a){chase(a,clamp(a.x*.92+(a===d1?3:-2)*dt,-10,10),34,11.8,dt);if(a.z>17&&match.ai===0){kick(a,clamp(player.x*.28-2,-7,7),43,36,1.2);match.ai=1.2}}
  else if(a===guard)chase(a,ball.x,ball.z,9.8,dt);
  else chase(a,clamp(ball.x*.6+(a===d1?6:-6),-24,24),clamp(ball.z-7,-29,25),8,dt)
 }
 if(!ball.owner){
  ball.x+=ball.vx*dt;ball.z+=ball.vz*dt;ball.y+=ball.vy*dt;ball.vy-=12*dt;
  if(ball.y<.43){ball.y=.43;ball.vy=Math.abs(ball.vy)>.5?-ball.vy*.32:0}
  const f=Math.pow(.80,dt);ball.vx*=f;ball.vz*=f;
  if(Math.abs(ball.z)>36.8){if(Math.abs(ball.x)<9.65&&ball.y<4.55)score(ball.z<0?0:1);else{ball.z=clamp(ball.z,-36.8,36.8);ball.vz*=-.56}}
  if(Math.abs(ball.x)>31){ball.x=clamp(ball.x,-31,31);ball.vx*=-.62}
  if(ball.last===0&&ball.y<1.82){const candidates=actors.filter(a=>dist(a,ball)<1.65+(!a.side?profile.control*.14:0)+(a===ball.receiver?.66:0)).sort((a,b)=>dist(a,ball)-dist(b,ball));
   if(candidates[0]){ball.owner=candidates[0];ball.last=ball.owner===ball.receiver?.95:.45;ball.receiver=null}}
 }else if(ball.last===0&&match.ai===0){
   const nearest=actors.filter(q=>q.side!==ball.owner.side).sort((a,b)=>dist(a,ball.owner)-dist(b,ball.owner))[0];
   if(nearest&&dist(nearest,ball.owner)<1.37){ball.owner=nearest;ball.last=.48;match.ai=.30}
 }
}
if(ball.owner){const a=ball.owner;ball.x=mix(ball.x,a.x+a.fx*1.28,clamp(dt*15,0,1));ball.z=mix(ball.z,a.z+a.fz*1.28,clamp(dt*15,0,1));ball.y=.45}
}
function layout(){scene.resize()}
function draw(){if(mode==='online'&&online?.draw(scene,worldTime))return;scene.draw({mode,player,actors,ball,zones,markers,gates,train,pen,aim,particles,color:teams[profile.team][1],time:worldTime})}
function changeCamera(){
  const high=scene.toggle();$('camera').setAttribute('aria-pressed',String(high));
  if(mode!=='intro')announce(high?'كاميرا تكتيكية':'كاميرا خلف اللاعب');
  if(mode!=='intro'&&!$('dialog').open)can.focus({preventScroll:true});
}
function label(id,value){const e=$(id);if(e.textContent!==value)e.textContent=value}
function hud(){if(mode==='online')online?.hud();if(charge!==null){const power=phasePower();document.querySelector('.track b').style.left=(power*99)+'%';$('meter').dataset.good=String(power>=.47&&power<=.79)}
if(mode==='match'){$('modeName').textContent='مباراة ٢ ضد ٢';$('score').textContent=match.for+' : '+match.against;$('clock').textContent=String(Math.max(0,Math.ceil(match.time))).padStart(2,'0')+' ث';label('hint',ball.owner===player?(screenControls?'لمسة للتسديد، أو اضغط مطوّلًا عشان تتحكم في القوة.':$('padStatus').hidden?'Space تسديد · E تمرير.':'A / × تسديد · X / □ تمرير.'):ball.owner===actors[1]?(screenControls?'اضغط «تمرير» عشان زميلك يردّ الكرة.':$('padStatus').hidden?'اضغط E عشان زميلك يردّ الكرة.':'اضغط X / □ عشان زميلك يردّ الكرة.'):'قرّب من حامل الكرة واضغط تسديد لقطعها.')}
if(mode==='penalty'){$('modeName').textContent='ركلات الجزاء';$('score').textContent=pen.goals+' / 5';$('clock').textContent='محاولة '+Math.min(5,pen.taken+1);label('hint',screenControls?'صوّب بالعصاية يمين وشمال واضغط «تسديد».':$('padStatus').hidden?'صوّب بالأسهم واضغط Space للتسديد.':'صوّب بالعصاية واضغط A / × للتسديد.')}
if(mode==='train'){$('modeName').textContent='المراوغة';$('score').textContent=train.gate+' / 5';$('clock').textContent=Math.max(0,Math.ceil(train.time))+' ث';label('hint','عدّي من البوابات المضيئة بالترتيب قبل نهاية الوقت.')}}
function frame(t){if(document.hasFocus()&&!document.hidden)controller.tick(t);let dt=last?Math.min(.12,Math.max(0,(t-last)/1000)):0;last=t;while(dt>.025){update(.025);dt-=.025;}update(dt);draw();hud();requestAnimationFrame(frame)}
for(const z of zones){const b=document.createElement('button');b.className='marker';b.style.setProperty('--tone',z.c);b.dataset.zone=z.id;b.innerHTML='<i></i>'+z.label;b.onclick=()=>openZone(z.id);$('markers').append(b);markers.set(z.id,b)}
for(const z of [...zones,{id:'hub',label:'الملعب',ico:'⌂',c:'#91b8a8'}]){
const b=document.createElement('button');b.dataset.zone=z.id;b.style.setProperty('--tone',z.c);b.innerHTML='<b aria-hidden="true">'+z.ico+'</b><span>'+z.label+'</span>';b.onclick=()=>z.id==='hub'?hub():openZone(z.id);$('nav').append(b)}
const pad=$('pad');let stick=null;
const physical={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',KeyQ:'q',KeyC:'c',Space:' ',ShiftLeft:'shift',ShiftRight:'shift'};
const handled=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift','e','q','c',' ','escape']);
const keyOf=e=>physical[e.code]??e.key.toLowerCase();
function centerStick(){const id=stick;stick=null;control.x=control.z=0;pad.firstElementChild.style.transform='';online?.controlChanged();if(id!==null&&pad.hasPointerCapture(id))pad.releasePointerCapture(id)}
function resetInputs(){keys.clear();control.run=false;padVector.x=padVector.z=0;padVector.run=false;centerStick();cancelShot()}
addEventListener('keydown',e=>{
  const k=keyOf(e), target=e.target;
  if(overlay()||mode==='intro'||e.ctrlKey||e.altKey||e.metaKey||!handled.has(k)||target.isContentEditable||/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName))return;
  if(k===' '&&target.tagName==='BUTTON'&&target.matches(':focus-visible'))return;
  e.preventDefault();keys.add(k);
  if(e.repeat)return;
  online?.controlChanged();
  if(k===' ')downShot('key');else if(k==='e')pass();else if(k==='q')dribble();else if(k==='c')changeCamera();else if(k==='escape'){if(mode==='online')online?.open();else hub()}
});
addEventListener('keyup',e=>{const k=keyOf(e);keys.delete(k);online?.controlChanged();if(k===' '&&shotInput==='key'){e.preventDefault();upShot('key')}});
addEventListener('blur',()=>{resetInputs();controller.drop()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInputs();controller.drop();last=0}});
coarse.addEventListener('change',()=>{screenControls=coarse.matches;refreshControls()});
$('controlsToggle').onclick=()=>{screenControls=!screenControls;if(!screenControls)resetInputs();refreshControls();can.focus({preventScroll:true})};

function stickMove(e){
  const r=pad.getBoundingClientRect(),x=(e.clientX-r.x-r.width/2)/(r.width*.36),z=(e.clientY-r.y-r.height/2)/(r.height*.36),m=Math.hypot(x,z);
  const strength=clamp((m-.11)/.89,0,1);
  control.x=m?x/m*strength:0;control.z=m?z/m*strength:0;
  pad.firstElementChild.style.transform='translate('+control.x*24+'px,'+control.z*24+'px)';online?.controlChanged();
}
pad.addEventListener('pointerdown',e=>{if(stick!==null||e.button!==0)return;e.preventDefault();stick=e.pointerId;pad.setPointerCapture(stick);stickMove(e)});
pad.addEventListener('pointermove',e=>{if(stick===e.pointerId)stickMove(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(type,e=>{if(stick===e.pointerId)centerStick()});
function bindHold(id,start,end,cancel){
  const b=$(id);let pointer=null;
  b.addEventListener('pointerdown',e=>{if(e.button!==0||pointer!==null)return;e.preventDefault();pointer=e.pointerId;b.setPointerCapture(pointer);start(pointer)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{
    if(pointer!==e.pointerId)return;const n=pointer;pointer=null;if(type==='pointerup')end(n);else cancel(n);
  });
}
bindHold('shot',downShot,upShot,n=>{if(shotInput===n)cancelShot()});
$('shot').onclick=e=>{if(e.detail===0){downShot('button');upShot('button')}};
bindHold('run',()=>control.run=true,()=>control.run=false,()=>control.run=false);
$('skill').onclick=e=>{dribble();if(e.detail>0)can.focus({preventScroll:true})};$('pass').onclick=e=>{pass();if(e.detail>0)can.focus({preventScroll:true})};$('start').onclick=begin;$('club').onclick=club;$('camera').onclick=changeCamera;$('sound').onclick=()=>{muted=!muted;$('sound').setAttribute('aria-pressed',String(!muted));$('sound').setAttribute('aria-label',muted?'تشغيل الصوت':'كتم الصوت');beep(655)};
$('dialog').addEventListener('close',()=>{if((mode==='penalty'&&pen?.done)||(mode==='match'&&match?.done)||(mode==='train'&&train?.done))hub();else can.focus({preventScroll:true})});
function begin(){hub();announce('اختار أي محطة أو امشِ ناحيتها')}
function controlsHelp(){
  card('التحكم','كمبيوتر: الأسهم أو WASD للحركة، Space للتسديد أو قطع الكرة، E للتمرير، Q للمراوغة، Shift للجري و C للكاميرا.',[
    ['الموبايل','حرّك العصاية على الشمال؛ في الجزاء حرّكها يمين وشمال للتصويب.','',null,null,true],
    ['الدراع','العصاية الشمال أو الأسهم للحركة. A / × تسديد، X / □ تمرير، RB / R1 سرعة، LT / L2 مراوغة، Y / △ كاميرا.','',null,null,true],
    ['قائمة الدراع','زر Menu / Options أو LB / L1 يفتح المحطات. A / × اختيار و B / ○ رجوع.','',null,null,true]
  ]);
}
function controllerMenu(){
  if(mode==='online'){online?.open();return}
  card('محطات المسيرة','حرّك العصاية أو الأسهم لاختيار المحطة. A / × للتأكيد.',[],[
    ['أوض الأونلاين',()=>online?.open()],...zones.map(z=>[z.label,()=>openZone(z.id)]),['اختيار الفريق',club],['شرح التحكم',controlsHelp],['رجوع للملعب',hub]
  ]);
  $('dialog').querySelector('.end button')?.focus({preventScroll:true});
}
function menuOptions(){return Array.from(($('onlineDialog').open?$('onlineDialog'):$('dialog')).querySelectorAll('button:not([disabled])'))}
const controller=window.DerbyPad({
  layer:()=>overlay()?'menu':mode==='intro'?'intro':'play',
  connected(ok){
    $('padStatus').hidden=!ok;
    $('padStatus').title=ok?'دراع متصل. اضغط Options / Menu لفتح المحطات.':'';
  },
  vector(x,z,run){padVector.x=x;padVector.z=z;padVector.run=run},
  cancel:()=>{if(shotInput==='gamepad')cancelShot()},
  start:begin, camera:changeCamera, pass, skill:dribble, menu:controllerMenu, back:()=>mode==='online'?online?.open():hub(),
  down:()=>downShot('gamepad'),up:()=>upShot('gamepad'),
  close:()=>{const box=$('onlineDialog').open?$('onlineDialog'):$('dialog');box.close()},
  focus(dir){const list=menuOptions(),idx=list.indexOf(document.activeElement);
    if(list.length)list[idx===-1?0:(idx+dir+list.length)%list.length].focus({preventScroll:false});},
  select(){const list=menuOptions(),b=list.includes(document.activeElement)?document.activeElement:list[0];b?.click()}
});
$('help').onclick=controlsHelp;
addEventListener('resize',layout);base();layout();write();setMode('intro');requestAnimationFrame(frame);

window.derbyBridge={
  bind(value){online=value}, quality:mode=>scene.quality(mode), enter(){setMode('online')}, exit(){hub()},
  move:()=>overlay()?{x:0,z:0,run:false}:{...moveInput(),run:keys.has('shift')||control.run||padVector.run},
  resetInputs,announce,beep,label,
  shotActive:()=>charge!==null,
  focus:()=>can.focus({preventScroll:true})
};
