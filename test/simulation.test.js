import test from 'node:test'
import assert from 'node:assert/strict'
import { Simulation, products, organs } from '../src/simulation.js'

test('automatic exertion releases depend on severity and include retained solids', () => {
  const sim = new Simulation()
  advance(sim, 10)
  near(sim.released, 0)
  sim.motion = 'jump'
  sim.severity = 0
  advance(sim, 10)
  near(sim.released, 0)
  sim.severity = .55
  advance(sim, 14)
  assert.ok(sim.volume.bladder < 375 && sim.volume.bowel < 120)
  near(sim.solid, (120 - sim.volume.bowel) * .72)
  near(sim.released, sim.solid + sim.retained + sim.fabric.bladder + sim.fabric.bowel + sim.spilled)
  sim.reset()
  near(sim.solid, 0)
})

function advance(sim, seconds, hz = 60) {
  for (let i = 0; i < Math.round(seconds * hz); i++) sim.step(1 / hz)
}

function near(actual, expected, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`)
}

test('default pulse saturates the product, wets fabric, then produces runoff', () => {
  const sim = new Simulation()
  sim.start('bladder', 250)
  advance(sim, 1)
  assert.equal(sim.spilled, 0)
  assert.ok(sim.retained > 0)
  advance(sim, 12)
  assert.equal(sim.event, null)
  near(sim.saturation, 1)
  near(sim.volume.bladder, 125)
  near(sim.fabric.bladder, 9)
  near(sim.spilled, 121)
  near(sim.stain.bladder, 130, 0.01)
})

test('volume balances across every product and activity, including consecutive mixed releases', () => {
  for (const product of Object.keys(products)) {
    for (const motion of ['stand', 'walk', 'run', 'jump', 'crouch','swing']) {
      const sim = new Simulation()
      sim.reset(product)
      sim.motion = motion
      let integrated = 0
      for (const kind of Object.keys(organs)) {
        sim.start(kind, 1000)
        let frames = 0
        while (sim.event || frames < 600) {
          const dt = frames % 2 === 0 ? 1 / 15 : 1 / 60
          sim.step(dt)
          integrated += dt * (sim.flow.bladder + sim.flow.bowel)
          assert.ok(sim.retained >= 0 && sim.saturation <= 1)
          assert.ok(++frames < 1000)
        }
        near(sim.volume[kind], 0)
      }
      near(sim.released, 495)
      near(sim.retained, sim.core.bladder + sim.core.bowel)
      near(sim.released, sim.retained + sim.solid + sim.fabric.bladder + sim.fabric.bowel + sim.spilled)
      near(integrated, sim.spilled)
    }
  }
})

test('the same release agrees across playback frame rates', () => {
  const results = [15, 30, 60, 120].map((hz) => {
    const sim = new Simulation()
    sim.motion = 'run'
    sim.start('bladder', 92)
    advance(sim, 6, hz)
    return sim.retained
  })
  for (const result of results) near(result, results[0], 0.01)
})

test('pause freezes state and clean product selection removes previous exposure', () => {
  const sim = new Simulation()
  sim.start('bowel', 100)
  advance(sim, 2)
  assert.ok(sim.stain.bowel > 0)
  const paused = JSON.stringify(sim)
  sim.step(0)
  assert.equal(JSON.stringify(sim), paused)
  sim.reset('brief')
  assert.equal(sim.spilled + sim.retained + sim.stain.bowel + sim.fabric.bowel, 0)
  sim.start('bladder', 200)
  advance(sim, 9)
  near(sim.retained, 200)
  near(sim.spilled, 0)
})

test('motion increases bypass flow under otherwise identical loading', () => {
  function retain(motion) {
    const sim = new Simulation()
    sim.motion = motion
    sim.start('bladder', 100)
    advance(sim, 4)
    return sim.retained
  }
  assert.ok(retain('jump') < retain('walk'))
  assert.ok(retain('run') < retain('stand'))
})
