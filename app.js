"use strict";
const R=6371,$=id=>document.getElementById(id),D2R=Math.PI/180,S=60; // S = scene units per AU in solar view
const CT="https://celestrak.org/",AUKM=149597870.7,LQ=location.search.includes("lq"),TP=n=>"textures/"+n,HI=["8k_mercury.jpg","4k_venus_atmosphere.jpg","8k_earth_daymap.jpg","8k_mars.jpg","8k_jupiter.jpg","8k_saturn.jpg","2k_uranus.jpg","2k_neptune.jpg"]; // ?lq = 2k textures for weak GPUs; // textures: Solar System Scope, served/cached by server.py
const DEBRIS=["cosmos-2251-debris","iridium-33-debris","fengyun-1c-debris","cosmos-1408-debris"];
let sats=[],byId=new Map(),pos=new Float32Array(0),sel=-1,selM=-1,selS=-1,cursor=0,follow=false,autoRot=true,autoPause=false,focus=2,curKey="visual",pts=null,orbitLine=null,model=null;
let simTime=Date.now(),simRate=1,simPaused=false,orbitsVisible=true,labelsVisible=true,beltsVisible=true,debrisVisible=true,auroraVisible=true;
let photoMode=false,photoRoll=0,photoState=null,photoFadeTimer=0,watermarkEnabled=true,photoRealisticSky=true,photoMilkyWay=true,photoStarBrightness=100,photoSkyExposure=1;
const orbitLines=[];
function addOrbit(parent,line){parent.add(line);orbitLines.push(line);line.visible=orbitsVisible;return line}
function removeOrbit(line){if(!line)return;line.parent&&line.parent.remove(line);const i=orbitLines.indexOf(line);if(i>=0)orbitLines.splice(i,1)}

/* ---------- data tables ---------- */
// name, radius km, texture, rotation h, [a,da,e,de,I,dI,L,dL,varpi,dvarpi,Omega,dOmega] (JPL approx. elements, per century)
const B=[
["Mercury",2439.7,"2k_mercury.jpg",1407.6,[0.38709927,0.00000037,0.20563593,0.00001906,7.00497902,-0.00594749,252.2503235,149472.67411175,77.45779628,0.16047689,48.33076593,-0.12534081]],
["Venus",6051.8,"2k_venus_atmosphere.jpg",-5832.5,[0.72333566,0.0000039,0.00677672,-0.00004107,3.39467605,-0.0007889,181.9790995,58517.81538729,131.60246718,0.00268329,76.67984255,-0.27769418]],
["Earth",6371,"",23.934,[1.00000261,0.00000562,0.01671123,-0.00004392,-0.00001531,-0.01294668,100.46457166,35999.37244981,102.93768193,0.32327364,0,0]],
["Mars",3389.5,"2k_mars.jpg",24.623,[1.52371034,0.00001847,0.0933941,0.00007882,1.84969142,-0.00813131,-4.55343205,19140.30268499,-23.94362959,0.44441088,49.55953891,-0.29257343]],
["Jupiter",69911,"2k_jupiter.jpg",9.925,[5.202887,-0.00011607,0.04838624,-0.00013253,1.30439695,-0.00183714,34.39644051,3034.74612775,14.72847983,0.21252668,100.47390909,0.20469106]],
["Saturn",58232,"2k_saturn.jpg",10.656,[9.53667594,-0.0012506,0.05386179,-0.00050991,2.48599187,0.00193609,49.95424423,1222.49362201,92.59887831,-0.41897216,113.66242448,-0.28867794]],
["Uranus",25362,"2k_uranus.jpg",-17.24,[19.18916464,-0.00196176,0.04725744,-0.00004397,0.77263783,-0.00242939,313.23810451,428.48202785,170.9542763,0.40805281,74.01692503,0.04240589]],
["Neptune",24622,"2k_neptune.jpg",16.11,[30.06992276,0.00026291,0.00859048,0.00005105,1.77004347,0.00035372,-55.12002969,218.45945325,44.96476227,-0.32241464,131.78422574,-0.00508664]]];
// moon, parent index, semi-major axis km, period days, radius km, texture
const M=[["Moon",2,384400,27.3217,1737,"moon/moon.jpg"],["Phobos",3,9376,.3189,11,"moon/phobos.jpg"],["Deimos",3,23463,1.263,6,"moon/deimos.jpg"],
["Io",4,421700,1.769,1822,"moon/io.png"],["Europa",4,671034,3.551,1561,"moon/europa.jpg"],["Ganymede",4,1070412,7.155,2634,"moon/ganymede.jpg"],["Callisto",4,1882709,16.689,2410,"moon/callisto.jpg"],
["Mimas",5,185539,.942,198,"moon/mimas.jpg"],["Enceladus",5,238037,1.37,252,"moon/enceladus.jpg"],["Tethys",5,294619,1.888,533,"moon/tethys.jpg"],["Dione",5,377396,2.737,562,"moon/dione.jpg"],["Rhea",5,527108,4.518,764,"moon/rhea.jpg"],["Titan",5,1221870,15.945,2575,"moon/titan.png"],["Iapetus",5,3560820,79.33,735,"moon/iapetus.jpg"],
["Miranda",6,129390,1.413,236,"moon/miranda.jpg"],["Ariel",6,191020,2.52,579,"moon/ariel.jpg"],["Umbriel",6,266300,4.144,585,"moon/umbriel.jpg"],["Titania",6,435910,8.706,789,"moon/titania.jpg"],["Oberon",6,583520,13.463,761,"moon/oberon.jpg"],
["Triton",7,354759,5.877,1353,"moon/triton.jpg"]];

/* ---------- renderer / scene ---------- */
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio,1));renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputEncoding=THREE.sRGBEncoding;document.body.prepend(renderer.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,0.001,40000);
const TL=new THREE.TextureLoader().setCrossOrigin("anonymous"),tc={},fb=(t,u)=>{const f=u.includes("/8k_")?u.replace("/8k_","/4k_"):u.includes("/4k_")?u.replace("/4k_","/2k_"):null;if(f)new THREE.ImageLoader().load(f,i=>{t.image=i;t.needsUpdate=true},undefined,()=>fb(t,f))}, // 8k missing -> try 4k -> 2k
  tex=u=>tc[u]||(tc[u]=(()=>{const t=TL.load(u,undefined,undefined,()=>fb(t,u));t.anisotropy=16;return t})());
const dot=(()=>{const c=document.createElement("canvas");c.width=c.height=32;const x=c.getContext("2d");x.beginPath();x.arc(16,16,14,0,7);x.fillStyle="#fff";x.fill();return new THREE.CanvasTexture(c)})();
const glowTex=(()=>{const c=document.createElement("canvas");c.width=c.height=128;const x=c.getContext("2d"),g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,"rgba(255,220,140,1)");g.addColorStop(.25,"rgba(255,170,60,.5)");g.addColorStop(1,"rgba(255,140,0,0)");x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
const stars=(()=>{const n=2500,a=new Float32Array(n*3),size=new Float32Array(n),color=new Float32Array(n*3);
  for(let i=0;i<n;i++){const u=Math.random()*2-1,t=Math.random()*6.283,s=Math.sqrt(1-u*u),brightness=Math.pow(Math.random(),2.2);a.set([9000*s*Math.cos(t),9000*u,9000*s*Math.sin(t)],i*3);
    size[i]=.55+brightness*1.8;const warmth=Math.random();color.set([.68+warmth*.32,.76+warmth*.2,.9+warmth*.1].map(v=>v*(.12+brightness*.88)),i*3)}
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(a,3));g.setAttribute("starSize",new THREE.BufferAttribute(size,1));g.setAttribute("starColor",new THREE.BufferAttribute(color,3));
  const p=new THREE.Points(g,new THREE.ShaderMaterial({vertexShader:`attribute float starSize;attribute vec3 starColor;varying vec3 vColor;void main(){vColor=starColor;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;gl_PointSize=starSize;}`,
    fragmentShader:`uniform float brightness;varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5),a=1.-smoothstep(.28,.5,d);gl_FragColor=vec4(vColor*brightness,a);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`,
    uniforms:{brightness:{value:1}},
    transparent:true,depthWrite:false,fog:false}));p.frustumCulled=false;scene.add(p);return p})();
const dirLight=new THREE.DirectionalLight(0xffffff,1.5);scene.add(dirLight,new THREE.AmbientLight(0xffffff,.3));
const ringMeshes=[],RING_FS=`uniform sampler2D map;uniform vec3 sun,center;uniform float radius;varying vec2 u;varying vec3 n,w;
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
void main(){vec4 texel=texture2D(map,u);vec3 toSun=normalize(sun),offset=w-center;float b=dot(offset,toSun),disc=b*b-dot(offset,offset)+radius*radius;
 float blocked=0.;if(disc>0.){float hit=-b-sqrt(disc);if(hit>0.)blocked=1.;}
 float face=max(abs(dot(normalize(n),toSun)),.08),light=mix(.08,1.,1.-blocked);
 vec3 color=lin(texel.rgb)*face*light;gl_FragColor=vec4(color,texel.a);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`;
const ring=(a,b,hi,radius)=>{const g=new THREE.RingGeometry(a,b,128,1),p=g.attributes.position,u=g.attributes.uv,v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);u.setXY(i,(v.length()-a)/(b-a),.5)}
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:RING_FS,uniforms:{map:{value:tex(TP(hi&&!LQ?"8k_saturn_ring_alpha.png":"2k_saturn_ring_alpha.png"))},sun:{value:new THREE.Vector3(1,0,0)},center:{value:new THREE.Vector3()},radius:{value:radius}},side:THREE.DoubleSide,transparent:true,depthWrite:false}));
  m.rotation.x=Math.PI/2;m.userData.ring=true;m.material.userData.sharedTexture=true;ringMeshes.push(m);return m};
const sky=new THREE.Mesh(new THREE.SphereGeometry(20000,48,32),new THREE.MeshBasicMaterial({map:tex(TP(LQ?"2k_stars_milky_way.jpg":"8k_stars_milky_way.jpg")),side:THREE.BackSide,color:0x9a9a9a,depthWrite:false}));scene.add(sky);

/* ---------- solar system view ---------- */
function kep(p,T){const[a0,a1,e0,e1,i0,i1,l0,l1,w0,w1,o0,o1]=p,a=a0+a1*T,e=e0+e1*T,I=(i0+i1*T)*D2R,w=w0+w1*T,O=(o0+o1*T)*D2R,M=(l0+l1*T-w)*D2R;
  let E=M;for(let k=0;k<7;k++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  const xp=a*(Math.cos(E)-e),yp=a*Math.sqrt(1-e*e)*Math.sin(E),om=(w-o0-o1*T)*D2R,c=Math.cos,s=Math.sin;
  return[(c(om)*c(O)-s(om)*s(O)*c(I))*xp+(-s(om)*c(O)-c(om)*s(O)*c(I))*yp,(c(om)*s(O)+s(om)*c(O)*c(I))*xp+(-s(om)*s(O)+c(om)*c(O)*c(I))*yp,s(om)*s(I)*xp+c(om)*s(I)*yp]}
/* ---- planet shader: linear-light shading, relief from the texture, atmosphere haze, ocean glint, night lights, cloud shadows, filmic tone-map ---- */
const VS="varying vec2 u;varying vec3 n,w;void main(){u=uv;n=mat3(modelMatrix)*normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}";
const SCATTER_GLSL=`
vec3 sunT(float mu,float dens){float am=1./(max(mu,0.)+.025);return exp(-scatterColor*.25*am*dens);}
vec4 scatter(vec3 ro,vec3 rd,float tMax){
 vec3 offset=ro-center;rd=normalize(rd);
 float b=dot(offset,rd),outer=radius+H*9.,c=dot(offset,offset)-outer*outer,disc=b*b-c;
 if(disc<=0.)return vec4(0.);
 float tEntry=-b-sqrt(disc),tExit=-b+sqrt(disc),start=max(tEntry,0.),end=min(tExit,tMax);
 float groundC=dot(offset,offset)-radius*radius,groundDisc=b*b-groundC;
 if(groundDisc>=0.){float ground=-b-sqrt(groundDisc);if(ground>0.)end=min(end,ground);}
 if(end<=start)return vec4(0.);
 float ds=(end-start)/12.,opticalDepth=0.,shadowWidth=max(.08,H/radius*4.0);
 float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec3 radiance=vec3(0.),sunDir=normalize(sun);
 for(int i=0;i<12;i++){
  vec3 p=ro+rd*(start+(float(i)+jitter)*ds),radial=p-center;
  float sampleRadius=length(radial),height=max(sampleRadius-radius,0.),density=exp(-height/H);
  float lightDot=dot(radial/max(sampleRadius,.0001),sunDir);
  float horizon=-sqrt(max(1.-radius*radius/(sampleRadius*sampleRadius),0.));
  float shadow=smoothstep(horizon-shadowWidth,horizon+shadowWidth,lightDot),sunlight,optical;
  vec3 sampleColor;
  if(earthLook>.5){sunlight=smoothstep(-.18,.2,lightDot);sampleColor=scatterColor*sunT(lightDot,density);}
  else{sunlight=smoothstep(-.1,.25,lightDot);float sunset=1.-smoothstep(0.,.12,abs(lightDot));sampleColor=mix(scatterColor,sunsetColor,sunset);}
  optical=density*ds/H*shadow*sunlight;
  float cosTheta=dot(rd,sunDir),rayleighPhase=.75*(1.+cosTheta*cosTheta),mieG=.76;
  float miePhase=(1.-mieG*mieG)/pow(max(1.+mieG*mieG-2.*mieG*cosTheta,.06),1.5)*.12;
  float phase=mix(rayleighPhase,miePhase,earthLook>.5?.28:.22);
  radiance+=sampleColor*(optical*phase);opticalDepth+=optical;
 }
 float alpha=1.-exp(-opticalDepth*k*(earthLook>.5?.4:.22));
 return vec4(radiance/max(opticalDepth,.0001)*(earthLook>.5?1.8:1.4),alpha);
}`;
const PFS=`uniform sampler2D day,night,clouds;uniform vec3 sun,scatterColor,center,sunsetColor;uniform float bump,ak,ns,cl,oc,radius,atmH,atmK,earthLook;varying vec2 u;varying vec3 n,w;
#define H atmH
#define k atmK
${SCATTER_GLSL}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
uniform vec3 ringNormal,moonPos[8];uniform float ringInner,ringOuter,ringEnabled,moonRadius[8],moonCount;uniform sampler2D ringMap;
float ringVisibility(vec3 point){if(ringEnabled<.5)return 1.;float denom=dot(sun,ringNormal);if(abs(denom)<.0001)return 1.;
 float t=-dot(point-center,ringNormal)/denom;if(t<=0.)return 1.;vec3 hit=point+sun*t-center;
 float radial=length(hit-ringNormal*dot(hit,ringNormal));if(radial<ringInner||radial>ringOuter)return 1.;
 float alpha=texture2D(ringMap,vec2((radial-ringInner)/(ringOuter-ringInner),.5)).a;return 1.-alpha*.78;}
float moonVisibility(vec3 point,vec3 normal){float visibility=1.;for(int i=0;i<8;i++){if(float(i)>=moonCount)break;
 vec3 toMoon=moonPos[i]-point;float along=dot(toMoon,sun);if(along<=0.||dot(normal,toMoon)<=0.)continue;
 float r=moonRadius[i],perpendicular=dot(toMoon,toMoon)-along*along,cover=1.-smoothstep(r*r*.65,r*r*1.35,perpendicular);
 visibility*=1.-cover*.98;}return visibility;}
void main(){
 vec3 Ng=normalize(n),V=normalize(cameraPosition-w),N=Ng;
 vec4 t=texture2D(day,u);vec3 alb=lin(t.rgb);
 float ocean=oc>.5?smoothstep(0.,.12,t.b-max(t.r,t.g)*1.1+.05):0.;
 if(bump>0.){float h=dot(t.rgb,vec3(.3,.59,.11)),bs=bump*(1.-ocean);vec2 fw=fwidth(u);bs*=1.-smoothstep(.0007,.0035,max(fw.x,fw.y));vec3 sx=dFdx(w),sy=dFdy(w),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1);vec3 g=dFdx(h)*r1+dFdy(h)*r2;float gl=length(g);if(gl>0.)g*=min(gl,.6)/gl;N=normalize(abs(det)*N-sign(det)*bs*g);}
 float dg=dot(Ng,sun),d=dot(N,sun),wr=.2*ak,lit=clamp((d+wr)/(1.+wr),0.,1.)*smoothstep(-.12,.22,dg);
 float cld=0.,cs=0.;if(cl>.5){cld=texture2D(clouds,u).r;float shadowOffset=mix(.0022,.009,1.-smoothstep(-.15,.5,dg));cs=texture2D(clouds,u+vec2(shadowOffset,-shadowOffset*.55)).r;}
 float lowSun=smoothstep(-.18,-.02,dg)*(1.-smoothstep(.02,.28,dg));
 vec3 directTint=mix(vec3(1.),vec3(1.08,.96,.82),lowSun*(1.-ocean)*earthLook),sunTransmission=earthLook>.5?sunT(dg,1.):vec3(1.);
 float visibility=ringVisibility(w)*moonVisibility(w,Ng);vec3 col=alb*lit*visibility*(1.-.45*cs)*sunTransmission*directTint;
 vec3 Hh=normalize(sun+V);float nh=max(dot(N,Hh),0.);
 col+=vec3(1.,.93,.8)*ocean*(1.-cld)*(pow(nh,500.)*1.6+pow(nh,60.)*.1)*lit*visibility*sunTransmission;
 if(earthLook<.5)col=mix(col,vec3(.92)*lit*sunT(dg,1.),cld*.9);
 float mu=max(dot(Ng,V),0.);
 col*=mix(1.,mix(.6,1.,pow(mu,.3)),min(ak,1.));
 vec3 nl=vec3(0.);
 if(ns>.5){vec3 lightTex=lin(texture2D(night,u).rgb);float city=max(max(lightTex.r,lightTex.g),lightTex.b),outskirts=smoothstep(.01,.18,city)*.22,core=smoothstep(.22,.8,city)*1.5;
   nl=(earthLook>.5?vec3(1.,.62,.27):vec3(1.))*((earthLook>.5?outskirts+core:city*2.2))*(1.-smoothstep(-.15,.08,dg))*(1.-cld*.85);}
 if(earthLook>.5){float nightMix=1.-smoothstep(-.2,.1,dg);
   vec3 nightBase=mix(vec3(.004,.0045,.005),vec3(.0004,.0012,.0035),ocean);nightBase+=alb*.003;
   col=mix(col,nightBase,nightMix)*2.6+nl+alb*.003;
 }else col=col*2.6+nl+alb*(.012+.03*ak)*(scatterColor*.5+.5);
 if(atmH>0.){vec3 ray=normalize(w-cameraPosition);float tMax=length(w-cameraPosition);vec4 haze=scatter(cameraPosition,ray,tMax);
   if(earthLook>.5){float grazing=1.-max(mu,0.);haze.rgb*=.82;haze.a*=mix(.12,.72,pow(grazing,3.));}
   col=mix(col,haze.rgb,haze.a);}
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`;
// Sharper Earth: NASA GIBS 500m tiles near the camera (opt-in with ?hires). The 8K maps stay as the base.
const HIRES=location.search.includes("hires")&&!LQ,DEG=Math.PI/180,GIBS="https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/";
const GIBS_DAY=GIBS+"BlueMarble_NextGeneration/default/500m/",GIBS_NIGHT=GIBS+"VIIRS_Black_Marble/default/2016-01-01/500m/";
const GIBS_W=[2,3,5,10,20,40,80,160],GIBS_H=[1,2,3,5,10,20,40,80]; // 500m TileMatrixSet, levels 0-7
const DETAIL=[[4,5,30],[2,6,18],[1.3,7,12]],TILE_BUDGET=240; // [max camera distance in Earth radii, level, patch radius in degrees]
let earthDetail=null;
const tileDir=(lat,lon)=>{const th=(90-lat)*DEG,ph=(lon+180)*DEG;return new THREE.Vector3(-Math.cos(ph)*Math.sin(th),Math.cos(th),Math.sin(ph)*Math.sin(th))};
function earthDetailTiles(body){
  const group=new THREE.Group(),tiles=new Map(),texP=new Map(),loader=new THREE.TextureLoader().setCrossOrigin("anonymous");
  let key="",stamp=0;
  body.add(group);
  const loadTex=url=>{if(!texP.has(url))texP.set(url,new Promise((ok,fail)=>loader.load(url,t=>{t.anisotropy=8;ok(t)},undefined,()=>{texP.delete(url);fail()})));return texP.get(url)};
  const removeTile=(id,t)=>{tiles.delete(id);if(t.mesh){group.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose()}if(t.tex)t.tex.forEach(x=>x.dispose());t.urls.forEach(u=>texP.delete(u))};
  const addTile=(id,z,r,c,W,H)=>{
    const lat1=90-r*180/H,lat0=lat1-180/H,lon0=-180+c*360/W,lon1=lon0+360/W,urls=[GIBS_DAY+z+"/"+r+"/"+c+".jpeg",GIBS_NIGHT+z+"/"+r+"/"+c+".png"],t={mesh:null,used:stamp,urls,tex:null};
    tiles.set(id,t);
    Promise.all(urls.map(loadTex)).then(([d,n])=>{
      if(tiles.get(id)!==t){d.dispose();n.dispose();return}   // removed while loading
      t.tex=[d,n];
      const mat=new THREE.ShaderMaterial({extensions:{derivatives:true},vertexShader:VS,fragmentShader:PFS,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,uniforms:Object.assign({},body.material.uniforms,{day:{value:d},night:{value:n},cl:{value:0}})});
      t.mesh=new THREE.Mesh(new THREE.SphereGeometry(1.0002,24,24,(lon0+180)*DEG,(lon1-lon0)*DEG,(90-lat1)*DEG,(lat1-lat0)*DEG),mat);
      t.mesh.visible=t.used===stamp;group.add(t.mesh);
    }).catch(()=>{if(tiles.get(id)===t)tiles.delete(id)});
    return t;
  };
  return{update(cam,active){
    group.visible=active;if(!active)return;
    body.updateWorldMatrix(true,false);
    const local=body.worldToLocal(cam.position.clone()),dist=local.length(),cfg=DETAIL.find(d=>dist<=d[0]);
    if(!cfg){for(const[id,t]of[...tiles])removeTile(id,t);key="";return}
    const[,z,P]=cfg,W=GIBS_W[z],H=GIBS_H[z],dv=local.normalize(),lat=Math.asin(dv.y)/DEG,lon=((Math.atan2(dv.z,-dv.x)/DEG+360)%360)-180;
    const k=z+":"+Math.round(lat*4)+":"+Math.round(lon*4);
    if(k===key)return;key=k;stamp++;
    const center=tileDir(lat,lon),cosP=Math.cos(P*DEG);
    for(let r=0;r<H;r++)for(let c=0;c<W;c++){
      if(tileDir(90-(r+.5)*180/H,-180+(c+.5)*360/W).dot(center)<cosP)continue;
      const id=z+"/"+r+"/"+c,t=tiles.get(id)||addTile(id,z,r,c,W,H);t.used=stamp;
    }
    for(const t of tiles.values())if(t.mesh)t.mesh.visible=t.used===stamp;
    if(tiles.size>TILE_BUDGET)[...tiles].filter(([,t])=>t.used<stamp).sort((a,b)=>a[1].used-b[1].used).slice(0,tiles.size-TILE_BUDGET).forEach(([id,t])=>removeTile(id,t));
  }};
}
function planetMat(o){return new THREE.ShaderMaterial({extensions:{derivatives:true},vertexShader:VS,fragmentShader:PFS,uniforms:{
  day:{value:tex(o.day)},night:{value:tex(o.night||o.day)},clouds:{value:tex(o.clouds||o.day)},sun:{value:new THREE.Vector3(1,0,0)},scatterColor:{value:new THREE.Color(o.atm||0x6fa8ff)},sunsetColor:{value:new THREE.Vector3(...(o.sunsetColor||[1,.45,.25]))},
  center:{value:new THREE.Vector3()},radius:{value:o.radius||1},atmH:{value:o.H||0},atmK:{value:o.k||0},
  ringNormal:{value:new THREE.Vector3(0,1,0)},ringInner:{value:0},ringOuter:{value:1},ringEnabled:{value:0},ringMap:{value:dot},
  moonPos:{value:Array.from({length:8},()=>new THREE.Vector3())},moonRadius:{value:new Float32Array(8)},moonCount:{value:0},
  bump:{value:o.bump||0},ak:{value:o.ak||0},ns:{value:o.night?1:0},cl:{value:o.clouds?1:0},oc:{value:o.ocean?1:0},earthLook:{value:o.earthLook||0}}})}
function enableRingShadow(material,mesh,inner,outer,normal){const u=material.uniforms;u.ringEnabled.value=1;u.ringInner.value=inner;u.ringOuter.value=outer;u.ringMap.value=mesh.material.uniforms.map.value;u.ringNormal.value.copy(normal)}
const CLOUD_FS=`uniform sampler2D clouds;uniform vec3 sun;varying vec2 u;varying vec3 n;
void main(){float cover=smoothstep(.08,.5,texture2D(clouds,u).r),dg=dot(normalize(n),normalize(sun));
 float day=smoothstep(-.22,.08,dg),lowSun=smoothstep(-.18,-.02,dg)*(1.-smoothstep(.02,.28,dg));
 vec3 color=mix(vec3(.012,.018,.027),vec3(.95),day);color=mix(color,vec3(.62,.49,.36),lowSun*.52);
 gl_FragColor=vec4(color,cover*mix(.35,.92,day));
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`;
function earthCloudShell(map){const m=new THREE.Mesh(new THREE.SphereGeometry(1.004,160,96),new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:CLOUD_FS,transparent:true,depthWrite:false,
 uniforms:{clouds:{value:map},sun:{value:new THREE.Vector3(1,0,0)}}}));
 m.raycast=()=>{};return m}
const AURORA_NOISE=`float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+vec2(1.,1.)),f.x),f.y);}`;
const AURORA_VS=`uniform vec3 pole,tangentA,tangentB;uniform float time,baseAngle,ribbonWidth,seed;
varying vec2 vUv;varying vec3 vWorldNormal,vWorldPosition;
${AURORA_NOISE}
void main(){
 vUv=uv;float phase=vUv.x*6.2831853;vec2 loop=vec2(cos(phase),sin(phase));
 float broad=noise2(loop*3.1+vec2(seed,time*.018)),fold=noise2(loop*6.7+vec2(seed*2.3,-time*.013));
 float widthNoise=.55+.8*noise2(loop*4.2+vec2(seed*1.7,time*.011));
 float angle=baseAngle+(broad-.5)*.075+(fold-.5)*.035+(vUv.y-.5)*ribbonWidth*widthNoise;
 vec3 radial=normalize(pole*cos(angle)+(tangentA*cos(phase)+tangentB*sin(phase))*sin(angle));
 vec3 localPosition=radial*(1.015+.035*vUv.y);
 vec4 worldPosition=modelMatrix*vec4(localPosition,1.);
 vWorldNormal=normalize(mat3(modelMatrix)*radial);vWorldPosition=worldPosition.xyz;
 gl_Position=projectionMatrix*viewMatrix*worldPosition;
}`;
const AURORA_FS=`uniform vec3 sun;uniform float time,seed;varying vec2 vUv;varying vec3 vWorldNormal,vWorldPosition;
${AURORA_NOISE}
void main(){
 float phase=vUv.x*6.2831853,height=vUv.y;vec2 loop=vec2(cos(phase),sin(phase));
 vec2 warp=vec2(noise2(loop*2.4+vec2(seed,time*.009)),noise2(loop*2.4+vec2(seed+4.1,-time*.008)))-.5;
 vec2 patchQ=loop*3.4+vec2(height*1.7,seed)+warp*.9;
 float broad=noise2(patchQ);
 vec2 detailQ=loop*12.+vec2(height*2.7+seed,time*.018)+warp*1.4;
 float detail=noise2(detailQ),detailFade=1.-smoothstep(.1,.42,max(fwidth(detailQ.x),fwidth(detailQ.y)));
 vec2 rayQ=loop*vec2(22.,7.)+vec2(height*2.2+seed,time*.015)+warp*1.6;
 float rays=noise2(rayQ),rayFade=1.-smoothstep(.1,.42,max(fwidth(rayQ.x),fwidth(rayQ.y)));
 float patchMask=smoothstep(.48,.73,broad+(detail-.5)*.18*detailFade);
 float sunDot=dot(normalize(vWorldNormal),normalize(sun)),night=1.-smoothstep(-.17,.08,sunDot);
 vec3 viewDir=normalize(cameraPosition-vWorldPosition);
 float facing=abs(dot(normalize(vWorldNormal),viewDir)),edgeFade=smoothstep(.025,.2,facing);
 float distanceFade=smoothstep(.025,.085,length(cameraPosition-vWorldPosition));
 float lower=smoothstep(0.,.12,height),upper=1.-smoothstep(.77,1.,height);
 float rise=smoothstep(.25,.78,height);
 vec3 color=mix(vec3(.1,.86,.4),vec3(.48,.13,.48),rise*.58);
 float glow=patchMask*(.84+.18*smoothstep(.46,.78,rays)*rayFade)*night*edgeFade*distanceFade*lower*upper*(.78+.42*max(-sunDot,0.));
 gl_FragColor=vec4(color,glow*.24);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`;
function auroraRibbon(body,poleSign,index){
 const north=surfPos(80.7,-72.7,1),pole=north.multiplyScalar(poleSign),ref=new THREE.Vector3(0,0,1);
 const tangentA=new THREE.Vector3().crossVectors(ref,pole).normalize(),tangentB=new THREE.Vector3().crossVectors(pole,tangentA).normalize();
 const segments=256,rows=12,cols=segments+1,positions=new Float32Array(cols*(rows+1)*3),uvs=new Float32Array(cols*(rows+1)*2),indices=[];
 const baseAngle=[15.5,20.5,25.5][index]*D2R,ribbonWidth=(2.4+index*.25)*D2R;
 for(let y=0;y<=rows;y++)for(let x=0;x<=segments;x++){
   const u=x/segments,v=y/rows,phase=u*Math.PI*2,angle=baseAngle;
   const radial=pole.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangentA,Math.sin(angle)*Math.cos(phase)).addScaledVector(tangentB,Math.sin(angle)*Math.sin(phase));
   const i=y*cols+x;positions.set(radial.multiplyScalar(1.015+.035*v).toArray(),i*3);uvs.set([u,v],i*2);
   if(x<segments&&y<rows){const a=i,b=i+1,c=i+cols,d=c+1;indices.push(a,c,b,b,c,d)}
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));geometry.setAttribute("uv",new THREE.BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeBoundingSphere();
 const material=new THREE.ShaderMaterial({extensions:{derivatives:true},vertexShader:AURORA_VS,fragmentShader:AURORA_FS,transparent:true,
   depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
   uniforms:{sun:{value:body.material.uniforms.sun.value},time:{value:0},seed:{value:index*3.7+(poleSign<0?8.3:0)},
     pole:{value:pole},tangentA:{value:tangentA},tangentB:{value:tangentB},baseAngle:{value:baseAngle},ribbonWidth:{value:ribbonWidth}}});
 const mesh=new THREE.Mesh(geometry,material);mesh.raycast=()=>{};return mesh
}
const solar=new THREE.Group();scene.add(solar);
const sunMesh=new THREE.Mesh(new THREE.SphereGeometry(7,32,16),new THREE.MeshBasicMaterial({map:tex(TP("2k_sun.jpg"))}));
const glow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));glow.scale.set(40,40,1);
solar.add(sunMesh,glow,new THREE.PointLight(0xffffff,1.9,0,0));
const T0=(Date.now()/864e5-10957.5)/36525,dr=b=>0.6+1.4*Math.log10(b[1]/1000);let solarRing=null;
const sm=B.map((b,i)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(dr(b),32,16),planetMat({day:TP(i==2?"2k_earth_daymap.jpg":b[2])}));
  if(i==5){solarRing=ring(dr(b)*1.15,dr(b)*2.41,0,dr(b));m.add(solarRing);enableRingShadow(m.material,solarRing,dr(b)*1.15,dr(b)*2.41,new THREE.Vector3(0,1,0))}solar.add(m);
  const pts2=[];for(let k=0;k<=240;k++){const p=b[4].slice();p[6]+=360*k/240;const v=kep(p,T0);pts2.push(new THREE.Vector3(v[0]*S,v[2]*S,-v[1]*S))}
  addOrbit(solar,new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts2),new THREE.LineBasicMaterial({color:0x3b4d6b,transparent:true,opacity:.7})));return m});
solar.visible=false;
// the Sun as seen from a planet's neighbourhood: bright disc + glare far away in the sun's direction (planet occludes it, so you get limb flare)
const mkTex=st=>{const c=document.createElement("canvas");c.width=c.height=128;const x=c.getContext("2d"),g=x.createRadialGradient(64,64,0,64,64,64);st.forEach(s=>g.addColorStop(s[0],s[1]));x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)};
const sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:mkTex([[0,"rgba(255,230,170,.9)"],[.12,"rgba(255,200,120,.45)"],[.4,"rgba(255,150,60,.1)"],[1,"rgba(255,120,30,0)"]]),transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending}));
const sunCore=new THREE.Sprite(new THREE.SpriteMaterial({map:mkTex([[0,"rgba(255,255,255,1)"],[.2,"rgba(255,255,255,1)"],[.32,"rgba(255,235,190,.55)"],[1,"rgba(255,210,140,0)"]]),transparent:true,depthTest:true,depthWrite:false,blending:THREE.AdditiveBlending}));
sunGlow.scale.set(12000,12000,1);sunCore.scale.set(1000,1000,1);scene.add(sunGlow,sunCore);

/* ---------- planet "local" views (planet at radius 1, moons around it) ---------- */
// soft atmospheric halo outside the disc: density falls off exponentially with altitude, brightens toward the sun, reddens at the terminator
const atmos=[];
function halo(H,col,k,body,shellScale=9){const earthLook=body.material.uniforms.earthLook.value,m=new THREE.Mesh(new THREE.SphereGeometry(body.geometry.parameters.radius+H*shellScale,96,64),new THREE.ShaderMaterial({side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 uniforms:{sun:{value:new THREE.Vector3(1,0,0)},scatterColor:{value:new THREE.Color(col)},sunsetColor:{value:body.material.uniforms.sunsetColor.value},H:{value:H},k:{value:k},center:{value:new THREE.Vector3()},radius:{value:body.geometry.parameters.radius},earthLook:{value:earthLook},earthRim:{value:earthLook}},
 vertexShader:"varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
 fragmentShader:`uniform vec3 sun,scatterColor,center,sunsetColor;uniform float H,k,radius,earthLook,earthRim;varying vec3 w;
${SCATTER_GLSL}
void main(){vec3 rd=normalize(w-cameraPosition);float tMax=length(w-cameraPosition);vec4 haze=scatter(cameraPosition,rd,tMax);haze.rgb*=mix(1.,.82,earthRim);haze.a*=mix(1.,.72,earthRim);gl_FragColor=haze;
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`}));m.userData.body=body;atmos.push(m);return m}
const POLE=[[281.01,61.45],[272.76,67.16],null,[317.68,52.89],[268.06,64.5],[40.59,83.54],[257.31,-15.18],[299.36,43.46]]; // spin-axis RA/Dec (J2000)
const PRM=[{bump:.02},{ak:1.1,atm:0xffcc88,H:.02,k:1},{ocean:1,night:1,clouds:1,bump:.006,ak:1,atm:0x5f9bff,H:.012,k:.9},{bump:.009,ak:.35,atm:0xd9a07a,H:.01,k:.35},
  {ak:.35,atm:0xcdb593,H:.012,k:.2},{ak:.35,atm:0xd9c08c,H:.012,k:.2},{ak:.6,atm:0x7fdfff,H:.02,k:.7},{ak:.6,atm:0x4a66ff,H:.02,k:.8,sunsetColor:[.7,.36,.48]}];
const loc={};
function disposeLocal(k){const g=loc[k];scene.remove(g);g.traverse(o=>{const ix=atmos.indexOf(o);if(ix>=0)atmos.splice(ix,1);if(o.geometry)o.geometry.dispose();const m=o.material;
  const ri=ringMeshes.indexOf(o);if(ri>=0)ringMeshes.splice(ri,1);
  if(m){[m.map,m.alphaMap,...(m.uniforms?Object.values(m.uniforms).map(x=>x.value):[])].forEach(t=>{if(t&&t.isTexture&&!(m.userData.sharedTexture&&m.uniforms&&m.uniforms.map&&t===m.uniforms.map.value)&&!(m.uniforms&&m.uniforms.ringMap&&t===m.uniforms.ringMap.value)){t.dispose();for(const u in tc)if(tc[u]===t)delete tc[u]}});m.dispose()}});delete loc[k]} // frees GPU memory of 8k textures
function getLocal(i){
  if(loc[i])return loc[i];const g=new THREE.Group();g.visible=false;scene.add(g);const tilt=g.tilt=new THREE.Group(),P=PRM[i],r=LQ?"2k_":"8k_";g.add(tilt);
  if(POLE[i]){const ra=POLE[i][0]*D2R,de=POLE[i][1]*D2R,x=Math.cos(de)*Math.cos(ra),y=Math.cos(de)*Math.sin(ra),z=Math.sin(de);
    tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(x,-y*.3978+z*.9175,-(y*.9175+z*.3978)).normalize())}
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,160,96),planetMat(Object.assign({day:TP(i==2?r+"earth_daymap.jpg":LQ?B[i][2]:HI[i])},P,i==2?{night:TP(r+"earth_nightmap.jpg"),clouds:TP(r+"earth_clouds.jpg"),earthLook:1}:{})));
  g.body=body;tilt.add(body);if(i==2&&HIRES)earthDetail=earthDetailTiles(body);if(i==2){g.cloud=earthCloudShell(body.material.uniforms.clouds.value);tilt.add(g.cloud);
    g.aurora=[1,-1].flatMap(sign=>[0,1,2].map(index=>auroraRibbon(body,sign,index)));g.aurora.forEach(a=>{a.visible=auroraVisible;body.add(a)})}
  if(i==5){g.ring=ring(1.15,2.41,1,1);tilt.add(g.ring);enableRingShadow(body.material,g.ring,1.15,2.41,new THREE.Vector3(0,1,0))}if(P.H)tilt.add(halo(P.H,P.atm,P.k,body,9));
  g.mrv=[]; // surface markers parented to a moon (e.g. Apollo/Chandrayaan on the Moon), collected across all of this planet's moons
  g.moons=M.filter(m=>m[1]==i).map(m=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(Math.max(m[4]/B[i][1],.012),64,48),m[5]?planetMat({day:TP(m[5]),bump:.012}):new THREE.MeshLambertMaterial({color:0x9a958c}));tilt.add(mesh);
    SURF.forEach((r,k)=>{if(r[1]!==m[0])return;const mk=makeSurfaceMarker(r[0]);
      mk.position.copy(surfPos(r[2],r[3],mesh.geometry.parameters.radius*1.05));mk.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),mk.position.clone().normalize());
      mesh.add(mk);g.mrv.push({k,mesh:mk})});
    return{d:m,mesh,w:new THREE.Vector3()}});
  g.mp=new THREE.Points(new THREE.BufferGeometry().setFromPoints(g.moons.map(()=>new THREE.Vector3())),new THREE.PointsMaterial({color:0xffffff,size:6,sizeAttenuation:false,map:dot,alphaTest:.4,transparent:true}));g.mp.frustumCulled=false;tilt.add(g.mp);
  g.sp=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:0xffb347,size:7,sizeAttenuation:false,map:dot,alphaTest:.4,transparent:true}));g.sp.frustumCulled=false;g.add(g.sp);
  g.rv=SURF.map((r,k)=>r[1]===i?k:-1).filter(k=>k>=0).map(k=>{const r=SURF[k],m=makeSurfaceMarker(r[0]);m.position.copy(surfPos(r[2],r[3],1.004));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),m.position.clone().normalize());body.add(m);return{k,mesh:m,w:new THREE.Vector3()}}); // child of body, not tilt, so it spins with the planet's own rotation
  return loc[i]=g}
function moonVec(m,days,o){const d=m[2]/B[m[1]][1];
  if(m[0]=="Moon"){const lon=(218.316+13.176396*days)*D2R,lat=5.145*D2R*Math.sin(lon-(125.04-0.0529539*days)*D2R),xe=Math.cos(lat)*Math.cos(lon),ye=Math.cos(lat)*Math.sin(lon),ze=Math.sin(lat),ce=.9175,se=.3978;
    return o.set(xe*d,(ye*se+ze*ce)*d,-(ye*ce-ze*se)*d)}
  const a=((m[2]%360)+360*days/m[3])*D2R;return o.set(Math.cos(a)*d,0,-Math.sin(a)*d)}

/* ---------- procedural satellite models ---------- */
// a handful of recognisable spacecraft get their real NASA model, fetched once and cached; everything else keeps the generic procedural stand-in below
const REAL=[[/ISS|ZARYA/,"iss.glb",.022],[/HST|HUBBLE/,"hubble.glb",.016],[/JAMES WEBB|JWST/,"jwst.glb",.02],[/^JUNO/,"juno.glb",.016],[/MARS RECONNAISSANCE|^MRO/,"mro.glb",.016],
  [/^VOYAGER/,"voyager.glb",.014],[/PERSEVERANCE/,"perseverance.glb",.012]]; // bounding size in world units (1 = Earth's radius), matched to the procedural models' visible size
// every NASA model above uses Draco mesh compression, which GLTFLoader can't decode without this
const gltfLoader=typeof THREE.GLTFLoader=="function"?new THREE.GLTFLoader():null,realCache={};
if(gltfLoader&&typeof THREE.DRACOLoader=="function"){const d=new THREE.DRACOLoader();d.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.6/");gltfLoader.setDRACOLoader(d)}
function realModelFor(name){const n=name.toUpperCase();for(const[re,file,scale]of REAL)if(re.test(n))return[file,scale];return null}
function loadReal(file){if(realCache[file])return realCache[file];
  return realCache[file]=new Promise(res=>{if(!gltfLoader)return res(null);
    gltfLoader.load("models/"+file,g=>{const o=g.scene||g.scenes[0],box=new THREE.Box3().setFromObject(o),c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3());
      o.position.sub(c);const wrap=new THREE.Group();wrap.add(o);wrap.userData.size=Math.max(s.x,s.y,s.z)||1;res(wrap)},undefined,()=>res(null))})}
function attachReal(group,name){const r=realModelFor(name);if(!r)return;const[file,scale]=r;
  loadReal(file).then(real=>{if(!real||group.userData.dead)return;const m=real.clone();const k=scale/(real.userData.size||1);m.scale.setScalar(k);group.add(m);group.userData.hasReal=true})}
const MT=c=>new THREE.MeshLambertMaterial({color:c}),box=(w,h,d,c,x=0,y=0,z=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),MT(c));m.position.set(x,y,z);return m};
const cyl=(r,l,c,x=0,y=0,z=0)=>{const g=new THREE.CylinderGeometry(r,r,l,16);g.rotateX(Math.PI/2);const m=new THREE.Mesh(g,MT(c));m.position.set(x,y,z);return m};
function makeModel(s){const n=s.name.toUpperCase(),g=new THREE.Group(),P=0x1e3f8f,GOLD=0xd9b34a;
  if(realModelFor(n)){attachReal(g,n);return g} // real NASA model loads in asynchronously; nothing else to build here
  if(s.sc){const d=new THREE.Mesh(new THREE.SphereGeometry(.14,16,8),MT(0xffffff));d.scale.set(1,.3,1);d.position.y=.14;g.add(box(.18,.18,.24,0xc9c9c9),box(.7,.008,.2,0x1e3f8f,.45,0,0),box(.7,.008,.2,0x1e3f8f,-.45,0,0),d)}
  else if(s.deb)g.add(box(.3,.1,.2,0x8a8a8a),box(.1,.14,.1,0x6a6a6a,.14,.06,0));
  else if(/ISS|ZARYA|CSS|TIANHE|TIANGONG/.test(n)){g.add(box(1,.03,.03,0xcccccc),cyl(.06,.55,0xe8e8e8),cyl(.05,.3,0xdddddd,0,0,.4));for(const x of[-.44,-.3,.3,.44])g.add(box(.1,.008,.3,0xc8a032,x,0,.2),box(.1,.008,.3,0xc8a032,x,0,-.2))}
  else if(/HST|HUBBLE/.test(n))g.add(cyl(.1,.5,0xb8bcc4),cyl(.12,.14,0x333844,0,0,.32),box(.4,.008,.12,P,.3,0,-.1),box(.4,.008,.12,P,-.3,0,-.1));
  else if(/STARLINK/.test(n))g.add(box(.5,.02,.24,0xdddddd),box(.9,.008,.24,P,.7,0,0));
  else if(s.grp=="geo"){g.add(box(.22,.22,.26,GOLD),box(.8,.008,.2,P,.58,0,0),box(.8,.008,.2,P,-.58,0,0));const d=new THREE.Mesh(new THREE.SphereGeometry(.12,16,8),MT(0xffffff));d.scale.set(1,1,.3);d.position.z=.2;g.add(d)}
  else g.add(box(.16,.16,.22,GOLD),box(.45,.008,.16,P,.32,0,0),box(.45,.008,.16,P,-.32,0,0),cyl(.012,.12,0xaaaaaa,0,.12,0));
  g.scale.setScalar(0.016);return g}
// a small lander/rover body with legs, a mast and solar panels — used for every surface marker that has no real NASA model
function makeLander(){const g=new THREE.Group();g.add(box(.5,.22,.5,0xcfae7a),cyl(.03,.4,0xb8b8b8,0,.22,0));
  for(const[x,z]of[[.2,.2],[-.2,.2],[.2,-.2],[-.2,-.2]])g.add(cyl(.02,.3,0x8a8a8a,x,-.12,z));
  g.add(box(.46,.02,.3,0x234a8a,.5,.1,0),box(.46,.02,.3,0x234a8a,-.5,.1,0));
  g.scale.setScalar(.012);return g}
// a surface marker for SURF[k]: the real NASA model if we have one (loads in asynchronously), otherwise the generic lander above
function makeSurfaceMarker(name){const g=new THREE.Group();if(realModelFor(name.toUpperCase()))attachReal(g,name.toUpperCase());else g.add(makeLander());return g}
const marker=new THREE.Mesh(new THREE.SphereGeometry(0.018,12,8),new THREE.MeshBasicMaterial({color:0xffb347}));marker.visible=false;scene.add(marker);
// surface rovers/landers: display name, planet index, lat, lon (deg), operator, landed, status, purpose
const SURF=[["Curiosity rover",3,-4.59,137.44,"NASA (USA)","2011-11-26","Active","Mars surface geology and habitability (Gale crater)"],
["Perseverance rover",3,18.44,77.45,"NASA (USA)","2020-07-30","Active","Mars surface astrobiology and sample caching (Jezero crater)"],
["Zhurong rover",3,25.1,109.9,"CNSA (China)","2021-05-15","Contact lost 2022","Mars surface imaging and soil study (Utopia Planitia)"],
["InSight lander",3,4.5,135.6,"NASA (USA)","2018-11-26","Mission ended 2022","Mars seismology and interior structure"],
["Chandrayaan-3 (Vikram lander / Pragyan rover)","Moon",-69.37,32.32,"ISRO (India)","2023-08-23","Surface mission ended (lunar night, Sept 2023)","First landing near the lunar south pole; surface composition"],
["Apollo 11 landing site","Moon",0.67,23.47,"NASA (USA)","1969-07-20","Historic site only — no active hardware","First crewed Moon landing"]];
// r[1] is a planet index (number, for Mars) or a moon's name (string, for the Moon) — the two need different code below since a moon
// is itself a satellite of a planet, not a planet, so its surface markers are attached as children of the moon's own mesh
let selR=-1;
function surfPos(lat,lon,r){const la=lat*D2R,lo=lon*D2R;return new THREE.Vector3(Math.cos(la)*Math.cos(lo),Math.sin(la),-Math.cos(la)*Math.sin(lo)).multiplyScalar(r)}
function roverPanel(i){const r=SURF[i],body=typeof r[1]=="number"?B[r[1]][0]:r[1],real=realModelFor(r[0].toUpperCase());
  showInfo(r[0],"Surface · "+body+(r[6]=="Active"?" (active)":""),
  "<dl><dt>Operator</dt><dd>"+esc(r[4])+"</dd><dt>Landed</dt><dd>"+esc(r[5])+"</dd><dt>Status</dt><dd>"+esc(r[6])+"</dd><dt>Purpose</dt><dd>"+esc(r[7])+"</dd></dl><small>Fixed surface position. "+(real?"3D model: NASA 3D Resources.":"3D model is a generic stand-in.")+"</small>",
  {altitude:"0 km",speed:"—",period:"—",inclination:"—"})}
function selectRover(i){closeInfo();selR=i;roverPanel(i);
  if(realModelFor(SURF[i][0].toUpperCase())){model=makeModel({name:SURF[i][0]});scene.add(model)}
  setFollow(true,.05)}


/* ---------- camera ---------- */
const view={az:.6,el:.35,dist:3.2,goal:3.2,t:new THREE.Vector3()},el=renderer.domElement,ptrs=new Map();let moved=0;
const freePos=new THREE.Vector3(),freeVelocity=new THREE.Vector3(),freeForward=new THREE.Vector3(),freeRight=new THREE.Vector3(),freeMove=new THREE.Vector3(),freeDesired=new THREE.Vector3(),freeStep=new THREE.Vector3(),freeCenter=new THREE.Vector3(),freeHitCenter=new THREE.Vector3(),freeNormal=new THREE.Vector3();
const freeKeys=new Set(),freeBtn=$("free"),freeHint=$("freeHint"),joy=$("joy"),stick=$("stick");
let freeMode=false,freeYaw=0,freePitch=0,freeSpeed=.7,joyX=0,joyY=0,joyId=null;
el.addEventListener("pointerdown",e=>{el.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,e);moved=0;autoPause=true});
el.addEventListener("pointermove",e=>{const p=ptrs.get(e.pointerId);if(!p)return;
  if(ptrs.size==1){if(freeMode){freeYaw-=(e.clientX-p.clientX)*.004;freePitch=Math.max(-1.5,Math.min(1.5,freePitch-(e.clientY-p.clientY)*.004))}
    else{const k=.005*(follow?1:Math.min(1,view.dist/3));view.az-=(e.clientX-p.clientX)*k;view.el=Math.max(-1.5,Math.min(1.5,view.el+(e.clientY-p.clientY)*k))}}
  else if(ptrs.size==2&&!freeMode){const o=[...ptrs.values()].find(q=>q.pointerId!=e.pointerId);zoom(Math.hypot(p.clientX-o.clientX,p.clientY-o.clientY)/Math.hypot(e.clientX-o.clientX,e.clientY-o.clientY))}
  moved+=Math.abs(e.clientX-p.clientX)+Math.abs(e.clientY-p.clientY);ptrs.set(e.pointerId,e)});
el.addEventListener("pointerup",e=>{if(!freeMode&&ptrs.size==1&&moved<6){logClickedObject(e.clientX,e.clientY);pick(e.clientX,e.clientY)}ptrs.delete(e.pointerId);autoPause=false});
el.addEventListener("pointercancel",e=>{ptrs.delete(e.pointerId);if(!ptrs.size)autoPause=false});
el.addEventListener("wheel",e=>{e.preventDefault();if(freeMode){freeSpeed=Math.max(.05,Math.min(20,freeSpeed*Math.exp(-e.deltaY*.001)));updateFreeHint()}else zoom(Math.exp(e.deltaY*.001))},{passive:false});
function setFreeCamera(on){
  if(on===freeMode)return;
  if(on){if(!last){cam.position.set(Math.sin(view.az)*Math.cos(view.el)*view.dist,Math.sin(view.el)*view.dist,Math.cos(view.az)*Math.cos(view.el)*view.dist).add(view.t);cam.lookAt(view.t)}
    if(follow)setFollow(false);freePos.copy(cam.position);cam.getWorldDirection(freeForward);freeYaw=Math.atan2(-freeForward.x,-freeForward.z);freePitch=Math.asin(THREE.MathUtils.clamp(freeForward.y,-1,1));freeVelocity.set(0,0,0);freeMode=true}
  else{freeForward.set(-Math.sin(freeYaw)*Math.cos(freePitch),Math.sin(freePitch),-Math.cos(freeYaw)*Math.cos(freePitch));
    const d=Math.max(.01,view.dist);view.t.copy(freePos).addScaledVector(freeForward,d);view.az=Math.atan2(-freeForward.x,-freeForward.z);view.el=Math.asin(THREE.MathUtils.clamp(-freeForward.y,-1,1));view.dist=view.goal=d;freeMode=false}
  document.body.classList.toggle("freecam",freeMode);freeBtn.textContent="Free camera: "+(freeMode?"on":"off");
  updateFreeHint();freeHint.style.display=freeMode?"inline-block":"none";joy.style.display=freeMode&&(navigator.maxTouchPoints>0||"ontouchstart" in window)?"block":"none";
  freeKeys.clear();joyX=joyY=0;stick.style.transform="translate(-50%,-50%)";
}
function updateFreeHint(){freeHint.textContent="WASD/QE · drag to look · speed "+freeSpeed.toFixed(1)+"x · Shift boost"}
freeBtn.addEventListener("click",()=>setFreeCamera(!freeMode));
function photoObjects(){
  const objects=[...orbitLines,pts,scSolar,marker,model];
  Object.keys(loc).forEach(k=>{const g=loc[k];if(!g)return;objects.push(g.sp,...g.rv.map(o=>o.mesh),...g.mrv.map(o=>o.mesh))});
  return objects.filter(Boolean);
}
function setPhotoObjectsVisible(visible){
  if(visible){photoState.hidden.forEach(([o,v])=>{if(o)o.visible=v});return}
  const seen=new Set();photoState.hidden=[];
  photoObjects().forEach(o=>{if(!seen.has(o)){seen.add(o);photoState.hidden.push([o,o.visible]);o.visible=false}});
}
function wakePhotoPanel(){
  const panel=$("photoPanel");panel.classList.remove("sleeping");clearTimeout(photoFadeTimer);
  photoFadeTimer=setTimeout(()=>panel.classList.add("sleeping"),3500);
}
function updatePhotoPanel(){
  $("photoFov").value=cam.fov;$("photoFovValue").textContent=cam.fov+"°";
  $("photoRoll").value=photoRoll;$("photoRollValue").textContent=Math.round(photoRoll)+"°";
  $("photoExposure").value=renderer.toneMappingExposure;$("photoExposureValue").textContent=renderer.toneMappingExposure.toFixed(2)+"×";
  $("photoPause").textContent=simPaused?"Resume time":"Pause time";
  $("photoWatermarkToggle").textContent="Watermark: "+(watermarkEnabled?"on":"off");
  $("photoWatermarkToggle").setAttribute("aria-pressed",watermarkEnabled?"true":"false");
  $("photoSkyExposureToggle").textContent="Realistic sky: "+(photoRealisticSky?"on":"off");
  $("photoSkyExposureToggle").setAttribute("aria-pressed",photoRealisticSky?"true":"false");
  $("photoMilkyWayToggle").textContent="Milky Way: "+(photoMilkyWay?"on":"off");
  $("photoMilkyWayToggle").setAttribute("aria-pressed",photoMilkyWay?"true":"false");
  $("photoStarBrightness").value=photoStarBrightness;$("photoStarBrightnessValue").textContent=photoStarBrightness+"%";
  document.body.classList.toggle("watermark-on",photoMode&&watermarkEnabled);
  applyPhotoSkySettings();
}
function applyPhotoSkySettings(){
  const exposure=photoRealisticSky?photoSkyExposure:1;
  if(photoState)sky.material.color.copy(photoState.skyColor).multiplyScalar(exposure);
  stars.material.uniforms.brightness.value=photoStarBrightness/100*exposure;
  sky.visible=photoMilkyWay;
}
function photoSkySpheres(){
  if(solar.visible)return [...sm,...dwarfMeshes].map(mesh=>({mesh,radius:mesh.geometry.parameters.radius}));
  const g=loc[focus];return g?[{mesh:g.body,radius:g.body.geometry.parameters.radius},...g.moons.map(o=>({mesh:o.mesh,radius:o.mesh.geometry.parameters.radius}))]:[];
}
function photoSphereCoverage(center,radius,tanH,tanV){
  const local=cam.worldToLocal(center.clone()),depth=-local.z,distance=cam.position.distanceTo(center);
  if(depth+radius<=0||distance<=radius)return distance<=radius?1:0;
  const d=Math.max(depth,.001);
  if(Math.abs(local.x)>d*tanH+radius||Math.abs(local.y)>d*tanV+radius)return 0;
  return Math.min(1,Math.PI/4*Math.min(1,radius/(distance*tanH))*Math.min(1,radius/(distance*tanV)));
}
function photoSkyTarget(){
  if(!photoRealisticSky)return 1;
  cam.updateMatrixWorld();
  const tanV=Math.tan(cam.fov*D2R/2),tanH=tanV*cam.aspect,spheres=photoSkySpheres().map(({mesh,radius})=>{
    mesh.updateWorldMatrix(true,false);return{center:mesh.getWorldPosition(new THREE.Vector3()),radius}
  });
  const sunPosition=solar.visible?sunMesh.getWorldPosition(new THREE.Vector3()):cam.position.clone().addScaledVector(sv.clone().normalize(),18000),
    sunRadius=solar.visible?sunMesh.geometry.parameters.radius:500;
  let litCoverage=0;
  spheres.forEach(({center,radius})=>{
    const coverage=photoSphereCoverage(center,radius,tanH,tanV);if(!coverage)return;
    const towardCamera=cam.position.clone().sub(center).normalize(),towardSun=sunPosition.clone().sub(center).normalize(),
      phase=THREE.MathUtils.clamp(towardCamera.dot(towardSun),-1,1),
      litFraction=(Math.acos(-phase)+phase*Math.sqrt(Math.max(0,1-phase*phase)))/Math.PI;
    litCoverage=Math.max(litCoverage,coverage*litFraction);
  });
  const sunOnScreen=photoSphereCoverage(sunPosition,sunRadius,tanH,tanV)>0,
    ray=sunPosition.clone().sub(cam.position),sunDistance=ray.length();ray.normalize();
  const sunBlocked=spheres.some(({center,radius})=>{
    const relative=center.clone().sub(cam.position),along=relative.dot(ray);
    return along>0&&along<sunDistance-radius&&relative.lengthSq()-along*along<radius*radius;
  });
  const coverageStrength=THREE.MathUtils.smoothstep(litCoverage,.06,.3);
  let target=1-.92*coverageStrength*(sunBlocked?1:.94);
  if(sunOnScreen&&!sunBlocked)target=Math.min(target,.45);
  return target;
}
function updatePhotoSkyExposure(dt){
  const target=photoSkyTarget(),difference=target-photoSkyExposure,duration=difference<0?.5:1.5;
  photoSkyExposure+=Math.sign(difference)*Math.min(Math.abs(difference),dt/duration);
  applyPhotoSkySettings();
}
function enterPhotoMode(){
  if(photoMode)return;
  photoState={wasFree:freeMode,uiHidden:document.body.classList.contains("ui-hidden"),follow,simTime,simRate,simPaused,
    view:{az:view.az,el:view.el,dist:view.dist,goal:view.goal,t:view.t.clone()},
    freePos:freePos.clone(),freeVelocity:freeVelocity.clone(),freeYaw,freePitch,freeSpeed,
    fov:cam.fov,exposure:renderer.toneMappingExposure,rotationOrder:cam.rotation.order,roll:photoRoll,
    skyVisible:sky.visible,skyColor:sky.material.color.clone(),starBrightness:stars.material.uniforms.brightness.value};
  if(!freeMode)setFreeCamera(true);
  photoMode=true;simPaused=true;photoSkyExposure=1;document.body.classList.add("photo-mode","ui-hidden");setPhotoObjectsVisible(false);
  updatePhotoPanel();wakePhotoPanel();
}
function exitPhotoMode(){
  if(!photoMode)return;
  const saved=photoState;photoMode=false;document.body.classList.remove("photo-mode","watermark-on");
  setPhotoObjectsVisible(true);
  if(freeMode!==saved.wasFree)setFreeCamera(saved.wasFree);
  view.az=saved.view.az;view.el=saved.view.el;view.dist=saved.view.dist;view.goal=saved.view.goal;view.t.copy(saved.view.t);
  freePos.copy(saved.freePos);freeVelocity.copy(saved.freeVelocity);freeYaw=saved.freeYaw;freePitch=saved.freePitch;freeSpeed=saved.freeSpeed;
  follow=saved.follow;photoRoll=saved.roll;cam.fov=saved.fov;cam.rotation.order=saved.rotationOrder;renderer.toneMappingExposure=saved.exposure;cam.updateProjectionMatrix();
  sky.visible=saved.skyVisible;sky.material.color.copy(saved.skyColor);stars.material.uniforms.brightness.value=saved.starBrightness;photoSkyExposure=1;
  simTime=saved.simTime;simRate=saved.simRate;simPaused=saved.simPaused;$("timeRate").value=String(simRate);
  document.body.classList.toggle("ui-hidden",saved.uiHidden);
  if(follow)setFollow(true,saved.view.goal);else setFollow(false);
  view.az=saved.view.az;view.el=saved.view.el;view.dist=saved.view.dist;view.goal=saved.view.goal;view.t.copy(saved.view.t);
  updateTimeUI();clearTimeout(photoFadeTimer);photoState=null;
}
function capturePhoto(buttonId="photoCapture",capture4k=false){
  const panel=$("photoPanel"),button=$(buttonId),originalSize=new THREE.Vector2();
  renderer.getSize(originalSize);
  const originalPixelRatio=renderer.getPixelRatio(),originalAspect=cam.aspect;
  panel.style.visibility="hidden";
  let canvas;
  try{
    if(capture4k){
      const gl=renderer.getContext(),viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),
        maxWidth=Math.min(viewport[0],gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
        maxHeight=Math.min(viewport[1],gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)),
        aspect=originalSize.x/originalSize.y,
        scale=Math.min(1,maxWidth/3840,maxHeight/(3840/aspect)),
        width=Math.max(1,Math.floor(3840*scale)),height=Math.max(1,Math.floor(width/aspect));
      renderer.setPixelRatio(1);renderer.setSize(width,height,false);
      cam.aspect=width/height;cam.updateProjectionMatrix();
    }
    renderer.render(scene,cam);
    canvas=document.createElement("canvas");canvas.width=renderer.domElement.width;canvas.height=renderer.domElement.height;
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Could not create the photo capture canvas.");
    ctx.drawImage(renderer.domElement,0,0);
    if(watermarkEnabled){
      drawPhotoWatermark(ctx,canvas.width,canvas.height);
    }
  }catch(error){
    panel.style.visibility="";wakePhotoPanel();throw error
  }finally{
    if(capture4k){
      renderer.setPixelRatio(originalPixelRatio);renderer.setSize(originalSize.x,originalSize.y,false);
      cam.aspect=originalAspect;cam.updateProjectionMatrix();
    }
  }
  try{
    canvas.toBlob(blob=>{
      panel.style.visibility="";wakePhotoPanel();
      if(!blob){button.textContent="Capture failed";setTimeout(()=>button.textContent=capture4k?"Capture 4K":"Capture PNG",1800);return}
      const url=URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;link.download="orbit-watch-"+(capture4k?"4k-":"")+new Date().toISOString().replace(/[:.]/g,"-")+".png";
      link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    },"image/png");
  }catch(error){
    panel.style.visibility="";wakePhotoPanel();throw error
  }
}
function drawPhotoWatermark(ctx,width,height){
  const scale=Math.max(.6,Math.min(width,height)/720),margin=Math.max(12,Math.min(width,height)*.025),
    kickerSize=9*scale,nameSize=14*scale,spacing=1.6*scale,icon=22*scale,gap=8*scale,baseY=height-margin;
  const spacedWidth=(text,font)=>{ctx.font=font;return [...text].reduce((w,char)=>w+ctx.measureText(char).width,0)+(text.length-1)*spacing};
  const kickerFont=`300 ${kickerSize}px system-ui, Segoe UI, sans-serif`,nameFont=`300 ${nameSize}px system-ui, Segoe UI, sans-serif`;
  const textWidth=Math.max(spacedWidth("CAPTURED ON",kickerFont),spacedWidth("orbitwatchers.netlify.app",nameFont));
  const textX=width-margin-textWidth,iconX=textX-icon-gap;
  ctx.save();ctx.textBaseline="alphabetic";ctx.shadowColor="rgba(0,0,0,.75)";ctx.shadowBlur=4*scale;ctx.shadowOffsetY=1*scale;
  ctx.fillStyle="rgba(222,239,255,.66)";ctx.font=kickerFont;
  let x=textX;for(const char of "CAPTURED ON"){ctx.fillText(char,x,baseY-17*scale);x+=ctx.measureText(char).width+spacing}
  ctx.font=nameFont;const gradient=ctx.createLinearGradient(textX,0,textX+textWidth,0);
  gradient.addColorStop(0,"#ffffff");gradient.addColorStop(1,"#c8e6ff");ctx.fillStyle=gradient;
  ctx.fillText("orbitwatchers.netlify.app",textX,baseY);
  const cx=iconX+icon/2,cy=baseY-9*scale;
  ctx.translate(cx,cy);ctx.rotate(-.42);ctx.beginPath();ctx.ellipse(0,0,9*scale,3.8*scale,0,0,Math.PI*2);
  ctx.strokeStyle="rgba(226,241,255,.9)";ctx.lineWidth=Math.max(.7,scale*.65);ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,1.8*scale,0,Math.PI*2);ctx.fillStyle="#fff";ctx.fill();
  ctx.translate(7*scale,-4*scale);ctx.rotate(.84);ctx.fillStyle="#eaf5ff";ctx.fillRect(-1.5*scale,-1.5*scale,3*scale,3*scale);
  ctx.strokeStyle="#d7ecff";ctx.beginPath();ctx.moveTo(-1.5*scale,0);ctx.lineTo(-5*scale,0);ctx.moveTo(1.5*scale,0);ctx.lineTo(5*scale,0);
  ctx.moveTo(0,-1.5*scale);ctx.lineTo(0,-5*scale);ctx.stroke();ctx.restore();
}
const photoPanel=$("photoPanel");
photoPanel.addEventListener("input",wakePhotoPanel);
document.addEventListener("pointermove",()=>{if(photoMode)wakePhotoPanel()},{passive:true});
document.addEventListener("pointerdown",()=>{if(photoMode)wakePhotoPanel()},{passive:true});
$("photoOpen").addEventListener("click",enterPhotoMode);
$("photoExit").addEventListener("click",exitPhotoMode);
$("photoWatermarkToggle").addEventListener("click",()=>{watermarkEnabled=!watermarkEnabled;updatePhotoPanel();wakePhotoPanel()});
$("photoSkyExposureToggle").addEventListener("click",()=>{photoRealisticSky=!photoRealisticSky;updatePhotoPanel();wakePhotoPanel()});
$("photoMilkyWayToggle").addEventListener("click",()=>{photoMilkyWay=!photoMilkyWay;updatePhotoPanel();wakePhotoPanel()});
$("photoStarBrightness").addEventListener("input",e=>{photoStarBrightness=+e.target.value;updatePhotoPanel()});
$("photoFov").addEventListener("input",e=>{cam.fov=+e.target.value;cam.updateProjectionMatrix();updatePhotoPanel()});
$("photoRoll").addEventListener("input",e=>{photoRoll=+e.target.value;updatePhotoPanel()});
$("photoExposure").addEventListener("input",e=>{renderer.toneMappingExposure=+e.target.value;updatePhotoPanel()});
$("photoPause").addEventListener("click",()=>{simPaused=!simPaused;updatePhotoPanel();wakePhotoPanel()});
$("photoCapture").addEventListener("click",capturePhoto);
$("photoCapture4k").addEventListener("click",()=>capturePhoto("photoCapture4k",true));
function isTyping(target){return target&&(target.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))}
addEventListener("keydown",e=>{
  if(photoMode&&e.key=="Escape"){exitPhotoMode();e.preventDefault();return}
  if(isTyping(e.target))return;
  if(e.key.toLowerCase()=="p"){if(!e.repeat)enterPhotoMode();e.preventDefault();return}
  if(photoMode&&["f","h"].includes(e.key.toLowerCase())){e.preventDefault();return}
  if(e.key.toLowerCase()=="f"){if(!e.repeat)setFreeCamera(!freeMode);e.preventDefault();return}
  if(e.key.toLowerCase()=="h"){document.body.classList.toggle("ui-hidden");e.preventDefault();return}
  if(!freeMode)return;
  if(["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","ShiftLeft","ShiftRight"].includes(e.code)){freeKeys.add(e.code);e.preventDefault()}
});
addEventListener("keyup",e=>freeKeys.delete(e.code));
addEventListener("blur",()=>{freeKeys.clear();joyX=joyY=0;autoPause=false});
function moveJoystick(e){const r=joy.getBoundingClientRect(),radius=r.width/2-21,dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),length=Math.hypot(dx,dy),scale=length>radius?radius/length:1;
  joyX=dx*scale/radius;joyY=-dy*scale/radius;stick.style.transform="translate("+joyX*radius+"px,"+-joyY*radius+"px) translate(-50%,-50%)"}
joy.addEventListener("pointerdown",e=>{if(!freeMode)return;joyId=e.pointerId;joy.setPointerCapture(e.pointerId);moveJoystick(e);e.preventDefault()});
joy.addEventListener("pointermove",e=>{if(e.pointerId===joyId)moveJoystick(e)});
function releaseJoystick(e){if(e.pointerId!==joyId)return;joyId=null;joyX=joyY=0;stick.style.transform="translate(-50%,-50%)"}
joy.addEventListener("pointerup",releaseJoystick);joy.addEventListener("pointercancel",releaseJoystick);
function eachFreeSphere(fn){
  if(solar.visible){fn(sunMesh,7);sm.forEach(m=>fn(m,m.geometry.parameters.radius));dwarfMeshes.forEach(m=>fn(m,m.geometry.parameters.radius))}
  else{const g=loc[focus];if(g&&g.visible){fn(g.body,1);g.moons.forEach(o=>fn(o.mesh,o.mesh.geometry.parameters.radius))}}
}
function freeSurfaceDistance(position){let nearest=Infinity;
  eachFreeSphere((mesh,radius)=>{mesh.updateWorldMatrix(true,false);mesh.getWorldPosition(freeCenter);nearest=Math.min(nearest,Math.max(0,position.distanceTo(freeCenter)-radius))});
  return nearest===Infinity?100:nearest}
const zoom=f=>{const lim=focus==2?400:150;if(!follow&&focus>=0&&f>1&&view.goal>=lim*.97){setFocus(-1);return} // zooming out far enough leaves the planet for the Solar System
  view.goal=follow?Math.max(.02,Math.min(40,view.goal*f)):focus<0?Math.max(3,Math.min(6000,view.goal*f)):Math.max(1.15,Math.min(lim,view.goal*f))};
addEventListener("resize",()=>{renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()});
const home=()=>focus==-1?420:focus==-2?25:focus==5?5.5:3.2;
function setFollow(on,g){follow=on&&(sel>=0||selM>=0||selS>=0||selR>=0);view.goal=follow?(g||.06):home();$("glb").textContent=follow?"Zoom out":"Follow";$("glb").style.display=(sel>=0||selM>=0||selS>=0||selR>=0)?"inline-block":"none";paintPanelMetrics()}
const fgoal=()=>selM>=0?Math.max(.06,getLocal(focus).moons[selM].mesh.geometry.parameters.radius*4):selS>=0?(focus<0?3:.15):.06;
$("glb").onclick=()=>setFollow(!follow,fgoal());

/* ---------- sun ---------- */
function sunInfo(now){const n=now/864e5+2440587.5-2451545,L=(280.46+.9856474*n)*D2R,g=(357.528+.9856003*n)*D2R,lam=L+(1.915*Math.sin(g)+.02*Math.sin(2*g))*D2R,eps=(23.439-4e-7*n)*D2R;
  const ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam)),dec=Math.asin(Math.sin(eps)*Math.sin(lam));let lon=(ra-satellite.gstime(new Date(now)))/D2R;lon=((lon+540)%360)-180;
  return{x:Math.cos(dec)*Math.cos(ra),y:Math.cos(dec)*Math.sin(ra),z:Math.sin(dec),lat:dec/D2R,lon}}
const fmtLL=(a,o)=>Math.abs(a).toFixed(1)+"°"+(a<0?"S":"N")+", "+Math.abs(o).toFixed(1)+"°"+(o<0?"W":"E");

/* ---------- satellite data ---------- */
const fetchT=async(u,ms=9000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw 0;return r}finally{clearTimeout(t)}};
async function getTLE(key){const k="tle:"+key;try{const c=JSON.parse(localStorage.getItem(k));if(c&&Date.now()-c.t<72e5)return c.d}catch(e){}
  const d=await(await fetchT(CT+"NORAD/elements/gp.php?GROUP="+key+"&FORMAT=tle",30000)).text();try{localStorage.setItem(k,JSON.stringify({t:Date.now(),d}))}catch(e){}return d}
function parseTLE(txt,grp){const L=txt.split(/\r?\n/).map(s=>s.trimEnd()).filter(Boolean);
  for(let i=0;i+2<L.length;i+=3){const id=+L[i+1].substring(2,7);if(byId.has(id))continue;
    try{const s={name:L[i].trim(),id,l1:L[i+1],l2:L[i+2],rec:satellite.twoline2satrec(L[i+1],L[i+2]),grp,deb:DEBRIS.includes(grp)};byId.set(id,s);sats.push(s)}catch(e){}}}
async function loadKeys(key){curKey=key;$("grp").value=key;if(sel>=0)closeInfo();$("stat").textContent="Loading "+key+"…";
  const keys=key=="everything"?["active",...DEBRIS]:key=="debris"?DEBRIS:[key];sats=[];byId=new Map();
  const r=await Promise.allSettled(keys.map(getTLE));r.forEach((x,i)=>{if(x.status=="fulfilled")parseTLE(x.value,keys[i])});
  if(!sats.length){$("stat").textContent="Could not reach CelesTrak. Check your connection and retry.";return}
  rebuild();$("stat").textContent=sats.length.toLocaleString()+" objects"+(r.some(x=>x.status!="fulfilled")?" (some groups failed)":"")}
function rebuild(){const N=sats.length;pos=new Float32Array(N*3);const c=new Float32Array(N*3);sats.forEach((s,i)=>c.set(s.deb?[1,.48,.27]:[.36,.78,1],i*3));
  if(pts){scene.remove(pts);pts.geometry.dispose()}const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(pos,3));g.setAttribute("color",new THREE.BufferAttribute(c,3));
  pts=new THREE.Points(g,new THREE.PointsMaterial({size:N>15000?2.2:N>3000?3:5,sizeAttenuation:false,map:dot,alphaTest:.4,transparent:true,vertexColors:true}));
  pts.frustumCulled=false;pts.visible=focus==2;scene.add(pts);cursor=0;stepSats(1e9,simTime)}
function stepSats(ms,at=simTime){const t0=performance.now(),now=new Date(at),N=sats.length;let c=0;
  while(N&&c<N){const i=cursor;cursor=(cursor+1)%N;c++;
    if(sats[i].deb&&!debrisVisible)pos[i*3]=pos[i*3+1]=pos[i*3+2]=1e5;
    else{const p=satellite.propagate(sats[i].rec,now).position;
      if(p&&p.x===p.x){pos[i*3]=p.x/R;pos[i*3+1]=p.z/R;pos[i*3+2]=-p.y/R}else pos[i*3]=pos[i*3+1]=pos[i*3+2]=1e5}
    if((c&63)==0&&performance.now()-t0>ms)break}
  if(pts)pts.geometry.attributes.position.needsUpdate=true}

/* ---------- focus / picking ---------- */
function setFocus(f){closeInfo();focus=f;const sol=f<0;solar.visible=sol;dirLight.visible=!sol;sunGlow.visible=sunCore.visible=!sol;for(const k in loc){if(k!=f&&k!=2)disposeLocal(k);else loc[k].visible=false}if(!sol)getLocal(f).visible=true;
  if(pts)pts.visible=f==2;$("go").value=f;{const hi=f==-2&&!LQ,k8="textures/8k_sun.jpg";sunMesh.material.map=tex(TP(hi?"8k_sun.jpg":"2k_sun.jpg"));sunMesh.material.needsUpdate=true;if(!hi&&tc[k8]){tc[k8].dispose();delete tc[k8]}}view.goal=home();view.dist=f<0?5:home()*12;view.t.set(0,0,0)}
const tmp=new THREE.Vector3();
function scr(v,c){tmp.copy(v).project(cam);if(tmp.z>1)return null;return[(tmp.x+1)/2*innerWidth-c[0],(1-tmp.y)/2*innerHeight-c[1]]}
// TEMP: diagnose the floating Mars ribbon without changing the app's picking behavior.
const debugRaycaster=new THREE.Raycaster(),debugMouse=new THREE.Vector2(),debugWorldSize=new THREE.Vector3();
function logClickedObject(cx,cy){debugMouse.set(cx/innerWidth*2-1,-cy/innerHeight*2+1);debugRaycaster.setFromCamera(debugMouse,cam);
  const hit=debugRaycaster.intersectObjects(scene.children,true).find(h=>{for(let p=h.object;p&&p!==scene;p=p.parent)if(!p.visible)return false;return true});if(!hit)return;const chain=[];
  for(let p=hit.object;p;p=p.parent)chain.push(p.name||p.type);
  const worldSize=hit.object.geometry?new THREE.Box3().setFromObject(hit.object).getSize(debugWorldSize).toArray():null;
  console.log("[TEMP raycast]",{name:hit.object.name,parentChain:chain,geometryType:hit.object.geometry?hit.object.geometry.type:null,worldSize})}
function pick(cx,cy){const c=[cx,cy],cp=cam.position;let best=null,bd=20*20;const test=(v,fn)=>{const d=scr(v,c);if(d){const q=d[0]*d[0]+d[1]*d[1];if(q<bd){bd=q;best=fn}}};
  if(focus<0){B.forEach((b,i)=>test(sm[i].position,()=>{setFocus(i);planetPanel(i)}));dwarfMeshes.forEach(m=>test(m.position.clone(),()=>dwarfPanel(m.userData.dw)));SC.forEach((s,i)=>s[5]<0&&test(scW[i],()=>selectSC(i)));return best&&best()}
  const g=getLocal(focus);g.moons.forEach((o,k)=>test(o.w,()=>selectMoon(k)));SC.forEach((s,i)=>s[5]==focus&&test(scW[i],()=>selectSC(i)));
  g.rv.forEach(o=>test(o.w,()=>selectRover(o.k)));g.mrv.forEach(o=>{o.mesh.updateWorldMatrix(true,false);test(o.mesh.getWorldPosition(tmp2).clone(),()=>selectRover(o.k))});
  if(focus==2)for(let i=0;i<sats.length;i++){const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2];if(x>1e4)continue;if(x*cp.x+y*cp.y+z*cp.z<1&&x*x+y*y+z*z<4)continue;test(tmp.set(x,y,z).clone(),()=>select(i))}
  if(best)best()}

/* ---------- spacecraft (live positions from NASA JPL Horizons via server.py) ---------- */
// Horizons id, name, agency, launched, purpose, centre (-1 = Sun, else planet index)
const SC=[[-74,"Mars Reconnaissance Orbiter","NASA","2005-08-12","High-resolution Mars imaging and data relay",3,118],[-202,"MAVEN","NASA","2013-11-18","Mars upper-atmosphere study",3,280],
[-53,"Mars Odyssey","NASA","2001-04-07","Mars mapping and communications relay",3,124],[-41,"Mars Express","ESA","2003-06-02","Mars imaging, atmosphere and subsurface radar",3,450],
[-143,"ExoMars Trace Gas Orbiter","ESA/Roscosmos","2016-03-14","Mars trace-gas detection and relay",3,118],[-61,"Juno","NASA","2011-08-05","Jupiter gravity, magnetosphere and atmosphere",4],
[-85,"Lunar Reconnaissance Orbiter","NASA","2009-06-18","Lunar mapping (orbits the Moon)",2,120],[-170,"James Webb Space Telescope","NASA/ESA/CSA","2021-12-25","Infrared observatory at Sun–Earth L2",2],
[-21,"SOHO","ESA/NASA","1995-12-02","Solar observatory at Sun–Earth L1",2],[-31,"Voyager 1","NASA","1977-09-05","Interstellar mission",-1],[-32,"Voyager 2","NASA","1977-08-20","Outer planets and interstellar mission",-1],
[-98,"New Horizons","NASA","2006-01-19","Pluto flyby and Kuiper Belt",-1],[-96,"Parker Solar Probe","NASA","2018-08-12","Closest-ever solar passes",-1],[-144,"Solar Orbiter","ESA/NASA","2020-02-10","Sun and heliosphere",-1],
[-49,"Lucy","NASA","2021-10-16","Jupiter Trojan asteroids",-1],[-255,"Psyche","NASA","2023-10-13","Metal-rich asteroid Psyche",-1],[-159,"Europa Clipper","NASA","2024-10-14","Jupiter's moon Europa",-1],
[-28,"JUICE","ESA","2023-04-14","Jupiter's icy moons",-1],[-121,"BepiColombo","ESA/JAXA","2018-10-20","Mercury orbiter mission",-1],
// non-US missions with a public NASA/JPL Horizons entry; IDs below are my best record and are unconfirmed — if one is wrong the status chip will simply show fewer "live" spacecraft
[-152,"Aditya-L1","ISRO (India)","2023-09-02","Solar observatory at Sun–Earth L1",-1],[-3,"Chandrayaan-2 Orbiter","ISRO (India)","2019-07-22","Lunar mapping (orbits the Moon)",2,125],
[-37,"Hayabusa2","JAXA (Japan)","2014-12-03","Asteroid sample return (extended mission)",-1],[-212,"Tianwen-1 (orbiter)","CNSA (China)","2020-07-23","Mars orbiter and relay",3,475]];
const AG={NASA:"https://www.nasa.gov/","ISRO (India)":"https://www.isro.gov.in/","JAXA (Japan)":"https://global.jaxa.jp/","CNSA (China)":"https://www.cnsa.gov.cn/english/",ESA:"https://www.esa.int/"},CEN=[199,299,399,499,599,699,799,899];
let scd={};const scW=SC.map(()=>new THREE.Vector3());
const scSolar=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:0xffb347,size:7,sizeAttenuation:false,map:dot,alphaTest:.4,transparent:true}));scSolar.frustumCulled=false;solar.add(scSolar);
async function loadSC(){try{scd=await(await fetchT("/api/sc?q="+SC.map(s=>s[0]+":"+(s[5]<0?10:CEN[s[5]])+":"+(s[6]?Math.min(500,Math.ceil(s[6]*1.08)):130)).join(","),120000)).json();$("stat").textContent+=" · "+Object.keys(scd).length+" spacecraft live"}catch(e){$("stat").textContent+=" · spacecraft offline (run server.py)"}}
function scPos(i,ms,o){const d=scd[SC[i][0]];if(!d||d.p.length<2)return false;let f=Math.max(0,Math.min(d.p.length-1.001,(ms-d.t)/d.d));const k=f|0,u=f-k,a=d.p[k],b=d.p[k+1],c=SC[i][5],
  x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u,z=a[2]+(b[2]-a[2])*u;
  if(c<0){o.set(x,z,-y).multiplyScalar(S/AUKM);return true}
  if(c==2)o.set(x,y*.3978+z*.9175,-(y*.9175-z*.3978));else o.set(x,z,-y);o.multiplyScalar(1/B[c][1]);return true}
function spacecraftMetrics(i,ms){const s=SC[i],d=scd[s[0]],v={altitude:"—",speed:"—",period:s[6]?s[6]+" min":"—",inclination:"—"};
  if(!d||d.p.length<2)return v;
  const k=Math.max(0,Math.min(d.p.length-2,Math.floor((ms-d.t)/d.d))),a=d.p[k],b=d.p[k+1],speed=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/(d.d/1000);
  v.speed=speed.toFixed(2)+" km/s";
  if(s[5]>=0&&scPos(i,ms,tmp2))v.altitude=Math.max(0,(tmp2.length()-1)*B[s[5]][1]).toFixed(0)+" km";
  return v}
function spacecraftTimeWarning(i,ms){const d=scd[SC[i][0]];
  if(!d||d.p.length<2)return SC[i][6]?"Short-orbit Horizons ephemeris is unavailable; position cannot be predicted reliably.":"Horizons ephemeris is unavailable.";
  return ms<d.t||ms>d.t+d.d*(d.p.length-1)?"Outside the available Horizons trajectory; spacecraft position is clamped and unreliable.":""}
function updSC(ms){const g=solar.visible?null:getLocal(focus),pt=g?g.sp:scSolar,idx=[];SC.forEach((s,i)=>{if(s[5]==(g?focus:-1))idx.push(i)});
  let a=pt.geometry.attributes.position;if(!a||a.count!=idx.length){pt.geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(idx.length*3),3));a=pt.geometry.attributes.position}
  idx.forEach((i,k)=>{if(!scPos(i,ms,scW[i]))scW[i].set(1e5,1e5,1e5);a.setXYZ(k,scW[i].x,scW[i].y,scW[i].z)});a.needsUpdate=true;pt.visible=idx.length>0}
function selectSC(i){closeInfo();selS=i;const s=SC[i],real=realModelFor(s[1].toUpperCase()),d=scd[s[0]],hasOrbit=s[6]&&d&&d.p.length>4;
  const site=AG[s[2]]||AG[s[2].split('/')[0]];
  showInfo(s[1],"Spacecraft · "+s[2],"<div id='live'></div><dl><dt>Launched</dt><dd>"+s[3]+"</dd><dt>Purpose</dt><dd>"+esc(s[4])+"</dd><dt>Position source</dt><dd>NASA JPL Horizons (live ephemeris)</dd></dl>"+(site?"<a class='b' target='_blank' rel='noopener' href='"+site+"'>Agency site</a><br>":"")+(real?"<small>3D model: NASA 3D Resources.</small>":"<small>3D model is a generic stand-in.</small>")+
    (s[5]<0?"<small>No orbit line: this is an interplanetary trajectory, not a closed loop.</small>":!hasOrbit?"<small>Orbit line unavailable (needs live Horizons data).</small>":""),ms=>spacecraftMetrics(i,ms),ms=>spacecraftTimeWarning(i,ms));
  model=makeModel({sc:1,name:s[1]});if(!real)model.scale.setScalar(focus<0?.25:.016);scene.add(model);
  if(hasOrbit){const q=[];for(let k=0;k<d.p.length;k++)if(scPos(i,d.t+k*d.d,tmp))q.push(tmp.clone());orbitLine=ribbonFromPoints(q);if(orbitLine)addOrbit(scene,orbitLine)}
  setFollow(true,fgoal())}
/* ---------- labels & dock ---------- */
const LB=["Sun",...B.map(b=>b[0])].map(n=>{const e=document.createElement("span");e.className="lb";e.textContent=n;$("labels").append(e);return e});
function updLabels(){cam.updateMatrixWorld();LB.forEach((e,k)=>{if(!solar.visible){e.style.display="none";return}tmp.copy(k?sm[k-1].position:new THREE.Vector3()).project(cam);
  if(!labelsVisible||tmp.z>1){e.style.display="none";return}e.style.display="block";e.style.transform="translate("+((tmp.x+1)/2*innerWidth+8)+"px,"+((1-tmp.y)/2*innerHeight-8)+"px)"})}
[["Solar System",-1],["Sun",-2],...B.map((b,i)=>[b[0],i])].forEach(([n,f])=>{const b=document.createElement("button");b.textContent=n;b.onclick=()=>{setFocus(f);if(f>=0)planetPanel(f)};$("dock").append(b)});
/* ---------- dwarf planets, asteroid belt, Kuiper belt (Solar System view) ---------- */
// Orbit shapes: a, e, i, Omega, omega from JPL Small-Body Database (via the Urania almanac, Dec 2025). Pluto's row is its JPL
// planetary-table entry. M0 (position on the orbit at J2000) is approximate for everything except Pluto, so these bodies'
// current angular positions are approximate; their orbit shapes and sizes are not.
const DW=[
 {n:"Ceres",r:470,c:0x9a9a96,a:2.76535,e:.0785,i:10.5868,O:80.3932,w:72.5898,M0:95,P:4.59868},
 {n:"Pluto",r:1188,c:0xc9b49a,a:39.48212,e:.24883,i:17.14,O:110.30394,w:113.76498,M0:14.86,P:247.94},
 {n:"Haumea",r:816,c:0xd8cfc0,a:43.1822,e:.19489,i:28.2137,O:122.1628,w:238.779,M0:200,P:283.12},
 {n:"Makemake",r:715,c:0xc49a6c,a:45.4307,e:.16126,i:28.9835,O:79.6194,w:294.835,M0:150,P:306.21},
 {n:"Eris",r:1163,c:0xe8e6e0,a:67.864,e:.43607,i:44.040,O:35.9509,w:151.643,M0:300,P:559.07}];
function kep2(d,T){const n=360/(d.P*365.25),M=((d.M0+n*T)%360+360)%360*D2R,e=d.e,I=d.i*D2R,O=d.O*D2R,w=d.w*D2R,c=Math.cos,s=Math.sin;
  let E=M;for(let k=0;k<8;k++)E-=(E-e*s(E)-M)/(1-e*c(E));
  const xp=d.a*(c(E)-e),yp=d.a*Math.sqrt(1-e*e)*s(E);
  return[(c(w)*c(O)-s(w)*s(O)*c(I))*xp+(-s(w)*c(O)-c(w)*s(O)*c(I))*yp,(c(w)*s(O)+s(w)*c(O)*c(I))*xp+(-s(w)*s(O)+c(w)*c(O)*c(I))*yp,s(w)*s(I)*xp+c(w)*s(I)*yp]}
const dwarfMeshes=[];
DW.forEach(d=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.6+Math.log10(d.r)*.15,24,16),new THREE.MeshLambertMaterial({color:d.c}));m.userData.dw=d;solar.add(m);dwarfMeshes.push(m);
  const pts2=[];for(let k=0;k<=240;k++){const v=kep2(Object.assign({},d,{M0:k*360/240}),0);pts2.push(new THREE.Vector3(v[0]*S,v[2]*S,-v[1]*S))}
  addOrbit(solar,new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts2),new THREE.LineBasicMaterial({color:0x4a5d7b,transparent:true,opacity:.55})))});
// belts: plain particle clouds (individual rocks aren't selectable)
function beltCloud(n,a0,a1,hiDeg,col,size){const p=new Float32Array(n*3);
  for(let k=0;k<n;k++){const a=a0+(a1-a0)*Math.sqrt(Math.random()),t=Math.random()*2*Math.PI,ii=(Math.random()-.5)*hiDeg*D2R;
    p.set([a*Math.cos(t)*S,a*Math.sin(ii)*S,-a*Math.sin(t)*S],k*3)}
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(p,3));
  const pts=new THREE.Points(g,new THREE.PointsMaterial({color:col,size,sizeAttenuation:false,transparent:true,opacity:.75,map:dot,alphaTest:.3}));pts.frustumCulled=false;solar.add(pts);return pts}
const belts=[beltCloud(4000,2.1,3.3,20,0x9c8f7c,1.6),beltCloud(5000,39.5,50,30,0x7fa0c8,1.4)];
function dwarfPanel(d){const p=kep2(d,simTime/864e5-10957.5),au=Math.hypot(p[0],p[1],p[2]);
  showInfo(d.n,"Dwarf planet",`<dl><dt>Distance from Sun</dt><dd>${au.toFixed(2)} AU (approx.)</dd><dt>Orbit</dt><dd>${d.a.toFixed(2)} AU average, eccentricity ${d.e.toFixed(3)}, ${d.i.toFixed(1)}° tilt</dd><dt>Orbital period</dt><dd>${d.P.toFixed(1)} years</dd><dt>Approx. radius</dt><dd>${d.r.toLocaleString()} km</dd></dl><small>Orbit shape from JPL Small-Body Database (Dec 2025). Current position along the orbit is approximate. Surface is a plain sphere; no photo texture is available for this body.</small>`,{
    altitude:"—",speed:Math.sqrt(1.32712440018e11*(2/(au*AUKM)-1/(d.a*AUKM))).toFixed(2)+" km/s",
    period:d.P.toFixed(1)+" years",inclination:d.i.toFixed(1)+"°"})}
/* ---------- info panels ---------- */
const esc=s=>String(s??"—").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const safeUrl=u=>/^https?:\/\//i.test(u||"")?u:null;
let panelMetrics=null,panelWarning=null;
function paintPanelMetrics(ms=simTime){
  if($("info").style.display=="none")return;
  const v=typeof panelMetrics=="function"?panelMetrics(ms):panelMetrics||{};
  ["altitude","speed","period","inclination"].forEach(k=>{const e=$("metric-"+k);if(e)e.textContent=v[k]||"—"});
  const warning=typeof panelWarning=="function"?panelWarning(ms):panelWarning||"",w=$("panelWarning");
  if(w){w.textContent=warning;w.style.display=warning?"block":"none"}
  const b=$("followAction");if(b){const canFollow=sel>=0||selM>=0||selS>=0||selR>=0;b.style.display=canFollow?"block":"none";b.textContent=follow?"Following · stop":"Follow"}
}
function showInfo(title,sub,html,metrics=null,warning=null){
  panelMetrics=metrics;panelWarning=warning;$("info").style.display="block";
  $("ib").innerHTML="<h2>"+esc(title)+"</h2><div class='sub'>"+esc(sub)+"</div><button id='followAction' type='button'>Follow</button><dl class='metrics'><dt>Altitude</dt><dd id='metric-altitude'>—</dd><dt>Speed</dt><dd id='metric-speed'>—</dd><dt>Period</dt><dd id='metric-period'>—</dd><dt>Inclination</dt><dd id='metric-inclination'>—</dd></dl><div id='panelWarning' class='warning' style='display:none'></div>"+html;
  $("followAction").onclick=()=>setFollow(!follow,fgoal());paintPanelMetrics()}
function planetMetrics(i,ms=simTime){
  const b=B[i],a=b[4][0]*AUKM,p=kep(b[4],(ms/864e5-10957.5)/36525),r=Math.hypot(p[0],p[1],p[2])*AUKM;
  return{altitude:"—",speed:Math.sqrt(1.32712440018e11*(2/r-1/a)).toFixed(2)+" km/s",
    period:Math.pow(b[4][0],1.5).toFixed(2)+" years",inclination:b[4][4].toFixed(2)+"°"}
}
function planetPanel(i){const b=B[i],p=kep(b[4],(simTime/864e5-10957.5)/36525),a=b[4][0];
  showInfo(b[0],"Planet",`<dl><dt>Distance from Sun</dt><dd>${Math.hypot(...p).toFixed(3)} AU (simulated)</dd><dt>Radius</dt><dd>${b[1].toLocaleString()} km</dd><dt>Rotation</dt><dd>${Math.abs(b[3]).toFixed(1)} h${b[3]<0?" (retrograde)":""}</dd><dt>Orbital period</dt><dd>${(Math.pow(a,1.5)).toFixed(2)} years</dd><dt>Eccentricity</dt><dd>${b[4][2].toFixed(3)}</dd><dt>Inclination</dt><dd>${b[4][4].toFixed(2)}°</dd><dt>Listed moons</dt><dd>${M.filter(m=>m[1]==i).map(m=>m[0]).join(", ")||"none"}</dd></dl><small>Position: JPL approximate Keplerian elements (valid 1800–2050). Planet sizes in Solar System view are exaggerated; orbits are to scale.</small>`,()=>planetMetrics(i))}
function selectMoon(k){const m=getLocal(focus).moons[k].d;closeInfo();selM=k;
  showInfo(m[0],"Moon of "+B[m[1]][0],`<dl><dt>Orbit radius</dt><dd>${m[2].toLocaleString()} km</dd><dt>Period</dt><dd>${m[3]} days</dd><dt>Radius</dt><dd>${m[4].toLocaleString()} km</dd></dl><small>${m[0]=="Moon"?"Position: low-precision lunar theory (good to ~1°).":"Position: circular mean-motion model — illustrative, phase not exact."}</small>`,{
    altitude:Math.max(0,m[2]-B[m[1]][1]).toLocaleString()+" km",speed:(2*Math.PI*m[2]/(m[3]*86400)).toFixed(2)+" km/s",
    period:m[3]+" days",inclination:m[0]=="Moon"?"5.145°":"—"});
  setFollow(true,Math.max(.06,m[4]/B[m[1]][1]*4))}
const cache={};
const ago=d=>{const s=(Date.now()-d)/1000;return s<3600?Math.round(s/60)+" min":s<172800?(s/3600).toFixed(1)+" h":(s/86400).toFixed(1)+" days"};
const epochOf=l=>{const y=+l.substr(18,2),d=+l.substr(20,12);return Date.UTC(y<57?2000+y:1900+y,0,1)+(d-1)*864e5};
function purposeOf(s){const n=s.name.toUpperCase();
  const m=[[/ISS|ZARYA|CSS|TIANHE|TIANGONG/,"Crewed space station"],[/STARLINK|ONEWEB/,"Broadband internet constellation"],[/IRIDIUM/,"Voice and data communications"],[/NAVSTAR|GPS|GALILEO|GSAT|BEIDOU|GLONASS/,"Navigation"],[/NOAA|GOES|METEOR|METOP|FENGYUN|FY-|HIMAWARI/,"Weather observation"],[/HST|HUBBLE/,"Space telescope"],[/LANDSAT|SENTINEL|TERRA|AQUA|WORLDVIEW|FLOCK/,"Earth observation"]];
  if(s.deb||/ DEB|DEBRIS/.test(n))return"Debris from a breakup event (non-functioning)";
  for(const[re,t]of m)if(re.test(n))return t+" (inferred from name)";
  const g={weather:"Weather",science:"Scientific research",geo:"Geostationary (communications / weather)",stations:"Space station","gps-ops":"Navigation",galileo:"Navigation",beidou:"Navigation",starlink:"Broadband internet"}[s.grp];
  return g?g+" (inferred from catalog group)":"Not listed in open catalogs"}
const SITES=[[/ISS|ZARYA/,"https://www.nasa.gov/international-space-station/"],[/CSS|TIANHE/,"https://www.cmse.gov.cn/"],[/STARLINK/,"https://www.starlink.com/"],[/NAVSTAR|GPS/,"https://www.gps.gov/"],[/NOAA|GOES/,"https://www.nesdis.noaa.gov/"],[/GALILEO|GSAT/,"https://www.gsc-europa.eu/"],[/BEIDOU/,"http://en.beidou.gov.cn/"],[/HST/,"https://science.nasa.gov/mission/hubble/"],[/LANDSAT/,"https://landsat.gsfc.nasa.gov/"],[/SENTINEL/,"https://sentinels.copernicus.eu/"],[/IRIDIUM/,"https://www.iridium.com/"]];
const STAT={"+":"Operational","-":"Non-operational","P":"Partially operational","B":"Backup / standby","S":"Spare","X":"Extended mission","D":"Decayed (re-entered)","?":"Unknown"};
const ecfOf=(r,d)=>{const p=satellite.propagate(r,d).position;return p?satellite.eciToEcf(p,satellite.gstime(d)):null},dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// a thin THREE.Line barely shows against a textured planet or bright background, so every orbit is drawn as a small glowing ribbon
function ribbonFromPoints(q){if(q.length<2)return null;const w=Math.max(.003,q[0].length()*.003),nrm=[],up=new THREE.Vector3();
  for(let k=0;k<q.length;k++){const a=q[Math.max(0,k-1)],b=q[Math.min(q.length-1,k+1)];up.subVectors(b,a).cross(q[k]).normalize().multiplyScalar(w);nrm.push(up.clone())}
  const vtx=[];for(let k=0;k<q.length;k++){vtx.push(q[k].clone().add(nrm[k]),q[k].clone().sub(nrm[k]))}
  const idx=[];for(let k=0;k<q.length-1;k++){const a=k*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
  const g=new THREE.BufferGeometry();g.setFromPoints(vtx);g.setIndex(idx);
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:.85,side:2,depthWrite:false,blending:THREE.AdditiveBlending}))}
function satelliteMetrics(i,ms){const s=sats[i],now=new Date(ms),r=satellite.propagate(s.rec,now);
  if(!r.position)return{};const g=satellite.eciToGeodetic(r.position,satellite.gstime(now));
  return{altitude:g.height.toFixed(0)+" km",speed:Math.hypot(r.velocity.x,r.velocity.y,r.velocity.z).toFixed(2)+" km/s",
    period:(2*Math.PI/s.rec.no).toFixed(1)+" min",inclination:(s.rec.inclo/D2R).toFixed(2)+"°"}}
function satelliteTimeWarning(i,ms){const age=Math.abs(ms-epochOf(sats[i].l1));
  return age>7*864e5?"TLE is more than 7 days from its epoch; satellite position may be inaccurate.":""}
function select(i){closeInfo();sel=i;const s=sats[i];
  const p=tmp.set(pos[i*3],pos[i*3+1],pos[i*3+2]);view.az=Math.atan2(p.x,p.z);view.el=Math.asin(p.y/p.length());
  model=makeModel(s);scene.add(model);
  const per=2*Math.PI/s.rec.no,t0=simTime,q=[];for(let k=0;k<=180;k++){const r=satellite.propagate(s.rec,new Date(t0+k/180*per*60000)).position;if(r)q.push(new THREE.Vector3(r.x/R,r.z/R,-r.y/R))}
  orbitLine=ribbonFromPoints(q);if(orbitLine)addOrbit(scene,orbitLine);
  showInfo(s.name,"NORAD "+s.id,"<div id='live'></div><div id='meta'><small>Loading catalog data…</small></div><div id='ver'><small>Verifying against other sources…</small></div>",
    ms=>satelliteMetrics(i,ms),ms=>satelliteTimeWarning(i,ms));
  setFollow(true);loadMeta(s).then(m=>{if(sel==i)renderMeta(s,m)});verify(s).then(v=>{if(sel==i)renderVer(s,v)})}
function closeInfo(){$("info").style.display="none";marker.visible=false;sel=selM=selS=selR=-1;panelMetrics=panelWarning=null;if(orbitLine){removeOrbit(orbitLine);orbitLine=null}if(model){scene.remove(model);model=null}setFollow(false)}
$("x").onclick=closeInfo;
async function loadMeta(s){if(cache[s.id])return cache[s.id];
  const[a,b]=await Promise.allSettled([fetchT(CT+"satcat/records.php?CATNR="+s.id+"&FORMAT=json").then(r=>r.json()),fetchT("https://db.satnogs.org/api/satellites/?format=json&norad_cat_id="+s.id).then(r=>r.json())]);
  return cache[s.id]={cat:a.value&&a.value[0],nog:b.value&&b.value[0]}}
function renderMeta(s,{cat,nog}){const site=safeUrl(nog&&nog.website)||(SITES.find(x=>x[0].test(s.name.toUpperCase()))||[])[1],L=[];
  if(site)L.push("<a class='b' target='_blank' rel='noopener' href='"+esc(site)+"'>Official site</a>");
  if(s.id==25544)L.push("<a class='b' target='_blank' rel='noopener' href='https://www.youtube.com/@NASA/live'>Live from ISS</a>");
  $("meta").innerHTML="<dl><dt>Status</dt><dd>"+esc(cat&&(STAT[cat.OPS_STATUS_CODE]||cat.OPS_STATUS_CODE)||(s.deb?"Non-operational (debris)":null))+"</dd><dt>Launched</dt><dd>"+esc(cat&&cat.LAUNCH_DATE||nog&&nog.launched&&nog.launched.slice(0,10))+"</dd><dt>Launch site</dt><dd>"+esc(cat&&cat.LAUNCH_SITE)+"</dd><dt>Owner</dt><dd>"+esc(cat&&cat.OWNER||nog&&nog.countries)+"</dd><dt>Type</dt><dd>"+esc(cat&&({PAY:"Payload",RB:"Rocket body",DEB:"Debris"}[cat.OBJECT_TYPE]||cat.OBJECT_TYPE))+"</dd><dt>Intl. designator</dt><dd>"+esc(cat&&cat.OBJECT_ID)+"</dd><dt>Purpose</dt><dd>"+esc(purposeOf(s))+"</dd><dt>Orbit</dt><dd>"+esc(cat?cat.PERIOD+" min · "+cat.INCLINATION+"° inc · "+cat.PERIGEE+"–"+cat.APOGEE+" km":null)+"</dd></dl>"+(L.length?"<div style='margin-top:8px'>"+L.join("")+"</div>":"")+"<small>Catalog: CelesTrak SATCAT"+(nog?" + SatNOGS DB":"")+". 3D model is a generic stand-in.</small>"}
async function verify(s){const out=[],now=new Date(),me=ecfOf(s.rec,now),J=[
  fetchT("https://tle.ivanstanojevic.me/api/tle/"+s.id).then(r=>r.json()).then(j=>({name:"TLE API (ivanstanojevic.me)",rec:satellite.twoline2satrec(j.line1,j.line2),ep:epochOf(j.line1)})),
  fetchT("https://db.satnogs.org/api/tle/?format=json&norad_cat_id="+s.id).then(r=>r.json()).then(j=>({name:"SatNOGS DB",rec:satellite.twoline2satrec(j[0].tle1,j[0].tle2),ep:epochOf(j[0].tle1)}))];
  if(s.id==25544)J.push(fetchT("https://api.wheretheiss.at/v1/satellites/25544").then(r=>r.json()).then(j=>({name:"wheretheiss.at (live ISS feed)",ecf:satellite.geodeticToEcf({latitude:j.latitude*D2R,longitude:j.longitude*D2R,height:j.altitude}),ep:j.timestamp*1000})));
  for(const r of await Promise.allSettled(J)){if(r.status!="fulfilled")continue;const v=r.value,e=v.ecf||ecfOf(v.rec,now);if(e&&me)out.push({name:v.name,km:dist(me,e),ep:v.ep})}return out}
function renderVer(s,v){const ok=v.filter(x=>x.km<10).length,h=!v.length?"<span class='warn'>No second source reachable — position is from CelesTrak only.</span>":ok==v.length?"<span class='ok'>✔ Verified: "+(ok+1)+" sources agree (within 10 km)</span>":"<span class='warn'>⚠ "+ok+" of "+v.length+" other sources agree (within 10 km)</span>";
  $("ver").innerHTML="<h3>Data verification</h3><div class='v'>"+h+"</div><div class='v'><b>Primary:</b> CelesTrak TLE, epoch "+ago(epochOf(s.l1))+" old, SGP4</div>"+v.map(x=>"<div class='v'>"+esc(x.name)+": <span class='"+(x.km<10?"ok":x.km<50?"warn":"bad")+"'>Δ "+x.km.toFixed(1)+" km</span> <small>(data "+ago(x.ep)+" old)</small></div>").join("")+"<small>TLE sources mostly republish the same US tracking data; only the ISS has an independent live feed.</small>"}

/* ---------- search: keywords list results, NORAD IDs jump straight there ---------- */
const res=$("res");
let resultButtons=[],activeResult=-1;
function activateResult(i){if(!resultButtons.length)return;
  activeResult=(i+resultButtons.length)%resultButtons.length;
  resultButtons.forEach((b,k)=>{b.classList.toggle("active",k==activeResult);b.setAttribute("aria-selected",k==activeResult?"true":"false")});
  resultButtons[activeResult].scrollIntoView({block:"nearest"})}
function showResults(v){const items=[];
  B.forEach((b,i)=>b[0].toUpperCase().includes(v)&&items.push({t:b[0],s:"Planet",f:()=>{setFocus(i);planetPanel(i)}}));
  if("SUN".includes(v))items.push({t:"Sun",s:"Star",f:()=>{setFocus(-2);showInfo("Sun","Star","<dl><dt>Radius</dt><dd>695,700 km</dd><dt>Type</dt><dd>G2V star</dd></dl>")}});
  M.forEach(m=>m[0].toUpperCase().includes(v)&&items.push({t:m[0],s:"Moon of "+B[m[1]][0],f:()=>{if(focus!=m[1])setFocus(m[1]);selectMoon(getLocal(m[1]).moons.findIndex(o=>o.d==m))}}));
  SURF.forEach((r,k)=>{if(!r[0].toUpperCase().includes(v))return;const moon=typeof r[1]!="number",pi=moon?M.find(m=>m[0]==r[1])[1]:r[1];
    items.push({t:r[0],s:"Surface · "+(moon?r[1]:B[pi][0])+" · "+r[4],f:()=>{if(focus!=pi)setFocus(pi);selectRover(k)}})});
  SC.forEach((s,i)=>s[1].toUpperCase().includes(v)&&items.push({t:s[1],s:"Spacecraft · "+s[2],f:()=>{setFocus(s[5]<0?-1:s[5]);selectSC(i)}}));
  DW.forEach(d=>d.n.toUpperCase().includes(v)&&items.push({t:d.n,s:"Dwarf planet · Solar System",f:()=>{setFocus(-1);dwarfPanel(d)}}));
  for(let i=0;i<sats.length&&items.length<300;i++)if(sats[i].name.toUpperCase().includes(v)){const s=sats[i];items.push({t:s.name,s:"NORAD "+s.id+(s.deb?" · debris":""),f:()=>{if(focus!=2)setFocus(2);select(i)}})}
  res.textContent="";resultButtons=[];activeResult=-1;res.setAttribute("role","listbox");
  if(!items.length){res.innerHTML="<button disabled>No matches in loaded data</button>"}
  items.forEach(it=>{const b=document.createElement("button"),s=document.createElement("small");b.textContent=it.t;s.textContent=it.s;b.append(s);b.setAttribute("role","option");b.onclick=()=>{res.style.display="none";it.f()};res.append(b);resultButtons.push(b)});
  if(curKey!="everything"){const b=document.createElement("button");b.textContent="Press Enter to search the whole catalog";b.style.color="var(--sel)";b.setAttribute("role","option");b.onclick=()=>doSearch(true);res.append(b);resultButtons.push(b)}
  res.style.display="block"}
async function goNorad(id){let i=sats.findIndex(s=>s.id==id);
  if(i<0){try{parseTLE(await(await fetchT(CT+"NORAD/elements/gp.php?CATNR="+id+"&FORMAT=tle")).text(),"single");rebuild();i=sats.findIndex(s=>s.id==id)}catch(e){}}
  if(i<0){$("stat").textContent="NORAD "+id+" not found";return}if(focus!=2)setFocus(2);select(i)}
async function doSearch(enter){const v=$("q").value.trim().toUpperCase();
  if(/^\d{1,6}$/.test(v)){res.style.display="none";if(enter)await goNorad(+v);return}
  if(v.length<2){res.style.display="none";return}
  if(enter&&curKey!="everything"){res.innerHTML="<button disabled>Loading full catalog…</button>";res.style.display="block";await loadKeys("everything")}
  showResults(v)}
$("q").addEventListener("input",()=>doSearch(false));$("q").addEventListener("keydown",e=>{
  if(e.key=="ArrowDown"&&res.style.display=="block"){activateResult(activeResult+1);e.preventDefault()}
  else if(e.key=="ArrowUp"&&res.style.display=="block"){activateResult(activeResult<0?resultButtons.length-1:activeResult-1);e.preventDefault()}
  else if(e.key=="Enter"&&res.style.display=="block"&&activeResult>=0){resultButtons[activeResult].click();e.preventDefault()}
  else if(e.key=="Enter")doSearch(true);
  if(e.key=="Escape")res.style.display="none"});

/* ---------- UI wiring ---------- */
$("go").innerHTML='<option value="-1">Solar System</option><option value="-2">Sun</option>'+B.map((b,i)=>"<option value='"+i+"'>"+b[0]+"</option>").join("");$("go").value=2;
$("go").onchange=e=>{const f=+e.target.value;setFocus(f);if(f>=0)planetPanel(f)};
$("grp").onchange=e=>loadKeys(e.target.value);
$("rot").onclick=()=>{autoRot=!autoRot;$("rot").textContent="Auto-rotate: "+(autoRot?"on":"off")};
$("layerOrbits").onchange=e=>{orbitsVisible=e.target.checked;orbitLines.forEach(o=>o.visible=orbitsVisible)};
$("layerLabels").onchange=e=>{labelsVisible=e.target.checked;if(!labelsVisible)LB.forEach(e=>e.style.display="none")};
$("layerBelts").onchange=e=>{beltsVisible=e.target.checked;belts.forEach(p=>p.visible=beltsVisible)};
$("layerDebris").onchange=e=>{debrisVisible=e.target.checked;stepSats(1e9,simTime)};
$("layerAurora").checked=auroraVisible=!LQ;
$("layerAurora").onchange=e=>{auroraVisible=e.target.checked;if(loc[2]&&loc[2].aurora)loc[2].aurora.forEach(a=>a.visible=auroraVisible)};
function updateTimeUI(ms=simTime){
  const d=new Date(ms),iso=d.toISOString();$("simBadge").textContent="SIMULATED TIME · "+iso.slice(0,10)+" "+iso.slice(11,16)+" UTC";
  const date=iso.slice(0,10);if($("simDate").value!=date)$("simDate").value=date;
  $("timePause").textContent=simPaused?"Resume":"Pause";$("timePause").setAttribute("aria-pressed",simPaused?"true":"false");
  const far=Math.abs(ms-Date.now())>864e5;$("timeWarning").style.display=far?"inline-block":"none";
  paintPanelMetrics(ms)}
$("timePause").onclick=()=>{simPaused=!simPaused;updateTimeUI()};
$("timeRate").onchange=e=>{simRate=+e.target.value;updateTimeUI()};
$("simDate").onchange=e=>{if(!e.target.value)return;const ms=Date.parse(e.target.value+"T00:00:00Z");if(Number.isFinite(ms)){simTime=ms;updateTimeUI()}};
$("timeNow").onclick=()=>{simTime=Date.now();simRate=1;simPaused=false;$("timeRate").value="1";updateTimeUI()};
updateTimeUI();

/* ---------- loop ---------- */
const satV=new THREE.Vector3(),velV=new THREE.Vector3(),upV=new THREE.Vector3(),xV=new THREE.Vector3(),sv=new THREE.Vector3(),mat=new THREE.Matrix4(),ZERO=new THREE.Vector3(),pp=[];
const TIDAL_REF=new THREE.Vector3(0,0,1),tmp2=new THREE.Vector3(); // which exact texture meridian this points at is unverified; the tidal-lock behavior itself (same hemisphere always facing the planet) is correct
let last=0,liveT=0,timeUiT=0;
function frame(t){requestAnimationFrame(frame);const dt=Math.min(.1,(t-last)/1000||.016);last=t;
  if(!simPaused)simTime+=dt*1000*simRate;
  const now=new Date(simTime),ms=simTime,days=ms/864e5-10957.5,T=days/36525,sun=sunInfo(ms),gm=satellite.gstime(now);let have=false;if(earthDetail)earthDetail.update(cam,focus==2&&!solar.visible);
  if(solar.visible)dwarfMeshes.forEach(m=>{const p=kep2(m.userData.dw,days);m.position.set(p[0]*S,p[2]*S,-p[1]*S)});
  for(let i=0;i<8;i++){const p=pp[i]=kep(B[i][4],T);if(solar.visible){sm[i].position.set(p[0]*S,p[2]*S,-p[1]*S);sm[i].rotation.y=ms/36e5/B[i][3]*6.2832;sm[i].material.uniforms.sun.value.copy(sm[i].position).normalize().negate();sm[i].material.uniforms.center.value.copy(sm[i].position)}}
  if(solar.visible&&solarRing){const su=sm[5].material.uniforms,ru=solarRing.material.uniforms;ru.sun.value.copy(su.sun.value);ru.center.value.copy(sm[5].position)}
  if(!solar.visible){const g=getLocal(focus);
    if(focus==2){sv.set(sun.x,sun.z,-sun.y);g.body.rotation.y=gm;if(g.cloud){g.cloud.rotation.y=gm;g.cloud.material.uniforms.sun.value.copy(sv)}}
    else{const p=pp[focus];sv.set(-p[0],-p[2],p[1]).normalize();g.body.rotation.y=ms/36e5/B[focus][3]*6.2832}
    dirLight.position.copy(sv).multiplyScalar(10);atmos.forEach(q=>{const b=q.userData.body;b.updateWorldMatrix(true,false);b.getWorldPosition(q.material.uniforms.center.value);
      q.material.uniforms.radius.value=b.geometry.parameters.radius;q.material.uniforms.sun.value.copy(sv);b.material.uniforms.center.value.copy(q.material.uniforms.center.value);b.material.uniforms.radius.value=b.geometry.parameters.radius});
    g.body.material.uniforms.sun.value.copy(sv);g.body.getWorldPosition(g.body.material.uniforms.center.value);
    if(focus==5){const u=g.body.material.uniforms;u.ringNormal.value.set(0,1,0).applyQuaternion(g.tilt.quaternion).normalize();
      if(g.ring){g.ring.material.uniforms.sun.value.copy(sv);g.ring.getWorldPosition(g.ring.material.uniforms.center.value)}}
    if(g.aurora)g.aurora.forEach(a=>a.material.uniforms.time.value=t*.001);
    sunGlow.position.copy(cam.position).addScaledVector(sv,18000);sunCore.position.copy(sunGlow.position);const a=g.mp.geometry.attributes.position;
    g.moons.forEach((o,k)=>{moonVec(o.d,days,o.mesh.position);o.w.copy(o.mesh.position).applyQuaternion(g.tilt.quaternion);
      // nearly every moon in our table is tidally locked to its planet in reality, so the same hemisphere always faces inward
      o.mesh.quaternion.setFromUnitVectors(TIDAL_REF,xV.copy(o.mesh.position).normalize().negate());
      if(o.mesh.material.uniforms)o.mesh.material.uniforms.sun.value.copy(sv);a.setXYZ(k,o.mesh.position.x,o.mesh.position.y,o.mesh.position.z)});
    const bu=g.body.material.uniforms;bu.moonCount.value=Math.min(g.moons.length,8);g.moons.forEach((o,k)=>{if(k<8){bu.moonPos.value[k].copy(o.w);bu.moonRadius.value[k]=o.mesh.geometry.parameters.radius}});a.needsUpdate=true;g.rv.forEach(o=>o.w.copy(o.mesh.position).applyQuaternion(g.tilt.quaternion));
    if(selM>=0){satV.copy(g.moons[selM].w);have=true}
    if(selR>=0){const onMoon=g.mrv.find(x=>x.k==selR),o=g.rv.find(x=>x.k==selR)||onMoon;
      if(o){o.mesh.updateWorldMatrix(true,false);o.mesh.getWorldPosition(satV);have=true;
        if(model){model.position.copy(satV);tmp2.set(0,0,0);if(onMoon)onMoon.mesh.parent.getWorldPosition(tmp2); // moon-attached: normal is away from the moon's centre, not the planet's
          model.quaternion.setFromUnitVectors(upV.set(0,1,0),xV.copy(satV).sub(tmp2).normalize())}}}
    if(focus==2&&sats.length)stepSats(3,ms)}
  updSC(ms);
  if(selS>=0){const i=selS,s=SC[i],d=scd[s[0]];satV.copy(scW[i]);model.position.copy(satV);model.visible=true;have=true;
    if(t-liveT>500){liveT=t;let v="—";if(d&&d.p.length>2){const f=Math.max(0,Math.min(d.p.length-2,((ms-d.t)/d.d)|0)),a=d.p[f],b=d.p[f+1];v=(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/(d.d/1000)).toFixed(2)+" km/s"}
      $("live").innerHTML="<dl><dt>"+(s[5]<0?"From Sun":"From "+B[s[5]][0]+" centre")+"</dt><dd>"+(s[5]<0?(scW[i].length()/S).toFixed(3)+" AU":Math.round(scW[i].length()*B[s[5]][1]).toLocaleString()+" km")+"</dd><dt>Speed</dt><dd>"+v+" (relative)</dd></dl>"}}
  if(sel>=0&&focus==2){const s=sats[sel],r=satellite.propagate(s.rec,now);
    if(r.position){satV.set(r.position.x/R,r.position.z/R,-r.position.y/R);velV.set(r.velocity.x,r.velocity.z,-r.velocity.y).normalize();
      upV.copy(satV).normalize();velV.addScaledVector(upV,-velV.dot(upV)).normalize();xV.crossVectors(upV,velV);
      mat.makeBasis(xV,upV,velV);model.quaternion.setFromRotationMatrix(mat);model.position.copy(satV);marker.position.copy(satV);
      const visible=!s.deb||debrisVisible;model.visible=visible&&(freeMode?freePos.distanceTo(satV)<.5:view.dist<.5);marker.visible=visible&&!model.visible;have=true;
      if(t-liveT>500){liveT=t;const g=satellite.eciToGeodetic(r.position,gm),v=r.velocity,p=r.position,d=p.x*sun.x+p.y*sun.y+p.z*sun.z,sh=d<0&&Math.sqrt(p.x*p.x+p.y*p.y+p.z*p.z-d*d)<R;
        $("live").innerHTML="<dl><dt>Position</dt><dd>"+fmtLL(satellite.degreesLat(g.latitude),satellite.degreesLong(g.longitude))+"</dd><dt>Altitude</dt><dd>"+g.height.toFixed(0)+" km</dd><dt>Speed</dt><dd>"+Math.hypot(v.x,v.y,v.z).toFixed(2)+" km/s</dd><dt>Sunlight</dt><dd>"+(sh?"In Earth's shadow":"In sunlight")+"</dd><dt>Location source</dt><dd>CelesTrak TLE + SGP4 (live)</dd></dl>"}}
    else $("live").innerHTML="<span class='bad'>Orbit data has expired for this object.</span>"}
  if(t-liveT>1000&&sel<0){liveT=t;$("sun").textContent="Sun overhead: "+fmtLL(sun.lat,sun.lon)}
  let nd;
  if(freeMode){
    freeForward.set(-Math.sin(freeYaw)*Math.cos(freePitch),Math.sin(freePitch),-Math.cos(freeYaw)*Math.cos(freePitch));freeRight.set(Math.cos(freeYaw),0,-Math.sin(freeYaw));
    const forward=(freeKeys.has("KeyW")?1:0)-(freeKeys.has("KeyS")?1:0)+joyY,lateral=(freeKeys.has("KeyD")?1:0)-(freeKeys.has("KeyA")?1:0)+joyX,vertical=(freeKeys.has("KeyE")?1:0)-(freeKeys.has("KeyQ")?1:0);
    freeMove.copy(freeForward).multiplyScalar(forward).addScaledVector(freeRight,lateral);freeMove.y+=vertical;
    if(freeMove.lengthSq()>1)freeMove.normalize();
    const surface=freeSurfaceDistance(freePos),boost=freeKeys.has("ShiftLeft")||freeKeys.has("ShiftRight")?4:1;
    freeDesired.copy(freeMove).multiplyScalar(freeSpeed*(.15+Math.min(80,surface)*.35)*boost);freeVelocity.lerp(freeDesired,1-Math.exp(-8*dt));
    freeStep.copy(freeVelocity).multiplyScalar(dt);const stepSq=freeStep.lengthSq();
    if(stepSq>1e-10){let hit=1;
      eachFreeSphere((mesh,radius)=>{mesh.updateWorldMatrix(true,false);mesh.getWorldPosition(freeCenter);freeNormal.subVectors(freePos,freeCenter);
        const safe=radius+.015,c=freeNormal.lengthSq()-safe*safe;if(c<=0)return;const b=freeNormal.dot(freeStep),disc=b*b-stepSq*c;if(b>=0||disc<0)return;
        const t=(-b-Math.sqrt(disc))/stepSq;if(t>=0&&t<hit){hit=t;freeHitCenter.copy(freeCenter)}});
      if(hit<1){freePos.addScaledVector(freeStep,Math.max(0,hit-.015/Math.sqrt(stepSq)));freeNormal.subVectors(freePos,freeHitCenter).normalize();
        const inward=freeVelocity.dot(freeNormal);if(inward<0)freeVelocity.addScaledVector(freeNormal,-inward)}
      else freePos.add(freeStep)}
    cam.position.copy(freePos);cam.rotation.order="YXZ";cam.rotation.set(freePitch,freeYaw,photoMode?photoRoll*D2R:0,"YXZ");nd=Math.max(.0005,Math.min(.05,surface*.02));
  }else{
    if(autoRot&&!autoPause&&!have)view.az+=dt*.05;
    view.t.lerp(follow&&have?satV:ZERO,Math.min(1,dt*(follow?6:4)));view.dist+=(view.goal-view.dist)*Math.min(1,dt*4);
    nd=Math.max(.0005,view.dist*.002);cam.position.set(Math.sin(view.az)*Math.cos(view.el)*view.dist,Math.sin(view.el)*view.dist,Math.cos(view.az)*Math.cos(view.el)*view.dist).add(view.t);
    cam.lookAt(view.t)}
  if(!freeMode&&photoMode)cam.rotation.z=photoRoll*D2R;
  if(photoMode)updatePhotoSkyExposure(dt);
  if(Math.abs(cam.near-nd)>nd*.1){cam.near=nd;cam.updateProjectionMatrix()}
  if(t-timeUiT>250){timeUiT=t;updateTimeUI(ms)}
  stars.position.copy(cam.position);sky.position.copy(cam.position);updLabels();renderer.render(scene,cam)}
setFocus(2);loadKeys("visual").then(()=>{requestAnimationFrame(frame);loadSC()});
