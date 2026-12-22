export const products = {
  underwear: { name: 'Underwear', capacity: 120, limit: 48, seal: 0.46, thickness: 0.003, fit: 0 },
  pad: { name: 'Pad', capacity: 80, limit: 35, seal: 0.31, thickness: 0.006, fit: 1 },
  pullup: { name: 'Pull-up', capacity: 300, limit: 55, seal: 0.83, thickness: 0.01, fit: 2 },
  brief: { name: 'Brief', capacity: 450, limit: 70, seal: 0.98, thickness: 0.015, fit: 3 },
}
export const organs = { bladder: 500, bowel: 300 }
const kinds = Object.keys(organs)
const stress = { stand: 0, walk: 0.15, run: 0.56, squat: 0.72, jump: 1 }
const zero = () => ({ bladder: 0, bowel: 0 })

// Illustrative test parameters only. Organ, liner and textile volumes are in mL.
export class Simulation {
  constructor() {
    this.overlay = false
    this.reset()
  }

  reset(product = 'underwear') {
    this.product = product
    this.time = 0
    this.motion = 'stand'
    this.volume = { bladder: 375, bowel: 120 }
    this.retained = 0
    this.core = zero()
    this.released = 0
    this.fabric = zero()
    this.stain = zero()
    this.wick = zero()
    this.flow = zero()
    this.spilled = 0
    this.event = null
  }

  get spec() {
    return products[this.product]
  }
  get saturation() {
    return this.retained / this.spec.capacity
  }

  start(kind, requested) {
    const amount = Math.min(this.volume[kind], requested)
    if (amount > 0 && !this.event) this.event = { kind, amount, remaining: amount }
  }

  // A pulse loads the core at a variable rate. Fast inflow or compression can
  // cause bypass even when nominal capacity has not yet been reached.
  step(dt) {
    if (dt <= 0) return
    const steps = Math.ceil(dt * 120)
    const start = { ...this.wick }
    for (let i = 0; i < steps; i++) this.integrate(dt / steps)
    for (const kind of kinds) this.flow[kind] = (this.wick[kind] - start[kind]) / dt
  }

  integrate(dt) {
    this.time += dt
    const movement = stress[this.motion]
    const pulse = this.event
    if (pulse) {
      const { kind, amount, remaining } = pulse
      const heavy = kind === 'bowel'
      const p = 1 - remaining / amount
      const rate = (heavy ? 32 : 46) * (0.64 + 0.46 * Math.sin(Math.PI * p))
      const dose = Math.min(rate * dt, remaining, this.volume[kind])
      const { capacity, limit, seal } = this.spec
      const pressure = movement * (0.6 + 0.4 * Math.cos(this.time * 10))
      const efficiency = (heavy ? seal : 1) * (1 - pressure * (1 - seal) * 0.45)
      const uptake = Math.min(capacity - this.retained, limit * dt, dose * efficiency)
      this.retained += uptake
      this.core[kind] += uptake
      this.fabric[kind] += dose - uptake
      this.volume[kind] = Math.max(0, this.volume[kind] - dose)
      this.released += dose
      pulse.remaining -= dose
      if (pulse.remaining < 1e-6 || this.volume[kind] < 1e-6) this.event = null
    }

    for (const kind of kinds) {
      const heavy = kind === 'bowel'
      const excess = Math.max(0, this.fabric[kind] - (heavy ? 17 : 9) * (1 - 0.3 * movement))
      const drained = excess * (1 - Math.exp(-dt * (heavy ? 2.4 : 5.6)))
      this.fabric[kind] -= drained
      this.spilled += drained
      // The wet front diffuses more slowly than the pool behind it.
      this.wick[kind] += drained
      const target = this.fabric[kind] + this.wick[kind]
      this.stain[kind] += (target - this.stain[kind]) * (1 - Math.exp(-dt * 2.7))
    }
  }
}
