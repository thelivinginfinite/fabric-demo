import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const styles = ['Ponytail', 'High bun', 'Long braid', 'Bob']
export const colors = {Silver:'#bac0ce', Black:'#24232b', Chestnut:'#623726', Copper:'#ac4f2e', Blonde:'#dfb979'}
export const tones = {
  Fair: ['#f3c5aa', 2.03,2.81,3.89],
  Light: ['#e2a784', 1.76,2.07,2.45],
  Golden: ['#cf8f61', 1.54,1.61,1.42],
  Tan: ['#b57551', 1.28,1.25,1.18],
  Original: ['#94593b', 1,1,1],
  Deep: ['#633824', .54,.48,.5],
  Ebony: ['#42251e', .29,.27,.33]
}
export const defaults = {style:0, color:'Silver', tone:'Original'}
export const look = {...defaults}

// Sweep tapered locks around the scalp in head-local coordinates.
function lock(points,width,flat=1){
  const path = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  const geo = new T.TubeGeometry(path,36,1,16)
  const pos=geo.attributes.position
  for(let i=0;i<=36;i++){
    const t=i/36, center=path.getPointAt(t)
    for(let j=0;j<=16;j++){
      const a=j*Math.PI/8
      const r=width*(1-.96*t**5)*(1+.045*Math.cos(6*a))
      const p=center.clone().addScaledVector(geo.normals[i],r*Math.cos(a))
        .addScaledVector(geo.binormals[i],flat*r*Math.sin(a))
      pos.setXYZ(i*17+j,p.x,p.y,p.z)
    }
  }
  geo.computeVertexNormals()
  return geo
}
function buildStyle(id){
  const strands=[]
  if(id===1){
    for(let j=0;j<10;j++){
      const points=[]
      for(let i=0;i<=22;i++){
        const a=2*Math.PI*i/22, b=j*Math.PI/5+a*.45
        const r=.036+.014*Math.cos(a)
        points.push([r*Math.cos(b),.182+r*Math.sin(b),-.112+.038*Math.sin(a)])
      }
      strands.push(lock(points,.019))
    }
  }else if(id===2){
    for(let j=0;j<3;j++){
      const points=[]
      for(let i=0;i<=52;i++){
        const t=i/52, a=t*7*Math.PI+j*2*Math.PI/3
        points.push([.021*Math.sin(a)*(1-t*.46),.147-.376*t,
          -.109-.081*Math.sin(t*1.62)+.012*Math.sin(2*a)])
      }
      strands.push(lock(points,.017))
    }
  }else{
    for(let j=-15;j<=15;j++){
      const a=j*.14,x=Math.sin(a),z=-Math.cos(a)
      strands.push(lock([[.01*x,.21,.022*z],[.061*x,.203,.081*z],
        [.083*x,.143,.144*z],[.089*x,.063,.126*z],
        [.09*x,-.015,.112*z],[.077*x,-.048-.029*Math.abs(x)+.01*Math.sin(j*4),.093*z]],.021,.78))
    }
    for(const s of [-1,1])for(let j=0;j<7;j++){
      const u=j/6
      strands.push(lock([[.018,.216,.013],[.018+s*.022*u,.211,.066],
        [s*(.027+.04*u),.176,.108-.048*u],[s*(.055+.024*u),.138,.095-.052*u],
        [s*(.065+.012*u),.073-.112*u,.076-.022*u]],.014,.62))
    }
  }
  const geometry=mergeGeometries(strands)
  strands.forEach(g=>g.dispose())
  return geometry
}

export function fitAppearance(rig, uniforms){
  const hair=rig.meshes.Hair.geometry
  const full=hair.index
  // The first 2819 vertices of this packed hairstyle belong to the tail.
  const cap=Array.from(full.array).filter(i=>i>=2819)
  const material=new T.MeshStandardMaterial({roughness:.52,side:T.DoubleSide})
  const variants=[]
  let current=-1
  return ()=>{
    const {style,color,tone}=look
    uniforms.skinTint.value.fromArray(tones[tone],1)
    uniforms.hairTint.value.set(colors[color]).multiplyScalar(1/.51)
    if(color==='Silver')uniforms.hairTint.value.setRGB(1,1,1)
    material.color.set(colors[color]).multiplyScalar(.84)
    if(style===current)return
    current=style
    hair.setIndex(style?cap:full)
    if(style&&!variants[style]){
      const mesh=new T.Mesh(buildStyle(style),material)
      if(style!==3){
        const base=new T.Mesh(new T.SphereGeometry(.033,32,20),material)
        base.position.set(0,.154,-.112)
        base.scale.set(1,1.07,1)
        if(style===2){
          const clasp=new T.Mesh(new T.CylinderGeometry(.033,.038,.022,32),
            new T.MeshStandardMaterial({color:0x175560,roughness:.42}))
          clasp.position.set(0,.143,-.124)
          clasp.rotation.x=.36
          mesh.add(clasp)
        }
        mesh.add(base)
      }
      mesh.castShadow=true
      rig.bones.head.add(mesh)
      variants[style]=mesh
    }
    variants.forEach((mesh,id)=>mesh.visible=id===style)
  }
}
