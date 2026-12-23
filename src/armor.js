import * as T from 'three'

export function metal(source) {
  const material = new T.MeshStandardMaterial({
    color: 0xaebdce, metalness:.84, roughness:.32, envMapIntensity:2.4,
    side:T.DoubleSide, normalMap:source?.normalMap ?? null
  })
  if(source){
    material.map = source.map
    material.onBeforeCompile = s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
        float relief=dot(texture2D(map,vMapUv).rgb,vec3(.3,.55,.15));
        diffuseColor.rgb*=.52+.58*smoothstep(.012,.36,relief);
      `)
    }
  }
  return material
}

// Attach plates in model bind coordinates so their pivots follow the bones.
export function plateArmor(body){
  const plates=[]
  const steel=metal()
  const dark=metal()
  dark.color.setHex(0x405368)
  const trim=metal()
  trim.color.setHex(0xc49b58)
  function attach(name){
    const i=body.skeleton.bones.findIndex(b=>b.name===name)
    const mount=new T.Group()
    mount.applyMatrix4(body.skeleton.boneInverses[i])
    body.skeleton.bones[i].add(mount)
    plates.push(mount)
    return (geometry,material,x,y,z,w,h,d)=>{
      const part=new T.Mesh(geometry,material)
      part.position.set(x,y,z)
      part.scale.set(w,h,d)
      part.castShadow=part.receiveShadow=true
      mount.add(part)
      return part
    }
  }
  const dome=new T.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2)
  const ball=new T.SphereGeometry(1,20,12)
  const ring=new T.CylinderGeometry(1,1,1,24,1,true)
  const collar=attach('neck_01')
  collar(new T.CylinderGeometry(.084,.115,.094,24),dark,0,1.518,-.026,1,1,1)
  collar(ring,trim,0,1.545,-.026,.092,.006,.092)
  const head=attach('Head')
  head(dome,steel,0,1.674,-.013,.096,.119,.121)
  head(ring,trim,0,1.674,-.013,.098,.009,.123)
  head(new T.CylinderGeometry(1,.96,1,24,1,true,.82,Math.PI*2-1.64),dark,0,1.615,-.013,.097,.117,.12)
  head(new T.CylinderGeometry(1,.76,1,24,1,true,-.88,1.76),steel,0,1.601,-.011,.099,.084,.127)
  head(ball,trim,0,1.694,-.012,.009,.105,.128)
  for(let j=-2;j<=2;j++)head(ball,dark,j*.016,1.61,.108-Math.abs(j)*.004,.003,.019,.003).rotation.x=.32
  for(const side of ['l','r']){
    const s=side==='l'?1:-1
    const shoulder=attach('upperarm_'+side)
    for(let j=0;j<3;j++){
      const x=s*(.196+j*.037),y=1.418-j*.014
      shoulder(dome,steel,x,y,-.05,.112-j*.012,.108-j*.009,.117-j*.006)
      shoulder(ring,j===0?trim:dark,x,y,-.05,.113-j*.012,.009,.118-j*.006)
    }
    const knee=attach('calf_'+side)
    knee(ball,steel,s*.111,.532,.031,.076,.096,.053)
    knee(ball,trim,s*.111,.535,.082,.012,.034,.006)
    const thigh=attach('thigh_'+side)
    for(let j=0;j<3;j++){
      const y=.775-.074*j
      thigh(new T.CylinderGeometry(1,.94,1,24,1,true,-1.36,2.72),steel,s*.111,y,-.023,.101-j*.009,.092,.132-j*.012)
      thigh(ring,dark,s*.111,y-.043,-.023,.096-j*.009,.009,.126-j*.012)
    }
  }
  return active=>plates.forEach(part=>part.visible=active)
}
