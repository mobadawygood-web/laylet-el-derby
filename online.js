(() => {
  'use strict';
  const apiOrigin='https://laylet-el-derby-online.endlesspenguin128.chatgpt.site';
  const apiBase=location.hostname.endsWith('github.io')?apiOrigin:'';
  const bridge=window.derbyBridge, $=id=>document.getElementById(id);
  const colors=['#df3850','#e8f6f8','#7259fb','#36a2ff','#28de88','#f59e2b'];
  const levelNames=['سريع','محترف','نخبة'];
  const dlg=$('onlineDialog'), panel=$('onlinePanel'), names=$('onlineNames');
  const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
  const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
  const click=(text,fn,cls)=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b};
  const tag=(e,...kids)=>{e.append(...kids);return e;};
  const dig=s=>String(s).replace(/[٠-٩]/g,x=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/[۰-۹]/g,x=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(x))).replace(/[^\d]/g,'').slice(0,4);
  const storage={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}}};
  const key='derbyOnline:identity:v1', roomKey='derbyOnline:room:v1';
  let token=storage.get(key), player=null, r=null, selected='home', alertEl, busy=false, timer, generation=0, failures=0, knownRev=-1, packetAt=0, seenMatch='', notice=0, inMatch=false, viewKey='', shot=0, passN=0, skillN=0, power=.62, skillAt=0;
  let testPending=null;
  const remoteActors=new Map(), labels=new Map();
  const ballView={x:0,y:.42,z:0};
  let match=null,lastDraw=0,rtt=0,jitter=0,lastNet=0,prediction=null,previewProfile=new Map();
  let seq=Date.now()*10, ackTap=0,pulse=null,lastMove={x:0,z:0,run:false},pressedAt=0,lastSent=0,pendingCount=0,responseStamp=0,showFps=0,drawFrames=0,fpsStart=0;
  const seqNext=()=>seq=Math.max(seq+1,Date.now()*10);
  function kickNetwork(delay=25){
    if(!inMatch||!r||r.phase!=='match')return;
    clearTimeout(timer);const gen=generation;
    timer=setTimeout(()=>poll(gen),Math.max(delay,48-(performance.now()-lastSent)));
  }
  function controlChanged(){
    if(!inMatch||!r||r.phase!=='match')return;
    const v=bridge.move(), now=performance.now(), old=Math.hypot(lastMove.x,lastMove.z), mag=Math.hypot(v.x,v.z);
    if(Math.hypot(v.x-lastMove.x,v.z-lastMove.z)<.16&&lastMove.run===v.run)return;
    if(old<.12&&mag>=.12)pressedAt=now;
    if(mag<.12&&old>=.12&&now-pressedAt<175&&!dlg.open){
      pulse={id:seqNext(),x:lastMove.x,z:lastMove.z};
    }
    lastMove=v;kickNetwork();
  }
  let pinSeed=dig(new URLSearchParams(location.search).get('room')||'');
  const levelName=n=>levelNames[(n||2)-1];
  function say(s=''){if(alertEl)alertEl.textContent=s;}
  async function request(path,data){
    const res=await fetch(apiBase+'/api/'+path,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',
      signal:AbortSignal.timeout(path==='sync'?2400:5500),headers:{'content-type':'text/plain;charset=UTF-8'},body:JSON.stringify({token,...data})});
    const out=await res.json().catch(()=>({}));
    if(!res.ok)throw Object.assign(new Error(out.error||'مقدرناش نوصل لسيرفر الأونلاين.'),{status:res.status});
    return out;
  }
  function storeProfile(data){
    if(data.token){token=data.token;storage.set(key,token)}
    if(data.profile)player=data.profile;
  }
  async function task(fn,button){
    if(busy)return;
    busy=true;say('');if(button)button.disabled=true;
    try{await fn()}catch(e){say(e.name==='TimeoutError'?'الاتصال أخد وقت طويل. جرّب تاني.':e.message||'الاتصال مش مستقر. جرّب تاني.');}
    finally{busy=false;if(button)button.disabled=false}
  }
  function field(label,ctrl){return tag(node('label'),node('span',label),ctrl)}
  function box(title,text){return tag(node('section',null,'ol-card'),node('h3',title),node('p',text,'ol-copy'))}
  function opt(items,choice){
    const e=node('select');
    items.forEach(([v,name])=>{const o=node('option',name);o.value=v;e.append(o)});
    e.value=String(choice);return e;
  }
  function render(section=selected){
    selected=section;
    const title=section==='profile'?'اصنع لاعبك':section==='room'?'أوضة الأصحاب':'ماتش من أي مكان';
    const k=node('h2',title);k.id='onlineHeading';
    const dismiss=click(inMatch?'رجوع للماتش':'إغلاق',()=>dlg.close());
    panel.replaceChildren(tag(node('header'),tag(node('div'),node('span','ليلة الديربي / أونلاين','ol-tag'),k),dismiss));
    if(section==='profile')profileForm();
    else if(section==='room'&&r)roomForm();
    else home();
    alertEl=node('p','','ol-error');alertEl.setAttribute('role','status');panel.append(alertEl);
    if(failures>1)say('الاتصال ضعيف. بنحاول نوصل تاني.');
  }
  async function recover(){
    if(player||!token)return;
    try{storeProfile(await request('profile',{}))}
    catch(e){if(e.status===401){token=null;storage.set(key,null);storage.set(roomKey,null);}else throw e}
  }
  function ensurePlayer(next){
    if(player)return next();
    testPending=next;render('profile');
  }
  function home(){
    panel.append(node('p','افتح أوضة، ابعت الكود لأصحابك، والعبوا في نفس الفريق ضد الروبوتات. لحد ٤ لاعبين.','ol-copy'));
    if(player){
      panel.append(tag(click('',()=>render('profile'),'ol-identity'),node('span','⚽ '+player.name+' · تعديل اللاعب'),node('span','ريت '+player.rating,'ol-badge')));
    }else{
      panel.append(tag(click('',()=>{testPending=null;render('profile')},'ol-identity'),node('span','اصنع لاعبك وابدأ المشوار'),node('span','ريت ٤٠','ol-badge')));
    }
    const mode=opt([[1,'سريع'],[2,'محترف'],[3,'نخبة']],2);
    const createBtn=click('أنشئ أوضة',()=>{const l=Number(mode.value);ensurePlayer(()=>task(async()=>begin(await request('create',{level:l})),createBtn))},'primary');
    const createBox=box('اعمل سيرفر','هتاخد كود من ٤ أرقام تبعته لأصحابك.');
    createBox.append(field('قوة الروبوتات',mode),createBtn);
    const joinBox=box('ادخل مع أصحابك','اكتب نفس الكود اللي مع صاحب الأوضة.');
    const f=node('form');const pin=node('input');pin.id='olJoinCode';pin.inputMode='numeric';pin.maxLength=4;pin.pattern='[0-9]{4}';pin.autocomplete='off';pin.required=true;pin.value=pinSeed;pin.placeholder='0000';
    pin.oninput=()=>{pin.value=dig(pin.value);pinSeed=pin.value};
    const join=node('button','ادخل الأوضة');join.type='submit';
    f.onsubmit=e=>{e.preventDefault();const v=dig(pin.value);if(v.length!==4){say('اكتب كود من ٤ أرقام.');return}pinSeed=v;ensurePlayer(()=>task(async()=>begin(await request('join',{code:v})),join))};
    f.append(field('كود الأوضة',pin),join);joinBox.append(f);
    panel.append(tag(node('div',null,'online-grid'),createBox,joinBox));
    const last=dig(storage.get(roomKey)||'');
    if(last&&player)panel.append(tag(node('div',null,'ol-actions'),click('ارجع لآخر أوضة · '+last,()=>task(async()=>begin(await request('join',{code:last}))))));
    panel.append(node('p','شارك الكود بس مع اللي عايزهم يدخلوا. الشخصية بتفضل محفوظة في نفس المتصفح؛ استخدم اسم لعب مش اسمك الكامل.','ol-caption'));
  }
  function profileForm(){
    const name=node('input');name.required=true;name.maxLength=21;name.placeholder='مثلاً: بدوي 10';name.autocomplete='off';name.value=player?.name||'';
    const shirt=opt([[0,'أحمر'],[1,'أبيض'],[2,'بنفسجي'],[3,'سماوي'],[4,'أخضر'],[5,'ذهبي']],player?.shirt??0);
    const skin=opt([[0,'فاتح'],[1,'قمحي'],[2,'متوسط'],[3,'أسمر']],player?.skin??0);
    const hair=opt([[0,'أسود'],[1,'بني'],[2,'أشقر'],[3,'بني غامق']],player?.hair??0);
    const f=tag(node('form'),field('اسم في الملعب',name),tag(node('div',null,'online-grid'),field('لون القميص',shirt),field('لون البشرة',skin),field('لون الشعر',hair)));
    const b=node('button',player?'احفظ شكل اللاعب':'ابدأ من ريت ٤٠','primary');b.type='submit';
    f.append(tag(node('div',null,'ol-actions'),b,click('رجوع',()=>{testPending=null;render(r?'room':'home')})));
    f.onsubmit=e=>{e.preventDefault();if(busy)return;const next=testPending;testPending=null;void (async()=>{
      let saved=false;
      await task(async()=>{storeProfile(await request('profile',{save:true,name:name.value,shirt:+shirt.value,skin:+skin.value,hair:+hair.value}));saved=true},b);
      if(saved){render(r?'room':'home');if(next)next();}else testPending=next;
    })()};
    panel.append(f);
    if(!player)return;
    const wrap=box('ريت '+player.rating+' / ٩٩','معاك '+player.points+' نقطة تطوير · '+player.games+' ماتش مكتمل. كل ترقية بتزود الريت نقطة.');
    for(const [column,label] of [['pace','السرعة'],['finish','التسديد'],['control','التحكم']]){
      const n=player[column],cost=1+Math.floor(n/5);
      const up=click(n>=20?'أقصى مستوى':'طوّر · '+cost,()=>task(async()=>{storeProfile(await request('upgrade',{stat:column}));render('profile')},up));
      up.disabled=n>=20||player.rating>=99||player.points<cost;
      wrap.append(tag(node('div',null,'ol-up'),node('span',label+' · '+n+' / ٢٠'),up));
    }
    panel.append(wrap);
    const rewardBox=box('كود المكافأة','لو معاك كود، اكتبه هنا. كل كود يتستخدم مرة واحدة لكل لاعب.');
    const ff=node('form'),pin=node('input'),activate=node('button','استخدم الكود');
    ff.className='ol-redeem';pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=4;pin.required=true;pin.pattern='[0-9]{4}';
    pin.oninput=()=>{pin.value=dig(pin.value)};
    activate.type='submit';
    ff.onsubmit=e=>{e.preventDefault();if(busy)return;const entered=dig(pin.value);pin.value='';void task(async()=>{
      const result=await request('redeem',{code:entered});storeProfile(result);render('profile');say('اتضافت لك '+result.award+' نقطة تطوير.');
    },activate)};
    ff.append(field('كود المكافأة السري',pin),activate);rewardBox.append(ff);panel.append(rewardBox);

  }
  function joinURL(){
    const link=new URL(location.href);link.hash='';link.search='';link.searchParams.set('room',r.code);return link.href;
  }
  function roomForm(){
    const lobby=r.phase==='lobby',done=r.phase==='done',own=r.host===r.slot;
    const status=done?'الماتش خلص':lobby?'في انتظار أصحابك':'الماتش شغّال';
    panel.append(tag(node('div',null,'ol-card'),node('h3',status+' · روبوتات '+levelName(r.level)),
      node('div',r.code,'ol-code'),
      tag(node('div',null,'ol-actions'),click('انسخ الكود',async()=>{try{await navigator.clipboard.writeText(r.code);say('الكود اتنسخ.')}catch{say('الكود: '+r.code)}}),
      click('انسخ لينك الدعوة',async()=>{try{await navigator.clipboard.writeText(joinURL());say('لينك الدعوة اتنسخ.')}catch{say('شارك الكود '+r.code+' من نفس رابط اللعبة.')}}))));
    const people=node('ul',null,'ol-roster');
    for(const m of r.members){
      const dot=node('i',null,'online-dot');dot.style.setProperty('--color',colors[m.shirt]||colors[0]);
      const who=m.name+(m.slot===r.slot?' (إنت)':'')+(m.slot===r.host?' · المضيف':'')+(m.active?'':' · غير متصل');
      people.append(tag(node('li'),tag(node('span'),dot,node('span',who)),node('span','ريت '+m.rating,'ol-badge')));
    }
    panel.append(people);
    if(done&&r.match){
      const [a,b]=r.match.score;
      panel.append(box(a>b?'فريقكم كسب!':a===b?'تعادل':'الروبوتات كسبت',a+' : '+b+' · استلمت نقاط تطوير بعد الماتش. رصيدك دلوقتي: '+(player?.points??0)));
    }
    const bar=node('div',null,'ol-actions');
    if((lobby||done)&&own){
      const b=click(done?'ماتش تاني':'ابدأ الماتش',()=>task(async()=>apply(await request('start',{code:r.code})),b),'primary');bar.append(b);
    }else if(!lobby&&!done)bar.append(click('ارجع للماتش',()=>dlg.close(),'primary'));
    else bar.append(node('span','مستنيين المضيف يبدأ.','ol-copy'));
    if(lobby||done)bar.append(click('اللاعب والترقيات',()=>render('profile')));
    bar.append(click('اخرج من الأوضة',leave));
    panel.append(bar);
    if(lobby)panel.append(node('p','لما الماتش يبدأ، اللي مش جوّه الأوضة يستنى الجولة تخلص. ممكن تختبر الروبوتات لوحدك كمان.','ol-caption'));
  }
  function countersReset(){shot=passN=skillN=0;skillAt=0;power=.62;notice=0;remoteActors.clear();knownRev=-1;lastDraw=0;prediction=null;drawFrames=0;fpsStart=0;pulse=null;ackTap=0;lastMove={x:0,z:0,run:false};}
  function apply(v){
    storeProfile(v);
    const next=v.room;if(!next||(r&&r.code===next.code&&next.rev<r.rev))return;
    const changed=next.match?.id||'';
    if(changed!==seenMatch){seenMatch=changed;countersReset();match=null}
    r=next;ackTap=Math.max(ackTap,v.input?.tap||0);if(pulse&&ackTap>=pulse.id)pulse=null;previewProfile=new Map(r.members.map(x=>['p'+x.slot,x]));shot=Math.max(shot,v.input?.shot||0);passN=Math.max(passN,v.input?.pass||0);skillN=Math.max(skillN,v.input?.skill||0);
    if(next.match&&next.rev>=knownRev){
      if(next.rev!==knownRev){knownRev=next.rev;packetAt=performance.now()}
      match=next.match;
    }
    if(r.phase==='match'&&!inMatch){inMatch=true;bridge.enter();if(dlg.open)dlg.close();}
    if(r.phase==='done'&&inMatch&&!dlg.open){render('room');dlg.showModal();bridge.resetInputs();}
    const view=JSON.stringify([r.phase,r.host,r.members,player?.points,r.match?.done]);
    if(dlg.open&&selected==='room'&&view!==viewKey){viewKey=view;render('room')}
    if(inMatch&&match?.notice!==notice){notice=match.notice;bridge.announce(match.event);if(match.event.includes('جووول'))bridge.beep(760,.24,'triangle');}
  }
  let doneDisplayed='';
  function begin(v){
    generation++;clearTimeout(timer);failures=0;rtt=0;jitter=0;lastNet=0;lastSent=0;pendingCount=0;responseStamp=0;seenMatch='';doneDisplayed='';viewKey='';inMatch=false;match=null;countersReset();
    r=null;apply(v);storage.set(roomKey,r.code);
    if(r.phase!=='match'){render('room');if(!dlg.open)dlg.showModal()}
    const g=generation;timer=setTimeout(()=>poll(g),50);
  }
  async function poll(g){
    if(g!==generation||!r)return;
    const now=performance.now(), active=r.phase==='match', interval=active?(document.hidden?850:128):940;
    if(pendingCount>=(active?3:1)){timer=setTimeout(()=>poll(g),active?54:260);return}
    if(now-lastSent<44){timer=setTimeout(()=>poll(g),46-(now-lastSent));return}
    pendingCount++;lastSent=now;
    const sent=seqNext(), tap=pulse;
    timer=setTimeout(()=>poll(g),failures?Math.min(1800,interval+failures*210):interval);
    try{
      const data=await request('sync',{code:r.code,input:{...bridge.move(),shot,pass:passN,skill:skillN,power,seq:sent,tap:tap?.id||0,tx:tap?.x||0,tz:tap?.z||0}});
      if(g!==generation)return;
      const t=performance.now(),ms=t-now, prev=rtt||ms;
      rtt=prev*.82+ms*.18;jitter=jitter*.8+Math.abs(ms-prev)*.2;lastNet=t;
      if(data.room?.rev<(r?.rev??-1))return;
      if(sent<responseStamp&&data.room?.rev===r?.rev)return;
      responseStamp=Math.max(responseStamp,sent);
      const isDone=data.room?.phase==='done';
      if(isDone&&data.room.match.id===doneDisplayed&&!dlg.open){
        storeProfile(data);r=data.room;match=r.match;
      }else{apply(data);if(isDone)doneDisplayed=data.room.match.id;}
      if(failures){failures=0;say('');}
    }catch(e){
      if(g!==generation)return;
      failures++;
      if(e.status===404||e.status===403){stopSession();render('home');if(!dlg.open)dlg.showModal();say('الأوضة انتهت. اعمل أوضة جديدة.');return}
      if(failures===2){say('الاتصال ضعيف. بنحاول نوصل تاني.');if(inMatch)bridge.announce('الاتصال بيحاول يرجع');}
    }finally{if(g===generation)pendingCount=Math.max(0,pendingCount-1);}
  }
  function stopSession(){
    generation++;clearTimeout(timer);r=null;match=null;inMatch=false;countersReset();doneDisplayed='';
    storage.set(roomKey,null);names.replaceChildren();labels.clear();bridge.exit();
  }
  function leave(){
    const code=r?.code;
    stopSession();if(code)void request('leave',{code}).catch(()=>{});
    render('home');if(!dlg.open)dlg.showModal();
  }
  function open(){
    bridge.resetInputs();render(r?'room':'home');if(!dlg.open)dlg.showModal();
    if(token&&!player)void task(async()=>{await recover();if(dlg.open&&selected==='home')render('home');});
  }
  dlg.addEventListener('close',()=>{if(inMatch)bridge.focus();});
  $('onlineStart').onclick=open;$('onlineNav').onclick=open;$('onlineStatus').onclick=open;
  let fast=storage.get('derbyOnline:fast')==='1';
  function quality(){bridge.quality(fast?'fast':'auto');$('onlineQuality').setAttribute('aria-pressed',String(fast));$('onlineQuality').textContent=fast?'أداء خفيف ✓':'أداء خفيف'}
  $('onlineQuality').onclick=()=>{fast=!fast;storage.set('derbyOnline:fast',fast?'1':null);quality();bridge.focus()};
  quality();
  function localStep(e,a,move,dt,lag){
    const actual=Math.hypot(e.x-a.x,e.z-a.z), active=!match.done;
    if(!prediction||prediction.id!==a.id||!active||(match.wait>1.25&&actual>10&&lag<450)){
      prediction={id:a.id,vx:a.vx,vz:a.vz,rev:knownRev};
      e.x=a.x;e.z=a.z;e.fx=a.fx;e.fz=a.fz;e.step=a.step;e.kick=a.kick;
      return;
    }
    const m=Math.max(1,Math.hypot(move.x,move.z)), mineBall=match.ball.owner===a.id, quick=mineBall&&((a.dash||0)>0||performance.now()-skillAt<300), rate=(14.5+(player?.pace||0)*.15)*(quick?1.54:move.run&&a.stam>.11?1.35:1)*(mineBall?.95:1);
    const damp=1-Math.exp(-12*dt);
    const direction=quick&&Math.hypot(move.x,move.z)<.10?{x:e.fx||.68,z:e.fz||-.42}:move;
    prediction.vx+=(direction.x/m*rate-prediction.vx)*damp;prediction.vz+=(direction.z/m*rate-prediction.vz)*damp;
    if(prediction.rev!==knownRev){
      const lead=clip(rtt/1400,.03,.36), k=actual>7?.40:actual>3?.24:.11;
      e.x+=(a.x+a.vx*lead-e.x)*k;e.z+=(a.z+a.vz*lead-e.z)*k;
      prediction.rev=knownRev;
    }
    e.x=clip(e.x+prediction.vx*dt,-30.8,30.8);e.z=clip(e.z+prediction.vz*dt,-35,35);
    const v=Math.hypot(prediction.vx,prediction.vz);
    if(v>.42){e.fx=prediction.vx/v;e.fz=prediction.vz/v;e.step+=v*.58*dt}
    e.kick=Math.max(0,a.kick-clip(lag/1000,0,.28));
  }
  function draw(scene,t){
    if(!match||!inMatch)return false;
    const now=performance.now(), lag=Math.max(0,now-packetAt), age=clip((lag+Math.min(115,rtt*.38))/1000,0,jitter>90?.15:.25), dt=clip((now-(lastDraw||now-16))/1000,.001,.062);
    lastDraw=now;controlChanged();
    if(!fpsStart)fpsStart=now;

    const snap=1-Math.exp(-dt*(jitter>70?9:14));
    const self='p'+r.slot, move=bridge.move(), look=previewProfile;
    const avatars=match.actors.map(a=>{
      const skin=look.get(a.id),mine=a.id===self;
      let e=remoteActors.get(a.id);
      if(!e){e={...a};remoteActors.set(a.id,e)}
      if(mine)localStep(e,a,move,dt,lag);
      else{
        const nextX=clip(a.x+a.vx*age,-30.8,30.8),nextZ=clip(a.z+a.vz*age,-35,35),k=Math.hypot(e.x-a.x,e.z-a.z)>7?1:snap;
        e.x+=(nextX-e.x)*k;e.z+=(nextZ-e.z)*k;
        e.fx=a.fx;e.fz=a.fz;e.step=a.step+age*Math.hypot(a.vx,a.vz)*.56;e.kick=Math.max(0,a.kick-age);
      }
      e.color=a.side?'#399bfd':skin?colors[skin.shirt]:'#d8f78a';e.skin=skin?.skin;e.hair=skin?.hair;e.dash=Math.max(0,(a.dash||0)-age,mine&&skillAt>0?(.30-(now-skillAt)/1000):0);
      return e;
    });
    const b=match.ball, owner=remoteActors.get(b.owner);
    const targetX=owner?owner.x+owner.fx*.99:b.x+b.vx*age*0.65,targetZ=owner?owner.z+owner.fz*.99:b.z+b.vz*age*.65;
    const ballRate=Math.hypot(ballView.x-targetX,ballView.z-targetZ)>10?1:Math.max(.44,snap);
    ballView.x+=(targetX-ballView.x)*ballRate;ballView.z+=(targetZ-ballView.z)*ballRate;ballView.y+=(b.y-ballView.y)*ballRate;
    const who=remoteActors.get(self)??avatars[0];
    if(!who)return false;
    const rendered=scene.draw({mode:'match',player:who,actors:avatars,ball:{...ballView,owner},zones:[],markers:new Map(),gates:[],particles:[],color:'#df3850',time:t,networked:true});
    if(rendered!==false)drawFrames++;
    if(now-fpsStart>=1000){showFps=Math.round(drawFrames*1000/(now-fpsStart));drawFrames=0;fpsStart=now;}
    for(const [id,m] of look){
      const a=remoteActors.get(id);if(!a)continue;
      let e=labels.get(id);if(!e){e=node('span',m.name,'ol-world');e.dataset.self=String(id===self);names.append(e);labels.set(id,e)}
      if(e.textContent!==m.name)e.textContent=m.name;
      const p=scene.project(a.x,3.67,a.z);
      e.hidden=!p||p[0]<35||p[0]>innerWidth-35||p[1]<112||p[1]>innerHeight-140;
      if(!e.hidden){e.style.setProperty('--xx',p[0]+'px');e.style.setProperty('--yy',p[1]+'px');}
    }
    for(const [id,e] of labels)if(!look.has(id)){labels.delete(id);e.remove()}
    return true;
  }
  function hud(){
    if(!match||!r)return;
    const a=match.actors.find(q=>q.id==='p'+r.slot);
    bridge.label('modeName','صحابك ضد الروبوتات');bridge.label('score',match.score[0]+' : '+match.score[1]);bridge.label('clock',Math.ceil(match.t)+' ث');
    bridge.label('onlineStatus','الأوضة '+r.code+' · ريت '+(player?.rating??40));
    const stalled=lastNet&&performance.now()-lastNet>1200;
    const ping=$('onlinePing');bridge.label('onlineFPS',showFps?showFps+' FPS':'');bridge.label('onlinePing',stalled?'الاتصال ضعيف':rtt?Math.round(rtt/10)*10+' ms':'');ping.dataset.bad=String(Boolean(stalled||rtt>280));
    bridge.label('hint',match.wait>0?match.event:match.ball.owner==='p'+r.slot?'الكورة معاك: E تمرير سريع · Q مراوغة.':'قرّب من البوت واضغط تسديد / قطع عشان تاخد الكورة.');
    $('skill').classList.toggle('skill-ready',(a?.dashCD??0)===0&&match.ball.owner==='p'+r.slot);
    $('onlineEnergy').style.transform='scaleX('+(a?.stam??1)+')';
  }
  function skill(){
    if(!inMatch||!match||match.done||match.wait>0)return;
    const a=match.actors.find(x=>x.id==='p'+r.slot);
    if(match.ball.owner!=='p'+r.slot){bridge.announce('لازم الكورة تبقى معاك عشان تراوغ.');return}
    if((a?.dashCD||0)>.10||performance.now()-skillAt<700||a?.stam<.14)return;
    skillAt=performance.now();skillN++;kickNetwork();
    bridge.beep(360,.10,'triangle',.037);
  }
  bridge.bind({open,draw,hud,controlChanged,skill,canPlay:()=>inMatch&&match&&!match.done&&match.wait<=0,
    shoot:p=>{if(inMatch&&match&&!match.done){power=p;shot++;kickNetwork()}},
    pass:()=>{if(inMatch&&match&&!match.done&&match.wait<=0){passN++;kickNetwork()}}
  });
  if(pinSeed)open();
})();
