import * as THREE from 'three'
import { Adventure } from './adventure.js'
import { effects, loadField } from './field.js'
import { createHud } from './hud.js'
import { organs, Simulation } from './simulation.js'
import { loadWarrior } from './athlete.js'
import { defaults } from './appearance.js'
import { createRunoff } from './runoff.js'
import { Tactics } from './tactics.js'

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
  const tactics = new Tactics(game)
  const makeWarrior = await loadWarrior(actions)
  const allies = tactics.units.slice(1).map((unit,i) => {
    const rig = makeWarrior()
    scene.add(rig.root)
    const state = new Simulation()
    state.semiSolid = !!i
    const look = { ...defaults, outfit:i ? 'Peasant':'Ranger', style:i ? 1:4,
      color:i ? 'Copper':'Black', tone:i ? 'Light':'Tan', tint:i ? '#eeb33c':'#36c8df' }
    return { unit, rig, state, look }
  })
  const runoff = createRunoff(scene, { adventure:true })
  const fx = effects(scene, tactics.units.length)
  const hud = createHud(game, canvas, world.terrain, exit, tactics, camera)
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
      if (events.some(e=>e.type==='washed' && e.target===hero)) {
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
    const focus = tactics.active ? tactics.units[tactics.selected] || hero : hero
    target.set(focus.x, tactics.active ? .65 : 1.38 - .45*combat, focus.z)
    const elevation = tactics.active ? 1.04 : pitch + Math.max(0, .93 - pitch)*combat
    eye.setFromSphericalCoords(tactics.active ? hud.view.overhead : distance, Math.PI/2 - elevation, yaw)
    camera.position.copy(target).add(eye)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    player.position.set(hero.x, 0, hero.z)
    player.rotation.y = hero.yaw
    player.updateMatrixWorld(true)
    const contacts = pose(sim,dt,hero)
    const legs = [...contacts.legs]
    for (const {unit,rig,state,look} of allies) {
      rig.root.visible = tactics.active
      if (!tactics.active) continue
      if (events.some(e => e.type === 'washed' && e.target === unit)) state.cleanUp()
      for (const key in organs)
        state.volume[key] = Math.min(organs[key], state.volume[key] + organs[key]*dt/180)
      state.motion = motion[unit.action]
      state.step(dt)
      rig.root.position.set(unit.x,0,unit.z)
      rig.root.rotation.y = unit.yaw
      const other = rig.pose(state,dt,unit,look)
      legs.push(...other.legs)
      for (const source of other.sources) {
        source.id = unit.slot + ':' + source.id
        contacts.sources.push(source)
      }
    }
    runoff.update(dt,contacts.sources,legs)
    goblins.forEach((g,i) => enemies[i].update(g,dt))
    world.update(focus,camera,game.time)
    fx.update(game.party,events,dt)
    hud.update(camera, events, sim, runoff.deposited)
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
