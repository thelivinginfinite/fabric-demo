import * as THREE from 'three'

export function equip(group,body,leggings) {
  const eyes = group.getObjectByName('Eyes')
  eyes.material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float radius = length(vMapUv - vec2(.5));
      float iris = smoothstep(.032,.046,radius)*(1.-smoothstep(.086,.103,radius));
      float value = diffuseColor.r;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.09,.58,1.26)*value,iris*(1.-smoothstep(.6,1.,value)));
    `)
  }
  const sword = group.getObjectsByProperty('isMesh',true).find(mesh=>mesh.material.name==='MI_Trim_Props_Vertex')
  group.getObjectByName('hand_r').add(sword)
  sword.position.set(-.035,.078,.024)
  sword.rotation.x = Math.PI/2
  const pieces = []
  group.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.name.startsWith('Female_')) return
    pieces.push(mesh)
    const p = mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
      if(mesh.name.includes('_Body')) p.setXYZ(i,x*1.14,y,z*1.12)
      else if(mesh.name.endsWith('_Feet')) p.setXYZ(i,x*1.06,y,z*1.07)
      else p.setXYZ(i,x,1.418+(y-1.41)*1.17,(z+.05)*1.18-.052)
    }
  })
  const cache = new Map()
  function cover(mesh, keep){
    const original = mesh.geometry.index
    const p = mesh.geometry.attributes.position
    const visible=[]
    for(let i=0;i<original.count;i+=3){
      const ids = Array.from(original.array.subarray(i,i+3))
      if(ids.some(j=>keep(Math.abs(p.getX(j)),p.getY(j))))visible.push(...ids)
    }
    return new THREE.BufferAttribute(new Uint16Array(visible),1)
  }
  cache.set('Athletic',[body.geometry.index,leggings.geometry.index])
  for(const name of ['Ranger','Peasant']){
    cache.set(name,[cover(body,(x,y)=>(y>1.463 && x<.095) || (name==='Ranger' && x>.63)),cover(leggings,(_,y)=>y>(name==='Ranger'?.48:.38))])
  }
  let last
  return (outfit,motion)=>{
    sword.visible = motion==='swing'
    if(last===outfit)return
    last=outfit
    for(const piece of pieces)piece.visible=piece.name.startsWith('Female_'+outfit+'_')
    const [upper,lower]=cache.get(outfit)
    body.geometry.setIndex(upper)
    leggings.geometry.setIndex(lower)
  }
}
