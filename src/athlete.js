import { equip, fitWardrobe } from './wardrobe.js'
import { knightPanel, createGarment, crouchDepth } from './garment.js'
import * as THREE from 'three'
import { asset } from './assets.js'
import { SWORD_IMPACT } from './adventure.js'
import { makeMaterials, knightMaterial } from './materials.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { hairMeshes, look as labLook, colors, tones } from './appearance.js'

const vector = (...args) => new THREE.Vector3(...args)
const {sin} = Math

function motionController(group, body, clips) {
  const mixer = new THREE.AnimationMixer(group)
  const actions = {}
  function add(clip) {
    const action = mixer.clipAction(clip).play()
    action.paused = true
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    actions[clip.name] = action
  }
  clips.forEach(add)
  const feet = []
  const pos = body.geometry.attributes.position
  for(let i=0;i<pos.count;i++) if(pos.getY(i)<.105) feet.push(i)
  const v = vector()
  let last='', elapsed=0
  function sample(name, phase, weight=1){
    const a = actions[name]
    a.time = phase * a.getClip().duration
    a.setEffectiveWeight(weight)
  }
  function animate({motion,preview},dt,hero){
    if(!preview && last!==motion){elapsed=0;last=motion}
    if(!preview) elapsed+=dt
    for(const a of Object.values(actions)) a.setEffectiveWeight(0)
    let lift=0
    const phase = speed => (elapsed*speed/(2*Math.PI))%1
    const special = hero && {dodge:'Roll', dead:'Death01', wash:'Interact', attack:'Sword_Attack'}[hero.action]
    if(special){
      const t = Math.min(.999, hero.elapsed / hero.duration)
      // The blade crosses forward at 28% of Sword_Attack. Spend more of the
      // swing on that short cut and skip the trailing hold on repeated swings.
      const cut = .28 + (t - SWORD_IMPACT) * .32
      sample(special, special==='Sword_Attack' ? Math.min(t, Math.max(cut, 1.16*t-.32)) : t)
      elapsed = hero.elapsed
    }else if(motion==='jump'){
      const t=phase(4.13)
      const air=THREE.MathUtils.clamp((t-.31)/.38,0,1)
      const blend=THREE.MathUtils.smoothstep(t,.26,.36)-THREE.MathUtils.smoothstep(t,.64,.74)
      sample('Jump_Loop',air,blend)
      if(t<.5) sample('Jump_Start',Math.min(.999,t/.36),1-blend)
      else sample('Jump_Land',Math.max(0,(t-.64)/.36),1-blend)
      lift=4 * .50 * air * (1-air)
    }else if(motion==='crouch'){
      const clip = 'Crouch_Idle_Loop'
      const depth = crouchDepth(elapsed*2.14)
      sample('Idle_Loop',phase(2),1-depth)
      sample(clip, (elapsed / actions[clip].getClip().duration) % 1,depth)
    }else if(motion==='swing'){
      const duration = actions.Sword_Attack.getClip().duration
      const t = elapsed % (duration + .45)
      const weight = THREE.MathUtils.smoothstep(t,0,.12) * (1-THREE.MathUtils.smoothstep(t,duration-.14,duration))
      sample('Sword_Attack',Math.min(.999,t/duration),weight)
      sample('Sword_Idle', (elapsed/actions.Sword_Idle.getClip().duration)%1,1-weight)
    }else if(motion==='run') sample('Sprint_Loop',phase(9.5))
    else if(motion==='walk') sample('Walk_Loop',phase(5.45))
    else sample('Idle_Loop',preview?0:phase(2))
    mixer.update(0)
    group.position.y=0
    group.updateMatrixWorld(true)
    let ground=Infinity
    if (special === 'Roll' || special === 'Death01') {
      // During a roll or fall it can be the shoulders that touch the ground.
      for (let i=0; i<pos.count; i+=4)
        ground=Math.min(ground,body.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).y)
    } else {
      for(const i of feet) ground=Math.min(ground,body.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).y)
    }
    group.position.y=lift-ground
    group.updateMatrixWorld(true)
    return elapsed * ({walk:5.45, run:9.5, swing:3.17, crouch:2.14, jump:4.13}[motion] || 0)
  }
  return { animate, add }
}

// Every copy of a garment shares its undeformed geometry and seam samples.
const seams = new WeakMap()
function traceSeams(vertices) {
  function find(x, y, z) {
    let dist = Infinity,
      nearest
    const aim = vector(x, y, z-.114),
      p = vector()
    for (let i = 0; i < vertices.count; i++) {
      const d = p.fromBufferAttribute(vertices, i).distanceToSquared(aim)
      if (d < dist) {
        dist = d
        nearest = i
      }
    }
    return nearest
  }
  // Store the very same seam samples in the shader and on the animated
  // mesh. This keeps the moving wet front attached to its dripping edge.
  const samples = new Float32Array(35 * 4 * 4)
  const texture = new THREE.DataTexture(samples, 35, 4, THREE.RGBAFormat, THREE.FloatType)
  const tracks = ['bladder', 'bowel'].map((kind, k) => {
    const dir = kind === 'bladder' ? 1 : -1
    const seat = find(0, 0.816, 0.089 + dir * 0.029)
    const path = [-1, 1].map((s, j) =>
      Array.from({ length: 35 }, (_, i) => {
        const y = 0.811 - 0.019 * i
        const x =
          0.097 +
          (0.91 - y) * 0.109 -
          0.066 +
          (0.042 * (0.815 - y)) / 0.7 +
          0.014 * sin(y * 14 + s) +
          0.01 * sin(y * 36 + s) +
          0.006
        const vertex = find(s * x, y, 0.093 + dir * 0.053)
        vector()
          .fromBufferAttribute(vertices, vertex)
          .toArray(samples, 4 * (35 * (2 * k + j) + i))
        samples[4 * (35 * (2 * k + j) + i)+2]+=.114
        return vertex
      }),
    )
    return { kind, seat, path }
  })
  texture.needsUpdate = true
  return { texture, tracks }
}

function outlets(mesh, uniforms) {
  const {clothRest, position} = mesh.geometry.attributes
  if (!seams.has(clothRest)) seams.set(clothRest, traceSeams(clothRest))
  const {texture, tracks} = seams.get(clothRest)
  uniforms.seams.value = texture
  function at(index) {
    const p = vector().fromBufferAttribute(position, index)
    return mesh.localToWorld(mesh.applyBoneTransform(index, p))
  }
  return function sources(state) {
    const result = []
    for (const { kind, seat, path } of tracks) {
      const rate = state.flow[kind]
      if (rate < 0.001) continue
      const fraction = kind === 'bladder' ? 0.34 : 0.15
      const p = at(seat)
      p.y -= 0.007 + state.spec.thickness
      result.push({ id: 'center', position: p, kind, rate: rate * (1 - fraction) })
      for (let i = 0; i < 2; i++) {
        const reach =
          (0.018 + Math.sqrt(state.stain[kind]) * (kind === 'bladder' ? 0.063 : 0.033)) * (i ? 0.85 : 1.15)
        const index = Math.min(33.99, reach / 0.019)
        const a = Math.floor(index)
        const leg = at(path[i][a]).lerp(at(path[i][a + 1]), index - a)
        result.push({ id: 'leg' + i, position: leg, kind, rate: rate * fraction * (i ? 0.33 : 0.67) })
      }
    }
    return result
  }
}

let template
async function loadHero() {
  if (template) return template
  const model = await new GLTFLoader().loadAsync(asset('hero.glb'))
  const group = model.scene
  fitWardrobe(group)
  const body=group.getObjectByName('Superhero_Female')
  // These two hair meshes ship on the taller rig. Align their head-only
  // bindings to the female scalp without changing any body vertices.
  for(const name of hairMeshes.slice(3)){
    const mesh = group.getObjectByName('Hair_'+name)
    const head = mesh.skeleton.bones.findIndex(b=>b.name==='Head')
    const align = new THREE.Matrix4().makeTranslation(0,-.043,-.004)
      .multiply(new THREE.Matrix4().makeTranslation(0,1.73,0))
      .multiply(new THREE.Matrix4().makeScale(1.075,1.035,1.09))
      .multiply(new THREE.Matrix4().makeTranslation(0,-1.73,0))
    mesh.skeleton.boneInverses[head]=body.skeleton.boneInverses[head].clone().multiply(align)
  }
  group.traverse(node=>{if(node.isMesh) {node.castShadow=node.receiveShadow=true;node.frustumCulled=false}})
  template = model
  return model
}

export async function createAthlete(scene) {
  const model = await loadHero()
  return rigAthlete(scene, model.scene, model.animations)
}

export async function loadWarrior(actions) {
  const model = await loadHero()
  const clips = model.animations.filter(clip =>
    ['Idle_Loop','Sprint_Loop','Sword_Attack','Sword_Idle'].includes(clip.name))
  clips.push(...actions.filter(clip=>['Interact','Death01'].includes(clip.name)))
  return function makeWarrior() {
    const root = new THREE.Group()
    const {pose} = rigAthlete(root, model.scene, clips, true)
    return {root, pose}
  }
}

function rigAthlete(root, model, animations, battle = false) {
  const group = clone(model)
  root.add(group)
  const body=group.getObjectByName('Superhero_Female')
  // Keep shared textures, clips and static geometry. Bind every outfit to
  // this warrior's body bones, retaining the hair's own inverse bind poses.
  const materials = new Map()
  group.traverse(mesh=>{
    if (!mesh.isSkinnedMesh) return
    if (mesh.skeleton.boneInverses === body.skeleton.boneInverses) mesh.skeleton = body.skeleton
    if (!materials.has(mesh.material)) materials.set(mesh.material,mesh.material.clone())
    mesh.material = materials.get(mesh.material)
  })
  const hair=hairMeshes.map(name=>group.getObjectByName('Hair_'+name))
  // Quaternius combines the brows and lashes in one mesh.
  const facialHair = group.getObjectByName("Eyebrows")
  const hairTint = new THREE.Color(), dye = new THREE.Color()
  const uniforms=makeMaterials(body)
  const controller=motionController(group,body,animations)
  const clothing = createGarment(body)
  const dress = equip(group,body,clothing.garment,animations,uniforms.outfitTint)
  const sources=outlets(clothing.garment,uniforms)
  const trousers=group.getObjectByName('Female_Knight_Female_Legs')
  const deformKnight=knightPanel(trousers)
  const knightUniforms={...uniforms,seams:{value:null}}
  knightMaterial(trousers,knightUniforms)
  const knightSources=outlets(trousers,knightUniforms)
  const flashMaterials = new Set()
  if (battle) group.traverse(mesh=>{
    if (!mesh.isSkinnedMesh) return
    for (const mat of [mesh.material].flat()) {
      mat.emissive.set(0xff935c)
      flashMaterials.add(mat)
    }
  })
  const legs = ['l', 'r'].map((side) => {
    const joints = ['thigh', 'calf', 'foot', 'ball_leaf'].map(k=>group.getObjectByName(k+'_'+side))
    const [hip, knee, ankle, toe] = Array.from({ length: 4 }, () => vector())
    return {
      toe,
      ankle,
      segments: [
        [hip, knee, 0.086, 0.057],
        [knee, ankle, 0.056, 0.032],
        [ankle, toe, 0.056, 0.048],
      ],
      update() {
        hip.setFromMatrixPosition(joints[0].matrixWorld)
        knee.setFromMatrixPosition(joints[1].matrixWorld)
        ankle.setFromMatrixPosition(joints[2].matrixWorld)
        toe.setFromMatrixPosition(joints[3].matrixWorld)
      },
    }
  })
  function pose(state, dt, hero, look = labLook) {
    if (battle) {
      root.updateWorldMatrix(true, false)
      dye.set(look.tint)
      uniforms.outfitTint.value.set(dye.r,dye.g,dye.b,1)
      for (const mat of flashMaterials) mat.emissiveIntensity = hero.flash || 0
    }
    uniforms.skinTint.value.fromArray(tones[look.tone],1)
    hairTint.set(look.color === 'Original' ? 0xffffff : colors[look.color])
    if (look.color !== 'Original') hairTint.multiplyScalar(look.color === 'Blonde' ? 3.1 : 5)
    facialHair.material.color.copy(hairTint)
    hair.forEach((mesh, i) => {
      mesh.visible = i === look.style && (look.outfit !== 'Armored' || !look.armor.includes('Head_Armet'))
      mesh.material.color.copy(hairTint)
    })
    let phase
    dress(look.outfit,state.motion,()=>{phase=controller.animate(state,dt,hero)},look.armor,hero)

    if (!state.preview) {
      // In battle, only the visible garment needs deformation. Clear both
      // on a change so no previous outfit's load can carry to the next one.
      if (!battle || !state.solid || !trousers.visible) clothing.update(state,dt,phase)
      if (!battle || !state.solid || trousers.visible) deformKnight(state,dt,phase)
    }
    uniforms.clock.value = state.time
    uniforms.wet.value.set(state.stain.bladder, state.stain.bowel)
    uniforms.softness.value = state.solid ? state.softLoad / state.solid : 0
    uniforms.draining.value.set(state.flow.bladder, state.flow.bowel)

    uniforms.overlay.value = !hero && state.overlay
    uniforms.fit.value = state.spec.fit
    uniforms.core.value.set(state.core.bladder, state.core.bowel).divideScalar(state.spec.capacity)

    legs.forEach((leg) => leg.update())
    return { sources: trousers.visible ? knightSources(state) : sources(state), legs }
  }
  return {pose, addClip: controller.add}
}
