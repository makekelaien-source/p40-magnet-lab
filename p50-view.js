"use strict";
const el=id=>document.getElementById(id);
const data=P50;
const stops=[[-900,"#211958"],[-400,"#333b91"],[-200,"#1669aa"],[-80,"#1f9ab6"],[-20,"#96dbd8"],[0,"#faf9ed"],[20,"#fed88f"],[80,"#fda75f"],[200,"#f16a44"],[400,"#c23248"],[900,"#67133e"]];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const colors=Array.from({length:1801},(_,i)=>{
  const b=i-900, j=Math.max(1,stops.findIndex(s=>s[0]>=b));
  const [lo,a]=stops[j-1],[hi,c]=stops[j],t=(b-lo)/(hi-lo),end=rgb(c);
  return rgb(a).map((v,k)=>Math.round(v+t*(end[k]-v)));
});
const color=b=>colors[Math.max(0,Math.min(1800,Math.round(b)+900))];
const cssColor=b=>"rgb("+color(b).join(",")+")";
el("legend").innerHTML=stops.map(([b,c])=>'<span class="swatch"><i style="--c:'+c+'"></i>'+b+'</span>').join("");
const state={group:"fused",angle:.77,elevation:.44,zoom:.82};
let point={x:0,z:0},plot,heat;
const rawMode=()=>state.group==="observed";
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function bracket(v,axis){
  let j=axis.findIndex(n=>n>v);
  if(j<0)j=axis.length-1;
  j=Math.max(j,1);
  return [j-1,(v-axis[j-1])/(axis[j]-axis[j-1])];
}
function blend(a,b,c,d,t,u){return (1-u)*((1-t)*a+t*b)+u*((1-t)*c+t*d);}
function atPoint(x,z){
  const r=Math.abs(x);
  if(rawMode()){
    const [i,t]=bracket(r,data.r),[j,u]=bracket(z,data.z),v=data.raw;
    return {bz:blend(v[j][i],v[j][i+1],v[j+1][i],v[j+1][i+1],t,u),i,j,t,u};
  }
  const i=Math.min(103,Math.floor(4*r)),j=Math.min(83,Math.floor(4*z)),v=data.grid[state.group];
  const get=k=>blend(v[j][i][k],v[j][i+1][k],v[j+1][i][k],v[j+1][i+1][k],4*r-i,4*z-j);
  return {bz:get(1),bx:Math.sign(x)*get(0)};
}
function surface(id){
  const canvas=el(id),w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  return {ctx,w,h,dpr};
}
function makeHeat(){
  const c=document.createElement("canvas");c.width=417;c.height=169;
  const ctx=c.getContext("2d"),img=ctx.createImageData(c.width,c.height);
  for(let j=0;j<c.height;j++)for(let i=0;i<c.width;i++){
    const k=4*(j*c.width+i),rgb=color(atPoint((i-208)/8,21-j/8).bz);
    img.data.set(rgb,k);img.data[k+3]=255;
  }
  ctx.putImageData(img,0,0);return c;
}
function drawMap(){
  const {ctx,w,h}=surface("map");
  const scale=Math.min((w-58)/52,(h-64)/21),width=52*scale,height=21*scale;
  const left=38+(w-58-width)/2,top=20+(h-64-height)/2;
  plot={left,top,width,height,scale};
  const px=x=>left+(x+26)*scale,py=z=>top+(21-z)*scale;
  ctx.drawImage(heat,left,top,width,height);
  ctx.lineWidth=.85;ctx.strokeStyle="#243e4277";
  if(!rawMode()){
    for(const path of data.paths[state.group])for(const sign of [-1,1]){
      ctx.beginPath();path.forEach(([r,z],i)=>ctx[i?"lineTo":"moveTo"](px(sign*r),py(z)));ctx.stroke();
    }
  }else{
    for(const [r,z] of data.measurements){
      ctx.fillStyle="#233d48bb";ctx.beginPath();ctx.arc(px(r),py(z),1.6,0,Math.PI*2);ctx.fill();
      if(r){ctx.strokeStyle="#29475c88";ctx.beginPath();ctx.arc(px(-r),py(z),1.5,0,Math.PI*2);ctx.stroke();}
    }
  }
  ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(px(0),py(0));ctx.lineTo(px(0),py(21));ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle="#61736b";ctx.strokeRect(left,top,width,height);
  ctx.font="11px system-ui";ctx.fillStyle="#385349";ctx.textAlign="center";
  for(const x of [-26,-20,-10,0,10,20,26])ctx.fillText(x,px(x),py(0)+16);
  ctx.fillText("x（mm）",px(0),py(0)+33);ctx.textAlign="right";
  for(const z of [0,5,10,15,21])ctx.fillText(z,left-5,py(z)+4);
  ctx.textAlign="left";ctx.fillText("z（mm）",left-23,top-8);
  ctx.beginPath();ctx.arc(px(point.x),py(point.z),5,0,2*Math.PI);ctx.strokeStyle="white";ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle="#10392c";ctx.lineWidth=1.8;ctx.stroke();
}
const fmt=v=>Number(v.toFixed(2)).toString();
function result(){
  const {x,z}=point,r=Math.abs(x),f=atPoint(x,z),i=data.r.indexOf(r),j=data.z.indexOf(z);
  const node=i>=0&&j>=0,flag=node&&(["0,22","2,0","2,2","2,20","11,22"].includes([z,r].join(",")));
  const sign=Math.abs(f.bz)<1e-9?"零 · 极性未定":f.bz>0?"N · 离开吸附面":"S · 朝向吸附面";
  const raw=node?"第 "+(j+1)+" 组原表 "+data.labels[j][i]+(flag?"（待核）":""):"";
  let source=rawMode()?(node?raw:"测点间双线性插值"):(state.group==="ideal"?"理想模型":"融合模型")+(node?"；同坐标"+raw:"");
  if(x<0)source+="；左侧为轴对称镜像";
  let detail;
  if(!rawMode())detail="Bx = "+fmt(f.bx)+" G，|B| = "+fmt(Math.hypot(f.bx,f.bz))+" G；极性取 Bz 的符号。";
  else if(node)detail="原测点 r = "+r+" mm，z = "+z+" mm。探头记录法向分量 Bz。";
  else{
    const {i,j,t,u}=f,v=data.raw;
    detail="下层 "+data.z[j]+" mm 两点为 "+v[j][i]+"、"+v[j][i+1]+" G；上层 "+data.z[j+1]+" mm 两点为 "+v[j+1][i]+"、"+v[j+1][i+1]+" G。先沿 r 按 "+fmt(t)+" 插值，再沿 z 按 "+fmt(u)+" 插值。";
  }
  el("answer").innerHTML='<strong>'+sign+'　'+fmt(f.bz)+' G</strong><div>x = '+fmt(x)+' mm，z = '+fmt(z)+' mm　·　Bz = '+fmt(f.bz/10)+' mT</div><small>'+source+'。'+detail+'</small>';
}
function selectPoint(x,z){
  point={x,z};el("x").value=x;el("z").value=z;result();drawMap();
}
el("query").onsubmit=e=>{e.preventDefault();selectPoint(el("x").valueAsNumber,el("z").valueAsNumber);};
el("map").onclick=e=>{
  let {left,top,width,height,scale}=plot;
  const cx=e.offsetX,cy=e.offsetY;if(cx<left-1||cx>left+width+1||cy<top-1||cy>top+height+1)return;
  let x=clamp((cx-left)/scale-26,-26,26),z=clamp(21-(cy-top)/scale,0,21);
  if(rawMode()){
    const nearX=clamp(2*Math.round(x/2),-26,26);
    const nearZ=data.z.reduce((a,b)=>Math.abs(b-z)<Math.abs(a-z)?b:a);
    if(Math.hypot(x-nearX,z-nearZ)*scale<=4){x=nearX;z=nearZ;}
  }
  selectPoint(+x.toFixed(2),+z.toFixed(2));
};
const scene=createMagnetScene(data,cssColor);
function fallback(ctx,w,h){
  const scale=Math.min(w/66,h/62)*state.zoom,c=Math.cos(state.angle),s=Math.sin(state.angle),
    ce=Math.cos(state.elevation),se=Math.sin(state.elevation);
  function project(x,y,z){return [w/2+scale*(c*x-s*y),h/2+scale*(se*(s*x+c*y)-ce*(z+4))];}
  ctx.strokeStyle="#60776d";ctx.lineWidth=1.5;
  for(const [r,z] of [[25,-30],[25,0],[22.5,0],[11.5,0]]){
    ctx.beginPath();
    for(let i=0;i<=100;i++){const a=i*Math.PI/50;ctx[i?"lineTo":"moveTo"](...project(r*Math.cos(a),r*Math.sin(a),z));}ctx.stroke();
  }
  for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(...project(sign*25*c,-sign*25*s,0));ctx.lineTo(...project(sign*25*c,-sign*25*s,-30));ctx.stroke();}
  for(const path of data.paths[state.group])for(let n=0;n<5;n++){
    let prev;
    for(const [r,z,b] of path){const a=n*Math.PI*.4,p=project(r*Math.cos(a),r*Math.sin(a),z);
      if(prev){ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...p);ctx.strokeStyle=cssColor(b);ctx.stroke();}prev=p;}
  }
  if(rawMode())for(const [r,z,b] of data.measurements){ctx.fillStyle=cssColor(b);ctx.beginPath();ctx.arc(...project(r,0,z),2,0,Math.PI*2);ctx.fill();}
}
function draw3d(){
  const {ctx,w,h,dpr}=surface("volume");
  if(!scene?.paint(ctx,w,h,dpr,state,el("cut").checked,false,rawMode(),"all")){
    fallback(ctx,w,h);el("cut").disabled=true;
  }
}
let drag;
el("volume").onpointerdown=e=>{drag=[e.clientX,e.clientY];e.target.setPointerCapture(e.pointerId);};
el("volume").onpointermove=e=>{if(!drag)return;state.angle+=(e.clientX-drag[0])*.012;
  state.elevation=clamp(state.elevation+(e.clientY-drag[1])*.009,-.25,1.4);drag=[e.clientX,e.clientY];draw3d();};
el("volume").onlostpointercapture=()=>{drag=null;};
el("cut").onchange=draw3d;
for(const [id,f] of [["plus",1.2],["minus",1/1.2]])el(id).onclick=()=>{state.zoom=clamp(state.zoom*f,.45,1.8);draw3d();};
el("reset").onclick=()=>{Object.assign(state,{angle:.77,elevation:.44,zoom:.82});draw3d();};
const methods={
  ideal:"理想计算使用轴对称静磁方程 −∇·[(1/(μ r))∇ψ] = Jφ，其中系数为 1/(μ × 半径 r)。按额定电流和估计匝数求磁通函数，从空间导数得到 Bz、Br；未使用扫描读数定标。",
  fused:"先按测点标定理想场幅值，再在无电流空气域拟合剩余 Bz。修正项为 Σ aₙ J₀(kₙr) exp(−kₙz)，对应 Br 修正为 Σ aₙ J₁(kₙr) exp(−kₙz)。两分量来自同一个调和磁势，磁感线来自修正后的磁通函数。",
  observed:"截面的实心点来自工作簿，空心点是镜像。任意两半径、两高度之间，用实际间距对四角带符号 Bz 做双线性插值。单轴测量只给出 Bz，因此仅实测截面不报告横向分量和总场强。"
};
function show(group){
  state.group=group;
  document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===group));
  el("method").textContent=methods[group];
  el("quality").textContent=group==="fused"?"融合模型与 224 个测点的均方根偏差为 "+data.stats.rmse+" G；逐个留出整组高度选择正则化系数时，验证均方根误差为 "+data.stats.cv+" G。":group==="ideal"?"未知匝数、铁材磁导率及线圈窗口会影响绝对数值。相关尺寸假设见下方参数。":"测点间显示插值；插值分辨率不代表探头的测量精度。";
  el("volumeNote").textContent=group==="observed"?"彩点为原测线上的 224 个 Bz 读数。空间曲线仅用这些读数在轴对称、无电流空气假设下重建，未引入理想场；留一高度验证误差 "+data.observedStats.cv+" G。":"轨迹表示空气中的磁感线，颜色对应沿线 Bz，与左图共用色标。箭头指向磁场方向；剖开可查看中心铁芯、线圈与外磁轭。";
  heat=makeHeat();drawMap();draw3d();result();
}
document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{history.replaceState(null,"","#"+b.dataset.mode);show(b.dataset.mode);});
show(Object.hasOwn(methods,location.hash.slice(1))?location.hash.slice(1):"fused");
new ResizeObserver(()=>{drawMap();draw3d();}).observe(document.querySelector(".layout"));
