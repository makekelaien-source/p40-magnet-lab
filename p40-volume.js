"use strict";
const volumeCanvas = $("space");
const ctx = volumeCanvas.getContext("2d");
const view = {angle:.68, elevation:.43, zoom:1, group:"ideal"};
const cameraPoses = {iso:[.68,.43],side:[Math.PI,.015],top:[Math.PI,Math.PI/2-.001]};
const volumeNames = {ideal:"理想计算",fused:"修正后的融合场",observed:"实测约束重建"};
const volumeNotes = {
  ideal:"在轴对称磁路的磁通函数上取等值线，绕中心轴展开。吸附面为 z = 0，线圈通电 180 mA。",
  fused:"按修正后融合截面的同一磁通函数绘制。待复测位置和极边采用平滑模型估计。",
  observed:"圆点是同一测量半平面的 252 个 Bz 读数。曲线由这批读数单独拟合轴对称、无旋且无散的空气场后推算；径向与其他方位的场均未经实测。"
};
function fieldColor(bz) {
  let bin=0;
  while(bin<drawing.edges.length && Math.abs(bz)>=drawing.edges[bin])bin++;
  return drawing.colors[drawing.edges.length+Math.sign(bz)*bin];
}
for(const [id,sign] of [["pos-scale",1],["neg-scale",-1]]){
  const legend=$(id), label=document.createElement("b");
  label.textContent=sign>0?"N（+）":"S（−）";legend.append(label);
  for(const edge of drawing.edges){
    const band=document.createElement("span");band.textContent=edge;
    band.style.borderColor=fieldColor(sign*(edge+.01));legend.append(band);
  }
}
function xyz(r,t,z){return [r*Math.cos(t),r*Math.sin(t),z];}
function shellParts(cut){
  const pieces=[];
  const add=(points,color)=>pieces.push({points,color,kind:"face"});
  const start=cut?Math.PI/2:0,stop=2*Math.PI,n=cut?54:72;
  function ring(inner,outer,lo,hi,copper=false){
    const side=copper?[167,94,52]:[125,143,148];
    const cap=copper?"#d89764":"#b4c3c5";
    for(let i=0;i<n;i++){
      const t=start+(stop-start)*i/n,u=start+(stop-start)*(i+1)/n;
      const shade=.88+.16*Math.cos((t+u)/2-.8);
      const color="rgb("+side.map(v=>Math.round(v*shade)).join(",")+")";
      for(const radius of inner?[outer,inner]:[outer])
        add([xyz(radius,t,lo),xyz(radius,u,lo),xyz(radius,u,hi),xyz(radius,t,hi)],color);
      for(const z of [lo,hi])
        add([xyz(inner,t,z),xyz(outer,t,z),xyz(outer,u,z),xyz(inner,u,z)],cap);
    }
    if(cut)for(const t of [start,stop])
      add([xyz(inner,t,lo),xyz(outer,t,lo),xyz(outer,t,hi),xyz(inner,t,hi)],copper?"#c6804b":"#8ca0a4");
  }
  ring(0,20,-25,-21);ring(0,9,-21,0);ring(18,20,-21,0);
  ring(10,17,-20,-1,true);
  // Fine circumferential marks indicate the winding pack, not individual counted turns.
  for(let z=-19;z<-1;z+=2)for(let i=0;i<n;i++){
    const t=start+(stop-start)*i/n,u=start+(stop-start)*(i+1)/n;
    pieces.push({kind:"wire",points:[xyz(17.03,t,z),xyz(17.03,u,z)],color:"#8f552f"});
  }
  return pieces;
}
function fieldParts(group,dense){
  const parts=[];
  for(const [index,path] of drawing.paths[group].entries()){
    if(!dense&&index%2)continue;
    const spokes=dense?8:5;
    for(let k=0;k<spokes;k++){
      const t=2*Math.PI*k/spokes+.16;
      for(let i=1;i<path.length;i++){
        const [r0,z0,b0]=path[i-1],[r1,z1,b1]=path[i];
        const middle=i===Math.ceil(path.length*.51);
        parts.push({kind:middle?"arrow":"line",points:[xyz(r0,t,z0),xyz(r1,t,z1)],color:fieldColor((b0+b1)/2)});
      }
    }
  }
  return parts;
}
const bodies=[shellParts(false),shellParts(true)];
const paths=Object.fromEntries(Object.keys(volumeNames).map(group=>[group,[fieldParts(group,false),fieldParts(group,true)]]));
const probes=drawing.measurements.map(([x,z,b])=>({kind:"probe",points:[[x,0,z]],height:z,color:fieldColor(b)}));
const scene3d=window.createMagnetScene?.(drawing,fieldColor);
for(const h of heights)$("probe-row").append(new Option(h+" mm",h));
let requestId=0;
function schedule(){if(!requestId)requestId=requestAnimationFrame(drawVolume);}
function drawVolume(exporting=false){
  requestId=0;
  const w=volumeCanvas.clientWidth,h=volumeCanvas.clientHeight,dpr=exporting===true?Math.max(2,Math.min(3,1800/w)):Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  if(volumeCanvas.width!==Math.round(w*dpr)||volumeCanvas.height!==Math.round(h*dpr)){
    volumeCanvas.width=Math.round(w*dpr);volumeCanvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,"#e2eaed");sky.addColorStop(.60,"#f5f6ef");sky.addColorStop(1,"#dbe3e0");
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const shadow=ctx.createRadialGradient(0,0,1,0,0,100);
  shadow.addColorStop(0,"#46636640");shadow.addColorStop(.62,"#52626322");shadow.addColorStop(1,"#52626300");
  ctx.save();ctx.translate(w/2,h*.84);ctx.scale(Math.min(w/290,h/230),.46);ctx.fillStyle=shadow;ctx.fillRect(-100,-100,200,200);ctx.restore();
  const dense=$("dense").checked,row=$("probe-row").value;
  const rendered=scene3d?.paint(ctx,w,h,dpr,view,$("cut").checked,dense,$("probes").checked,row);
  if(rendered){drawOverlay(w,h,rendered.project,rendered.scale,exporting===true);return;}
  const scale=Math.min(w/57,h/63)*view.zoom, c=Math.cos(view.angle),s=Math.sin(view.angle);
  const ce=Math.cos(view.elevation),se=Math.sin(view.elevation);
  function project([x,y,z]){
    const toward=x*s+y*c;
    return [w/2+scale*(x*c-y*s),h*.46+scale*(toward*se-z*ce),toward*ce+z*se];
  }
  const objects=bodies[+$("cut").checked].concat(paths[view.group][+dense],
    view.group==="observed"&&$("probes").checked?probes.filter(p=>row==="all"||p.height===Number(row)):[]);
  const ordered=objects.map(o=>{
    const p=o.points.map(project);
    return {kind:o.kind,color:o.color,p,depth:p.reduce((a,v)=>a+v[2],0)/p.length};
  }).sort((a,b)=>a.depth-b.depth);
  ctx.lineJoin="round";ctx.lineCap="round";
  for(const {kind,color,p} of ordered){
    ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);
    for(let i=1;i<p.length;i++)ctx.lineTo(p[i][0],p[i][1]);
    if(kind==="face"){
      ctx.closePath();ctx.fillStyle=ctx.strokeStyle=color;ctx.fill();ctx.lineWidth=.55;ctx.stroke();
    }else if(kind==="probe"){
      ctx.beginPath();ctx.arc(p[0][0],p[0][1],2.2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle="#243b45";ctx.lineWidth=.7;ctx.stroke();
    }else{
      if(kind!=="wire"){ctx.strokeStyle="rgba(20,49,57,.5)";ctx.lineWidth=2.9;ctx.stroke();}
      ctx.strokeStyle=color;ctx.lineWidth=kind==="wire"?.9:1.9;ctx.stroke();
      if(kind==="arrow"){
        const [x,y]=p[1],ang=Math.atan2(y-p[0][1],x-p[0][0]);
        ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.beginPath();ctx.moveTo(3.6,0);
        ctx.lineTo(-4,-2.7);ctx.lineTo(-4,2.7);ctx.closePath();ctx.fillStyle="#28434c";ctx.fill();ctx.restore();
      }
    }
  }
  drawOverlay(w,h,project,scale,exporting===true);
}
function drawOverlay(w,h,project,scale,exporting){
  ctx.font='600 13px system-ui';ctx.fillStyle="#244954";
  ctx.fillText("P40/25  ·  "+volumeNames[view.group],16,25);
  ctx.font='12px system-ui';ctx.fillStyle="#485e65";ctx.fillText("Ø 40 × 25 mm   /   24 V",16,45);
  if($("labels").checked&&w>=590&&view.zoom<=1.35){
    let tags=[];
    if(view.group==="ideal"&&$("cut").checked){
      tags=[[[4,0,-8],"中心铁芯","Ø 18 mm"],[[13,0,-13],"线圈","铜绕组"],[[0,19,-18],"回磁外壳","外径 40 mm"]];
    }else if(view.group==="fused"){
      tags=[[ [17,0,2],"待复测点","(17, 2) mm · 模型 "+Math.round(values[1][heights.indexOf(2)][17])+" G" ],
            [ [6,0,8],"待复测点","(6, 8) mm · 模型 +"+Math.round(values[1][heights.indexOf(8)][6])+" G" ]];
    }else if(view.group==="observed"&&$("probes").checked){
      const selected=$("probe-row").value,all=selected==="all";
      tags=[[[12,0,all?10:Number(selected)],all?"实测半平面":"实测高度 "+selected+" mm",all?"12 个高度 · 252 点":"21 个径向测点"]];
    }
    const items=tags.map(([p,title,detail])=>({screen:project(p),title,detail})).sort((a,b)=>a.screen[1]-b.screen[1]);
    const labelX=w*.755;let prev=58;
    for(const [i,{screen:[x,y],title,detail}] of items.entries()){
      const ly=Math.max(prev+46,Math.min(h-47-(items.length-1-i)*46,y));
      prev=ly;if(x<0||x>w||y<0||y>h)continue;
      ctx.strokeStyle="#59757ba0";ctx.lineWidth=.9;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(labelX-12,ly-3);ctx.lineTo(labelX-3,ly-3);ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,2.6,0,2*Math.PI);ctx.fillStyle="#284d55";ctx.fill();ctx.strokeStyle="white";ctx.stroke();
      ctx.fillStyle="#25424b";ctx.font="600 13px system-ui";ctx.fillText(title,labelX,ly);
      ctx.fillStyle="#465d66";ctx.font="11px system-ui";ctx.fillText(detail,labelX,ly+16);
    }
  }
  const ruler=Math.min(10,Math.max(2,Math.floor(w*.16/scale)));
  ctx.fillStyle="#334d56";ctx.font="11px system-ui";ctx.fillText(ruler+" mm",16,h-21);
  ctx.fillRect(16,h-14,ruler*scale,1);ctx.fillRect(16,h-17,1,5);ctx.fillRect(16+ruler*scale,h-17,1,5);
  if(exporting&&w>460){
    const bw=Math.min(w*.40,310)/drawing.edges.length,left=(w-bw*drawing.edges.length)/2;
    ctx.font="10px system-ui";ctx.fillText("Bz  /  G",left,h-32);
    for(const [j,edge] of drawing.edges.entries()){
      for(const sign of [1,-1]){
        ctx.fillStyle=fieldColor(sign*(edge+.01));ctx.fillRect(left+j*bw,h-(sign>0?29:23),bw,5);
      }
      if([0,4,8,11,14].includes(j)){ctx.fillStyle="#344b52";ctx.fillText(String(edge),left+j*bw,h-7);}
    }
    ctx.fillStyle="#344b52";ctx.fillText("N",left-11,h-24);ctx.fillText("S",left-11,h-17);
  }
  const anchor=[w-44,h-36],origin=project([0,0,0]);
  for(const [name,axis,col] of [["x",[1,0,0],"#944829"],["y",[0,1,0],"#30776b"],["z",[0,0,1],"#35537c"]]){
    const v=project(axis),dx=(v[0]-origin[0])/scale,dy=(v[1]-origin[1])/scale;
    ctx.strokeStyle=ctx.fillStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...anchor);
    ctx.lineTo(anchor[0]+dx*22,anchor[1]+dy*22);ctx.stroke();ctx.fillText(name,anchor[0]+dx*29-3,anchor[1]+dy*29+4);
  }
}
function selectVolume(group){
  view.group=group;
  $("volume-group").value=group;
  $("volume-title").textContent=volumeNames[group]+" · 三维磁感线";
  $("volume-note").textContent=volumeNotes[group];$("probe-control").hidden=group!=="observed";$("row-control").hidden=group!=="observed";schedule();
}
function setCamera(name){
  [view.angle,view.elevation]=cameraPoses[name];view.zoom=1;
  for(const b of document.querySelectorAll("[data-camera]"))b.setAttribute("aria-pressed",String(b.dataset.camera===name));
  schedule();
}
function move(dx,dy){view.angle+=dx;view.elevation=Math.max(-.3,Math.min(Math.PI/2-.001,view.elevation+dy));
  for(const b of document.querySelectorAll("[data-camera]"))b.setAttribute("aria-pressed","false");schedule();}
function zoom(factor){view.zoom=Math.min(2.9,Math.max(.55,view.zoom*factor));schedule();}
let drag=null;
volumeCanvas.onpointerdown=e=>{volumeCanvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];};
volumeCanvas.onpointermove=e=>{if(drag){move((e.clientX-drag[0])*.009,(e.clientY-drag[1])*.008);drag=[e.clientX,e.clientY];}};
volumeCanvas.onlostpointercapture=()=>{drag=null;};
volumeCanvas.addEventListener("wheel",e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015));},{passive:false});
volumeCanvas.onkeydown=e=>{
  const delta={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];
  if(delta){e.preventDefault();move(...delta);}
  else if(e.key==="+")zoom(1.1);else if(e.key==="-")zoom(1/1.1);
};
for(const b of document.querySelectorAll("[data-camera]"))b.onclick=()=>setCamera(b.dataset.camera);
$("volume-group").onchange=()=>document.querySelector('[data-map="'+$("volume-group").value+'"]').click();
$("home-view").onclick=()=>setCamera("iso");
$("cut").onchange=$("dense").onchange=$("labels").onchange=$("probe-row").onchange=schedule;
$("probes").onchange=()=>{$("probe-row").disabled=!$("probes").checked;schedule();};
$("export-view").onclick=()=>{drawVolume(true);const a=document.createElement("a");a.download="P40-25-"+view.group+"-3D.png";a.href=volumeCanvas.toDataURL("image/png");a.click();schedule();};
new ResizeObserver(schedule).observe(volumeCanvas);
function openFromHash(){
  const initial=location.hash.slice(1).split("-")[0];
  if(Object.hasOwn(volumeNames,initial)||!location.hash)
    document.querySelector('[data-map="'+(initial||"ideal")+'"]').click();
  if(location.hash.endsWith("-3d"))requestAnimationFrame(()=>$("volume").scrollIntoView());
}
selectVolume("ideal");openFromHash();
window.addEventListener("hashchange",openFromHash);
