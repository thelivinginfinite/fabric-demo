import * as THREE from 'three'

// Fit the rigid outfit pieces once, before sharing their geometry between rigs.
export function fitWardrobe(group) {
  group.traverse(mesh=>{
    if(!mesh.isMesh || !/^Female_(Ranger|Peasant)_/.test(mesh.name)) return
    const p = mesh.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
      if(mesh.name.includes('_Body')) p.setXYZ(i,x*1.14,y,z*1.12)
      else if(mesh.name.endsWith('_Feet')) p.setXYZ(i,x*1.06,y,z*1.07)
      else p.setXYZ(i,x,1.418+(y-1.41)*1.17,(z+.05)*1.18-.052)
    }
  })
}

function dyedCloth(source, ranger, tint){
  const mat=source.clone()
  mat.customProgramCacheKey=()=>ranger?'ranger':'peasant'
  mat.onBeforeCompile=s=>{
    s.uniforms.outfitTint=tint
    s.fragmentShader='uniform vec4 outfitTint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 c=diffuseColor.rgb;
      float textile=${ranger?'smoothstep(.0,.012,c.g-c.r*.9)':'smoothstep(.07,.20,c.g)*smoothstep(.52,.74,c.g/max(.001,c.r))'};
      vec3 white=vec3(.80,.825,.85)*(.47+.55*smoothstep(.0,${ranger?'.14':'.46'},c.g));
      diffuseColor.rgb=mix(c,white*outfitTint.rgb,textile);
    `)
  }
  return mat
}

export function equip(group,body,leggings,animations,tint) {
  const brows = group.getObjectByName('Eyebrows')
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
  const sword = group.getObjectByName('SteelSword')
  const wrist=group.getObjectByName('hand_r')
  wrist.add(sword)
  // The mesh points down local -Z. Align it through the closed grip
  // from pinky to index, with the cutting edge in the forearm plane.
  const axis = new THREE.Vector3(0,.255,1).normalize()
  sword.scale.setScalar(.18)
  sword.position.set(-.025,.068,.005)
  sword.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),axis)
  // Roll the edge toward the measured lateral travel of Sword_Attack.
  sword.rotateZ(1.0)
  const savedWrist=new THREE.Quaternion()
  const world=new THREE.Quaternion(), correction=new THREE.Quaternion()
  const blade=new THREE.Vector3(), target=new THREE.Vector3()
  function carry(inField){
    // Bend the wrist with the grip, keeping the blade forward of the torso.
    savedWrist.copy(wrist.quaternion)
    // Carry relative to the character's facing, including when she turns in the field.
    const inverseFacing = group.getWorldQuaternion(new THREE.Quaternion()).invert()
    wrist.getWorldQuaternion(world).premultiply(inverseFacing)
    blade.copy(axis).applyQuaternion(world)
    target.copy(blade)
    target.x=inField ? -.8 : Math.min(.12,blade.x)
    target.y=Math.max(-.42,blade.y)
    target.z=Math.max(.6,blade.z)
    target.normalize()
    correction.setFromUnitVectors(blade,target)
    wrist.parent.getWorldQuaternion(world).premultiply(inverseFacing)
    wrist.quaternion.premultiply(correction.premultiply(world.clone().invert()).multiply(world))
  }
  const grip = animations.find(c=>c.name==='Sword_Idle').tracks
    .filter(track=>/^(index|middle|ring|pinky|thumb).*_r\.quaternion$/.test(track.name))
    .map(track=>[group.getObjectByName(track.name.split('.')[0]),new THREE.Quaternion().fromArray(track.values),new THREE.Quaternion()])
  const pieces = []
  // Enamel the steel plates while leaving leather straps and trim intact.
  const plate = group.getObjectByName('Female_Knight_Body_Armor').material
  plate.onBeforeCompile=s=>{
    s.uniforms.outfitTint=tint
    s.fragmentShader='uniform vec4 outfitTint;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 c=diffuseColor.rgb;
      float steel=smoothstep(.63,.94,c.g/max(.001,c.r));
      vec3 enamel=c*.14+outfitTint.rgb*min(1.,c.g*3.6);
      diffuseColor.rgb=mix(c,enamel,steel*outfitTint.a);
    `)
  }
  group.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.name.startsWith('Female_')) return
    const fabric = !mesh.name.startsWith('Female_Knight_') && /_(Body|Arms)$/.test(mesh.name)
    if(fabric) mesh.material=dyedCloth(mesh.material,mesh.name.includes('Ranger'),tint)
    pieces.push(mesh)
  })
  const cache = new Map()
  function cover(mesh, keep){
    const original = cache.get('Athletic')[mesh===body ? 0 : 1]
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
  // Keep the two index buffers independent. A helmet or arm change
  // should never upload a new set of triangles for the leggings.
  const tops = new Map(), bottoms = new Map()
  function underArmor(active){
    const helmet=active.has('Head_Armet'), chest=active.has('Body_Armor')
    const arms=active.has('Arms'), legs=active.has('Female_Legs'), boots=active.has('Female_Feet')
    const topKey=[helmet,chest,arms].join(':')
    const bottomKey=[legs,boots].join(':')
    if(!tops.has(topKey)){
      tops.set(topKey,cover(body,(x,y)=>{
        if(y>1.47 && x<.105)return !helmet
        if(x>.155 && y>1.29)return !arms
        return !chest
      }))
    }
    if(!bottoms.has(bottomKey)){
      bottoms.set(bottomKey,cover(leggings,(_,y)=>y<.466 ? !boots : !legs))
    }
    return [tops.get(topKey),bottoms.get(bottomKey)]
  }
  let last
  let gripping=false
  return (outfit,motion,pose,armor,hero)=>{
    if(gripping)wrist.quaternion.copy(savedWrist)
    if(gripping)for(const [bone,,saved] of grip)bone.quaternion.copy(saved)
    pose()
    const freeHands = hero && ['wash','dead','dodge'].includes(hero.action)
    gripping=!freeHands && (outfit!=='Athletic' || !!hero) && motion!=='swing'
    sword.visible = gripping || motion==='swing'
    if(gripping){
      for(const [bone,closed,saved] of grip){
        saved.copy(bone.quaternion)
        bone.quaternion.copy(closed)
      }
      carry(!!hero)
      group.updateMatrixWorld(true)
    }
    const armored=outfit==='Armored'
    const key=outfit+armor
    if(last===key)return
    last=key
    const active=new Set(armor.split(','))
    for(const mesh of pieces){
      mesh.visible=armored ? active.has(mesh.name.replace('Female_Knight_','')) :
        mesh.name.startsWith('Female_'+outfit+'_')
    }
    brows.visible=eyes.visible=!armored || !active.has('Head_Armet')
    const [upper,lower]=armored ? underArmor(active) : cache.get(outfit)
    body.visible=upper.count>0
    leggings.visible=lower.count>0
    if(body.geometry.index!==upper) body.geometry.setIndex(upper)
    if(leggings.geometry.index!==lower) leggings.geometry.setIndex(lower)
  }
}
