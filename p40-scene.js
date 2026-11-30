/* Orthographic, depth-tested rendering of the same meridians used by the 2D view. */
function createMagnetScene(data, colorFor) {
  if (!window.THREE) return null;
  const T = window.THREE;
  let renderer;
  try { renderer = new T.WebGLRenderer({antialias:true,alpha:true}); }
  catch { return null; }
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-36,36,30,-30,.1,350);
  camera.up.set(0,0,1);
  renderer.setClearColor(0,0);
  // A local studio reflection map gives the steel and copper different highlights.
  const env = document.createElement("canvas"); env.width=512;env.height=256;
  const light = env.getContext("2d");
  const sky=light.createLinearGradient(0,0,0,256);
  for(const [offset,color] of [[0,"#f0f4f5"],[.43,"#c4d2da"],[.55,"#5b6c78"],[1,"#879292"]])sky.addColorStop(offset,color);
  light.fillStyle=sky;light.fillRect(0,0,512,256);
  for(const [x,y,w,h,c] of [[32,36,68,109,"#ffffff"],[310,48,104,75,"#fbf5e9"],[188,60,27,113,"#31414d"]]){
    light.fillStyle=c;light.fillRect(x,y,w,h);
  }
  const texture=new T.CanvasTexture(env);texture.mapping=T.EquirectangularReflectionMapping;
  texture.colorSpace=T.SRGBColorSpace;scene.environment=texture;
  scene.add(new T.AmbientLight(0xeaf2ff,.6));
  const key=new T.DirectionalLight(0xfff4df,2.15);key.position.set(24,-35,55);scene.add(key);
  const fill=new T.DirectionalLight(0xe6f5ff,1.1);fill.position.set(-35,20,25);scene.add(fill);
  function material(color,metalness,roughness){return new T.MeshStandardMaterial({color,metalness,roughness});}
  const steel=material(0x82949f,.85,.30),core=material(0x97a5ad,.78,.35);
  const copper=material(0xbd682f,.77,.32),insulation=material(0x75432a,.45,.53);
  function annulus(inner,outer,lo,hi,cut,mat){
    const start=cut?Math.PI/2:0,end=2*Math.PI;
    const shape=new T.Shape();shape.absarc(0,0,outer,start,end,false);
    if(cut){
      if(inner)shape.absarc(0,0,inner,end,start,true);else shape.lineTo(0,0);
    }else if(inner){
      const hole=new T.Path();hole.absarc(0,0,inner,0,end,true);shape.holes.push(hole);
    }
    shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:hi-lo-.12,curveSegments:64,bevelEnabled:true,bevelSegments:2,bevelThickness:.06,bevelSize:.04});
    g.translate(0,0,lo+.06);return new T.Mesh(g,mat);
  }
  function body(cut){
    const assembly=new T.Group();
    const [outer,pole,wall,height,floor,wi,wo,bottom,top]=data.geometry||[20,9,18,25,21,10,17,20,1];
    assembly.add(annulus(0,outer,-height,-floor,cut,steel),annulus(wall,outer,-floor,0,cut,steel),
      annulus(0,pole,-floor,0,cut,core));
    // Representative layers on the exposed cut; dimensions of the winding pack are fixed.
    for(let k=0;k<26;k++){
      const pitch=(bottom-top)/26,z=-bottom+k*pitch;
      assembly.add(annulus(wi,wo,z,z+pitch-.15,cut,copper),
        annulus(wi+.04,wo-.05,z+pitch-.15,z+pitch,cut,insulation));
    }
    return assembly;
  }
  const bodies=[body(false),body(true)];scene.add(...bodies);
  const overlays=new T.Group();scene.add(overlays);
  const colorMaterial=new T.MeshBasicMaterial({vertexColors:true});
  const arrowMat=new T.MeshBasicMaterial({color:0x344d57});
  const arrowGeom=new T.ConeGeometry(.30,.98,8);
  function lines(group,dense){
    const root=new T.Group(),spokes=dense?8:5;
    data.paths[group].forEach((path,index)=>{
      if(path.length<3||(!dense&&index%2===1))return;
      for(let k=0;k<spokes;k++){
        const az=2*Math.PI*k/spokes+.19;
        const pts=path.map(([r,z])=>new T.Vector3(r*Math.cos(az),r*Math.sin(az),z+.025));
        const positions=[],colors=[],indices=[];
        // Each ring is normal to the trace in its meridional plane: no spline overshoot.
        const normal=new T.Vector3(-Math.sin(az),Math.cos(az),0);
        for(let i=0;i<pts.length;i++){
          const tangent=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();
          const perp=tangent.clone().cross(normal);
          const color=new T.Color(colorFor(path[i][2])),radius=dense?.091:.14;
          for(let n=0;n<6;n++){
            const phi=n*Math.PI/3;
            const v=pts[i].clone().addScaledVector(normal,radius*Math.cos(phi)).addScaledVector(perp,radius*Math.sin(phi));
            positions.push(v.x,v.y,v.z);colors.push(color.r,color.g,color.b);
            if(i>0){const a=(i-1)*6+n,b=(i-1)*6+(n+1)%6;indices.push(a,b,a+6,b,b+6,a+6);}
          }
        }
        const geom=new T.BufferGeometry();geom.setAttribute("position",new T.Float32BufferAttribute(positions,3));
        geom.setAttribute("color",new T.Float32BufferAttribute(colors,3));geom.setIndex(indices);
        root.add(new T.Mesh(geom,colorMaterial));
        const j=Math.floor(pts.length*.51);
        const arrow=new T.Mesh(arrowGeom,arrowMat);arrow.position.copy(pts[j]);
        arrow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),pts[j+1].clone().sub(pts[j-1]).normalize());root.add(arrow);
      }
    });
    return root;
  }
  const variants=new Map();
  const probeRows=new Map();
  const sphere=new T.SphereGeometry(.27,10,8),dotMat=new T.MeshBasicMaterial();
  for(const z of new Set(data.measurements.map(p=>p[1]))){
    const row=data.measurements.filter(p=>p[1]===z);
    const inst=new T.InstancedMesh(sphere,dotMat,row.length);
    row.forEach(([r,h,b],i)=>{
      inst.setMatrixAt(i,new T.Matrix4().makeTranslation(r,0,h+.08));inst.setColorAt(i,new T.Color(colorFor(b)));
    });probeRows.set(z,inst);scene.add(inst);
  }
  let shapeKey="";
  function paint(ctx,w,h,dpr,state,cut,dense,showProbes,row){
    if(renderer.getContext().isContextLost())return null;
    const key=state.group+"/"+dense;
    if(key!==shapeKey){
      if(!variants.has(key))variants.set(key,lines(state.group,dense));
      overlays.clear();overlays.add(variants.get(key));shapeKey=key;
    }
    probeRows.forEach((mesh,z)=>{mesh.visible=state.group==="observed"&&showProbes&&(row==="all"||Number(row)===z);});
    bodies[0].visible=!cut;bodies[1].visible=cut;
    const scale=Math.min(w/54,h/64)*state.zoom;
    camera.left=-w/(2*scale);camera.right=-camera.left;camera.top=h/(2*scale);camera.bottom=-camera.top;
    const target=new T.Vector3(0,0,-3);
    camera.position.set(100*Math.cos(state.elevation)*Math.sin(state.angle),100*Math.cos(state.elevation)*Math.cos(state.angle),100*Math.sin(state.elevation)).add(target);
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    if(renderer.domElement.width!==Math.round(w*dpr)||renderer.domElement.height!==Math.round(h*dpr))
      renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
    renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,w,h);
    return {scale,project(point){
      const v=new T.Vector3(...point).project(camera);return [(1+v.x)*w/2,(1-v.y)*h/2];
    }};
  }
  return {paint};
}
