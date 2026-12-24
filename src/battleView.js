import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { FOUNTAIN } from './adventure.js'
import { loadWarrior } from './athlete.js'
import { Battle, FIELD_Z } from './battle.js'
import { createBattleHud } from './battleHud.js'
import { loadField, effects } from './field.js'
import { createRunoff } from './runoff.js'

function spectator(camera, canvas) {
  const controls = new OrbitControls(camera, canvas)
  controls.enabled = false
  controls.enablePan = false
  controls.minDistance = 3.5
  controls.maxDistance = 34
  controls.minPolarAngle = .18
  controls.maxPolarAngle = 1.33
  controls.zoomSpeed = .72
  controls.rotateSpeed = .55
  const focus = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const local = new THREE.Vector3(), inverse = new THREE.Quaternion()
  let view, manual
  controls.addEventListener('start', () => { manual = true })
  // Measure both the feet and nameplate in camera space. Reserve enough
  // screen area above and below them for the scoreboard and playback controls.
  function fit(actors, aspect) {
    inverse.copy(camera.quaternion).invert()
    const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const vertical = slope * (canvas.clientHeight < 500 ? .53 : .64)
    const horizontal = slope * aspect * .85
    let radius = 9.5
    for (const a of actors) {
      for (const y of [0, 2.2]) {
        local.set(a.x, y, a.z).sub(focus).applyQuaternion(inverse)
        radius = Math.max(radius, local.z + Math.max(Math.abs(local.x) / horizontal, Math.abs(local.y) / vertical))
      }
    }
    return Math.min(controls.maxDistance, radius)
  }
  function update(battle, mode, elapsed) {
    const size = canvas.clientWidth / canvas.clientHeight
    const following = typeof mode === 'number'
    const town = mode === 'town'
    const reset = view !== mode || size !== camera.aspect
    if (reset) {
      manual = false
      view = mode
      camera.aspect = size
      camera.updateProjectionMatrix()
      const radius = following ? 5.8 : town ? 8.2 : 13
      const distance = radius * Math.max(1, Math.min(1.8, .75 / size))
      const yaw = town ? -.47 : size < .85 && !following ? 1.43 : 1.02
      const eye = offset.setFromSphericalCoords(distance, following ? 1.11 : .85, yaw)
      camera.position.addVectors(controls.target, eye)
      camera.lookAt(controls.target)
    }
    offset.subVectors(camera.position, controls.target)
    if (following) {
      const w = battle.warriors[mode]
      focus.set(w.x, .86, w.z)
    } else if (town) {
      focus.set(FOUNTAIN.x + .8, .7, FOUNTAIN.z - 1)
    } else {
      const field = battle.warriors.filter(w => w.state === 'field')
      // Stay with the fighting. Follow the retreat if the whole squad withdraws.
      const actors = field.length ? [...field, ...battle.goblins.filter(g => g.hp)] : battle.warriors
      const mean = key => actors.reduce((sum, a) => sum + a[key], 0) / actors.length
      focus.set(mean('x'), .65, mean('z'))
      if (!manual) {
        const distance = fit(actors, size)
        offset.setLength(reset ? distance : THREE.MathUtils.damp(offset.length(), distance, 3, elapsed))
      }
    }
    controls.target.lerp(focus, reset ? 1 : 1 - Math.exp(-elapsed * (following ? 14 : 5)))
    camera.position.addVectors(controls.target, offset)
    controls.update()
    camera.updateMatrixWorld()
    return controls.target
  }
  return {
    controls, update,
    reset() {
      view = null
      controls.target.set(0, .85, FIELD_Z)
    },
  }
}

export async function createBattleView(studio, exit) {
  const { renderer } = studio
  const canvas = renderer.domElement
  const { scene, world, camera, makeGoblin, actions } = await loadField(studio, true)
  const makeWarrior = await loadWarrior(actions)
  let battle = new Battle()
  const warriors = battle.warriors.map(makeWarrior)
  const enemies = battle.goblins.map(makeGoblin)
  for (const rig of [...warriors, ...enemies]) scene.add(rig.root)
  const runoff = createRunoff(scene, { battlefield: true })
  const fx = effects(scene, warriors.length)
  const viewer = spectator(camera, canvas)
  const hud = createBattleHud(canvas, battle, exit, () => {
    battle = new Battle()
    runoff.reset()
    fx.reset()
    viewer.reset()
    hud.start(battle)
    frame(0)
  }, viewer.reset)
  viewer.reset()

  function frame(elapsed) {
    const dt = hud.paused ? 0 : elapsed * hud.speed
    const events = battle.step(dt)
    const sources = [], legs = []
    battle.warriors.forEach((w, i) => {
      const rig = warriors[i]
      rig.root.position.set(w.x, 0, w.z)
      rig.root.rotation.y = w.yaw
      const contacts = rig.pose(w.sim, dt, w, w.look)
      for (const source of contacts.sources) {
        source.id = i + ':' + source.id
        sources.push(source)
      }
      legs.push(...contacts.legs)
    })
    battle.goblins.forEach((g, i) => enemies[i].update(g, dt))
    runoff.update(dt, sources, legs)
    fx.update(battle.warriors, events, dt)
    const center = viewer.update(battle, hud.view, elapsed)
    world.update(center, camera, battle.warriors[0].sim.time)
    hud.update(camera, runoff.deposited, events)
    renderer.render(scene, camera)
  }

  return {
    enter() {
      studio.field(scene, false)
      viewer.controls.enabled = true
      hud.enter()
      frame(0)
    },
    frame,
    leave() {
      hud.leave()
      viewer.controls.enabled = false
      studio.field(null)
    },
  }
}
