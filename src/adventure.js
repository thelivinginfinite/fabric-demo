export const FOUNTAIN = { x: -2, z: 1.25 }
export const SPAWN = { x: 0, z: 3.5 }
export const LIMIT = 32
export const TOWN_RADIUS = 7
export const DODGE_COOLDOWN = 1.25
export const GOBLIN_IMPACT = .47
export const SWORD_IMPACT = .4

const camps = [[0, -12], [9, -17], [-11, -15], [21, -6], [-22, 4], [13, 16], [-13, 21]]
const town = { x: 0, z: 0, r: TOWN_RADIUS }
const radius = 0.35
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const clamp = v => Math.max(-LIMIT, Math.min(LIMIT, v))
export const strikes = (a, dt, fraction) =>
  a.elapsed < fraction * a.duration && a.elapsed + dt >= fraction * a.duration

export function actor(point, hp, yaw) {
  return { ...point, yaw, hp, maxHp: hp, action: 'idle', elapsed: 0, duration: 0, flash: 0 }
}

export function begin(a, action, duration = 0) {
  if (a.action === action) return
  a.action = action
  a.duration = duration
  a.elapsed = 0
}

// Project a small step out of solid circles, allowing sliding around the edges.
function move(a, dx, dz, obstacles, actors) {
  let x = a.x + dx, z = a.z + dz
  function separate(obj, gap) {
    const vx = x - obj.x, vz = z - obj.z
    if (vx * vx + vz * vz >= gap * gap) return
    if (!vx && !vz) {
      x += gap
      return
    }
    const scale = gap / Math.hypot(vx, vz)
    x = obj.x + vx * scale
    z = obj.z + vz * scale
  }
  for (const other of actors) if (other !== a && other.hp) separate(other, 2 * radius)
  for (const obstacle of obstacles) separate(obstacle, obstacle.r + radius)
  a.x = clamp(x)
  a.z = clamp(z)
}

export function findSpawn(x, z, obstacles) {
  // Search a spiral if a tree or building occupies the preferred clearing.
  for (let i = 0; i < 4096; i++) {
    const d = Math.sqrt(i) / 2
    const point = { x: clamp(x + d * Math.sin(i * 2.4)), z: clamp(z + d * Math.cos(i * 2.4)) }
    if (obstacles.every(o => distance(point, o) > o.r + radius)) return point
  }
  throw new Error('No clear goblin spawn')
}

function inReach(a, b, range, obstacles) {
  const x = b.x - a.x, z = b.z - a.z
  const d = Math.hypot(x, z)
  if (d > range || x * Math.sin(a.yaw) + z * Math.cos(a.yaw) < d * 0.25) return false
  // A sword cannot land through a tree or wall.
  return !obstacles.some(o => {
    const t = ((o.x - a.x) * x + (o.z - a.z) * z) / (d * d)
    return t > 0 && t < 1 && Math.hypot(o.x - a.x - x * t, o.z - a.z - z * t) < o.r
  })
}

export class Adventure {
  constructor(obstacles = []) {
    this.obstacles = obstacles
    this.goblinObstacles = [...obstacles, town]
    this.hero = { ...actor(SPAWN, 100, Math.PI), dodgeCooldown: 0 }
    this.goblins = camps.map(([x, z]) => {
      const spawn = findSpawn(x, z, this.goblinObstacles)
      return { ...actor(spawn, 55, face(spawn, town)), spawn }
    })
    this.party = [this.hero]
    this.actors = [this.hero, ...this.goblins]
    this.level = 1
    this.xp = 0
    this.nextXp = 75
    this.kills = 0
    this.time = 0
  }

  get inTown() {
    return distance(this.hero, town) <= TOWN_RADIUS
  }

  get canWash() {
    return this.hero.hp > 0 && this.hero.action !== 'wash' && distance(this.hero, FOUNTAIN) <= 3.65
  }

  damage(target, amount, events) {
    const hero = this.hero
    target.hp = Math.max(0, target.hp - amount)
    target.flash = 1
    events.push({ type: 'damage', target, amount })
    if (target.hp) return
    const friendly = this.party.includes(target)
    begin(target, 'dead', friendly ? 2 : 1)
    if (friendly) return
    this.kills++
    this.xp += 25
    events.push({ type: 'kill', target, amount: 25 })
    if (this.xp >= this.nextXp) {
      this.xp -= this.nextXp
      this.nextXp += 25
      this.level++
      hero.maxHp += 10
      hero.hp = hero.maxHp
      events.push({ type: 'level', target: hero, amount: this.level })
    }
  }

  control(h, dt, input, first, events) {
    const { x = 0, z = 0 } = input
    const length = Math.hypot(x, z)
    // Choose the next action immediately after a swing to keep held attacks continuous.
    if (h.action === 'attack' && h.elapsed >= h.duration) begin(h, 'idle')
    if (first && input.wash && h.hp && h.action !== 'wash' && distance(h, FOUNTAIN) <= 3.65) {
      begin(h, 'wash', 1.5)
      h.yaw = face(h, FOUNTAIN)
    } else if (first && input.dodge && h.dodgeCooldown <= 1e-9 && h.hp && h.action !== 'wash') {
      begin(h, 'dodge', 0.46)
      h.dodgeCooldown = DODGE_COOLDOWN
      if (length) h.yaw = Math.atan2(x, z)
    } else if (!h.duration) {
      if (length) h.yaw = Math.atan2(x, z)
      if (input.attack) {
        begin(h, 'attack', 0.69)
        let nearest = 3
        for (const g of input.target ? [input.target] : this.goblins) {
          const d = distance(h, g)
          if (g.hp && d < nearest) {
            nearest = d
            h.yaw = face(h, g)
          }
        }
      } else begin(h, !length ? 'idle' : input.walk ? 'walk' : 'run')
    }

    h.dodgeCooldown = Math.max(0, h.dodgeCooldown - dt)
    if (h.action === 'dodge') {
      // Roll past enemies even when surrounded. Resolve body contact again on landing.
      const travel = dt * 5.65
      const actors = h.elapsed + dt >= h.duration ? this.actors : []
      move(h, Math.sin(h.yaw) * travel, Math.cos(h.yaw) * travel, this.obstacles, actors)
    } else if (length && (!h.duration || h.action === 'attack')) {
      const travel = dt * (h.action === 'attack' ? 1.5 : input.walk ? 1.8 : 4.5) / Math.max(1, length)
      // Allies can pass through one another in the narrow town gate.
      move(h, x * travel, z * travel, this.obstacles, this.goblins)
    }

    if (h.action === 'attack' && strikes(h, dt, SWORD_IMPACT) && distance(h, town) > TOWN_RADIUS) {
      for (const g of this.goblins) {
        const power = h === this.hero ? 22 + (this.level - 1) * 4 : 12
        if (g.hp && inReach(h, g, 2.25, this.obstacles)) this.damage(g, power, events)
      }
    }
    h.elapsed += dt
    if (h.action === 'attack' || !h.duration || h.elapsed + 1e-9 < h.duration) return
    if (h.action === 'dead') {
      Object.assign(h, SPAWN, { x: h.slot || 0, yaw: Math.PI, hp: h.maxHp })
      events.push({ type: 'respawn', target: h })
    } else if (h.action === 'wash') {
      const amount = h.maxHp - h.hp
      h.hp = h.maxHp
      events.push({ type: 'washed', target: h, amount })
    }
    begin(h, 'idle')
  }

  think(g, dt, events) {
    let h = this.hero
    let nearest = Infinity
    for (const unit of this.party) {
      const d = distance(g, unit)
      if (unit.hp && distance(unit, town) > TOWN_RADIUS && d < nearest) {
        h = unit
        nearest = d
      }
    }
    const danger = nearest < Infinity
    if (g.action === 'dead') {
      g.elapsed += dt
      if (g.elapsed >= 20 && this.party.every(unit => distance(unit, g.spawn) > 4)) {
        Object.assign(g, actor(g.spawn, g.maxHp, face(g.spawn, town)))
      }
      return
    }
    if (g.action === 'attack' && g.elapsed >= g.duration) begin(g, 'idle')
    if (g.action === 'attack') {
      if (strikes(g, dt, GOBLIN_IMPACT) && danger && h.action !== 'dodge' && inReach(g, h, 1.85, this.obstacles)) {
        this.damage(h, 12, events)
      }
      g.elapsed += dt
      return
    }
    const chase = danger && distance(g, h) < 8 && distance(g.spawn, h) < 13
    const goal = chase ? h : g.spawn
    const d = distance(g, goal)
    if (d > (chase ? 1.35 : 0.1)) {
      begin(g, 'run')
      g.yaw = face(g, goal)
      const travel = dt * 2.35
      move(g, Math.sin(g.yaw) * travel, Math.cos(g.yaw) * travel, this.goblinObstacles, this.actors)
    } else if (chase) {
      g.yaw = face(g, h)
      begin(g, 'attack', 1.45)
    } else {
      begin(g, 'idle')
      g.yaw = face(g, town)
    }
    g.elapsed += dt
  }

  step(dt, input = {}) {
    const events = []
    const steps = Math.ceil(dt * 120)
    for (let i = 0; i < steps; i++) {
      const delta = dt / steps
      this.time += delta
      for (const a of this.actors) a.flash = Math.max(0, a.flash - delta * 5)
      this.party.forEach((unit, j) => this.control(unit, delta, input.orders?.[j] ?? input, i === 0, events))
      for (const g of this.goblins) this.think(g, delta, events)
    }
    return events
  }
}
