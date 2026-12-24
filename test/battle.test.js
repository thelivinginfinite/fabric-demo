import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle, BATTLE_LIMIT } from '../src/battle.js'
import { distance, FOUNTAIN, TOWN_RADIUS } from '../src/adventure.js'
import { look } from '../src/appearance.js'

function makeBattle(seed) {
  return new Battle(() => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  })
}

test('the randomized squad has independent appearances and simulations, separate from the lab', () => {
  const saved = { ...look }
  const battle = makeBattle(1)
  const { warriors, goblins } = battle
  assert.equal(warriors.length, 4)
  assert.equal(goblins.length, warriors.length)
  assert.ok(goblins.every(g => g.maxHp > warriors[0].maxHp))
  for (const key of ['outfit', 'tint', 'style', 'color', 'tone']) {
    const values = warriors.map(w => w.look[key])
    assert.equal(new Set(values).size, warriors.length)
  }
  assert.ok(warriors.every(w => !w.look.armor.includes('Head_Armet')))
  assert.equal(new Set(warriors.map(w => w.sim)).size, warriors.length)
  const fresh = makeBattle(2)
  assert.notDeepEqual(warriors.map(w => w.look), fresh.warriors.map(w => w.look))
  battle.step(20)
  assert.ok(battle.changes > 0)
  assert.deepEqual(look, saved)
  assert.equal(fresh.changes, 0)
  assert.ok(fresh.warriors.every(w => !w.sim.released))
})

test('a retreat counts once at the damage threshold and the change is completed only at the fountain', () => {
  const battle = makeBattle(3)
  const w = battle.warriors[0]
  const initial = { ...w.look }
  const events = []
  w.sim.start('bladder', 240)
  w.sim.step(7)
  assert.ok(w.sim.spilled > 0)
  battle.damage(w, 74, events)
  assert.equal(w.state, 'field')
  assert.equal(battle.changes, 0)
  battle.damage(w, 1, events)
  assert.equal(w.state, 'fleeing')
  assert.equal(w.action, 'run')
  assert.equal(battle.changes, 1)
  assert.ok(distance(w, { x: 0, z: 0 }) > TOWN_RADIUS)
  battle.damage(w, 24, events)
  assert.equal(w.hp, 25)
  assert.equal(events.filter(e => e.type === 'request').length, 1)
  battle.step(2.5)
  assert.equal(w.state, 'changing')
  assert.ok(distance(w, FOUNTAIN) < 3)
  assert.equal(w.action, 'wash')
  assert.equal(w.hp, 25)
  assert.ok(w.sim.spilled > 0)
  assert.deepEqual(w.look, initial)
  assert.equal(battle.step(2).filter(e => e.type === 'washed' && e.target === w).length, 1)
  assert.equal(w.hp, w.maxHp)
  assert.equal(w.state, 'returning')
  assert.notEqual(w.look.outfit, initial.outfit)
  assert.deepEqual({ ...w.look, outfit: initial.outfit }, initial)
  assert.equal(w.sim.retained + w.sim.solid + w.sim.spilled, 0)
  assert.equal(w.changes, 1)
  battle.step(2.4)
  assert.equal(w.state, 'field')
  assert.ok(w.z <= w.gate.z)
})

test('warriors face stronger attacks, retreat, emit runoff and finish with stable per-battle totals', () => {
  function run(fps) {
    const battle = makeBattle(1)
    const requests = battle.warriors.map(() => 0)
    const hits = [], clubHits = []
    let volume = 0
    for (let frame = 0; frame < fps * (BATTLE_LIMIT + 7); frame++) {
      for (const { type, target, amount } of battle.step(1 / fps)) {
        if (type === 'damage') (target.sim ? clubHits : hits).push(amount)
        if (type === 'request') requests[battle.warriors.indexOf(target)]++
      }
      for (const w of battle.warriors) {
        volume += (w.sim.flow.bladder + w.sim.flow.bowel) / fps
      }
      assert.ok(battle.goblins.every(g => g.z < -TOWN_RADIUS))
    }
    assert.ok(Math.min(...clubHits) > Math.max(...hits))
    assert.ok(volume > 0)
    assert.ok(requests.every(n => n > 0))
    assert.deepEqual(battle.warriors.map(w => w.changes), requests)
    assert.equal(battle.changes, requests.reduce((a, b) => a + b))
    assert.ok(battle.warriors.every(w => w.action === 'idle'))
    assert.equal(battle.winner, 'Warriors')
    assert.ok(battle.goblins.every(g => !g.hp))
    return [battle.time, requests, Math.round(volume)]
  }
  assert.deepEqual(run(15), run(60))
})

test('pause freezes the fight, and surviving goblins win at the deadline', () => {
  const battle = makeBattle(0)
  battle.step(7)
  const before = JSON.stringify(battle)
  assert.deepEqual(battle.step(0), [])
  assert.equal(JSON.stringify(battle), before)
  battle.step(BATTLE_LIMIT - 7)
  assert.equal(battle.winner, 'Goblins')
  assert.ok(battle.goblins.some(g => g.hp))
  const count = battle.changes
  battle.step(8)
  assert.equal(battle.time, BATTLE_LIMIT)
  assert.equal(battle.changes, count)
  assert.ok(battle.warriors.every(w => w.action === 'idle'))
})
