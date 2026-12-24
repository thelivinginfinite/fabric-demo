import { actor, begin, distance, face, strikes, FOUNTAIN, GOBLIN_IMPACT, SWORD_IMPACT } from './adventure.js'
import { styles, colors, tones, armorPieces } from './appearance.js'
import { Simulation, organs } from './simulation.js'

export const BATTLE_LIMIT = 40
export const FIELD_Z = -13.5
const outfits = ['Ranger', 'Armored', 'Peasant', 'Athletic']
const armor = Object.keys(armorPieces).filter(name => name !== 'Head_Armet').join(',')
const tints = ['#36c8df', '#fc6a86', '#eeb33c', '#ab86ff', '#54d795', '#719dff', '#ff8845']
const names = ['Mira', 'Nora', 'Iris', 'Juno', 'Kaia', 'Vera', 'Tala', 'Bryn']
const warrior = { health: 100, damage: 12, swing: 1, impact: SWORD_IMPACT }
const goblin = { health: 180, damage: 22, swing: 1.3, impact: GOBLIN_IMPACT }
const motion = { idle: 'stand', run: 'run', attack: 'swing', wash: 'stand' }

function shuffled(items, random) {
  const deck = [...items]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }
  return deck
}

function roster(random) {
  // Deal without replacement so every starting squad has four distinct looks.
  const hair = shuffled(styles.keys(), random)
  const dyes = shuffled(Object.keys(colors), random)
  const skin = shuffled(Object.keys(tones), random)
  const cloth = shuffled(tints, random)
  const squad = shuffled(names, random)
  return shuffled(outfits, random).map((outfit, i) => {
    const sim = new Simulation()
    sim.semiSolid = i % 2 === 1
    sim.severity = .7 + .2 * random()
    const angle = -.15 + i * .45
    return {
      ...actor({ x: (i - 1.5) * 2.3, z: FIELD_Z + 3.4 + .3 * random() }, warrior.health, Math.PI),
      name: squad[i], sim, changes: 0, state: 'field',
      runoff: { bladder: 0, bowel: 0 },
      look: { outfit, armor, style: hair[i], color: dyes[i], tone: skin[i], tint: cloth[i] },
      // Pass between the two pennants, then fan out around the town fountain.
      gate: { x: (i - 1.5) * .86, z: -8.6 },
      station: { x: FOUNTAIN.x + 2.2 * Math.sin(angle), z: FOUNTAIN.z - 2.2 * Math.cos(angle) },
    }
  })
}

function runTo(a, goal, speed, dt) {
  begin(a, 'run')
  const d = distance(a, goal)
  a.yaw = face(a, goal)
  const t = d ? Math.min(1, speed * dt / d) : 1
  a.x += t * (goal.x - a.x)
  a.z += t * (goal.z - a.z)
  return t === 1
}

function active(a) {
  return a.hp > 0 && a.state === 'field'
}

export class Battle {
  constructor(random = Math.random) {
    this.random = random
    this.time = 0
    this.winner = null
    this.warriors = roster(random)
    this.goblins = this.warriors.map(w => ({
      ...actor({ x: w.x, z: FIELD_Z - 3.4 - .3 * random() }, goblin.health, 0), state: 'field',
      post: { x: w.x, z: FIELD_Z },
    }))
    this.actors = [...this.warriors, ...this.goblins]
  }

  get changes() {
    return this.warriors.reduce((total, w) => total + w.changes, 0)
  }

  damage(target, amount, events) {
    if (!active(target)) return
    target.hp = Math.max(target.sim ? 1 : 0, target.hp - amount)
    target.flash = 1
    events.push({ type: 'damage', target, amount })
    if (target.sim && target.hp <= target.maxHp / 4) {
      target.changes++
      target.state = 'fleeing'
      target.throughGate = false
      begin(target, 'run')
      events.push({ type: 'request', target })
    } else if (!target.hp) {
      begin(target, 'dead', 1)
    }
  }

  town(w, dt, events) {
    if (w.state === 'fleeing') {
      if (!w.throughGate) w.throughGate = runTo(w, w.gate, 4.6, dt)
      else if (runTo(w, w.station, 4.6, dt)) {
        w.state = 'changing'
        w.yaw = face(w, FOUNTAIN)
        begin(w, 'wash', 2)
      }
    } else if (w.state === 'changing') {
      if (w.elapsed < w.duration) return
      w.sim.cleanUp()
      w.hp = w.maxHp
      const next = outfits.filter(outfit => outfit !== w.look.outfit)
      w.look.outfit = next[Math.floor(this.random() * next.length)]
      w.state = this.winner ? 'town' : 'returning'
      begin(w, this.winner ? 'idle' : 'run')
      events.push({ type: 'washed', target: w })
    } else if (w.state === 'returning' && runTo(w, w.gate, 3.7, dt)) {
      w.state = 'field'
      begin(w, 'idle')
    }
  }

  fight(a, dt, events) {
    const enemies = a.sim ? this.goblins : this.warriors
    const stats = a.sim ? warrior : goblin
    if (a.action === 'attack') {
      const target = enemies[a.target]
      if (strikes(a, dt, stats.impact) && active(target) && distance(a, target) < 2.15) {
        this.damage(target, Math.round(stats.damage * (.8 + .4 * this.random())), events)
      }
      if (a.elapsed + dt < a.duration) return
      begin(a, 'idle')
    }

    let closest = Infinity
    for (const [i, enemy] of enemies.entries()) {
      if (!active(enemy)) continue
      const d = distance(a, enemy)
      if (d < closest) {
        closest = d
        a.target = i
      }
    }
    if (closest === Infinity) {
      if (a.post && distance(a, a.post) > .05) return runTo(a, a.post, 2.6, dt)
      if (a.post) a.yaw = 0
      return begin(a, 'idle')
    }
    const goal = enemies[a.target]
    if (closest > 1.55) {
      runTo(a, goal, a.sim ? 3.7 : 2.6, dt)
    } else {
      a.yaw = face(a, goal)
      begin(a, 'attack', stats.swing * (.84 + .32 * this.random()))
    }
  }

  // Keep melee groups apart when several fighters converge on the same target.
  separate() {
    for (const [i, a] of this.actors.entries()) {
      if (!active(a)) continue
      for (let j = i + 1; j < this.actors.length; j++) {
        const b = this.actors[j]
        if (!active(b)) continue
        const d = distance(a, b)
        if (d >= 1.04) continue
        const shift = (1.04 - d) / 2
        const x = d ? shift * (a.x - b.x) / d : shift
        const z = d ? shift * (a.z - b.z) / d : 0
        a.x += x
        b.x -= x
        a.z += z
        b.z -= z
      }
      a.z = Math.min(a.z, a.sim ? -8.6 : -10)
    }
  }

  step(dt) {
    const events = []
    if (dt <= 0) return events
    const steps = Math.ceil(dt * 120)
    const h = dt / steps
    // Accumulate across substeps, including a frame in which cleanUp resets wick.
    for (const w of this.warriors) for (const key in organs) w.runoff[key] = 0
    for (let i = 0; i < steps; i++) {
      if (!this.winner) this.time += h
      for (const a of this.actors) {
        a.flash = Math.max(0, a.flash - h * 5)
        if (a.state !== 'field') this.town(a, h, events)
        else if (a.hp && !this.winner && this.time > 1.5) this.fight(a, h, events)
        a.elapsed += h
      }
      for (const w of this.warriors) {
        const sim = w.sim
        sim.motion = motion[w.action]
        for (const key in organs)
          sim.volume[key] = Math.min(organs[key], sim.volume[key] + organs[key] * h / 120)
        sim.step(h)
        for (const key in organs) w.runoff[key] += sim.flow[key] * h
      }
      // Finish existing trips and death animations after the clock stops.
      if (this.winner) continue
      this.separate()
      if (!this.goblins.some(active)) this.winner = 'Warriors'
      else if (this.time >= BATTLE_LIMIT - 1e-9) {
        this.time = BATTLE_LIMIT
        this.winner = 'Goblins'
      }
      if (this.winner) {
        for (const a of this.actors) if (active(a)) begin(a, 'idle')
      }
    }
    for (const w of this.warriors) for (const key in organs) w.sim.flow[key] = w.runoff[key] / dt
    return events
  }
}
