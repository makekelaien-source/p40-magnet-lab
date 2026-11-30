"use strict";
const el=id=>document.getElementById(id);
const dual=typeof POLARITY!=="undefined";
const datasets=dual?{forward:P50,reverse:POLARITY.reverse,final:POLARITY.final}:{forward:P50};
let activeSet="forward",data=P50;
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
function rawPoint(set,r,z){
  if(z>set.z.at(-1))return {bz:null};
  const [i,t]=bracket(r,set.r),[j,u]=bracket(z,set.z),v=set.raw;
  const corners=[v[j][i],v[j][i+1],v[j+1][i],v[j+1][i+1]];
  const weights=[(1-u)*(1-t),(1-u)*t,u*(1-t),u*t];
  if(corners.some((b,n)=>b===null&&weights[n]>0))return {bz:null};
  return {bz:blend(...corners,t,u),i,j,t,u};
}
function atPoint(x,z){
  const r=Math.abs(x);
  if(rawMode()){
    return rawPoint(data,r,z);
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
    const k=4*(j*c.width+i),b=atPoint((i-208)/8,21-j/8).bz,rgb=b===null?[213,218,215]:color(b);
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
    if(activeSet!=="forward"){
      ctx.save();ctx.setLineDash([5,3]);ctx.strokeStyle="#405c65";
      ctx.beginPath();ctx.moveTo(px(-26),py(19));ctx.lineTo(px(26),py(19));ctx.stroke();ctx.restore();
      const {r,z}=POLARITY.repair;
      for(const sign of [-1,1]){
        const x=px(sign*r),y=py(z);
        ctx.fillStyle="#fff";ctx.strokeStyle="#112f30";ctx.lineWidth=1.6;
        ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+4,y);ctx.lineTo(x,y+4);ctx.lineTo(x-4,y);ctx.closePath();ctx.fill();ctx.stroke();
      }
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
function repairSource(r,z){
  if(z>19)return "反向 Bz 由 19 mm 实测边界与融合模型的高度变化量外推。";
  const point=POLARITY.repair;
  if(Math.abs(z-point.z)>=1)return "";
  if(r===point.r&&z===point.z)return "反向第 7 组此点为模型补值。";
  if(Math.abs(r-point.r)<2)return "插值含反向第 7 组模型补值。";
  return "反向第 7 组读数按原顺序推定半径。";
}
function comparison(x,z){
  if(!dual)return;
  const r=Math.abs(x),p=rawPoint(P50,r,z).bz,m=rawPoint(datasets.reverse,r,z).bz;
  const paired=p!==null&&m!==null;
  const gridValue=(grid)=>{
    const i=Math.min(103,Math.floor(4*r)),j=Math.min(83,Math.floor(4*z));
    return blend(grid[j][i][1],grid[j][i+1][1],grid[j+1][i][1],grid[j+1][i+1][1],4*r-i,4*z-j);
  };
  el("compareCoords").textContent="x = "+fmt(x)+" mm，z = "+fmt(z)+" mm · 统一以离开吸附面为正";
  const values=[["正向 B₊",p],["反向 B₋",m],["换向分量 (B₊ − B₋)/2",paired?(p-m)/2:null],
    ["未换向分量 (B₊ + B₋)/2",paired?(p+m)/2:null],["正向理想 Bz",gridValue(P50.grid.ideal)],["最终融合 Bz",gridValue(datasets.final.grid.fused)]];
  el("compareGrid").innerHTML=values.map(([name,b])=>'<div><small>'+name+'</small><b>'+(b===null?'缺测':fmt(b)+' G')+'</b></div>').join("");
  const atNode=data.r.includes(r)&&P50.z.includes(z);
  el("compareNote").textContent=(x<0?"左侧为镜像。":"")+(repairSource(r,z)||(atNode?"测量栏取对应原表记录。":"测量栏按带符号 Bz 插值。"))+
    (paired?"换向分量以正向通电为参考；未换向分量反映两次读数未完全反号的程度，其来源需独立测量判别。":
    "此处缺少可定位的反向读数，无法给出配对结果。");
}
function result(){
  const {x,z}=point,r=Math.abs(x),f=atPoint(x,z),i=data.r.indexOf(r),j=data.z.indexOf(z);
  comparison(x,z);
  if(f.bz===null){
    el("answer").innerHTML="<strong>缺少可定位读数 · 极性未定</strong><div>x = "+fmt(x)+" mm，z = "+fmt(z)+" mm</div><small>反向最高测量高度为 19 mm。</small>";return;
  }
  const node=i>=0&&j>=0&&data.raw[j][i]!==null;
  const tentative=activeSet==="forward"?["0,22","2,0","2,2","2,20","11,22"]:activeSet==="reverse"?["17,0","17,2"]:[];
  const flag=node&&tentative.includes([z,r].join(","));
  const sign=Math.abs(f.bz)<1e-9?"零 · 极性未定":f.bz>0?"N · 离开吸附面":"S · 朝向吸附面";
  const synthetic=activeSet!=="forward"&&r===POLARITY.repair.r&&z===POLARITY.repair.z;
  const extended=activeSet!=="forward"&&z>19;
  const raw=node?(activeSet==="final"?"同坐标双向配对值 "+fmt(data.raw[j][i])+" G":extended?"边界锚定外推 "+fmt(data.raw[j][i])+" G":synthetic?"模型补值 "+fmt(data.raw[j][i])+" G":"第 "+(j+1)+" 组原表 "+data.labels[j][i]+(flag?"（待核）":"")):"";
  let source=rawMode()?(node?raw:extended?"外推区双线性插值":"测点间双线性插值"):(state.group==="ideal"?"理想模型":"融合模型")+(node?"；同坐标"+raw:"");
  if(x<0)source+="；左侧为轴对称镜像";
  if(activeSet!=="forward")source+=" "+repairSource(r,z);
  if(activeSet!=="forward"&&!rawMode()&&z>19)source+="；超出反向测量高度，为模型外推";
  let detail;
  if(!rawMode())detail="Bx = "+fmt(f.bx)+" G，|B| = "+fmt(Math.hypot(f.bx,f.bz))+" G；极性取 Bz 的符号。";
  else if(node)detail="r = "+r+" mm，z = "+z+" mm。"+(extended?(activeSet==="final"?"按正反向数据的半差计算；反向为外推值。":"按 B₋(19) + M₋(z) − M₋(19) 计算。"):synthetic?(activeSet==="final"?"采用正向实测与反向估计计算。":"取留出整组的反向模型预测值。"):activeSet==="final"?"该值由两笔带符号读数计算。":"探头记录法向分量 Bz。");
  else{
    const {i,j,t,u}=f,v=data.raw;
    const pair=row=>row.slice(i,i+2).map(b=>b===null?"缺测":fmt(b)).join("、");
    detail="下层 "+data.z[j]+" mm 两点为 "+pair(v[j])+" G；上层 "+data.z[j+1]+" mm 两点为 "+pair(v[j+1])+" G。先沿 r 按 "+fmt(t)+" 插值，再沿 z 按 "+fmt(u)+" 插值。";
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
const scenes=new Map();
let scene;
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
  if(!scenes.has(activeSet))scenes.set(activeSet,createMagnetScene(data,cssColor));
  scene=scenes.get(activeSet);
  el("cut").disabled=!scene;
  document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===group));
  el("method").textContent=methods[group];
  el("quality").textContent=group==="fused"?"融合模型与 "+data.measurements.length+" 个"+(activeSet==="final"?"配对值":"测点")+"的均方根偏差为 "+data.stats.rmse+" G；逐个留出整组高度选择正则化系数时，验证均方根误差为 "+data.stats.cv+" G。":group==="ideal"?"未知匝数、铁材磁导率及线圈窗口会影响绝对数值。相关尺寸假设见下方参数。":"测点间显示插值；插值分辨率不代表探头的测量精度。";
  if(activeSet==="final"&&group==="observed")el("method").textContent="实心点显示同一位置的换向分量 (B₊ − B₋)/2，空心点为镜像。点间按四角配对值插值。";
  if(activeSet!=="forward"&&group==="observed")el("method").textContent+=" 菱形为第 7 组模型补点，19 mm 虚线上方采用边界锚定外推。";
  el("volumeNote").textContent=group==="observed"?"彩点为 "+data.measurements.length+" 个"+(activeSet==="final"?"双向配对值":"可定位的原始读数")+"。空间曲线仅用这些数值在轴对称、无电流空气假设下重建；留一高度验证误差 "+data.observedStats.cv+" G。":"轨迹表示空气中的磁感线，颜色对应沿线 Bz，与左图共用色标。箭头指向磁场方向；剖开可查看中心铁芯、线圈与外磁轭。";
  heat=makeHeat();drawMap();draw3d();result();
}
function switchView(set,mode,writeHash){
  activeSet=set;data=datasets[set];
  if(dual){
    document.querySelectorAll("[data-set]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.set===set));
    el("overview").textContent={forward:"正向通电 · 16 个高度，224 个测点，覆盖 z = 0–21 mm。",
      reverse:"反向通电 · 209 笔仪表读数，1 个第 7 组模型补值，20 和 21 mm 两层共 28 个外推节点。点间可连续查询。",
      final:"以正向通电为参考 · 209 对仪表读数用于拟合。完整 1 mm 网格共 594 点，未换向分量均方根为 "+POLARITY.summary.gridEvenRms+" G；仅取仪表配对点为 "+POLARITY.summary.measuredEvenRms+" G。"}[set];
    document.querySelector('[data-mode="observed"]').textContent=set==="final"?"配对数据与补点":set==="reverse"?"实测数据与补点":"仅实测";
    const repair=POLARITY.repair;
    el("extensionScore").textContent=POLARITY.summary.extrapTestRms;
    el("unresolved").textContent=repair.sequence.join("、");
    el("repairMethod").textContent="剔除第 7 组后，以其余 14 组拟合反向场，在 z = 6 mm 逐一尝试 14 个缺项位置。保持 13 笔原始读数顺序，取与预测剖面均方根偏差最小的位置 r = "+repair.r+" mm（"+Math.min(...repair.errors)+" G），补入 "+repair.bz+" G。仅按上下两层线性插值比较，最佳位置为 r = "+repair.adjacentBest+" mm，因此缺项位置仍属模型推定。";
  }
  if(writeHash)history.replaceState(null,"","#"+(dual?set+"/":"")+mode);
  show(mode);
}
document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>switchView(activeSet,b.dataset.mode,true));
document.querySelectorAll("[data-set]").forEach(b=>b.onclick=()=>switchView(b.dataset.set,state.group,true));
function fromHash(){
  const [a,b]=location.hash.slice(1).split("/");
  switchView(Object.hasOwn(datasets,a)?a:dual?"final":"forward",Object.hasOwn(methods,b)?b:Object.hasOwn(methods,a)?a:"fused",false);
}
fromHash();window.addEventListener("hashchange",fromHash);
const coordinates=new URLSearchParams(location.search);
if(coordinates.has("x")&&coordinates.has("z")){
  const x=Number(coordinates.get("x")),z=Number(coordinates.get("z"));
  if(Math.abs(x)<=26&&z>=0&&z<=21)selectPoint(x,z);
}
new ResizeObserver(()=>{drawMap();draw3d();}).observe(document.querySelector(".layout"));
