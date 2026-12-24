import { actor, begin, distance, findSpawn, FOUNTAIN, LIMIT, TOWN_RADIUS } from './adventure.js'

// Build a half-metre walkability grid once. Orders share the RPG collision radii.
function navigation(obstacles) {
  const size = LIMIT * 4 + 1
  const cell = value => Math.max(0, Math.min(size - 1, Math.round((value + LIMIT) * 2)))
  const index = p => cell(p.x) + size * cell(p.z)
  const point = i => ({ x: (i % size) / 2 - LIMIT, z: Math.floor(i / size) / 2 - LIMIT })
  const blocked = new Uint8Array(size * size)
  for (const o of obstacles) {
    const r = o.r + .4
    for (let z = cell(o.z-r); z <= cell(o.z+r); z++)
      for (let x = cell(o.x-r); x <= cell(o.x+r); x++)
        if (distance(o, point(x+z*size)) < r) blocked[x+z*size] = 1
  }
  const prev = new Int32Array(blocked.length)
  return (start, goal) => {
    const queue = [index(start)], end = index(goal)
    let best = queue[0], closest = Infinity
    prev.fill(-1)
    prev[best] = best
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i], d = distance(point(k), goal)
      if (d < closest) { best = k; closest = d }
      if (k === end) break
      // Prefer straight segments on paths with the same number of steps.
      for (const dx of [0,-1,1]) for (const dz of [0,-size,size]) {
        const n = k + dx + dz
        if (prev[n] !== -1 || blocked[n] || Math.abs(n % size - k % size) > 1) continue
        if (dx && dz && (blocked[k+dx] || blocked[k+dz])) continue
        prev[n] = k
        queue.push(n)
      }
    }
    const path = []
    for (let i = best; i !== queue[0]; i = prev[i]) path.push(point(i))
    // Skip intermediate cells where a direct segment clears every obstacle.
    const route = []
    let from = start
    while (path.length) {
      const next = path.findIndex(to => {
        const x = to.x-from.x, z = to.z-from.z
        return obstacles.every(o => {
          const t = Math.max(0, Math.min(1, ((o.x-from.x)*x+(o.z-from.z)*z)/(x*x+z*z)))
          return Math.hypot(from.x+t*x-o.x,from.z+t*z-o.z) >= o.r+.35
        })
      })
      const i = next < 0 ? path.length-1 : next
      from = path[i]
      route.push(from)
      path.length = i
    }
    return route.reverse()
  }
}

export class Tactics {
  constructor(game) {
    this.game = game
    this.units = [game.hero, ...[-1,1].map(slot => ({
      ...actor({ x:0, z:0 }, 80, Math.PI), slot, dodgeCooldown:0,
    }))]
    this.selected = -1
    this.active = false
  }

  toggle() {
    const { game, units } = this
    this.active = !this.active
    this.selected = -1
    this.route ??= navigation(game.obstacles)
    for (const unit of units) {
      unit.order = null
      if (this.active && unit.slot) {
        const p = findSpawn(game.hero.x + unit.slot, game.hero.z + .65, game.obstacles)
        Object.assign(unit, p)
        if (unit.hp) begin(unit, 'idle')
      }
    }
    game.party = this.active ? units : [game.hero]
    game.actors = [...game.party, ...game.goblins]
  }

  command(kind, target) {
    this.units.forEach((unit,i) => {
      if ((this.selected >= 0 && this.selected !== i) || !unit.hp) return
      if (kind === 'hold') { unit.order = null; return }
      const offset = this.selected < 0 ? unit.slot || 0 : 0
      const goal = kind === 'retreat' ? { x: FOUNTAIN.x + (unit.slot || 0)*1.55, z: FOUNTAIN.z - 2.1 }
        : kind === 'attack' ? target : { x: target.x + offset, z: target.z + Math.abs(offset)*.7 }
      unit.order = { kind, goal, path: this.route(unit, goal), planned: {x:goal.x,z:goal.z} }
    })
  }

  input() {
    return { orders: this.units.map(unit => {
      if (!unit.hp) unit.order = null
      const order = unit.order
      if (!order) return {}
      const { kind, goal } = order
      if (kind === 'attack') {
        if (!goal.hp) { unit.order = null; return {} }
        if (distance(unit, goal) < 1.8 && Math.hypot(unit.x,unit.z) > TOWN_RADIUS)
          return { attack:true, target:goal }
        if (distance(order.planned,goal) > .65) {
          order.path = this.route(unit,goal)
          order.planned = {x:goal.x,z:goal.z}
        }
      }
      if (kind === 'retreat' && distance(unit, goal) < .8) {
        unit.order = null
        return { wash:true }
      }
      while (order.path.length && distance(unit, order.path.at(-1)) < .49) order.path.pop()
      const next = order.path.at(-1)
      if (!next) { unit.order = null; return {} }
      const d = distance(unit,next)
      return { x:(next.x-unit.x)/d, z:(next.z-unit.z)/d }
    }) }
  }
}
