{
/* ================= three.js setup ================= */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(38,1,0.1,500);
const controls = new THREE.OrbitControls(cam, canvas);
controls.enableDamping = true; controls.dampingFactor = .08;
controls.maxPolarAngle = Math.PI*0.495; controls.minDistance = 2; controls.maxDistance = 140;

scene.add(new THREE.HemisphereLight(0xffffff,0x6b5a4a,0.75));
const sun = new THREE.DirectionalLight(0xffffff,0.85);
sun.position.set(-18,40,22); sun.castShadow = true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:120});
scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff,0.3); fill.position.set(25,18,-20); scene.add(fill);

const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const parts = {}; const pick = []; const WP = {};
function M(color,o={}){return new THREE.MeshStandardMaterial(Object.assign({color,roughness:.6,metalness:0},o));}
function reg(obj,id){
  obj.traverse(m=>{ if(m.isMesh||m.isSprite){ m.userData.id=id; if(m.isMesh){m.castShadow=true;m.receiveShadow=true;} pick.push(m);} });
  (parts[id]=parts[id]||[]).push(obj); scene.add(obj); return obj;
}
function box(w,h,d,mat,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);return m;}
function cyl(r,h,mat,x,y,z,axis){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,24),mat);m.position.set(x,y,z);if(axis==='x')m.rotation.z=Math.PI/2;if(axis==='z')m.rotation.x=Math.PI/2;return m;}
function grp(...ch){const g=new THREE.Group();ch.forEach(c=>g.add(c));return g;}
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.anisotropy=8;return t;}
function qSprite(p){
  const t=tex(128,128,(g)=>{g.fillStyle='#ffcc00';g.beginPath();g.arc(64,64,56,0,7);g.fill();g.lineWidth=8;g.strokeStyle='#111';g.stroke();g.fillStyle='#111';g.font='bold 84px Inter,Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('?',64,70);});
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false}));s.scale.set(0.75,0.75,1);s.position.copy(p);s.renderOrder=10;return s;
}

/* ================= tube / wire helpers ================= */
function tube(pts,r,mat,dashed){
  const curve=new THREE.CatmullRomCurve3(pts,false,'centripetal');
  if(!dashed) return {mesh:new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(48,pts.length*20),r,8,false),mat),curve};
  const g=new THREE.Group();const n=Math.max(8,Math.round(curve.getLength()/0.32))*2;const sp=curve.getSpacedPoints(n);
  for(let i=0;i<n;i+=2)g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(sp[i],sp[i+1]),1,r,6,false),mat));
  return {mesh:g,curve};
}
function housing(p){return box(0.26,1.4,0.26,M(0x151515,{roughness:.5}),p.x,p.y+0.7,p.z);}
/* jumper from a to b ([x,y,z] hole tops); mid = route points; opts: {r, dashed, ha:false, hb:false} */
function jumper(id,color,a,b,mid,o={}){
  const A=V(...a),B=V(...b);const ha=o.ha!==false,hb=o.hb!==false;
  const sA=ha?A.clone().add(V(0,1.4,0)):A, sB=hb?B.clone().add(V(0,1.4,0)):B;
  const pts=[sA,...mid.map(m=>V(...m)),sB];
  const g=new THREE.Group();const {mesh,curve}=tube(pts,o.r||0.075,M(color,{roughness:.45}),o.dashed);g.add(mesh);
  WP[o.key||id]=[A.clone(),...curve.getSpacedPoints(48),B.clone()];
  if(ha)g.add(housing(A)); if(hb)g.add(housing(B));
  if(o.dashed&&!o.noq)g.add(qSprite(curve.getPoint(0.5).add(V(0,0.8,0))));
  return reg(g,id);
}
function ribbon(id,pts,cols,o={}){
  const P=pts.map(p=>V(...p));const g=new THREE.Group();
  for(let k=0;k<3;k++){
    const off=P.map((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)];const t=b.clone().sub(a);const n=V(-t.z,0,t.x).normalize().multiplyScalar((k-1)*0.13);return p.clone().add(n);});
    g.add(tube(off,0.065,M(cols[k],{roughness:.5})).mesh);
  }
  WP[id]=new THREE.CatmullRomCurve3(P,false,'centripetal').getSpacedPoints(60);
  return reg(g,id);
}

/* ================= layout constants (cm, from the photos) ================= */
// board 27.5 × 36.8; electronics along the +x edge, turret on the left
const BX=10.25,BZ=-0.46,BW=5.5,BL=16.5,BY=0.9;            // breadboard
const rowZ=r=>BZ-BL/2+0.55+r*0.254;
const COL={Lm:7.85,Lp:8.1,J:8.65,I:8.91,H:9.16,G:9.41,F:9.67,E:10.83,D:11.08,C:11.34,B:11.59,A:11.85,Rm:12.4,Rp:12.65};
const hole=(c,r)=>[COL[c],BY,rowZ(r)];
const AX=9.9,AZ=-12.8,AW=5.3,AD=6.9,PCBY=0.56,HDY=1.41;   // Arduino
const pwrX=AX-AW/2+0.35, digX=AX+AW/2-0.35;
const PWR=['','IOREF','RESET','3.3V','5V','GND','GND','VIN'], pwrZ=i=>-13.4+i*0.254;
const DUP=['SCL','SDA','AREF','GND','13','12','11','10','9','8'], dupZ=i=>-15.2+i*0.254;
const DLO=['7','6','5','4','3','2','1','0'], dloZ=i=>-12.45+i*0.254;
const pin=n=>{let i=DUP.indexOf(n);if(i>=0)return [digX,HDY,dupZ(i)];i=DLO.indexOf(n);return [digX,HDY,dloZ(i)];};
const P5V=[pwrX,HDY,pwrZ(4)], PGND=[pwrX,HDY,pwrZ(5)];
const RX=10.3,RZ=9.97;                                       // relay
const RPIN={VCC:[8.45,1.0,RZ-0.25],GND:[8.45,1.0,RZ],IN:[8.45,1.0,RZ+0.25]};
const TX=-7,TZ=-0.8;                                         // turret pan axis
const PLUG=[9.25,0.3,8.05], SPM=[3.6,0.25,3.6], SPJ=[0.45,0.25,2.75];

/* ================= board ================= */
{
  const wood=tex(512,512,(g,w,h)=>{g.fillStyle='#5b2e1a';g.fillRect(0,0,w,h);for(let i=0;i<140;i++){g.strokeStyle=`rgba(${30+Math.random()*40|0},${12+Math.random()*14|0},6,${.25+Math.random()*.3})`;g.lineWidth=1+Math.random()*2.5;g.beginPath();let x=Math.random()*w;g.moveTo(x,0);for(let y=0;y<=h;y+=32){x+=Math.sin(y*.02+i)*3;g.lineTo(x,y);}g.stroke();}});
  wood.wrapS=wood.wrapT=THREE.RepeatWrapping;wood.repeat.set(1,1.4);
  const b=box(27.5,1.2,36.8,M(0xffffff,{map:wood,roughness:.55}),0,-0.6,0);
  const rim=M(0xb07a45,{roughness:.5});
  const g=grp(b,box(27.7,1.3,0.25,rim,0,-0.55,-18.45),box(27.7,1.3,0.25,rim,0,-0.55,18.45),box(0.25,1.3,36.8,rim,-13.85,-0.55,0),box(0.25,1.3,36.8,rim,13.85,-0.55,0));
  const ft=M(0xf2f2ee);[[-11,-16],[11,-16],[-11,16],[11,16]].forEach(([x,z])=>g.add(box(3,1.6,2.2,ft,x,-2,z)));
  reg(g,'board');
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.ShadowMaterial({opacity:.18}));floor.rotation.x=-Math.PI/2;floor.position.y=-2.8;floor.receiveShadow=true;scene.add(floor);
}

/* ================= breadboard ================= */
{
  const S=90,W=BW*S,H=BL*S,x0=BX-BW/2,z0=BZ-BL/2;
  const t=tex(W,H,(g)=>{
    g.fillStyle='#f4f4f0';g.fillRect(0,0,W,H);
    g.fillStyle='#e3e3dd';g.fillRect((BX-0.17-x0)*S,0,0.34*S,H);
    const X=x=>(x-x0)*S,Y=r=>(rowZ(r)-z0)*S;
    // rail lines, broken at row 30 like the real board
    [[7.6,'#2a6bd6'],[8.36,'#d62a2a'],[12.15,'#2a6bd6'],[12.9,'#d62a2a']].forEach(([x,c])=>{g.strokeStyle=c;g.lineWidth=5;g.beginPath();g.moveTo(X(x),40);g.lineTo(X(x),Y(29.4));g.moveTo(X(x),Y(30.6));g.lineTo(X(x),H-40);g.stroke();});
    // holes (rail holes in groups of 5 with a gap, like the real board)
    g.fillStyle='#3b3b3b';
    for(let r=0;r<61;r++){Object.entries(COL).forEach(([k,x])=>{const rail=k[0]==='L'||k[0]==='R';if(rail&&(r===30||r%6===5))return;g.fillRect(X(x)-6,Y(r)-6,12,12);});}
    g.fillStyle='#4a4a4a';g.textAlign='center';g.textBaseline='middle';
    // row numbers every 5 along the A side
    g.font='600 24px Inter,Arial';
    for(let r=0;r<61;r+=5){g.save();g.translate(X(12.05),Y(r));g.rotate(Math.PI/2);g.fillText(String(r),0,0);g.restore();}
    // second set of numbers on the J side, counting the other way (as printed)
    for(let r=0;r<61;r+=5){g.save();g.translate(X(8.45),Y(60-r));g.rotate(-Math.PI/2);g.fillText(String(r),0,0);g.restore();}
    // column letters at both ends
    g.font='700 24px Inter,Arial';
    ['J','I','H','G','F','E','D','C','B','A'].forEach(k=>{g.fillText(k,X(COL[k]),24);g.fillText(k,X(COL[k]),H-22);});
    // + and − at both ends of each rail
    g.font='bold 32px Arial';
    [[7.6,'−','#2a6bd6'],[8.36,'+','#d62a2a'],[12.15,'−','#2a6bd6'],[12.9,'+','#d62a2a']].forEach(([x,s,c])=>{g.fillStyle=c;g.fillText(s,X(x),22);g.fillText(s,X(x),H-20);});
  });
  const side=M(0xeeeeea),top=M(0xffffff,{map:t,roughness:.7});
  const m=new THREE.Mesh(new THREE.BoxGeometry(BW,BY,BL),[side,side,top,side,side,side]);m.position.set(BX,BY/2,BZ);
  reg(grp(m),'breadboard');
}

/* ================= Arduino Uno ================= */
{
  const S=50,W=AW*S,H=AD*S,x0=AX-AW/2,z0=AZ-AD/2;
  const t=tex(W,H,(g)=>{
    g.fillStyle='#0d6ab8';g.fillRect(0,0,W,H);
    g.strokeStyle='#5aa3e0';g.lineWidth=2;g.strokeRect(4,4,W-8,H-8);
    g.fillStyle='#fff';g.font='bold 34px Arial';g.save();g.translate(W*0.62,H*0.62);g.rotate(Math.PI/2);g.fillText('UNO',0,0);g.restore();
    g.font='600 11px Arial';g.textAlign='left';
    PWR.forEach((n,i)=>n&&g.fillText(n,(pwrX-x0)*S+12,(pwrZ(i)-z0)*S+4));
    g.textAlign='right';
    DUP.forEach((n,i)=>g.fillText(n,(digX-x0)*S-12,(dupZ(i)-z0)*S+4));
    DLO.forEach((n,i)=>g.fillText(n,(digX-x0)*S-12,(dloZ(i)-z0)*S+4));
    g.textAlign='left';['A0','A1','A2','A3','A4','A5'].forEach((n,i)=>g.fillText(n,(pwrX-x0)*S+12,(-11.0+i*0.254-z0)*S+4));
    g.font='bold 12px Arial';g.fillText('POWER',(pwrX-x0)*S+50,(pwrZ(5)-z0)*S);g.textAlign='right';g.fillText('DIGITAL (PWM~)',(digX-x0)*S-34,(dupZ(8)-z0)*S);
  });
  const blue=M(0x0d6ab8),pcb=new THREE.Mesh(new THREE.BoxGeometry(AW,0.16,AD),[blue,blue,M(0xffffff,{map:t,roughness:.5}),blue,blue,blue]);pcb.position.set(AX,PCBY-0.08,AZ);
  const hd=M(0x111111),metal=M(0xc9ccd0,{metalness:.8,roughness:.3});
  const g=grp(pcb,
    box(0.26,0.85,8*0.254,hd,pwrX,PCBY+0.42,pwrZ(3.5)),box(0.26,0.85,6*0.254,hd,pwrX,PCBY+0.42,-11.0+2.5*0.254),
    box(0.26,0.85,10*0.254,hd,digX,PCBY+0.42,dupZ(4.5)),box(0.26,0.85,8*0.254,hd,digX,PCBY+0.42,dloZ(3.5)),
    box(1.2,1.1,1.6,metal,AX+1.3,PCBY+0.55,AZ-AD/2+0.5),         // USB-B
    box(0.9,1.1,1.4,hd,AX-1.6,PCBY+0.55,AZ-AD/2+0.45),           // barrel jack
    box(0.75,0.25,2.8,hd,AX+0.3,PCBY+0.12,AZ+0.6),               // ATmega328
    cyl(0.32,0.6,M(0x2b2b2b),AX-1.4,PCBY+0.3,AZ-1.4),cyl(0.32,0.6,M(0x2b2b2b),AX-1.4,PCBY+0.3,AZ-0.6), // caps
    box(0.35,0.18,0.35,M(0xd02020),AX+2.1,PCBY+0.12,AZ-2.9),    // reset button
    box(0.12,0.08,0.18,M(0xffe066,{emissive:0x332200}),AX+0.9,PCBY+0.05,AZ-1.9) // D13 'L' LED
  );
  [[AX-AW/2+0.4,AZ-AD/2+0.4],[AX+AW/2-0.4,AZ+AD/2-0.4],[AX-AW/2+0.4,AZ+AD/2-0.4]].forEach(([x,z])=>g.add(cyl(0.18,0.4,M(0xdddddd),x,0.2,z)));
  reg(g,'arduino');
  const usb=new THREE.Group();const {mesh,curve:uc}=tube([V(AX+1.3,1.1,AZ-AD/2-0.3),V(AX+1.3,1.4,-17.6),V(AX+1.0,2.2,-20.5),V(AX-1,1.0,-24),V(AX-6,-1.5,-27)],0.22,M(0x3a7bd5,{roughness:.35,transparent:true,opacity:.95}));usb.add(mesh);WP.usb=uc.getSpacedPoints(40);
  usb.add(box(0.9,0.9,1.8,M(0x3a7bd5,{roughness:.3}),AX+1.3,1.1,AZ-AD/2-0.9));
  reg(usb,'usb');
}

/* ================= relay module ================= */
{
  const t=tex(160,128,(g,w,h)=>{g.fillStyle='#2d7fd6';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.font='bold 15px Arial';g.textAlign='center';g.fillText('SRD-05VDC-SL-C',w/2,40);g.font='11px Arial';g.fillText('10A 250VAC  10A 30VDC',w/2,62);g.fillText('10A 125VAC  10A 28VDC',w/2,80);});
  const pcbM=M(0x14408a);const pc=box(4.3,0.16,1.9,pcbM,RX,0.08,RZ);
  const bl=M(0x2d7fd6),cube=new THREE.Mesh(new THREE.BoxGeometry(1.9,1.5,1.55),[bl,bl,M(0xffffff,{map:t}),bl,bl,bl]);cube.position.set(RX+0.2,0.16+0.75,RZ);
  const term=box(0.8,1.0,1.7,M(0x1f6fc4),RX+1.7,0.66,RZ);
  const g=grp(pc,cube,term);
  [-0.55,0,0.55].forEach(dz=>g.add(cyl(0.22,0.12,M(0xbfc4c8,{metalness:.7,roughness:.3}),RX+1.7,1.2,RZ+dz)));
  g.add(cyl(0.16,0.35,M(0x40e060,{emissive:0x0a4010}),RX-1.65,0.34,RZ-0.6),cyl(0.16,0.35,M(0xff4030,{emissive:0x401008}),RX-1.65,0.34,RZ+0.6));
  Object.values(RPIN).forEach(p=>g.add(box(0.08,0.9,0.08,M(0xd4af37,{metalness:.8}),p[0],0.55,p[2])));
  g.add(box(0.28,0.25,0.8,M(0x111111),8.45,0.28,RZ));
  reg(g,'relay');
}

/* ================= battery pack + switch ================= */
{
  const g=grp(box(7.7,1.0,4.1,M(0x141414,{roughness:.45}),9.3,0.5,16.2));
  const y=cyl(0.9,6.5,M(0xf3c300,{roughness:.4}),9.3,1.0,15.2,'x');const b=cyl(0.9,6.5,M(0x3f7fc8,{roughness:.6}),9.3,1.0,17.2,'x');
  const ends=[cyl(0.5,0.12,M(0xdddddd,{metalness:.8}),12.6,1.0,15.2,'x'),cyl(0.5,0.12,M(0xdddddd,{metalness:.8}),6.0,1.0,17.2,'x')];
  g.add(y,b,...ends);reg(g,'battery');
  const s=grp(box(1.4,1.2,2.0,M(0x111111),13.15,0.6,13.3),box(1.0,0.45,1.6,M(0x1d1d1d),13.15,1.35,13.3));
  s.children[1].rotation.z=0.18;
  s.add(box(0.1,0.1,0.5,M(0xcccccc,{metalness:.8}),12.4,0.5,13.0),box(0.1,0.1,0.5,M(0xcccccc,{metalness:.8}),12.4,0.5,13.6));
  reg(s,'switch');
}

/* ================= breadboard components ================= */
{ // resistor E14 → G15
  const a=V(COL.E,BY,rowZ(14)),b=V(COL.G,BY,rowZ(15));const mid=a.clone().add(b).multiplyScalar(.5).add(V(0,0.55,0));
  const g=new THREE.Group();const lead=M(0xbfc4c8,{metalness:.8,roughness:.3});
  g.add(tube([a,V(a.x,mid.y,a.z),V(b.x,mid.y,b.z),b],0.025,lead).mesh);
  const body=cyl(0.17,0.75,M(0xd9c7a1),mid.x,mid.y,mid.z,'x');const dir=b.clone().sub(a);body.rotation.y=-Math.atan2(dir.z,dir.x);body.rotation.z=Math.PI/2;
  g.add(body);
  [[-0.24,0xc0281e],[-0.1,0xc0281e],[0.04,0x6b3b1e],[0.25,0xc8a03a]].forEach(([o,c])=>{const r=cyl(0.18,0.06,M(c),0,0,0,'x');r.position.copy(mid).add(dir.clone().normalize().multiplyScalar(o));r.rotation.copy(body.rotation);g.add(r);});
  reg(g,'resistor');
}
{ // LED: anode J15, cathode left − rail row 15
  const a=V(COL.J,BY,rowZ(15)),c=V(COL.Lm,BY,rowZ(15));const top=V((a.x+c.x)/2,BY+1.15,a.z);
  const lead=M(0xbfc4c8,{metalness:.8,roughness:.3});
  const g=grp(tube([a,V(a.x,BY+0.7,a.z),V(top.x+0.06,top.y-0.35,a.z)],0.025,lead).mesh,tube([c,V(c.x,BY+0.6,c.z),V(top.x-0.06,top.y-0.35,c.z)],0.025,lead).mesh);
  const lm=M(0xff2a1a,{transparent:true,opacity:.92,emissive:0x5a0800,roughness:.2});
  const body=cyl(0.25,0.45,lm,top.x,top.y,top.z);const dome=new THREE.Mesh(new THREE.SphereGeometry(0.25,20,12,0,Math.PI*2,0,Math.PI/2),lm);dome.position.set(top.x,top.y+0.22,top.z);
  g.add(body,dome,cyl(0.29,0.06,lm,top.x,top.y-0.22,top.z));reg(g,'led');
}
reg(grp(box(0.9,0.32,0.82,M(0x101010),...PLUG)),'plug');
{ const lab=n=>{const t=tex(256,96,(c,w,h)=>{c.fillStyle='#f6f4ec';c.fillRect(0,0,w,h);c.fillStyle='#2347b8';c.font='italic bold 52px "Segoe Print","Comic Sans MS",cursive';c.textAlign='center';c.textBaseline='middle';c.fillText(n,w/2,h/2+2);});return new THREE.Mesh(new THREE.BoxGeometry(1.7,0.04,0.66),[M(0xf6f4ec),M(0xf6f4ec),M(0xffffff,{map:t,roughness:.95}),M(0xf6f4ec),M(0xf6f4ec),M(0xf6f4ec)]);};
  const l1=lab('Servo-M');l1.position.set(SPM[0]-0.9,0.14,SPM[2]+0.75);l1.rotation.y=0.35;
  const l2=lab('Servo-M');l2.position.set(SPM[0]-1.4,0.15,SPM[2]-0.35);l2.rotation.y=-0.5;
  reg(grp(cyl(0.22,0.9,M(0xf4f4f4,{roughness:.9}),...SPM,'x'),l1,l2),'spliceM'); }

reg(grp(cyl(0.16,0.9,M(0xf4f4f4,{roughness:.9}),...SPJ,'x')),'spliceJ');
reg(grp(cyl(0.18,1.0,M(0xf4f4f4,{roughness:.9}),5.6,0.25,12.5,'x'),cyl(0.18,1.0,M(0xf4f4f4,{roughness:.9}),5.0,0.25,13.3,'x')),'spliceBatt');

/* ================= turret ================= */
const BLK=M(0x161616,{roughness:.45}),BRK=M(0x1e1e1e,{roughness:.35,metalness:.4}),HORN=M(0xe8e8e8,{roughness:.4});
{ // pan servo: upright, shaft up at (TX,TZ)
  const g=grp(box(2.0,3.8,4.0,BLK,TX,1.9,TZ+1.0),box(2.0,0.25,5.6,BLK,TX,2.9,TZ+1.0),cyl(0.35,0.4,M(0xd0d0d0,{metalness:.7}),TX,4.0,TZ),cyl(1.2,0.25,HORN,TX,4.15,TZ));
  [[-1,0],[1,0]].forEach(([s])=>g.add(cyl(0.12,0.3,M(0xaaaaaa,{metalness:.8}),TX,3.1,TZ+1.0+s*2.5)));
  reg(g,'panServo');
}
{ // U-bracket
  const g=grp(box(3.2,0.2,2.8,BRK,TX,4.38,TZ),box(3.2,3.2,0.2,BRK,TX,5.9,TZ-2.25),box(3.2,3.2,0.2,BRK,TX,5.9,TZ+2.35));
  reg(g,'uBracket');
}
{ // tilt servo: shaft along +z, at height 6.4
  const g=grp(box(4.0,2.0,3.8,BLK,TX,6.4,TZ),box(5.6,2.0,0.25,BLK,TX,6.4,TZ+1.0),cyl(1.0,0.25,HORN,TX,6.4,TZ+2.15,'z'));
  reg(g,'tiltServo');
}
{ // L-bracket
  const g=grp(box(2.4,3.6,0.2,BRK,TX,8.0,TZ+2.6),box(2.4,0.2,3.6,BRK,TX,9.8,TZ+0.9));
  reg(g,'lBracket');
}
const GZ=TZ+0.9, GY=11.0;
{ // revolver, barrel pointing −x
  const gm=M(0x232323,{roughness:.35,metalness:.35});
  const frame=box(4.6,2.4,1.3,gm,TX-0.6,GY,GZ);
  const drum=cyl(1.05,2.1,M(0x2e2e2e,{roughness:.3,metalness:.5}),TX-1.9,GY+0.1,GZ,'x');
  const barrel=cyl(0.42,8.5,gm,TX-7.2,GY+0.6,GZ,'x');
  const rib=box(8.5,0.35,0.35,gm,TX-7.2,GY+1.05,GZ);
  const under=cyl(0.34,6.5,gm,TX-6.2,GY-0.1,GZ,'x');
  const grip=box(1.6,4.2,1.25,M(0x2a2622,{roughness:.8}),TX+2.4,GY-1.9,GZ);grip.rotation.z=-0.38;
  const hammer=box(0.4,0.8,0.35,gm,TX+1.6,GY+1.4,GZ);hammer.rotation.z=-0.5;
  const guard=new THREE.Mesh(new THREE.TorusGeometry(0.6,0.1,8,20,Math.PI),gm);guard.position.set(TX+0.4,GY-1.2,GZ);guard.rotation.z=Math.PI;
  const front=box(0.3,0.5,0.25,gm,TX-11.2,GY+1.2,GZ);
  reg(grp(frame,drum,barrel,rib,under,grip,hammer,guard,front),'gun');
}
{ // webcam, upside down on top, ~10° up
  const w=new THREE.Group();
  const body=box(2.4,2.9,7.1,M(0x1b1b1b,{roughness:.35}),0,0,0);
  const lens=cyl(0.75,0.3,M(0xcfd3d6,{metalness:.9,roughness:.2}),-1.25,0,0,'x');const glass=cyl(0.5,0.32,M(0x0a0a20,{roughness:.05,metalness:.5}),-1.27,0,0,'x');
  const led=cyl(0.12,0.3,M(0x3355ff,{emissive:0x1122aa}),-1.22,0.2,2.3,'x');
  const clip=box(2.0,1.0,2.0,M(0x222222),0.3,1.9,0);
  w.add(body,lens,glass,led,clip);w.position.set(TX-3.0,GY+3.6,GZ);w.rotation.z=-0.17;
  reg(w,'webcam');
  const c=new THREE.Group();const wc=tube([V(TX-1.6,GY+3.4,GZ),V(TX+0.5,GY+3.0,GZ),V(TX+2.5,GY,GZ-1.5),V(TX+3.5,4,GZ-4),V(TX+2,0.4,-10),V(TX-1,0.3,-16),V(TX-3,0.5,-19),V(TX-6,-1.5,-24)],0.16,M(0x0e0e0e,{roughness:.5}));c.add(wc.mesh);WP.webcamUsb=wc.curve.getSpacedPoints(50);
  reg(c,'webcamUsb');
}
{ // laser under the barrel near the muzzle + beam
  const g=grp(cyl(0.32,2.2,M(0xc9a646,{metalness:.8,roughness:.3}),TX-10.2,GY-0.75,GZ,'x'));
  const dot=new THREE.Mesh(new THREE.SphereGeometry(0.2,16,10),M(0xff1030,{emissive:0xff0020,emissiveIntensity:1.5}));dot.position.set(TX-11.35,GY-0.75,GZ);g.add(dot);
  const beam=cyl(0.04,30,new THREE.MeshBasicMaterial({color:0xff2040,transparent:true,opacity:.45}),TX-26.3,GY-0.75,GZ,'x');beam.castShadow=false;g.add(beam);
  reg(g,'laser');
}

/* ================= confirmed wires ================= */
const RED=0xd81e1e,BRN=0x6b3a1f,ORG=0xff7417,GRY=0x8e959b,YEL=0xf2c200,BLKW=0x1a1a1a,WHT=0xf2f2f2,PUR=0x7a3fc4,BLU=0x2446d8;
jumper('w5v',RED,P5V,hole('Lp',2),[[pwrX-0.6,2.9,pwrZ(4)],[5.4,2.6,-10.6],[6.0,2.4,-8.4],[7.6,2.5,rowZ(2)]]);
jumper('wgnd',BRN,PGND,hole('Lm',0),[[pwrX-0.9,3.3,pwrZ(5)],[5.0,3.1,-10.4],[5.6,2.8,-8.7],[7.4,2.6,rowZ(0)]]);
jumper('wD9',ORG,pin('9'),hole('A',29),[[digX+0.7,3.0,dupZ(8)],[13.25,2.9,-9],[13.2,2.6,-2.5],[12.3,2.6,rowZ(29)]]);
jumper('wD10',GRY,pin('10'),hole('A',31),[[digX+1.0,3.5,dupZ(7)],[13.55,3.3,-9],[13.5,3.0,-2],[12.4,2.8,rowZ(31)]]);
jumper('wD7',ORG,pin('7'),hole('A',14),[[digX+0.6,2.6,dloZ(0)],[12.9,2.5,-8],[12.4,2.3,rowZ(14)]]);
jumper('wY1',YEL,hole('E',29),[SPM[0]+0.45,SPM[1],SPM[2]],[[10.3,2.4,rowZ(29)],[7.4,2.2,1.0],[5.0,1.2,3.0],[4.2,0.4,3.5]],{hb:false});
jumper('wY2',YEL,hole('E',31),[PLUG[0]+0.45,0.3,PLUG[2]-0.25],[[10.6,2.3,rowZ(31)+0.4],[10.6,1.7,5],[10.3,1.0,7.5],[9.9,0.4,PLUG[2]-0.25]],{hb:false});
jumper('wRelVcc',RED,hole('Lp',3),RPIN.VCC,[[7.4,2.4,rowZ(3)],[5.6,1.9,-4.5],[5.35,0.9,5.2],[5.35,0.42,7.0],[5.6,0.45,8.5],[6.3,1.3,RZ-0.6],[7.8,2.3,RZ-0.25]]);
const JIN=V(4.75,0.36,7.0),JGND=V(5.05,0.36,7.0);
jumper('wRelIn',GRY,hole('I',15),[JIN.x,JIN.y,JIN.z-0.2],[[8.4,2.5,rowZ(15)],[5.0,2.0,-2.6],[4.75,0.9,5.3]],{hb:false,key:'relInGrey'});
jumper('wRelIn',BRN,[JIN.x,JIN.y,JIN.z+0.2],RPIN.IN,[[4.85,0.42,8.4],[6.4,1.2,RZ+0.6],[7.8,2.3,RZ+0.25]],{ha:false,key:'relInBrown'});
jumper('wPlugRed',RED,[PLUG[0]+0.45,0.3,PLUG[2]],hole('Lp',57),[[9.9,0.6,PLUG[2]+0.1],[9.6,1.6,7.4],[8.6,2.4,rowZ(57)]],{ha:false});
jumper('wPlugPurple',PUR,[PLUG[0]+0.45,0.3,PLUG[2]+0.25],hole('Lm',58),[[10.1,0.6,PLUG[2]+0.5],[9.4,1.9,7.6],[8.3,2.4,rowZ(58)]],{ha:false});
jumper('wBattP',WHT,[6.1,0.25,12.5],hole('Lp',59),[[6.8,0.5,11.4],[7.3,1.5,9.0],[7.9,2.4,rowZ(59)]],{ha:false});
jumper('wBattN',BLKW,[5.5,0.25,13.3],hole('Lm',60),[[6.2,0.5,11.8],[6.9,1.6,9.2],[7.6,2.4,rowZ(60)]],{ha:false});
{ const g=new THREE.Group();const rm=M(RED,{roughness:.45});
  const a=tube([V(12.6,1.0,15.2),V(12.6,0.5,14.2),V(12.4,0.5,13.6)],0.05,rm),b=tube([V(12.4,0.5,13.0),V(11,0.25,12.2),V(8,0.25,12.3),V(6.1,0.25,12.5)],0.05,rm);
  g.add(a.mesh,b.mesh);WP.battRed=a.curve.getSpacedPoints(16);WP.switchOut=b.curve.getSpacedPoints(30);
  reg(g,'wSwitchRed');
  const k=tube([V(6.0,1.0,17.2),V(4.8,0.3,16.0),V(4.5,0.25,14.2),V(5.5,0.25,13.3)],0.05,M(BLKW));WP.battLeadN=k.curve.getSpacedPoints(30);
  reg(grp(k.mesh),'wBattN'); }
// servo cables (brown / red / orange)
ribbon('cablePan',[[TX+1.0,0.4,TZ+3.0],[TX+3,0.15,TZ+5.0],[-1.5,0.15,4.6],[SPM[0]-0.45,0.25,SPM[2]]],[BRN,RED,ORG]);
ribbon('cableTilt',[[TX+2.0,6.4,TZ-1.9],[TX+2.6,4.5,TZ-2.6],[TX+2.8,1.0,TZ-1.5],[TX+4.2,0.15,TZ+6.5],[0,0.15,8.9],[5,0.15,8.9],[7.6,0.2,8.15],[PLUG[0]-0.45,0.3,PLUG[2]]],[BRN,RED,ORG]);

/* ================= wires confirmed by the videos ================= */
// Servo-M: white (+) with a slack loop near the top-left, brown (−) down the left side
jumper('wMpos',WHT,[SPM[0]+0.45,SPM[1],SPM[2]-0.25],hole('Lp',55),[[4.4,0.6,2.6],[5.6,2.2,-3.0],[6.3,3.4,-5.5],[6.6,2.6,-3.5],[5.9,1.2,1.0],[6.2,1.0,4.5],[7.2,2.2,rowZ(55)]],{ha:false});
jumper('wMgnd',BRN,[SPM[0]+0.45,SPM[1],SPM[2]+0.25],hole('Lm',54),[[4.6,0.6,3.9],[6.2,1.4,3.6],[6.8,1.6,5.2],[7.3,2.2,rowZ(54)]],{ha:false});
// Relay GND: blue from the − rail to a joint, then white to the relay
jumper('wRelGnd',BLU,hole('Lm',33),[JGND.x,JGND.y,JGND.z-0.2],[[7.2,2.4,rowZ(33)],[5.6,2.0,1.0],[5.05,0.9,5.3]],{hb:false,key:'relGndBlue'});
jumper('wRelGnd',WHT,[JGND.x,JGND.y,JGND.z+0.2],RPIN.GND,[[5.2,0.42,8.4],[6.4,1.2,RZ],[7.8,2.2,RZ]],{ha:false,key:'relGndWhite'});
{ // the small taped bundle where the relay wires meet (blue→white, grey→brown, red passes through)
  const tape=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,1.0,20),M(0xf3f1ea,{roughness:.95,transparent:true,opacity:.55}));
  tape.rotation.x=Math.PI/2;tape.position.set(5.05,0.42,7.0);
  const j1=box(0.2,0.2,0.4,M(0x141414),JIN.x,JIN.y,JIN.z),j2=box(0.2,0.2,0.4,M(0x141414),JGND.x,JGND.y,JGND.z);
  reg(grp(tape),'relayBundle');reg(grp(j1),'wRelIn');reg(grp(j2),'wRelGnd'); }
// common-ground bridge: ONE black jumper across the row-30 split of the − rail
jumper('wBridge',BLKW,hole('Lm',28),hole('Lm',32),[[7.2,2.2,rowZ(28)],[5.4,2.6,rowZ(28)-0.6],[4.6,1.6,rowZ(30)],[5.4,2.4,rowZ(32)+0.6],[7.2,2.2,rowZ(32)]]);
// laser: thin pair from the laser to the splice, then orange (+) / brown (−) jumpers
{ const g=new THREE.Group();
  const path=[V(TX-9.0,GY-0.75,GZ),V(TX-5,GY-0.7,GZ+0.5),V(TX-1,GY-1.6,GZ+0.9),V(TX+1.5,8,GZ+2.9),V(TX+2,4,GZ+3.2),V(TX+3.5,0.3,GZ+3.6),V(-1.5,0.2,3.1),V(SPJ[0]-0.45,SPJ[1],SPJ[2])];
  const pk=tube(path,0.035,M(0xd88aa0)),wh=tube(path.map(p=>p.clone().add(V(0,0.08,0.09))),0.035,M(0xf0f0f0));
  g.add(pk.mesh,wh.mesh);WP.laserPink=pk.curve.getSpacedPoints(70);WP.laserWhite=wh.curve.getSpacedPoints(70);
  reg(g,'laserWires');
  jumper('laserWires',ORG,[SPJ[0]+0.45,SPJ[1],SPJ[2]-0.1],hole('Lp',22),[[2.5,1.2,1.8],[5.5,2.8,-1.5],[7.6,2.6,rowZ(22)]],{ha:false,key:'laserOrange'});
  jumper('laserWires',BRN,[SPJ[0]+0.45,SPJ[1],SPJ[2]+0.1],hole('Lm',26),[[2.8,1.4,2.4],[5.6,3.0,0],[7.3,2.6,rowZ(26)]],{ha:false,key:'laserBrown'});
}


/* ================= content + language ================= */
const T=window.VG;
const lang='en';
const U=()=>T.ui[lang];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const txt=(obj)=>obj?obj.en:null;

/* ================= which circuit button lights which part ================= */
const TAGS={arduino:['signal','fire','laser','ground'],usb:['signal'],battery:['power','ground'],switch:['power'],spliceBatt:['power','ground'],wBattP:['power'],wBattN:['power','ground'],wSwitchRed:['power'],
 panServo:['power','signal'],tiltServo:['power','signal'],laser:['laser'],resistor:['fire'],led:['fire'],plug:['power','signal'],spliceM:['power','signal'],spliceJ:['laser'],
 relay:['fire'],relayBundle:['fire','ground'],w5v:['fire','laser'],wgnd:['ground','fire','laser'],wD9:['signal'],wD10:['signal'],wY1:['signal'],wY2:['signal'],wD7:['fire'],
 wRelVcc:['fire'],wRelIn:['fire'],wRelGnd:['fire','ground'],wMpos:['power'],wMgnd:['power','ground'],wPlugRed:['power'],wPlugPurple:['power','ground'],
 cablePan:['power','signal'],cableTilt:['power','signal'],wBridge:['ground'],laserWires:['laser']};
const CONTEXT=['board','breadboard'];

/* ================= trace paths (always from the source: battery or Arduino) ================= */
const pts=(k,rev)=>{const p=(WP[k]||[]).map(v=>v.clone());return rev?p.reverse():p;};
const hp=(c,r)=>V(COL[c],BY+0.08,rowZ(r));
const rail=(c,r1,r2)=>{const a=[],st=r2>=r1?1:-1;for(let r=r1;r!==r2+st;r+=st){if(r!==30)a.push(hp(c,r));}return a;};
const row=(r,c1,c2)=>[hp(c1,r),hp(c2,r)];
const RES=[V(COL.E,BY+0.08,rowZ(14)),V(COL.E,BY+0.55,rowZ(14)),V(COL.G,BY+0.55,rowZ(15)),V(COL.G,BY+0.08,rowZ(15))];
const LEDP=[hp('G',15),hp('J',15),V(COL.J,BY+0.8,rowZ(15)),V((COL.J+COL.Lm)/2,BY+1.45,rowZ(15)),V(COL.Lm,BY+0.8,rowZ(15)),hp('Lm',15)];
const TR={
 panSig:{ids:['arduino','wD9','wY1','spliceM','cablePan','panServo'],legs:()=>[[pts('wD9'),row(29,'A','E')],[pts('wY1')],[pts('cablePan',1)]]},
 tiltSig:{ids:['arduino','wD10','wY2','plug','cableTilt','tiltServo'],legs:()=>[[pts('wD10'),row(31,'A','E')],[pts('wY2')],[pts('cableTilt',1)]]},
 fire:{ids:['arduino','wD7','resistor','led','wgnd'],legs:()=>[[pts('wD7'),row(14,'A','E')],[RES],[LEDP],[rail('Lm',15,0),pts('wgnd',1)]]},
 relayIn:{ids:['arduino','wD7','resistor','wRelIn','relayBundle','relay'],legs:()=>[[pts('wD7'),row(14,'A','E')],[RES],[row(15,'G','I'),pts('relInGrey')],[pts('relInBrown')]]},
 relayVcc:{ids:['arduino','w5v','wRelVcc','relayBundle','relay'],legs:()=>[[pts('w5v')],[rail('Lp',2,3),pts('wRelVcc')]]},
 relayGnd:{ids:['arduino','wgnd','wBridge','wRelGnd','relayBundle','relay'],legs:()=>[[pts('wgnd')],[rail('Lm',0,28),pts('wBridge')],[rail('Lm',32,33),pts('relGndBlue')],[pts('relGndWhite')]]},
 laserT:{ids:['arduino','w5v','laserWires','spliceJ','laser','wgnd','gun'],legs:()=>[[pts('w5v')],[rail('Lp',2,22),pts('laserOrange',1)],[pts('laserPink',1)],[pts('laserWhite')],[pts('laserBrown'),rail('Lm',26,0)],[pts('wgnd',1)]]},
 commonGnd:{ids:['arduino','wgnd','wBridge','wBattN','spliceBatt','battery'],legs:()=>[[pts('wgnd')],[rail('Lm',0,28),pts('wBridge')],[rail('Lm',32,60),pts('wBattN',1),pts('battLeadN',1)]]},
 panPwr:{ids:['battery','wSwitchRed','switch','spliceBatt','wBattP','wMpos','spliceM','cablePan','panServo'],legs:()=>[[pts('battRed')],[pts('switchOut'),pts('wBattP')],[rail('Lp',59,55),pts('wMpos',1)],[pts('cablePan',1)]]},
 panGnd:{ids:['battery','wBattN','spliceBatt','wMgnd','spliceM','cablePan','panServo'],legs:()=>[[pts('battLeadN'),pts('wBattN')],[rail('Lm',60,54),pts('wMgnd',1)],[pts('cablePan',1)]]},
 tiltPwr:{ids:['battery','wSwitchRed','switch','spliceBatt','wBattP','wPlugRed','plug','cableTilt','tiltServo'],legs:()=>[[pts('battRed')],[pts('switchOut'),pts('wBattP')],[rail('Lp',59,57),pts('wPlugRed',1)],[pts('cableTilt',1)]]},
 tiltGnd:{ids:['battery','wBattN','spliceBatt','wPlugPurple','plug','cableTilt','tiltServo'],legs:()=>[[pts('battLeadN'),pts('wBattN')],[rail('Lm',60,58),pts('wPlugPurple',1)],[pts('cableTilt',1)]]},
 usbT:{ids:['usb','arduino'],legs:()=>[[pts('usb',1)]]},
 camT:{ids:['webcamUsb','webcam','gun'],legs:()=>[[pts('webcamUsb',1)]]}
};
/* tapping a wire starts this trace */
const PRIM={wD9:'panSig',wY1:'panSig',cablePan:'panSig',wD10:'tiltSig',wY2:'tiltSig',cableTilt:'tiltSig',wD7:'fire',wRelIn:'relayIn',wRelVcc:'relayVcc',w5v:'relayVcc',
 wgnd:'commonGnd',wBridge:'commonGnd',wBattN:'commonGnd',wRelGnd:'relayGnd',laserWires:'laserT',wSwitchRed:'panPwr',wBattP:'panPwr',wMpos:'panPwr',wPlugRed:'tiltPwr',
 wMgnd:'panGnd',wPlugPurple:'tiltGnd',usb:'usbT',webcamUsb:'camT'};

/* a polyline measured by length, so the moving dot travels at an even speed */
class Poly extends THREE.Curve{
  constructor(p){super();this.p=p;this.c=[0];for(let i=1;i<p.length;i++)this.c.push(this.c[i-1]+p[i].distanceTo(p[i-1]));this.L=this.c[this.c.length-1]||1;}
  at(d,o){o=o||new THREE.Vector3();d=Math.max(0,Math.min(this.L,d));let lo=0,hi=this.c.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(this.c[m]<=d)lo=m;else hi=m;}const sg=(this.c[hi]-this.c[lo])||1;return o.copy(this.p[lo]).lerp(this.p[hi],(d-this.c[lo])/sg);}
  getPoint(t,o){return this.at(t*this.L,o);}
}
const BUILT={};
function buildTrace(id){
  if(BUILT[id])return BUILT[id];
  const all=[],S=[0];
  TR[id].legs().forEach(leg=>{leg.forEach(piece=>piece.forEach(p=>{const l=all[all.length-1];if(!l||l.distanceTo(p)>1e-3)all.push(p);}));S.push(null);S[S.length-1]=all.length;});
  const curve=new Poly(all);const D=S.map(i=>curve.c[Math.max(0,Math.min(all.length-1,i-1))]);D[0]=0;
  return BUILT[id]={curve,D};
}

/* ================= trace visuals ================= */
function haloTex(){return tex(128,128,(g)=>{const r=g.createRadialGradient(64,64,4,64,64,62);r.addColorStop(0,'rgba(255,240,150,1)');r.addColorStop(.35,'rgba(255,190,40,.7)');r.addColorStop(1,'rgba(255,170,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);});}
const dot=new THREE.Group();
{const core=new THREE.Mesh(new THREE.SphereGeometry(0.26,18,12),new THREE.MeshBasicMaterial({color:0xfff6c8,depthTest:false}));core.renderOrder=31;
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:haloTex(),depthTest:false,transparent:true}));halo.scale.set(1.9,1.9,1);halo.renderOrder=30;dot.add(core,halo);dot.visible=false;scene.add(dot);}
const markers=new THREE.Group();scene.add(markers);
function numTex(n,on){return tex(96,96,(g)=>{g.fillStyle=on?'#ff8a00':'#ffffff';g.beginPath();g.arc(48,48,40,0,7);g.fill();g.lineWidth=7;g.strokeStyle='#111';g.stroke();g.fillStyle=on?'#fff':'#111';g.font='bold 46px Inter,Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(String(n),48,51);});}
function clearTraceVisual(){while(markers.children.length){const m=markers.children.pop();m.material.map.dispose();m.material.dispose();}dot.visible=false;}
function drawTraceVisual(b,k){
  clearTraceVisual();
  b.D.forEach((d,i)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:numTex(i+1,i===k),depthTest:false,transparent:true}));s.scale.set(0.8,0.8,1);b.curve.at(d,s.position);s.position.y+=0.75;s.renderOrder=29;markers.add(s);});
}
function markStop(k){markers.children.forEach((s,i)=>{s.material.map.dispose();s.material.map=numTex(i+1,i===k);s.material.needsUpdate=true;});}
function setProgress(curve,d){curve.at(d,dot.position);dot.visible=true;}

/* ================= fading everything except what matters ================= */
function shade(fn){
  Object.keys(parts).forEach(id=>{const op=fn(id);
    parts[id].forEach(o=>o.traverse(m=>{if((m.isMesh||m.isSprite)&&m.material){(Array.isArray(m.material)?m.material:[m.material]).forEach(mt=>{const u=mt.userData;if(u.base===undefined){u.base=mt.transparent?mt.opacity:1;u.tr=mt.transparent;}mt.transparent=u.tr||op<1;mt.opacity=Math.min(u.base,op);mt.depthWrite=op>=1&&u.base>=1;mt.needsUpdate=true;});}}));
  });
}
const shadeAll=()=>shade(()=>1);
const shadeSet=ids=>shade(id=>ids.includes(id)?1:(CONTEXT.includes(id)?0.35:0.08));
function applyFilter(f){
  endModes();
  if(f==='all')shadeAll();else shade(id=>(TAGS[id]||[]).includes(f)?1:(CONTEXT.includes(id)||id==='arduino'?0.35:0.07));
  document.querySelectorAll('#chips button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.f===f));
}

/* ================= camera ================= */
const VIEWS={home:[[30,32,38],[0,3,0]],top:[[0.01,62,0.5],[0,0,0]],elec:[[1,26,16],[9.5,0,-1]],turret:[[-30,18,26],[-10,8,0]]};
let anim=null;
function go(v){const [p,t]=VIEWS[v];anim={p0:cam.position.clone(),t0:controls.target.clone(),p1:V(...p),t1:V(...t),k:0};}
const card=document.getElementById('card'),body=document.getElementById('cardBody');
function cardSpace(){const wide=canvas.clientWidth>640;return {w:wide&&card.classList.contains('on')?card.offsetWidth+28:0,h:!wide&&card.classList.contains('on')?card.offsetHeight+8:0};}
function focusBox(bb,mode){
  if(bb.isEmpty())return;
  const c=bb.getCenter(new THREE.Vector3()),sz=bb.getSize(new THREE.Vector3());
  const t=Math.tan(cam.fov*Math.PI/360),asp=Math.max(0.4,cam.aspect),sp=cardSpace();
  const uw=Math.max(0.35,1-sp.w/canvas.clientWidth),uh=Math.max(0.35,1-sp.h/canvas.clientHeight);
  const fit=Math.max(sz.z/(2*t*uh),sz.x/(2*t*asp*uw),2.2)*1.25;
  let p;
  if(mode==='angle'){const d=Math.max(fit*1.2,5);p=c.clone().add(V(d*0.45,d*0.75,d*0.6));}
  else p=c.clone().add(V(0,sz.y/2+fit,0.02*fit));
  if(sp.w){const visW=2*fit*t*cam.aspect,sh=visW*(sp.w/canvas.clientWidth)/2;c.x+=sh;p.x+=sh;}
  else if(sp.h){const visH=2*fit*t,sh=visH*(sp.h/canvas.clientHeight)/2;c.z+=sh;p.z+=sh;}
  anim={p0:cam.position.clone(),t0:controls.target.clone(),p1:p,t1:c,k:0};
}
const partBox=id=>{const bb=new THREE.Box3();(parts[id]||[]).forEach(o=>bb.expandByObject(o));return bb;};
const selBox=new THREE.Box3Helper(new THREE.Box3(),0xffc400);selBox.visible=false;selBox.material.depthTest=false;selBox.renderOrder=20;scene.add(selBox);
function outline(id){const bb=partBox(id);if(bb.isEmpty()){selBox.visible=false;return;}bb.expandByScalar(0.15);selBox.box.copy(bb);selBox.visible=true;}

/* ================= modes: part card · trace · tour ================= */
let mode=null,cur=null,tr=null,tourI=0;
function endModes(){clearTraceVisual();tr=null;selBox.visible=false;mode=null;cur=null;card.classList.remove('on');}
const fieldsHtml=d=>'<dl>'+T.fields[lang].map(([k,l])=>d[k]?`<dt>${esc(l)}</dt><dd>${esc(d[k])}</dd>`:'').join('')+'</dl>';
const tracesWith=id=>Object.keys(TR).filter(t=>TR[t].ids.includes(id));
const traceBtns=list=>list.map(t=>`<button class="lnk" data-t="${t}">${esc(txt(T.traces[t]).name)}</button>`).join('');

function showPart(id,keepCam){
  endModes();mode='part';cur=id;shadeAll();outline(id);renderCard();if(!keepCam)focusBox(partBox(id),'top');
}
function startTrace(id,from){
  endModes();mode='trace';cur={id,from};shadeAll();
  const b=buildTrace(id);tr={id,b,k:0,d:0,move:null};drawTraceVisual(b,0);setProgress(b.curve,0);renderCard();
  const p0=b.curve.at(0);const off=V(7,12,10).normalize().multiplyScalar(Math.max(20,Math.min(30,b.curve.L*0.6)));
  tr.off=off;anim={p0:cam.position.clone(),t0:controls.target.clone(),p1:p0.clone().add(off),t1:p0.clone(),k:0};
}
function stepTrace(k){
  if(!tr)return;k=Math.max(0,Math.min(tr.b.D.length-1,k));
  const o=cam.position.clone().sub(controls.target);const L=o.length();tr.off=o.setLength(Math.max(10,Math.min(45,L)));
  tr.move={from:tr.d,to:tr.b.D[k],t:0,dur:reduce?0:Math.min(3200,Math.max(700,Math.abs(tr.b.D[k]-tr.d)*160))};
  tr.k=k;markStop(k);renderCard();
}
function startTour(i){
  endModes();mode='tour';tourI=Math.max(0,Math.min(T.tour.length-1,i));const s=T.tour[tourI];renderCard();
  if(s.view){shadeAll();go(s.view);}
  else if(s.part){shadeAll();outline(s.part);focusBox(partBox(s.part),'angle');}
  else if(s.trace){shadeAll();const b=buildTrace(s.trace);drawTraceVisual(b,-1);
    const bb=new THREE.Box3().setFromPoints(b.curve.p);focusBox(bb,'angle');}
}

function renderCard(){
  const u=U();let h='';
  if(mode==='part'){
    const d=txt(T.parts[cur]);if(!d){card.classList.remove('on');return;}
    const conns=tracesWith(cur);
    h=`<h2>${esc(d.name)}</h2>`+fieldsHtml(d)+
      (conns.length?`<h3>${esc(u.connected)}</h3><div class="lnks">${traceBtns(conns)}</div>`:'')+
      `<div class="acts"><button data-a="top">${esc(u.closeTop)}</button><button data-a="angle">${esc(u.closeAngle)}</button><button data-a="home">${esc(u.whole)}</button></div>`;
  }else if(mode==='trace'){
    const d=txt(T.traces[tr.id]),n=d.stops.length,k=tr.k,st=d.stops[k],last=k===n-1;
    const also=cur.from?tracesWith(cur.from).filter(t=>t!==tr.id):[];
    const F=Object.fromEntries(T.fields[lang]);
    const rest=['what','does','wrong','picture','viva'].map(f=>d[f]?`<dt>${esc(F[f])}</dt><dd>${esc(d[f])}</dd>`:'').join('');
    h=`<h2>${esc(d.name)}</h2>
      <p class="route">${esc(d.conn)}</p>
      <div class="why"><h3>${esc(F.whyHere)}</h3><p>${esc(d.whyHere)}</p><h3>${esc(F.whyNot)}</h3><p>${esc(d.whyNot)}</p></div>
      <div class="prog" aria-label="${esc(u.stop)} ${k+1} ${esc(u.of)} ${n}">${d.stops.map((s,i)=>`<span class="${i<k?'done':i===k?'now':''}"></span>`).join('')}<b>${esc(u.stop)} ${k+1} ${esc(u.of)} ${n}</b></div>
      <div class="stop"><h3>${k+1}. ${esc(st[0])}</h3><p>${esc(st[1])}</p></div>
      <div class="nav"><button data-s="prev" ${k===0?'disabled':''}>${esc(u.prev)}</button><button class="pri" data-s="next" ${last?'disabled':''}>${esc(last?u.end:u.next)}</button></div>
      <dl>${rest}</dl>`+
      (also.length?`<h3>${esc(u.alsoIn)}</h3><div class="lnks">${traceBtns(also)}</div>`:'')+
      `<div class="acts"><button data-s="replay">${esc(u.replay)}</button><button data-a="home">${esc(u.whole)}</button></div>`;
  }else if(mode==='tour'){
    const s=T.tour[tourI],tt=s.en,N=T.tour.length;
    const open=s.part?`<button class="lnk" data-p="${s.part}">${esc(txt(T.parts[s.part]).name)}</button>`:s.trace?`<button class="lnk" data-t="${s.trace}">${esc(u.trace)}: ${esc(txt(T.traces[s.trace]).name)}</button>`:'';
    h=`<div class="prog">${T.tour.map((x,i)=>`<span class="${i<tourI?'done':i===tourI?'now':''}"></span>`).join('')}<b>${esc(u.step)} ${tourI+1} ${esc(u.of)} ${N}</b></div>
      <h2>${esc(tt[0])}</h2><p class="lead">${esc(tt[1])}</p>`+(open?`<div class="lnks">${open}</div>`:'')+
      `<div class="nav"><button data-g="back" ${tourI===0?'disabled':''}>${esc(u.tourBack)}</button><button class="pri" data-g="next" ${tourI===N-1?'disabled':''}>${esc(u.tourNext)}</button></div>
      <div class="acts"><button data-g="exit">${esc(u.tourExit)}</button></div>`;
  }else{card.classList.remove('on');return;}
  body.innerHTML=h;card.classList.add('on');card.scrollTop=0;
}
card.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.id==='x'){endModes();shadeAll();return;}
  const a=b.dataset;
  if(a.a){if(a.a==='home'){go('home');}else if(mode==='part')focusBox(partBox(cur),a.a);}
  else if(a.t)startTrace(a.t);
  else if(a.p)showPart(a.p);
  else if(a.s){if(a.s==='next')stepTrace(tr.k+1);else if(a.s==='prev')stepTrace(tr.k-1);else if(a.s==='replay'){stepTrace(0);}}
  else if(a.g){if(a.g==='next')startTour(tourI+1);else if(a.g==='back')startTour(tourI-1);else{endModes();shadeAll();go('home');}}
});

/* ================= tapping the model ================= */
const ray=new THREE.Raycaster(),ptr=new THREE.Vector2();let down=null;
canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
canvas.addEventListener('pointerup',e=>{
  if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return;
  const r=canvas.getBoundingClientRect();ptr.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
  ray.setFromCamera(ptr,cam);
  const hits=ray.intersectObjects(pick,false).filter(h=>{const m=[].concat(h.object.material)[0];return h.object.visible&&(!m.transparent||m.opacity>0.3);});
  if(!hits.length)return;
  const id=hits[0].object.userData.id;
  if(PRIM[id])startTrace(PRIM[id],id);else if(T.parts[id])showPart(id);
});

/* ================= header: views, chips, tour, language, search ================= */
document.querySelector('.views').addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)go(b.dataset.v);});
document.getElementById('chips').addEventListener('click',e=>{const b=e.target.closest('button');if(b)applyFilter(b.dataset.f);});
document.getElementById('tourBtn').addEventListener('click',()=>startTour(0));
function paintUI(){
  const u=U();
  document.querySelectorAll('[data-v]').forEach(b=>b.textContent=u.views[b.dataset.v]);
  document.querySelectorAll('#chips button').forEach(b=>{const sw=b.querySelector('.sw');b.textContent=u.chips[b.dataset.f];if(sw)b.prepend(sw);});
  document.getElementById('tourBtn').textContent=u.tour;
  document.getElementById('q').placeholder=u.search;document.getElementById('hint').textContent=u.hint;
}
const q=document.getElementById('q'),res=document.getElementById('res');
const INDEX=[...Object.keys(T.parts).map(id=>({k:'part',id})),...Object.keys(T.traces).map(id=>({k:'trace',id}))].map(x=>{
  const src=x.k==='part'?T.parts[x.id]:T.traces[x.id];
  return Object.assign(x,{hay:[x.id,src.en.name,src.en.conn,src.en.what,x.k==='part'?(tracesWith(x.id).length?'':''):''].join(' ').toLowerCase()});});
function search(){
  const words=q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if(!words.length){res.hidden=true;return;}
  const hit=INDEX.map(x=>{const nm=txt(x.k==='part'?T.parts[x.id]:T.traces[x.id]).name.toLowerCase();let sc=0;for(const w of words){if(nm.includes(w))sc+=3;else if(x.hay.includes(w))sc+=1;else return null;}return {x,sc};}).filter(Boolean).sort((a,b)=>b.sc-a.sc).slice(0,8);
  const u=U();
  res.innerHTML=hit.length?hit.map(({x})=>`<button data-k="${x.k}" data-id="${x.id}"><small>${esc(x.k==='part'?u.part:u.trace)}</small>${esc(txt(x.k==='part'?T.parts[x.id]:T.traces[x.id]).name)}</button>`).join(''):`<p>${esc(u.noResults)}</p>`;
  res.hidden=false;
}
function pickRes(b){res.hidden=true;q.value='';q.blur();if(b.dataset.k==='part')showPart(b.dataset.id);else startTrace(b.dataset.id);}
q.addEventListener('input',search);q.addEventListener('focus',search);
q.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=res.querySelector('button');if(b)pickRes(b);}if(e.key==='Escape'){res.hidden=true;q.blur();}});
res.addEventListener('mousedown',e=>{const b=e.target.closest('button');if(b){e.preventDefault();pickRes(b);}});
q.addEventListener('blur',()=>setTimeout(()=>{res.hidden=true;},150));

/* ================= start + render loop ================= */
cam.position.set(...VIEWS.home[0]);controls.target.set(...VIEWS.home[1]);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
scene.background=new THREE.Color(0xd5dbe0);
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
const ro=new ResizeObserver(resize);ro.observe(canvas);resize();
paintUI();shadeAll();
let last=performance.now();
function loop(now){
  requestAnimationFrame(loop);now=now||performance.now();const dt=Math.min(100,now-last);last=now;
  if(tr&&tr.move){const m=tr.move;m.t+=dt;const k=m.dur?Math.min(1,m.t/m.dur):1,s=k*k*(3-2*k);tr.d=m.from+(m.to-m.from)*s;setProgress(tr.b.curve,tr.d);
    controls.target.copy(dot.position);cam.position.copy(dot.position).add(tr.off);if(k>=1)tr.move=null;anim=null;}
  else if(anim){anim.k=reduce?1:Math.min(1,anim.k+dt/700);const s=anim.k*anim.k*(3-2*anim.k);cam.position.lerpVectors(anim.p0,anim.p1,s);controls.target.lerpVectors(anim.t0,anim.t1,s);if(anim.k>=1)anim=null;}
  if(dot.visible)dot.children[1].scale.setScalar(1.7+0.25*Math.sin(now/180));
  controls.update();renderer.render(scene,cam);
}
loop();

}
