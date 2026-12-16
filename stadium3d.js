/* Derby Night: world-space mesh renderer, with GPU depth testing and a
   clipped software 3D raster path for devices without WebGL. */
window.Derby3D = (() => {
  'use strict';
  const PI=Math.PI,TAU=2*PI,near=.38,far=195;
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n)};
  const sun=unit([-0.55,.9,.31]), palette=new Map(), fog=[.108,.183,.22];
  const rgb=h=>{if(Array.isArray(h))return h;if(!palette.has(h))palette.set(h,[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255));return palette.get(h)};
  const scale=(c,s)=>rgb(c).map(v=>Math.min(1,v*s));
  function tri(m,a,b,c,h,em=false){
    const n=unit(cross(sub(b,a),sub(c,a))),l=em?1:.62+.39*Math.max(0,dot(n,sun))+.13*Math.max(0,-dot(n,sun));
    const k=scale(h,l);
    m.push(...a,...k,...b,...k,...c,...k);
  }
  function quad(m,a,b,c,d,h,e){tri(m,a,b,c,h,e);tri(m,a,c,d,h,e)}
  const cube=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
  function block(m,x,y,z,w,h,d,c,e=false,angle=0){
    const co=Math.cos(angle),si=Math.sin(angle),p=cube.map(([a,b,f])=>[x+a*w/2*co+f*d/2*si,y+b*h/2,z-a*w/2*si+f*d/2*co]);
    for(const [i,j,k,l] of faces)quad(m,p[i],p[j],p[k],p[l],c,e);
  }
  function ground(m,a,b,c,d,y,col){quad(m,[a,y,b],[a,y,d],[c,y,d],[c,y,b],col,true)}
  function beam(m,a,b,r,c,n=5,r2=r,e=false){
    const d=unit(sub(b,a)),t=unit(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(t,d),A=[],B=[];
    for(let i=0;i<n;i++){const angle=i*TAU/n,u=t.map((s,j)=>s*Math.cos(angle)+v[j]*Math.sin(angle));A.push(a.map((s,j)=>s+u[j]*r));B.push(b.map((s,j)=>s+u[j]*r2))}
    for(let i=0;i<n;i++){const j=(i+1)%n;quad(m,A[i],A[j],B[j],B[i],c,e)}
    for(let i=1;i<n-1;i++){tri(m,A[0],A[i+1],A[i],c,e);tri(m,B[0],B[i],B[i+1],c,e)}
  }
  function ring(m,x,y,z,r,ww,c,n=40){
    for(let i=0;i<n;i++){const a=i*TAU/n,b=(i+1)*TAU/n,p=(t,d)=>[x+Math.cos(t)*d,y,z+Math.sin(t)*d];quad(m,p(a,r),p(a,r+ww),p(b,r+ww),p(b,r),c,true)}
  }
  function line(m,x,z,X,Z,w,c='#c7e8d8',y=.027){
    const d=Math.hypot(X-x,Z-z)||1,a=(Z-z)*w/(2*d),b=(x-X)*w/(2*d);
    quad(m,[x+a,y,z+b],[X+a,y,Z+b],[X-a,y,Z-b],[x-a,y,z-b],c,true);
  }
  function oval(m,x,y,z,rx,ry,rz,c,rot=0,lines=5,sides=9,football=false,tilt=0){
    const co=Math.cos(rot),si=Math.sin(rot),Tc=Math.cos(tilt),Ts=Math.sin(tilt),p=(i,j)=>{const a=(i/lines-.5)*PI,b=j*TAU/sides,q=Math.cos(a),y0=ry*Math.sin(a),z0=rz*q*Math.sin(b),u=rx*q*Math.cos(b),v=y0*Ts+z0*Tc;
      return [x+u*co+v*si,y+y0*Tc-z0*Ts,z-u*si+v*co]};
    for(let i=0;i<lines;i++)for(let j=0;j<sides;j++){const col=football&&(i===0&&j%3===0||i===lines-1&&j%3===1||(2*i+3*j)%13<2)?'#1a2533':c;
      quad(m,p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col);
    }
  }
  function shadow(m,x,z,w,d){const y=.049;for(let i=0;i<13;i++){const t=i*TAU/13,s=(i+1)*TAU/13;tri(m,[x,y,z],[x+w*Math.cos(t),y,z+d*Math.sin(t)],[x+w*Math.cos(s),y,z+d*Math.sin(s)],'#184834',true)}}
  function goal(m,z){
    const s=Math.sign(z),back=z+s*5.15,h=4.65,bl='#dcecf1',net='#789b95';
    for(const x of [-9.77,9.77]){
      beam(m,[x,0,z],[x,h,z],.17,bl,8);
      beam(m,[x,h,z],[x,h-.2,back],.105,bl,6);
      beam(m,[x,0,z],[x,0,back],.105,bl,6);
      beam(m,[x,0,back],[x,h-.2,back],.095,bl,6);
      for(let y=.63;y<h;y+=.65)beam(m,[x,y,z],[x,y-.13,back],.025,net,3);
      for(let d=.77;d<4.9;d+=.78)beam(m,[x,0,z+s*d],[x,h-.2*d/5.15,z+s*d],.024,net,3);
    }
    beam(m,[-9.77,h,z],[9.77,h,z],.17,bl,8);
    beam(m,[-9.77,h-.2,back],[9.77,h-.2,back],.10,bl,6);
    for(let y=.64;y<h-.25;y+=.65)beam(m,[-9.77,y,back],[9.77,y,back],.025,net,3);
    for(let x=-9.13;x<9.3;x+=.67){
      beam(m,[x,0,back],[x,h-.2,back],.024,net,3);
      beam(m,[x,h,z],[x,h-.2,back],.022,net,3);
    }
  }
  let seed=921;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  function stadium(gpu){
    const m=[];seed=921;
    for(let z=-47;z<47;z+=4.7)for(let x=-37;x<37;x+=4.625){
      const chosen=Math.abs(z+2.3)<37.7?((Math.floor((z+47.05)/9.4)%2)?'#226446':'#2b7550'):'#205740';
      ground(m,x,z,x+4.625,z+4.7,0,scale(chosen,.955+rand()*.08));
    }
    for(let i=0;i<(gpu?3000:290);i++){
      const x=rand()*72-36,z=rand()*89-44.5,s=.02+rand()*.11;
      tri(m,[x,.012,z],[x+s,.045+rand()*.045,z+.06],[x+s*2,.012,z-.028],rand()<.5?'#2d7750':'#2a6345',true);
    }
    for(let z=-46;z<46;z+=5){
      ground(m,-46,z,-37,z+5,-.018,'#243341');ground(m,37,z,46,z+5,-.018,'#243341');
    }
    for(let x=-46;x<46;x+=5){ground(m,x,-56,x+5,-47,-.01,'#243341');ground(m,x,47,x+5,56,-.01,'#243341')}
    const L=(x,z,X,Z,w=.16)=>line(m,x,z,X,Z,w);
    for(const s of [-1,1]){
      L(s*31,-36.6,s*31,36.6);L(-31,s*36.6,31,s*36.6);
      for(const [x,d] of [[15.7,12.1],[10.6,5.1]]){const top=s*(36.6-d);L(-x,s*36.6,-x,top);L(x,s*36.6,x,top);L(-x,top,x,top)}
      ring(m,0,.032,s*27.7,.025,.17,'#e3f3e6',14);
      const za=s*27.7;
      for(let i=0;i<16;i++){const a=.47+i*(PI-.94)/16,b=.47+(i+1)*(PI-.94)/16;L(Math.cos(a)*7,za-s*Math.sin(a)*7,Math.cos(b)*7,za-s*Math.sin(b)*7,.13)}
      goal(m,s*36.6);
    }
    L(-31,0,31,0);ring(m,0,.03,0,7.3,.16,'#c7e8d8',56);ring(m,0,.034,0,.025,.19,'#e3f3e6',14);
    const banners=['#172846','#293256','#26463b','#365264'];
    for(const s of [-1,1])for(const axis of [0,1]){
      const p=(u,y,d)=>axis?[s*d,y,u]:[u,y,s*d], w=axis?51:44,start=axis?39.5:48.6;
      const Box=(u,y,d,a,b,c,h,e=false)=>{const q=p(u,y,d);block(m,...q,axis?c:a,b,axis?a:c,h,e)};
      for(let a=-w+2;a<w;a+=4.6){
        Box(a,.69,start,4.36,1.34,.20,banners[((a+w)/4.6|0)%4],true);
        Box(a,1.32,start-.13,3.8,.08,.14,a%3<1?'#d8fb65':'#7db4db',true);
      }
      for(let row=0;row<7;row++){
        const z=start+3+row*1.75,y=1.23+row*.81;
        Box(0,y-.38,z,2*w,.75,1.77,row%2?'#333c52':'#293547');
        for(let u=-w+1;u<w;u+=gpu?1.15:4.1){
          if(rand()<.18||Math.abs(u%13)<.77)continue;
          const coat=['#8cacc1','#6a6fa6','#b64152','#d2dab5','#414a68','#7181b5','#579584','#dc966f'][(rand()*8)|0];
          Box(u,y+.50,z,.47,.61,.34,coat);
          Box(u,y+.94,z-.08,.30,.32,.28,rand()<.5?'#a6857a':'#c9aa94');
        }
      }
      Box(0,7.1,start+15,2*w,1.0,.35,'#44536b');
      Box(0,7.55,start+15,2*w,.08,.41,'#7197b5',true);
      Box(0,9.15,start+16,2*w+2,.56,3.1,'#19273d');
      Box(0,8.9,start+14.4,2*w+2,.08,.08,'#86aad6',true);
      for(let u=-w+1;u<w;u+=9.5)Box(u,7.8,start+14.9,.24,2.5,2.3,'#313f56');
    }
    for(const x of [-42,42])for(const z of [-50,50]){
      beam(m,[x,0,z],[x,19.4,z],.33,'#526780',6,.14);
      block(m,x,19.1,z,5.7,1.9,.78,'#25384d');
      for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++)block(m,x+i*.98,19.1+j*.44,z-Math.sign(z)*.49,.75,.33,.15,'#dbefff',true);
    }
    return m;
  }
  function person(m,a,c,active,time,lite){
    const skin=['#ddb595','#a67158','#e0b18b','#95664f'][a.skin??a.n%4],hair=['#23232c','#633824','#ad803d','#30283c'][a.hair??a.n%4];
    const angle=Math.atan2(a.fx,a.fz),cs=Math.cos(angle),sn=Math.sin(angle);
    const was=a.drawStep??a.step;a.drawStep=a.step;
    a.stride=(a.stride||0)*.78+Math.min(1,Math.abs(a.step-was)*10)*.22;
    const stride=a.stride,phase=a.step*1.92,hop=.12*Math.abs(Math.sin(phase))*stride,bob=.04*Math.sin(time*3+a.n)+hop;
    const P=(x,y,z)=>[a.x+x*cs+z*sn,y,a.z-x*sn+z*cs];
    const U=(x,y,z,rx,ry,rz,c,n=4,k=8)=>oval(m,...P(x,y,z),rx,ry,rz,c,angle,n,k);
    const B=(x,y,z,w,h,d,c,e=false)=>block(m,...P(x,y,z),w,h,d,c,e,angle);
    const limb=(p,q,r,c,end=r)=>beam(m,P(...p),P(...q),r,c,lite?4:6,end);
    shadow(m,a.x+.2,a.z+.12,.87,.70);
    if(active){ring(m,a.x,.043,a.z,1.04,.12,'#dbfb65',22)}
    if(a.dash>0){ring(m,a.x-a.fx*.32,.061,a.z-a.fz*.32,1.0+(.34-a.dash)*2.3,.13,'#78e9ff',24);}
    U(0,2.19+bob,0,.54,.69,.33,c,lite?3:5,lite?7:10);
    B(0,1.66+bob,0,.8,.44,.52,'#192334');
    for(const s of [-1,1]){
      const swing=Math.sin(phase)*stride*s,kick=a.kick>0&&s>0?.74*Math.sin(Math.min(1,a.kick/.27)*PI*.8):0;
      const hip=[s*.255,1.68+bob,-.025];
      const knee=[s*.29,1.03+bob+Math.max(0,kick)*.10,swing*.41+kick];
      const foot=[s*.32,.27+Math.max(0,-swing)*.22+Math.max(0,kick)*.42,swing*.78+kick*1.63];
      limb(hip,knee,.235,'#192334',.17);
      limb(knee,[foot[0],foot[1]+.39,foot[2]-.02],.144,skin,.116);
      limb([foot[0],foot[1]+.43,foot[2]-.02],foot,.128,scale(c,.99),.12);
      U(foot[0],foot[1]-.055,foot[2]+.13,.16,.105,.34,active?'#d8fc79':'#263649',3,7);
      const shoulder=[s*.52,2.67+bob,-.04],elbow=[s*.73,2.15+bob,-swing*.44],hand=[s*.75,1.78+bob,-swing*.75+.16];
      limb(shoulder,elbow,.163,c,.125);limb(elbow,hand,.117,skin,.091);
      U(...hand,.104,.152,.106,skin,3,7);
    }
    limb([0,2.76+bob,0],[0,3.02+bob,0],.164,skin,.15);
    U(0,3.22+bob,.026,.287,.34,.254,skin,lite?4:6,lite?7:10);
    U(0,3.37+bob,-.042,.293,.245,.254,hair,lite?3:4,lite?6:9);
    U(0,3.18+bob,.239,.076,.071,.063,skin,3,7);
    if(!lite)for(const side of [-1,1]){U(side*.107,3.261+bob,.241,.042,.022,.022,'#e7ddc5',3,6);U(side*.107,3.260+bob,.263,.018,.016,.011,'#253344',3,5);}
    const col=c==='#e8f6f8'?'#282132':'#f2f3de';
    B(0,2.34+bob,.306,.265,.092,.035,col,true);
    const digits={'1':[[1,0,1,4],[0,4,2,4]],'4':[[0,0,0,2],[0,2,2,2],[2,0,2,4]],'7':[[0,0,2,0],[2,0,2,4]],'9':[[0,0,2,0],[0,0,0,2],[0,2,2,2],[2,0,2,4]],'0':[[0,0,2,0],[0,4,2,4],[0,0,0,4],[2,0,2,4]]};
    for(const [i,d] of [...String(a.n)].entries())for(const [x,y,X,Y] of digits[d]||[]) {
      const k=String(a.n).length===2?-.22+i*.25:-.11;
      limb([-k-x*.088,2.52+bob-y*.095,-.337],[-k-X*.088,2.52+bob-Y*.095,-.337],.025,col);
    }
  }
  const exp=(a,b,s)=>a+(b-a)*s;
  function camera(pos,target,w,h){
    const f=unit(sub(target,pos)),r=unit(cross(f,[0,1,0])),u=cross(r,f);
    const sy=1/Math.tan((w<h?.89:.83)/2),sx=sy/Math.max(.45,w/h);
    const A=(far+near)/(far-near),B=-2*far*near/(far-near);
    const rows=[r.map(v=>v*sx).concat(-dot(r,pos)*sx),u.map(v=>v*sy).concat(-dot(u,pos)*sy),f.map(v=>v*A).concat(-dot(f,pos)*A+B),f.concat(-dot(f,pos))];
    return {pos,f,r,u,sx,sy,w,h,m:new Float32Array(rows[0].flatMap((_,i)=>rows.map(q=>q[i])))};
  }
  function cv(cam,x,y,z){
    const {pos,f,r,u,sx,sy}=cam,dx=x-pos[0],dy=y-pos[1],dz=z-pos[2];
    return [(dx*r[0]+dy*r[1]+dz*r[2])*sx,(dx*u[0]+dy*u[1]+dz*u[2])*sy,dx*f[0]+dy*f[1]+dz*f[2]];
  }
  function pixel(c,p){return [(p[0]/p[2]*.5+.5)*c.w,(.5-p[1]/p[2]*.5)*c.h,p[2]]}
  function cut(poly){
    const out=[];let old=poly[poly.length-1];
    for(const p of poly){
      if((old[2]>=near)!==(p[2]>=near)){const s=(near-old[2])/(p[2]-old[2]);out.push([exp(old[0],p[0],s),exp(old[1],p[1],s),near]);}
      if(p[2]>=near)out.push(p);old=p;
    }return out;
  }
  function gpuView(gl){
    const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
    const vs=compile(gl.VERTEX_SHADER,'attribute vec3 a;attribute vec3 b;uniform mat4 M;varying vec3 C;varying float D;void main(){gl_Position=M*vec4(a,1.);C=b;D=gl_Position.w;}');
    const fs=compile(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 C;varying float D;void main(){float fog=smoothstep(42.,155.,D)*.75;gl_FragColor=vec4(mix(C,vec3(.108,.183,.22),fog),1.); }');
    const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
    const A=gl.getAttribLocation(p,'a'),B=gl.getAttribLocation(p,'b'),M=gl.getUniformLocation(p,'M');
    const s=gl.createBuffer(),d=gl.createBuffer(),verts=new Float32Array(stadium(true));
    let previous=null;
    gl.bindBuffer(gl.ARRAY_BUFFER,s);gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);gl.enableVertexAttribArray(A);gl.enableVertexAttribArray(B);
    function draw(buffer,len){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.vertexAttribPointer(A,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(B,3,gl.FLOAT,false,24,12);gl.drawArrays(gl.TRIANGLES,0,len/6)}
    return (canvas,c,stream)=>{gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(M,false,c.m);draw(s,verts.length);
      if(stream!==previous){gl.bindBuffer(gl.ARRAY_BUFFER,d);gl.bufferData(gl.ARRAY_BUFFER,stream instanceof Float32Array?stream:new Float32Array(stream),gl.DYNAMIC_DRAW);previous=stream}draw(d,stream.length)};
  }
  function cpuView(g){
    const base=stadium(false),cache=new Map();
    return (canvas,c,stream)=>{
      g.setTransform(canvas.width/c.w,0,0,canvas.height/c.h,0,0);g.clearRect(0,0,c.w,c.h);
      const turf=[],markings=[],polygons=[];
      // Split surfaces and draw nearer fragments last. Every vertex is projected from XYZ.
      for(const mesh of [base,stream])for(let i=0;i<mesh.length;i+=18){
        let v=[cv(c,mesh[i],mesh[i+1],mesh[i+2]),cv(c,mesh[i+6],mesh[i+7],mesh[i+8]),cv(c,mesh[i+12],mesh[i+13],mesh[i+14])];
        if(v.every(p=>p[2]<near)||v.every(p=>p[2]>far))continue;
        if(v.some(p=>p[2]<near))v=cut(v);
        const q=v.map(p=>pixel(c,p));
        if(q.every(p=>p[0]<-1)||q.every(p=>p[0]>c.w+1)||q.every(p=>p[1]<-1)||q.every(p=>p[1]>c.h+1))continue;
        const d=q.reduce((n,p)=>n+p[2],0)/q.length, a=q[0],b=q[1],k=q[2];
        if(Math.abs((b[0]-a[0])*(k[1]-a[1])-(b[1]-a[1])*(k[0]-a[0]))<.15)continue;
        const f=Math.max(0,Math.min(.8,(d-42)/137)),rgb=fog.map((r,j)=>Math.round(exp(mesh[i+3+j],r,f)*255));
        const n=(rgb[0]<<16)|(rgb[1]<<8)|rgb[2];if(!cache.has(n))cache.set(n,'rgb('+rgb.join(',')+')');
        const y0=mesh[i+1],y1=mesh[i+7],y2=mesh[i+13];
        const list=y0<=0&&y1<=0&&y2<=0?turf:y0<=.1&&y1<=.1&&y2<=.1?markings:polygons;
        list.push([d,q,cache.get(n)]);
      }
      for(const group of [turf,markings,polygons]){group.sort((a,b)=>b[0]-a[0]);
      for(const [,v,col] of group){g.fillStyle=g.strokeStyle=col;g.lineWidth=.47;g.beginPath();g.moveTo(v[0][0],v[0][1]);for(let i=1;i<v.length;i++)g.lineTo(v[i][0],v[i][1]);g.closePath();g.fill();g.stroke()}}
    };
  }
  function create(main,fallback){
    let render,canvas=main,backend='webgl';
    const enableCPU=()=>{if(backend==='software')return;backend='software';canvas=fallback;canvas.hidden=false;render=cpuView(fallback.getContext('2d'));document.getElementById('game').dataset.renderer='software'};
    try{const gl=main.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false});if(!gl)throw Error('No WebGL');render=gpuView(gl);main.addEventListener('webglcontextlost',e=>{e.preventDefault();enableCPU()},{once:true});}
    catch{enableCPU()}
    let w=1,h=1,c,pos,target,tactical=false,previousMode='',last=-10;
    let quality='auto',mesh=null,meshAt=-10,meshMode='';
    const resize=()=>{w=Math.max(1,main.clientWidth);h=Math.max(1,main.clientHeight);const d=Math.min(devicePixelRatio||1,quality==='fast'?.86:backend==='software'?1.0:1.30,(quality==='fast'?1050:1500)/w,(quality==='fast'?730:960)/h);
      for(const el of [main,fallback]){el.width=Math.round(w*d);el.height=Math.round(h*d);}
    };
    function draw(s){
      const {mode,player,ball,time}=s,wide=w>h;
      if(backend==='software'&&time-last<(s.networked?.040:.033)&&mode===previousMode)return false;
      const step=Math.max(.015,Math.min(.05,time-last));last=time;
      let P,T;
      if(mode==='intro'){const a=-.41+Math.sin(time*.11)*.25;P=[Math.sin(a)*48,20.5,Math.cos(a)*49];T=[-5,1,-11];}
      else if(mode==='penalty'){P=[aimX(s.aim)*.15,tactical?16:6.2,tactical?37:wide?28.7:29.5];T=[aimX(s.aim)*.36,1.35,tactical?-12:-8];}
      else if(tactical){P=[player.x*.32,wide?35:42,player.z*.3+38];T=[player.x*.47,0,player.z*.46-5];}
      else {const x=player.x*(s.networked?1:.80),z=player.z;P=[x,wide?8.8:10,z+(wide?15.5:17)];T=[x*.98,1.1,z-(wide?10:8)];}
      const fast=1-Math.exp(-step*6);
      if(mode!==previousMode||!pos){pos=P;target=T;previousMode=mode;}else{pos=pos.map((v,i)=>exp(v,P[i],fast));target=target.map((v,i)=>exp(v,T[i],fast));}
      c=camera(pos,target,w,h);
      const lite=quality==='fast'||backend==='software';
      if(!mesh||meshMode!==mode||backend==='software'||!s.networked||time-meshAt>=(lite?.057:.032)){
      const m=[];
      if(mode==='hub'||mode==='intro'){
        for(const z of s.zones){ring(m,z.x,.048,z.z,4.16,.17,z.c,30);ring(m,z.x,.036,z.z,3.65,.09,scale(z.c,.72),30);
          for(const side of [-1,1]){const a=z.x+side*3.4;block(m,a,.65,z.z-2.35,.34,1.3,.42,'#263749');block(m,a,1.28,z.z-2.35,.39,.14,.47,z.c,true);}
        }
      }
      if(mode==='train'&&!s.train.done)for(let i=s.train.gate;i<s.gates.length;i++){
        const [x,z]=s.gates[i],col=i===s.train.gate?'#9afaff':'#457d91';
        ring(m,x,.046,z,3.08,.20,col,28);
        for(const side of [-1,1]){block(m,x+side*2.85,1.18,z,.26,2.36,.29,'#264959');block(m,x+side*2.85,1.21,z+.17,.145,2.28,.08,col,true);}
        beam(m,[x-2.85,2.38,z],[x+2.85,2.38,z],.076,col,4,.076,true);
      }
      if(mode==='penalty'&&!s.pen.anim&&!s.pen.delay){
        const x=aimX(s.aim), z=-36.40, y=2.31;
        for(let i=0;i<20;i++){const a=i*TAU/20,b=(i+1)*TAU/20,r=.49;beam(m,[x+Math.cos(a)*r,y+Math.sin(a)*r,z],[x+Math.cos(b)*r,y+Math.sin(b)*r,z],.065,'#d9fb67',3,.065,true);}
        for(let p=0;p<1;p+=.0625){const zz=exp(10,z,p),xx=x*p;line(m,xx,zz,xx+x*.019,zz-.78,.066,'#a7d068',.04);}
      }
      for(const a of s.actors)person(m,a,a.color||(a.side?'#399bfd':s.color),a===player&&mode!=='intro',time,lite);
      shadow(m,ball.x,ball.z,.51,.38);
      oval(m,ball.x,Math.max(.42,ball.y),ball.z,.405,.405,.405,'#f5f4df',time*(ball.owner?2:6),lite?5:7,lite?8:12,true,time*(ball.owner?2:8));
      for(const p of s.particles.slice(-35))block(m,p.x,p.y,p.z,.09+p.t*.16,.12,.10,p.c,true,p.t*3);
      mesh=backend==='webgl'?new Float32Array(m):m;meshAt=time;meshMode=mode;
      }
      render(canvas,c,mesh);
      for(const zone of s.zones){
        if(mode!=='hub')continue;
        const p=cv(c,zone.x,1.12,zone.z),el=s.markers.get(zone.id);
        if(p[2]<near){el.hidden=true;continue}
        const [x,y]=pixel(c,p);el.hidden=x<35||x>w-35||y<87||y>h-108;
        if(!el.hidden){el.style.setProperty('--xx',x+'px');el.style.setProperty('--yy',y+'px')}
      }
      return true;
    }
    return {resize,draw,quality(value){if(quality!==value){quality=value;mesh=null;resize()}},project(x,y,z){if(!c)return null;const p=cv(c,x,y,z);return p[2]<near?null:pixel(c,p)},toggle(){tactical=!tactical;return tactical},get backend(){return backend}};
  }
  const aimX=a=>a*8.4;
  return {create};
})();
