const ROOT=require('path').join(__dirname,'../..')
const T=require('three'),fs=require('fs'),path=require('path'),{zipSync,strToU8}=require('fflate')
const out=process.argv[2]
const V2=(x,y)=>new T.Vector2(x,y)
const lathe=(p,n=72)=>{const g=new T.LatheGeometry(p.map(a=>V2(...a)),n);g.rotateX(Math.PI/2);return g}
const ext=(s,d,b=0.8)=>new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:24})
const poly=(f,n)=>{const s=new T.Shape();for(let i=0;i<n;i++){const[r,a]=f(i);s[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a))}s.closePath();return s}
const hole=(s,r,x=0,y=0)=>{const h=new T.Path();h.absarc(x,y,r,0,Math.PI*2,true);s.holes.push(h);return s}
const twist=(g,k)=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=z*k,q=1+.25*Math.sin(z/14);p.setXY(i,q*(x*Math.cos(a)-y*Math.sin(a)),q*(x*Math.sin(a)+y*Math.cos(a)))}return g}
const vase=(k,n,h)=>twist(new T.ExtrudeGeometry(poly(i=>[24+3*Math.cos(i/120*2*Math.PI*n),i/120*2*Math.PI],120),{depth:h,steps:60,bevelEnabled:false}),k)
const gear=n=>hole(poly(i=>[(i%4<2)?26:21,i/(n*4)*2*Math.PI],n*4),6)
const rr=(w,h,r)=>{const s=new T.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);return s}
const heart=()=>{const s=new T.Shape();s.moveTo(0,-20);s.bezierCurveTo(-30,0,-24,24,-10,22);s.bezierCurveTo(-4,21,0,16,0,12);s.bezierCurveTo(0,16,4,21,10,22);s.bezierCurveTo(24,24,30,0,0,-20);return s}
const stand=()=>{const s=new T.Shape();[[0,0],[70,0],[70,8],[62,8],[62,5],[40,5],[18,62],[12,60],[32,5],[0,5]].forEach((p,i)=>s[i?'lineTo':'moveTo'](...p));s.closePath();const g=ext(s,60,1);g.rotateX(Math.PI/2);return g}
const hook=()=>{const c=new T.CatmullRomCurve3([[0,0,60],[0,0,30],[0,2,10],[0,14,0],[0,26,8],[0,28,18]].map(p=>new T.Vector3(...p)));return new T.TubeGeometry(c,80,5,20)}
class Hx extends T.Curve{getPoint(t){const a=t*12*Math.PI;return new T.Vector3(18*Math.cos(a),18*Math.sin(a),t*60)}}
const box=(w,d)=>{const s=rr(w,d,4);s.holes.push(new T.Path(rr(w-3,d-3,3).getPoints(12)));return ext(s,42,0.3)}
const M={
 'Casa/jarron_espiral':vase(.022,9,95),'Casa/jarron_facetado':vase(.012,5,80),'Casa/gancho_pared':hook(),'Casa/maceta':lathe([[0,0],[24,0],[34,48],[37,48],[37,56],[31,56],[29,50],[21,5],[0,5]]),
 'Taller/engranaje_z18':ext(gear(18),10),'Taller/engranaje_z12':ext(gear(12),16),'Taller/muelle':new T.TubeGeometry(new Hx,400,2.6,14),'Taller/caja_gridfinity_2x1':box(83,41),'Taller/caja_gridfinity_1x1':box(41,41),'Taller/soporte_movil':stand(),'Taller/arandela_m8':ext(hole(poly(i=>[12,i/60*2*Math.PI],60),4.2),2,.2),'Taller/tuerca_m10':ext(hole(poly(i=>[11,i/6*2*Math.PI],6),5),8),
 'Juegos/peon_ajedrez':lathe([[0,0],[14,0],[14,4],[11,7],[7,12],[5,26],[8,29],[5,31],[8,35],[9.5,40],[8,45],[4,48],[0,49]]),'Juegos/dado_d20':new T.IcosahedronGeometry(16),'Juegos/dado_d12':new T.DodecahedronGeometry(16),'Juegos/dado_d8':new T.OctahedronGeometry(16),
 'Regalos/llavero_corazon':ext(hole(heart(),3,0,8),5),'Regalos/nudo':new T.TorusKnotGeometry(24,7,240,24),'Regalos/estrella':ext(poly(i=>[i%2?12:28,i/10*2*Math.PI+Math.PI/2],10),8,2),'Regalos/anillo':new T.TorusGeometry(10,2.4,28,90)}
function tri(g){const n=g.index?g.toNonIndexed():g;return n.attributes.position.array}
function stl(g){const a=tri(g),n=a.length/9,b=Buffer.alloc(84+50*n);b.writeUInt32LE(n,80);let o=84;for(let i=0;i<n;i++){o+=12;for(let k=0;k<9;k++){b.writeFloatLE(a[i*9+k],o);o+=4}o+=2}return b}
function obj(g){const a=tri(g);let s='';for(let i=0;i<a.length;i+=3)s+=`v ${a[i].toFixed(4)} ${a[i+1].toFixed(4)} ${a[i+2].toFixed(4)}\n`;for(let i=1;i<=a.length/3;i+=3)s+=`f ${i} ${i+1} ${i+2}\n`;return s}
function mf(g,info){const a=tri(g);let v='',t='';for(let i=0;i<a.length;i+=3)v+=`<vertex x="${a[i]}" y="${a[i+1]}" z="${a[i+2]}"/>`;for(let i=0;i<a.length/3;i+=3)t+=`<triangle v1="${i}" v2="${i+1}" v3="${i+2}"/>`
 const src=fs.readFileSync(ROOT+'/scripts/make-fixtures.cjs','utf8');const grab=n=>new RegExp('const '+n+' = `([\\s\\S]*?)`').exec(src)[1]
 const f={'[Content_Types].xml':strToU8(grab('CT')),'_rels/.rels':strToU8(grab('RELS')),'3D/3dmodel.model':strToU8(`<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>${v}</vertices><triangles>${t}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`)}
 if(info)f['Metadata/slice_info.config']=strToU8('<config>'+info.map(p=>`<plate><metadata key="prediction" value="${p.s}"/><metadata key="weight" value="${p.g}"/>${p.c.map(c=>`<filament type="${p.t||'PLA'}" color="${c}"/>`).join('')}</plate>`).join('')+'</config>');return Buffer.from(zipSync(f))}
const P={'Casa/jarron_espiral':[{s:15180,g:88,c:['#E4572E']}],'Casa/maceta':[{s:11400,g:64,c:['#5FA83B','#F2B632']}],'Taller/caja_gridfinity_2x1':[{s:7300,g:41,c:['#2F7FD1'],t:'PETG'}],'Regalos/llavero_corazon':[{s:1500,g:6.4,c:['#D3382F','#FFFFFF']}],'Regalos/nudo':[{s:21900,g:52,c:['#8E44EC']},{s:9800,g:31,c:['#F2B632']}],'Juegos/dado_d20':[{s:2700,g:9.1,c:['#1B1B1B','#C2F52F','#2F7FD1','#E4572E','#FFFFFF']}],'Juegos/peon_ajedrez':[{s:3900,g:12,c:['#1B1B1B']}],'Taller/soporte_movil':null}
const O=['Taller/muelle','Juegos/dado_d12','Taller/tuerca_m10']
let i=0;const keys=Object.keys(M)
for(const k of keys){const g=M[k],e=k in P?'3mf':O.includes(k)?'obj':'stl',f=path.join(out,k+'.'+e);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,e==='3mf'?mf(g,P[k]):e==='obj'?obj(g):stl(g));const t=Date.now()/1000-3600*5*(1+i++*i);fs.utimesSync(f,t,t)}
fs.writeFileSync(path.join(out,'Taller/pieza_cad.step'),'ISO-10303-21;\nEND-ISO-10303-21;')
fs.writeFileSync(path.join(out,'Taller/torre_calibracion.gcode'),'; estimated printing time (normal mode) = 1h 12m 5s\n; total filament used [g] = 18.4\n; filament_type = PETG\n')
const b=out+'_copia';fs.mkdirSync(b+'/viejos',{recursive:true})
fs.copyFileSync(out+'/Regalos/estrella.stl',b+'/estrella (1).stl');fs.copyFileSync(out+'/Regalos/estrella.stl',b+'/viejos/estrella_final.stl');fs.copyFileSync(out+'/Casa/jarron_facetado.stl',b+'/viejos/vase.stl')
fs.writeFileSync(b+'/roto.stl','no soy un stl')
