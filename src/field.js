import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from './assets.js'
import { SWORD_IMPACT } from './adventure.js'
import { landscape } from './landscape.js'
import { loadGoblin } from './goblin.js'

export async function loadField(studio, battlefield = false) {
  const loader = new GLTFLoader()
  const [makeGoblin, village, actions] = await Promise.all([
    loadGoblin(),
    loader.loadAsync(asset('adventure/village/village.glb')),
    loader.loadAsync(asset('adventure/actions.glb')),
  ])
  const scene = new THREE.Scene()
  scene.environment = studio.environment
  scene.environmentIntensity = .39
  const camera = new THREE.PerspectiveCamera(49, 1, .08, 175)
  const world = landscape(scene, village.scene, battlefield)
  return { scene, camera, world, makeGoblin, actions: actions.animations }
}

export function effects(scene, count = 1) {
  const sweep = new THREE.RingGeometry(1.28, 1.94, 32, 1, 0, 1.94)
  const colors = []
  for (let i=0; i<sweep.attributes.position.count; i++) {
    const tail = (i % 33) / 32
    colors.push(1, .88, .57, (1-tail) * (i < 33 ? .04 : 1))
  }
  sweep.setAttribute('color',new THREE.Float32BufferAttribute(colors,4))
  const blades = Array.from({ length: count }, () => new THREE.Mesh(sweep,
    new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide, transparent:true, depthWrite:false})))
  scene.add(...blades)
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.05), new THREE.MeshBasicMaterial(), 160)
  sparks.frustumCulled = false
  scene.add(sparks)
  const particle = new THREE.Object3D(), tint = new THREE.Color()
  let particles = []
  function burst(target, count, wash) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28, speed = Math.random() * 2.5
      const {x,z} = target
      particles.push({
        x, z, vx:Math.cos(a)*speed, vz:Math.sin(a)*speed,
        vy: wash ? 3.5 : 1 + Math.random()*2.7,
        color: wash ? (i%2 ? 0xabffff : 0x2be2ff) : (i%2 ? 0xffb93a : 0xfff4bc),
        age:0, life:wash ? .8 : .48, wash,
      })
    }
  }
  function update(heroes, events, dt) {
    for (const blade of blades) blade.visible = false
    for (const [i,hero] of heroes.entries()) {
      const blade = blades[i]
      const phase = hero.action==='attack' ? hero.elapsed / hero.duration - SWORD_IMPACT : -1
      blade.visible = Math.abs(phase) < .19
      if (blade.visible) {
        blade.position.set(hero.x, 1 - phase*3, hero.z)
        blade.rotation.set(Math.PI / 2, 0, Math.PI / 2 - hero.yaw - phase*8, 'YXZ')
        blade.material.opacity = .95 - Math.abs(phase)*5
      }
      if (hero.action==='wash' && dt) burst(hero,Math.ceil(40*dt),true)
    }
    for (const {type,target} of events) {
      if (type==='damage') burst(target,17,false)
      if (type==='washed' || type==='level') burst(target,42,type==='washed')
    }
    particles = particles.filter(p => (p.age+=dt) < p.life).slice(-sparks.instanceMatrix.count)
    sparks.count = particles.length
    sparks.visible = sparks.count>0
    particles.forEach(({x,z,vx,vz,vy,color,age,life,wash},i) => {
      particle.position.set(x+vx*age, (wash ? .48 : 1) + vy*age - 5*age*age, z+vz*age)
      particle.scale.setScalar(1-age/life)
      particle.rotation.y = age*15
      particle.updateMatrix()
      sparks.setMatrixAt(i,particle.matrix)
      sparks.setColorAt(i,tint.set(color))
    })
    sparks.instanceMatrix.needsUpdate = true
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
  }
  return { update, reset() { particles.length = 0 } }
}
