import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const options = {
  face: ['Original', 'Lyra · frost', 'Aster · amber', 'Vesper · violet'],
  hair: ['Silver ponytail', 'Moonlit bob', 'Ember braid', 'Midnight cascade'],
  armor: ['Sportswear', 'Ivory sentinel', 'Dusk knight', 'Jade lancer'],
  weapon: ['Unarmed', 'Sunsteel saber', 'Starfall staff', 'Twin crescents'],
}
export const appearance = {face:0, hair:0, armor:0, weapon:0}
const v = (...args)=>new T.Vector3(...args)
const metal = (color,metalness=.68)=>new T.MeshStandardMaterial({color,metalness,roughness:.31,side:T.DoubleSide})
const gold = metal(0xe6b468), silver = metal(0xb5cede), dark = metal(0x233045)
const crystal = new T.MeshStandardMaterial({color:0x61faff,emissive:0x007f99,flatShading:true})
const group = parent => {
  const g = new T.Group()
  parent.add(g)
  return g
}
function part(parent,geo,mat,x=0,y=0,z=0){
  const mesh=new T.Mesh(geo,mat)
  mesh.position.set(x,y,z)
  mesh.castShadow=true
  parent.add(mesh)
  return mesh
}
function jewel(parent,x,y,z,size){
  const gem=part(parent,new T.OctahedronGeometry(size),crystal,x,y,z)
  gem.scale.y=1.65
  return gem
}

// Each lock is swept along its own spline, with a tapered tip and a
// ridged elliptical section. Parallel transport keeps the ribbon untwisted.
function lock(parent,mat,points,width,flat=.58){
  const curve=new T.CatmullRomCurve3(points.map(p=>v(...p)))
  const geo=new T.TubeGeometry(curve,22,1,16)
  const pos=geo.attributes.position
  for(let i=0;i<=22;i++){
    const t=i/22, p=curve.getPointAt(t)
    const r=width*(.54+.52*Math.sin(t*Math.PI))*(1-t**3)+.00018
    for(let j=0;j<=16;j++){
      const a=j*Math.PI/8
      const offset=geo.normals[i].clone().multiplyScalar(Math.cos(a))
        .addScaledVector(geo.binormals[i],flat*Math.sin(a))
      const q=p.clone().addScaledVector(offset,r*(1+.075*Math.cos(6*a)))
      pos.setXYZ(i*17+j,q.x,q.y,q.z)
    }
  }
  geo.computeVertexNormals()
  part(parent,geo,mat)
}

function hairStyle(head,id){
  const root=group(head)
  const color=[0,0xc1c9e5,0x9b3926,0x221f40][id]
  const mats=[.65,1,1.36].map(k=>new T.MeshStandardMaterial({
    color:new T.Color(color).multiplyScalar(k),roughness:.48,side:T.DoubleSide
  }))
  const bob=id===1, braid=id===2
  for(let i=0;i<=26;i++){
    const theta=-2.14+i*4.28/26, x=Math.sin(theta),z=-Math.cos(theta)
    const length=braid?.046:bob?.06+.026*Math.abs(x):.30+.05*Math.cos(theta*3)
    const end=braid?.45:1.12
    lock(root,mats[i%3],[[x*.012,.15,z*.012],[x*.065,.144,z*.082],
      [x*.083,.071,z*.108],[x*.087,.018,z*.106],
      [x*.085*end,-length*.65,z*.098-.012],[x*.076*end,-length+.01*Math.sin(i*13),z*.09-.023]],
      braid?.019:.024,.74)
  }
  // Swept fringe with a side part and longer temple locks.
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      const u=i/6
      const tip=braid?.089-.18*u**4:bob?.058-.095*u**4:.061-.179*u**3
      const partX=braid?-.039:bob?.014:.003
      const sweep=braid?.022*(1-u):0
      lock(root,mats[i%3],[[partX,.138,-.03],[partX+s*.019*u,.16,.031],
        [s*(.014+.047*u)+partX*.3,.129,.098-.043*u],
        [s*(.026+.05*u)+sweep,.096,.116-.053*u],
        [s*(.007+.071*u)+sweep,tip+.008*Math.sin(i*4+s),.113-.045*u]],.012+.007*u)
    }
  }
  if(braid){
    for(let i=0;i<12;i++){
      const y=.074-i*.026, z=-.102-.083*Math.sin(i*.15)
      const link=part(root,new T.SphereGeometry(1,18,14),mats[i%3],0,y,z)
      link.scale.set(.039-i*.0015,.027,.031-i*.001)
      link.rotation.z=i%2?.63:-.63
      if(i%4===0)part(root,new T.TorusGeometry(.038-i*.0013,.004,8,24),gold,0,y,z).rotation.x=1.57
    }
  }
  for(const s of [-1,1]){
    const pin=group(root)
    pin.position.set(.078*s,.068,.062)
    pin.rotation.z=-s*.5
    for(let j=0;j<3;j++){
      const leaf=part(pin,new T.OctahedronGeometry(.009),gold,s*.006*j,.014,0)
      leaf.scale.y=2.8
      leaf.rotation.z=s*(j-1)*.44
    }
    jewel(pin,0,0,.006,.009)
  }
  // Batch the hair locks by shade to keep the draw count low during motion.
  for(const mat of mats){
    const strands=root.children.filter(m=>m.material===mat && m.geometry.type==='TubeGeometry')
    part(root,mergeGeometries(strands.map(m=>m.geometry)),mat)
    for(const m of strands){root.remove(m);m.geometry.dispose()}
  }
  return root
}

function armorSet(bones,id){
  const root=group(bones.spine01)
  const plate=metal([0,0xe9edea,0x39294f,0x117b79][id],.46)
  const trim=id===2?silver:gold
  for(const s of [-1,1]){
    const shoulder=group(root)
    shoulder.position.set(.192*s,.083,.015)
    shoulder.rotation.z=-s*.32
    for(let i=0;i<3;i++){
      const radius=.101-i*.009
      const shell=part(shoulder,new T.SphereGeometry(radius,32,14,0,Math.PI*2,0,1.42),plate,s*i*.004,.027-i*.023)
      shell.scale.set(1.22,.72,1)
      const rim=part(shoulder,new T.TorusGeometry(radius*.99,.004,8,40),trim,s*i*.004,.038-i*.024)
      rim.rotation.x=Math.PI/2
      rim.scale.x=1.22
    }
    jewel(shoulder,0,.032,.098,.016)
    for(let i=0;i<id;i++){
      const wing=part(shoulder,new T.OctahedronGeometry(.024),trim,s*(.064+i*.019),.083,-.022*i)
      wing.scale.y=2.6+i*.5
      wing.rotation.z=-s*.9
    }
    for(let i=0;i<2;i++){
      const cord=new T.CatmullRomCurve3([v(0,-.011-i*.012,.156),v(s*.083,.043-i*.011,.136),v(s*.17,.106,.084)])
      part(root,new T.TubeGeometry(cord,22,.004,8),trim)
    }
  }
  part(root,new T.OctahedronGeometry(.029),trim,0,-.014,.154).scale.y=1.35
  jewel(root,0,-.014,.172,.019)
  return root
}

function armament(spine,id){
  const root=group(spine)
  for(const side of id===3?[-1,1]:[1]){
    const shaft=group(root)
    shaft.position.set(side*.099,.018,-.158-(side<0?.046:0))
    shaft.rotation.z=-side*(id===2?.68:.85)
    const rod=(y,h,r,m)=>part(shaft,new T.CylinderGeometry(r,r,h,16),m,0,y,0)
    const mount=side<0?.122:.076
    part(shaft,new T.BoxGeometry(.132,.105,mount),dark,0,-.105,mount*.5)
    for(const y of [-.155,-.062])part(shaft,new T.BoxGeometry(.138,.012,.076),gold,0,y,0)
    if(id===2){
      rod(-.078,1.16,.017,dark)
      for(let j=0;j<3;j++){
        const ring=part(shaft,new T.TorusGeometry(.119-j*.022,.009,8,40),j===1?silver:gold,0,.59,0)
        ring.rotation.y=j*.78
      }
      jewel(shaft,0,.59,0,.054)
      for(const s of [-1,1])part(shaft,new T.OctahedronGeometry(.023),gold,.107*s,.628).scale.y=3
    }else{
      rod(.159,.33,.019,dark)
      for(let j=0;j<9;j++)rod(j*.038,.009,.021,gold)
      jewel(shaft,0,.354,0,.026)
      for(const s of [-1,1]){
        const guard=part(shaft,new T.OctahedronGeometry(.038),gold,.065*s,0)
        guard.scale.x=2.5
        guard.rotation.z=s*.39
      }
      const blade=new T.Shape()
      blade.moveTo(-.052,0)
      blade.lineTo(.052,0)
      blade.quadraticCurveTo(.043,-.49,id===3?.19:0,-.82)
      blade.quadraticCurveTo(id===3?-.08:-.037,-.56,-.052,0)
      part(shaft,new T.ExtrudeGeometry(blade,{depth:.014,bevelThickness:.008,bevelSize:.009,bevelSegments:1}),silver)
      for(const s of [-1,1]){
        const rune=part(shaft,new T.OctahedronGeometry(.013),crystal,0,-.207,s*.025+.007)
        rune.scale.y=14
      }
    }
  }
  return root
}

export function createWardrobe({bones,meshes},uniforms){
  const sets={hair:[],armor:[],weapon:[]}
  const previous={}
  const layers=['Top','Eyes','Brow','Lash'].map(name=>{
    const attr=meshes[name].geometry.attributes.position
    return {name,attr,rest:attr.array.slice()}
  })
  function sculpt(id){
    const [jaw,eyes,tilt,nose,lips]=[[0,0,0,0,0],[.16,.42,.13,.007,.08],
      [.04,.21,-.06,.003,.24],[.11,.32,.23,.005,.17]][id]
    const smooth=T.MathUtils.smoothstep
    for(const {name,attr,rest} of layers){
      for(let i=0;i<attr.count;i++){
        let x=rest[3*i],y=rest[3*i+1],z=rest[3*i+2]
        if(y<1.503||z<.13)continue
        const dx=Math.abs(x)-.032,dy=y-1.635
        const eye=Math.exp(-((dx/.026)**2+(dy/.02)**2))*smooth(z,.16,.19)
        const mouth=Math.exp(-((x/.028)**2+((y-1.565)/.012)**2))
        x*=1-jaw*smooth(y,1.507,1.55)*(1-smooth(y,1.565,1.619))
        x+=Math.sign(x)*dx*eyes*.82*eye
        z-=nose*smooth(z,.218,.246)*(1-smooth(Math.abs(x),.007,.028))
        y+=(dy*eyes+dx*tilt)*eye+mouth*lips*(y-1.565)
        if(name==='Brow')y+=eyes*(.005-(y-1.65)*.67)
        attr.setXYZ(i,x,y,z)
      }
      attr.needsUpdate=true
    }
    uniforms.face.value=id
  }
  const factories={hair:id=>hairStyle(bones.head,id),armor:id=>armorSet(bones,id),weapon:id=>armament(bones.spine01,id)}
  return ()=>{
    if(previous.face!==appearance.face)sculpt(appearance.face)
    for(const key of Object.keys(sets)){
      const id=appearance[key]
      if(id===previous[key])continue
      if(id&&!sets[key][id])sets[key][id]=factories[key](id)
      sets[key].forEach((item,n)=>item.visible=n===id)
    }
    meshes.Hair.visible=!appearance.hair
    uniforms.armor.value=appearance.armor
    Object.assign(previous,appearance)
  }
}
