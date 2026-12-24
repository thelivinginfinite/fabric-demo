import test from 'node:test'
import assert from 'node:assert/strict'
import { Adventure, FOUNTAIN, distance } from '../src/adventure.js'
import { Tactics } from '../src/tactics.js'
import { Simulation } from '../src/simulation.js'

test('commanding a squad keeps the RPG hero, routes around obstacles and shares XP', () => {
  const game = new Adventure([{...FOUNTAIN,r:1.2}, {x:0,z:-2,r:1}])
  const {hero} = game
  const tactics = new Tactics(game)
  function advance(seconds) {
    for (let i=0; i<seconds*60; i++) game.step(1/60,tactics.input())
  }
  tactics.toggle()
  tactics.selected = 1
  tactics.command('move',{x:2,z:2})
  advance(1)
  assert.equal(hero.z,3.5)
  tactics.selected = -1
  tactics.command('attack',game.goblins[0])
  advance(6)
  assert.equal(game.kills,1)
  hero.hp = 50
  tactics.command('retreat')
  advance(7)
  assert.ok(tactics.units.every(u => distance(u,FOUNTAIN)<3.65 && u.hp===u.maxHp))
  tactics.toggle()
  assert.deepEqual(game.party,[hero])
  assert.equal(game.xp,25)
})

test('consistency is captured per release and changes the retained and mobile fractions', () => {
  const sim = new Simulation()
  sim.semiSolid = true
  sim.start('bowel',100)
  sim.semiSolid = false
  sim.step(10)
  assert.ok(Math.abs(sim.softLoad-32)<1e-6)
  assert.ok(sim.spilled>0)
  sim.start('bowel',20)
  sim.step(5)
  assert.ok(Math.abs(sim.solid-sim.softLoad-14.4)<1e-6)
  assert.ok(Math.abs(sim.solid+sim.retained+sim.fabric.bowel+sim.spilled-120)<1e-6)
  sim.cleanUp()
  assert.equal(sim.softLoad,0)
})
