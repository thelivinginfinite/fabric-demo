import test from 'node:test'
import assert from 'node:assert/strict'
import { Adventure, DODGE_COOLDOWN, FOUNTAIN, LIMIT, SPAWN, TOWN_RADIUS } from '../src/adventure.js'
import { Simulation } from '../src/simulation.js'

test('free movement normalizes diagonals, respects obstacles and stops at the map edge', () => {
  const game = new Adventure([{ x: 0, z: 0, r: 1 }, { x: 0, z: -12, r: 1 }])
  const { hero, goblins } = game
  assert.ok(Math.hypot(goblins[0].x, goblins[0].z + 12) > 1)
  game.step(1, { z: -1 })
  assert.ok(hero.z > 1 && hero.z < 1.5)
  game.step(1, { x: 1, z: 1, walk: true })
  assert.ok(Math.abs(hero.x - 1.8 / Math.sqrt(2)) < 1e-6)
  game.step(9, { x: 1 })
  assert.equal(hero.x, LIMIT)
})

test('washing locks movement, heals once on completion and requires the town fountain', () => {
  const game = new Adventure([{ ...FOUNTAIN, r: 1 }])
  const { hero } = game
  hero.hp = 36
  assert.ok(game.canWash)
  assert.deepEqual(game.step(1, { wash: true, z: -1 }), [])
  assert.equal(hero.action, 'wash')
  assert.equal(hero.z, SPAWN.z)
  assert.equal(hero.hp, 36)
  const state = JSON.stringify(game)
  game.step(0, { dodge: true })
  assert.equal(JSON.stringify(game), state)
  assert.deepEqual(game.step(0.5), [{ type: 'washed', target: hero, amount: 64 }])
  assert.equal(hero.hp, hero.maxHp)
  game.step(1, { x: 1 })
  assert.ok(game.inTown && !game.canWash)
  assert.deepEqual(game.step(2, { wash: true }), [])
})

test('cleanup changes a used product and clears residue without resetting fullness or lab settings', () => {
  const sim = new Simulation()
  sim.reset('pad')
  sim.severity = 0.7
  sim.start('bladder', 250)
  sim.step(10)
  sim.start('bowel', 110)
  sim.step(1)
  assert.ok(sim.saturation && sim.solid && sim.spilled && sim.event)
  const volume = { ...sim.volume }
  const time = sim.time
  sim.cleanUp()
  assert.equal(sim.time, time)
  assert.deepEqual(sim.volume, volume)
  assert.equal(sim.product, 'pad')
  assert.equal(sim.severity, 0.7)
  assert.equal(sim.event, null)
  assert.equal(sim.saturation + sim.released + sim.solid + sim.spilled, 0)
  for (const pair of [sim.core, sim.fabric, sim.stain, sim.wick, sim.flow, sim.load]) {
    assert.deepEqual(pair, { bladder: 0, bowel: 0 })
  }
  sim.motion = 'run'
  sim.step(0.5)
  assert.equal(sim.event, null)
})

test('running north engages a goblin, timed strikes and rewards agree across frame rates', () => {
  for (const fps of [15, 60, 120]) {
    const game = new Adventure()
    const { hero, goblins: [g] } = game
    const events = []
    for (let i = 0; i < fps * 3; i++) game.step(1 / fps, { z: -1 })
    assert.ok(!game.inTown && g.z > g.spawn.z)
    assert.equal(g.action, 'attack')
    assert.equal(hero.hp, hero.maxHp)
    for (let i = 0; i < fps * 2; i++) {
      events.push(...game.step(1 / fps, { attack: true }))
      if (i < 0.2 * fps) assert.equal(g.hp, g.maxHp)
    }
    assert.equal(hero.hp, 88)
    assert.equal(g.action, 'dead')
    assert.equal(game.kills, 1)
    assert.equal(game.xp, 25)
    assert.deepEqual(events.map(e => e.type), ['damage', 'damage', 'damage', 'damage', 'kill'])
    game.step(3, { z: 1 })
    game.step(18)
    assert.ok(game.inTown)
    assert.equal(g.hp, g.maxHp)
    assert.equal(g.action, 'idle')
  }
})

test('a dodge evades the telegraphed hit and cannot be repeated until cooldown ends', () => {
  const game = new Adventure()
  const { hero } = game
  game.step(3, { z: -1 })
  game.step(0.52)
  game.step(0.46, { z: -1, dodge: true })
  assert.equal(hero.hp, hero.maxHp)
  assert.ok(hero.z < game.goblins[0].z)
  game.step(0.1, { dodge: true })
  assert.equal(hero.action, 'idle')
  game.step(DODGE_COOLDOWN)
  game.step(0.1, { dodge: true })
  assert.equal(hero.action, 'dodge')
})

test('a solid obstacle blocks sword hits in both directions', () => {
  const game = new Adventure([{ x: 0, z: -11.4, r: 0.2 }])
  const { hero, goblins: [g] } = game
  hero.z = -10.8
  assert.deepEqual(game.step(1, { attack: true }), [])
  assert.equal(hero.hp, hero.maxHp)
  assert.equal(g.hp, g.maxHp)
})

test('the town boundary cancels incoming damage, and defeat returns the hero there', () => {
  const game = new Adventure()
  const { hero, goblins: [g] } = game
  hero.z = -7.1
  g.z = -8
  game.step(0.1)
  assert.equal(g.action, 'attack')
  game.step(0.1, { z: 1 })
  game.step(1)
  assert.ok(game.inTown && Math.hypot(g.x, g.z) >= TOWN_RADIUS)
  assert.equal(hero.hp, hero.maxHp)
  hero.hp = 1
  game.step(0.7, { z: -1 })
  game.step(1)
  assert.equal(hero.action, 'dead')
  assert.equal(hero.hp, 0)
  assert.equal(game.step(2)[0].type, 'respawn')
  assert.ok(game.inTown && game.canWash)
  assert.equal(hero.hp, hero.maxHp)
})

test('attacks strike a forward arc and leveling restores health and increases max HP', () => {
  const game = new Adventure()
  const { hero, goblins } = game
  hero.hp = 50
  hero.z = -10
  for (const [i, [x, z]] of [[0, -11], [-1, -11], [1, -11], [0, -9]].entries()) {
    Object.assign(goblins[i], { x, z, hp: 1 })
  }
  const events = game.step(0.3, { attack: true })
  assert.ok(goblins[3].hp > 0)
  assert.equal(game.kills, 3)
  assert.equal(events.at(-1).type, 'level')
  assert.equal(game.level, 2)
  assert.equal(game.xp, 0)
  assert.equal(game.nextXp, 100)
  assert.equal(hero.hp, 110)
  assert.equal(hero.maxHp, 110)
})
