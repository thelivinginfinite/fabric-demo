import * as THREE from 'three'
import { Adventure } from './adventure.js'
import { effects, loadField } from './field.js'
import { createHud } from './hud.js'
import { organs } from './simulation.js'

const motion = { idle:'stand', run:'run', walk:'walk', attack:'swing', dodge:'jump', wash:'stand', dead:'stand' }

export async function createGame(studio, sim, exit) {
  const {renderer, player, pose} = studio
  const canvas = renderer.domElement
  const { scene, camera, world, makeGoblin, actions } = await loadField(studio)
  const game = new Adventure(world.obstacles)
  const {hero,goblins} = game
  const enemies = goblins.map(() => {
    const goblin = makeGoblin()
    scene.add(goblin.root)
    return goblin
  })
  const fx = effects(scene)
  const hud = createHud(game, canvas, world.terrain, exit)
  actions.forEach(studio.addClip)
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
    goblins.forEach((g,i) => enemies[i].update(g,dt))
    world.update(hero,camera,game.time)
    fx.update([hero],events,dt)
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
