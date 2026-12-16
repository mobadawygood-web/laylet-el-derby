'use strict';
// Browser-standard controller mapping (Xbox / PlayStation layout).
window.DerbyPad = function makeController(api, read = () => navigator.getGamepads?.() ?? []) {
  const A=0,B=1,X=2,Y=3,LB=4,RB=5,LT=6,RT=7,START=9,UP=12,DOWN=13,LEFT=14,RIGHT=15;
  let index=null, previous=[], menuDirection=0, nextMove=0, shooting=false;
  const idle=()=>api.vector(0,0,false);
  function drop(){
    if(index!==null){api.cancel();api.connected(false)}
    index=null;previous=[];menuDirection=0;nextMove=0;shooting=false;idle();
  }
  function tick(t){
    let all;try{all=Array.from(read()).filter(p=>p?.connected&&p.mapping==='standard')}catch{all=[]}
    const pad=all.find(p=>p.index===index)??all[0];if(!pad){drop();return}
    if(pad.index!==index){drop();index=pad.index;api.connected(true)}
    const pressed=Array.from(pad.buttons,b=>Boolean(b?.pressed||b?.value>.58));
    const hit=i=>Boolean(pressed[i]&&!previous[i]),release=i=>!pressed[i]&&previous[i];
    let x=pad.axes[0]||0,z=pad.axes[1]||0;
    if(pressed[LEFT]||pressed[RIGHT]) x=Number(Boolean(pressed[RIGHT]))-Number(Boolean(pressed[LEFT]));
    if(pressed[UP]||pressed[DOWN]) z=Number(Boolean(pressed[DOWN]))-Number(Boolean(pressed[UP]));
    const m=Math.hypot(x,z),scale=m>.2?Math.min(1,(m-.2)/.8)/m:0;
    x*=scale;z*=scale;
    let layer=api.layer();
    if(layer==='menu'){
      idle();
      const dir=Math.abs(z)>.44?Math.sign(z):Math.abs(x)>.44?Math.sign(x):0;
      if(dir&&(dir!==menuDirection||t>=nextMove)){
        api.focus(dir);nextMove=t+(dir===menuDirection?158:280);
      }
      menuDirection=dir;
      if(hit(B)||hit(START)||hit(LB))api.close();
      else if(hit(A))api.select();
    }else{
      menuDirection=0;
      if(layer==='intro'){
        idle();if(hit(A)||hit(START))api.start();
      }else if(hit(START)||hit(LB)){
        idle();api.menu();
      }else if(hit(B)){
        idle();api.back();
      }else{
        api.vector(x,z,Boolean(pressed[RB]||pressed[RT]));
        if(hit(Y))api.camera();
        if(hit(X))api.pass();if(hit(LT))api.skill?.();
        if(hit(A)){shooting=true;api.down();}
        if(release(A)&&shooting){shooting=false;api.up();}
      }
    }
    if(layer!=='play'||!pressed[A])shooting=false;
    previous=pressed;
  }
  return {tick,drop};
};
