import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from './assets.js'
import { Adventure, SWORD_IMPACT } from './adventure.js'
import { landscape } from './landscape.js'
import { loadGoblin } from './goblin.js'
import { createHud } from './hud.js'
import { organs } from './simulation.js'

const motion = { idle:'stand', run:'run', walk:'walk', attack:'swing', dodge:'jump', wash:'stand', dead:'stand' }

function effects(scene) {
  const sweep = new THREE.RingGeometry(1.28, 1.94, 32, 1, 0, 1.94)
  const colors = []
  for (let i=0; i<sweep.attributes.position.count; i++) {
    const tail = (i % 33) / 32
    colors.push(1, .88, .57, (1-tail) * (i < 33 ? .04 : 1))
  }
  sweep.setAttribute('color',new THREE.Float32BufferAttribute(colors,4))
  const blade = new THREE.Mesh(sweep,
    new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide, transparent:true, depthWrite:false}))
  scene.add(blade)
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
  return (hero, events, dt) => {
    const phase = hero.action==='attack' ? hero.elapsed / hero.duration - SWORD_IMPACT : -1
    blade.visible = Math.abs(phase) < .19
    if (blade.visible) {
      blade.position.set(hero.x, 1 - phase*3, hero.z)
      blade.rotation.set(Math.PI / 2, 0, Math.PI / 2 - hero.yaw - phase*8, 'YXZ')
      blade.material.opacity = .95 - Math.abs(phase)*5
    }
    for (const {type,target} of events) {
      if (type==='damage') burst(target,17,false)
      if (type==='washed' || type==='level') burst(target,42,type==='washed')
    }
    if (hero.action==='wash' && dt) burst(hero,Math.ceil(40*dt),true)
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
}

export async function createGame(studio, sim, exit) {
  const {renderer, player, pose} = studio
  const canvas = renderer.domElement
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
  const world = landscape(scene, village.scene)
  const game = new Adventure(world.obstacles)
  const {hero,goblins} = game
  const enemies = goblins.map(() => {
    const goblin = makeGoblin()
    scene.add(goblin.root)
    return goblin
  })
  const fx = effects(scene)
  const hud = createHud(game, canvas, world.terrain, exit)
  actions.animations.forEach(studio.addClip)
  const eye = new THREE.Vector3()
  const target = new THREE.Vector3()
  let combat = 0
  function frame(elapsed) {
    const dt = hud.paused ? 0 : elapsed
    const events = game.step(dt, hud.input())
    sim.motion = motion[hero.action]
    if (dt) {
      // Slow replenishment makes longer expeditions repeatable.
      for (const [key,max] of Object.entries(organs))
        sim.volume[key] = Math.min(max, sim.volume[key] + max * dt / 180)
      sim.step(dt)
      if (events.some(e=>e.type==='washed')) {
        sim.cleanUp()
        studio.reset()
      }
    }
    const {yaw,pitch,distance} = hud.view
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
    // Lift the camera so a nearby enemy stays visible above the hero's shoulders.
    const danger = !game.inTown && goblins.some(g => g.hp && Math.hypot(g.x-hero.x,g.z-hero.z)<5)
    combat = THREE.MathUtils.damp(combat, danger ? 1 : 0, danger ? 4 : 2, dt)
    target.set(hero.x, 1.38 - .45*combat, hero.z)
    const elevation = pitch + Math.max(0, .93 - pitch)*combat
    eye.setFromSphericalCoords(distance, Math.PI/2 - elevation, yaw)
    camera.position.copy(target).add(eye)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    player.position.set(hero.x, 0, hero.z)
    player.rotation.y = hero.yaw
    player.updateMatrixWorld(true)
    pose(sim,dt,hero)
    goblins.forEach(({x,z,yaw,action,elapsed,duration,flash},i) => {
      const enemy = enemies[i]
      enemy.root.visible = action!=='dead' || elapsed < duration
      if (!enemy.root.visible) return
      enemy.root.position.set(x,0,z)
      enemy.root.rotation.y = yaw
      enemy.update(action,dt,elapsed,duration,flash)
    })
    world.update(hero,camera,game.time)
    fx(hero,events,dt)
    hud.update(camera, events, sim)
    renderer.render(scene,camera)
  }
  return {
    enter() {
      studio.field(scene)
      hud.enter()
      frame(0)
    },
    frame,
    leave() {
      hud.leave()
      studio.field(null)
    },
  }
}
