import * as THREE from 'three'

// The emitter and the floor exchange volumes in mL. Positions and velocities
// use metres and seconds. At lab resolution, 0.1 mL in a cell is 1 mm deep.

const G = 9.81
const TAU = 2 * Math.PI
const { clamp } = THREE.MathUtils
const vec = () => new THREE.Vector3()

function makePool(scene, battlefield, adventure) {
  const N = adventure ? 560 : 224
  const AREA = N * N
  // Keep one fixed-cost grid under the entire route from town to the fight.
  // At squad scale each cell displays a 4 cm patch across 12.5 cm of ground
  // so the shallow film is visible from above. Count real mL before scaling.
  const pitch = battlefield || adventure ? 0.125 : 0.01
  const originZ = battlefield ? -9.5 : 0
  const cellArea = battlefield || adventure ? 16 : 1
  let deposited = 0
  const field = () => new Float32Array(AREA)
  const water = field(),
    solids = field(),
    pin = field()
  const flux = field()
  let wave = field(),
    previous = field()
  let left, right, top, bottom, settle, accumulator

  // Spatially varying contact-line pinning keeps a shallow, irregular film
  // behind the advancing front. Both fluids share the same surface texture.
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i - N / 2,
        z = j - N / 2
      pin[i + j * N] = Math.max(
        0.015,
        0.081 +
          0.042 * Math.sin(0.32 * x + 0.41 * z + 2 * Math.cos(0.55 * z - 0.21 * x)) +
          0.034 * Math.sin(0.29 * z - 0.26 * x + 0.5 + 1.4 * Math.sin(0.11 * z + 0.21 * x)) +
          0.014 * Math.sin(0.59 * x - 0.46 * z + 1.8 * Math.cos(0.72 * z)),
      )
    }
  }

  const pixels = new Uint8Array(4 * AREA)
  const texture = new THREE.DataTexture(pixels, N, N)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.08,
    metalness: 0.035,
    transparent: true,
    depthWrite: false,
  })
  // Keep Three's shadowing, environment reflections and tone mapping.
  // Red and green encode the two depths, blue the signed ripple height.
  material.customProgramCacheKey = () => 'pool-' + N
  material.onBeforeCompile = (shader) => {
    shader.uniforms.poolField = { value: texture }
    shader.uniforms.poolOriginZ = { value: originZ }
    shader.uniforms.poolWidth = { value: N * pitch }
    shader.vertexShader =
      'uniform sampler2D poolField; uniform float poolOriginZ, poolWidth; varying vec2 vPool;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 ground = (modelMatrix * vec4(position, 1.)).xz;
        vPool = (ground - vec2(0., poolOriginZ)) / poolWidth + .5;
        vec3 film = texture2D(poolField, vPool).rgb;
        vec2 heights = vec2(.0013, .0018) * film.rg / max(vec2(.01), 1. - film.rg);
        transformed.z += min(.006, heights.x) + min(.018, heights.y)
          + (film.b - .5) * film.r * .002;
      `,
      )
    shader.fragmentShader =
      `
      varying vec2 vPool;
      uniform sampler2D poolField;
      const float cell = 1. / ${N}.;
      float surface(vec2 p) {
        vec3 d = texture2D(poolField, p).rgb;
        return d.r * .31 + d.g * .57 + (d.b - .5) * d.r * .84;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        vec2 p = vPool;
        vec2 warp = sin(p.yx * 91. + 1.53 * sin(p.xy * 67. + p.yx * 43.));
        p += cell * (.71 * warp + .14 * sin(p.yx * 340. + sin(p.xy * 220.)));
        vec2 depths = texture2D(poolField, p).rg;
        float depth = max(depths.x, depths.y);
        if (depth < .014) discard;
        float muddy = smoothstep(.015, .48, depths.y / (depths.x + depths.y));
        vec3 straw = mix(vec3(.53,.35,.06), vec3(.40,.218,.008), depths.x);
        vec3 umber = mix(vec3(.31,.12,.038), vec3(.10,.032,.012), depths.y);
        diffuseColor.rgb = mix(straw, umber, muddy);
        diffuseColor.a = smoothstep(.018, .155, depth)
          * mix(.38 + .39 * depths.x, .91, muddy);
      `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .14 + muddy * .15;')
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec2 dx = vec2(cell * .86, 0.);
        vec2 slope = vec2(surface(p - dx) - surface(p + dx),
                          surface(p - dx.yx) - surface(p + dx.yx));
        normal = normalize(mat3(viewMatrix) * vec3(slope.x, 1., slope.y));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // A small dark contact line and a reflected strip of sky light
        // emphasize curvature at the meniscus and travelling wave crests.
        float rim = 1. - smoothstep(.085, .19, depth);
        vec3 refl = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float shine = smoothstep(.035, .14, length(slope));
        float strip = 1. - smoothstep(.018, .155, abs(refl.y - .425));
        vec3 spec = totalSpecular / (1. + 3.6 * totalSpecular);
        outgoingLight = (.84 * totalDiffuse + spec) * (1. - .55 * rim);
        outgoingLight += (.03 + .38 * strip) * shine * (1. - .5 * muddy);
        #include <opaque_fragment>
      `,
        )
  }
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 64, 64), material)
  pool.name = 'Surface film'
  pool.rotation.x = -Math.PI / 2
  pool.receiveShadow = true
  pool.renderOrder = 2
  scene.add(pool)

  function level(pos) {
    if (pos.y > 0.027) return 0.003
    const i = clamp(Math.floor(pos.x / pitch + N / 2), 1, N - 2)
    const j = clamp(Math.floor((pos.z - originZ) / pitch + N / 2), 1, N - 2)
    const k = j * N + i
    return 0.003 + Math.min(0.006, water[k] * 0.01) + Math.min(0.018, solids[k] * 0.01)
  }

  function deposit(pos, volume, heavy, impulse) {
    deposited += volume
    volume /= cellArea
    const x = clamp(pos.x / pitch + (N - 1) / 2, 2, N - 4)
    const z = clamp((pos.z - originZ) / pitch + (N - 1) / 2, 2, N - 4)
    const i = Math.floor(x),
      j = Math.floor(z)
    const f = heavy ? solids : water
    const a = x - i,
      b = z - j,
      k = j * N + i
    f[k] += volume * (1 - a) * (1 - b)
    f[k + 1] += volume * a * (1 - b)
    f[k + N] += volume * (1 - a) * b
    f[k + N + 1] += volume * a * b
    wave[k] = Math.min(1.7, wave[k] + impulse)
    left = Math.min(left, i - 1)
    right = Math.max(right, i + 2)
    top = Math.min(top, j - 1)
    bottom = Math.max(bottom, j + 2)
    settle = 8
  }

  // A nine-point stencil lets the contact line advance in all directions.
  // Reflect flux at the boundary so none of the mobile liquid is lost.
  function spread(f, mobility, retention) {
    for (let j = top; j <= bottom; j++) {
      for (let k = j * N + left; k <= j * N + right; k++) {
        const mobile = Math.max(0, f[k] - pin[k] * retention)
        flux[k] = (mobility * mobile * mobile) / (mobile + 0.044)
      }
      flux[j * N + left - 1] = flux[j * N + left]
      flux[j * N + right + 1] = flux[j * N + right]
    }
    flux.copyWithin((top - 1) * N + left - 1, top * N + left - 1, top * N + right + 2)
    flux.copyWithin((bottom + 1) * N + left - 1, bottom * N + left - 1, bottom * N + right + 2)
    for (let j = top; j <= bottom; j++) {
      for (let k = j * N + left; k <= j * N + right; k++) {
        const axes = flux[k - 1] + flux[k + 1] + flux[k - N] + flux[k + N]
        const corners = flux[k - N - 1] + flux[k - N + 1] + flux[k + N - 1] + flux[k + N + 1]
        f[k] += 0.8 * axes + 0.2 * corners - 4 * flux[k]
      }
    }
  }

  function step() {
    spread(water, 0.224, 0.78)
    spread(water, 0.224, 0.78)
    spread(solids, 0.06, 3.3)
    let x0 = left,
      x1 = right,
      z0 = top,
      z1 = bottom
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const k = i + j * N
        if (water[k] + solids[k] > 0.002) {
          x0 = Math.min(x0, i - 1)
          x1 = Math.max(x1, i + 1)
          z0 = Math.min(z0, j - 1)
          z1 = Math.max(z1, j + 1)
        }
        const laplace = wave[k - 1] + wave[k + 1] + wave[k - N] + wave[k + N] - 4 * wave[k]
        previous[k] =
          Math.min(1, water[k] * 18) * (wave[k] + 0.915 * (wave[k] - previous[k]) + 0.25 * laplace)
      }
    }
    const tmp = previous
    previous = wave
    wave = tmp
    left = Math.max(1, x0)
    right = Math.min(N - 2, x1)
    top = Math.max(1, z0)
    bottom = Math.min(N - 2, z1)
  }

  function update(dt) {
    if (settle <= 0) return
    settle -= dt
    accumulator += dt
    if (accumulator < 1 / 60 && pool.visible) return
    while (accumulator >= 1 / 60) {
      accumulator -= 1 / 60
      step()
    }
    for (let j = top; j <= bottom; j++) {
      for (let k = j * N + left; k <= j * N + right; k++) {
        pixels[4 * k] = (255 * water[k]) / (0.13 + water[k])
        pixels[4 * k + 1] = (255 * solids[k]) / (0.18 + solids[k])
        pixels[4 * k + 2] = clamp(128 + 127 * wave[k], 0, 255)
      }
    }
    texture.needsUpdate = true
    pool.visible = true
    pool.position.set(((left + right - N + 1) * pitch) / 2, 0.002, originZ + ((top + bottom - N + 1) * pitch) / 2)
    pool.scale.set((right - left + 4) * pitch, (bottom - top + 4) * pitch, 1)
  }

  function reset() {
    left = top = N
    right = bottom = settle = accumulator = deposited = 0
    for (const array of [water, solids, flux, wave, previous, pixels]) array.fill(0)
    pool.visible = false
  }

  reset()
  return {
    get deposited() { return deposited },
    level,
    deposit,
    update,
    reset,
    dispose() {
      pool.removeFromParent()
      pool.geometry.dispose()
      material.dispose()
      texture.dispose()
    },
  }
}

// One dynamic tube buffer and one instanced droplet mesh per liquid. The
// centreline samples are fluid parcels, so a moving source leaves a curved jet.
function makeBatch(scene, heavy) {
  const sides = 9,
    maxRings = 1024,
    maxDrops = 1536
  const material = new THREE.MeshPhysicalMaterial({
    color: heavy ? 0x744021 : 0xe4a927,
    roughness: heavy ? 0.24 : 0.078,
    clearcoat: 0.8,
    clearcoatRoughness: 0.085,
    transparent: true,
    depthWrite: heavy,
    opacity: heavy ? 0.99 : 0.75,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stripeIntensity = { value: heavy ? 0.19 : 0.95 }
    shader.fragmentShader = 'uniform float stripeIntensity;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Narrow specular stripe on the turning side of the jet.
      float facing = dot(normalize(vViewPosition), normal);
      float streak = 1. - smoothstep(.01, .14, abs(normal.x + .39));
      outgoingLight *= .60 + .40 * smoothstep(.16, .82, facing);
      outgoingLight += vec3(streak * stripeIntensity);
      #include <opaque_fragment>
    `,
    )
  }
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), material, maxDrops)
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(maxRings * sides * 3), 3)
  const normals = new THREE.BufferAttribute(new Float32Array(maxRings * sides * 3), 3)
  const triangles = new THREE.BufferAttribute(new Uint16Array(maxRings * sides * 6), 1)
  for (const buffer of [positions, normals, triangles]) buffer.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setIndex(triangles)
  const stream = new THREE.Mesh(geometry, material)
  for (const mesh of [stream, drops]) {
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.renderOrder = 3
    scene.add(mesh)
  }

  const helper = new THREE.Object3D()
  const up = new THREE.Vector3(0, 1, 0)
  const tangent = vec(),
    u = vec(),
    v = vec(),
    normal = vec()
  let rings = 0,
    count = 0
  function drop(particle) {
    if (drops.count >= maxDrops) return
    const { pos, velocity, volume } = particle
    const radius = Math.max(0.00125, 0.0078 * Math.cbrt(volume))
    const stretch = 1 + Math.min(1.6, 0.31 * velocity.length())
    helper.position.copy(pos)
    helper.quaternion.setFromUnitVectors(up, tangent.copy(velocity).normalize())
    helper.scale.set(radius, radius * stretch, radius)
    helper.updateMatrix()
    drops.setMatrixAt(drops.count++, helper.matrix)
  }

  function ring(p, previous, next) {
    if (rings >= maxRings) return
    tangent.subVectors(next?.pos || p.pos, previous?.pos || p.pos).normalize()
    if (!previous) u.set(1, 0, 0)
    if (Math.abs(u.dot(tangent)) > 0.98) u.set(0, 0, 1)
    v.crossVectors(tangent, u).normalize()
    u.crossVectors(v, tangent)
    const speed = Math.max(0.32, p.velocity.length())
    const ripple = (heavy ? 0.19 : 0.085) + 0.18 * Math.min(1, p.age / p.life)
    const radius =
      Math.max(0.0018, (heavy ? 1.53 : 1.28) * Math.sqrt((p.rate * 1e-6) / (Math.PI * speed))) *
      (1 + ripple * Math.sin(p.phase - p.age * 19))
    const base = rings++ * sides
    for (let i = 0; i < sides; i++) {
      const angle = (TAU * i) / sides
      normal.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle))
      const a = base + i,
        b = base + ((i + 1) % sides)
      normals.setXYZ(a, normal.x, normal.y, normal.z)
      positions.setXYZ(
        a,
        p.pos.x + normal.x * radius,
        p.pos.y + normal.y * radius,
        p.pos.z + normal.z * radius,
      )
      if (previous) {
        triangles.setXYZ(count++ * 3, a - sides, b - sides, a)
        triangles.setXYZ(count++ * 3, a, b - sides, b)
      }
    }
  }

  function finish() {
    stream.visible = count > 0
    drops.visible = drops.count > 0
    geometry.setDrawRange(0, count * 3)
    for (const [buffer, length] of [
      [positions, rings * sides * 3],
      [normals, rings * sides * 3],
      [triangles, count * 3],
      [drops.instanceMatrix, drops.count * 16],
    ]) {
      if (!length) continue
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, length)
      buffer.needsUpdate = true
    }
  }
  return {
    begin() {
      rings = count = drops.count = 0
    },
    ring,
    drop,
    finish,
    dispose() {
      drops.removeFromParent()
      stream.removeFromParent()
      drops.dispose()
      drops.geometry.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createRunoff(scene, { battlefield = false, adventure = false } = {}) {
  const pool = makePool(scene, battlefield, adventure)
  const water = makeBatch(scene, false),
    solids = makeBatch(scene, true)
  const channels = new Map()
  const splash = []
  let clock = 0
  let legs = []
  const axis = vec(),
    outward = vec()

  // The animated femur, shin and shoe form tapered contact surfaces. Remove
  // inward velocity so a stream can slide down a leg or break over a shoe.
  function contact(p, heavy) {
    for (const leg of legs) {
      for (const [a, b, r0, r1] of leg.segments) {
        axis.subVectors(b, a)
        outward.subVectors(p.pos, a)
        const t = clamp(outward.dot(axis) / axis.lengthSq(), 0, 1)
        outward.addScaledVector(axis, -t)
        const r = r0 + (r1 - r0) * t
        if (outward.lengthSq() >= r * r) continue
        const distance = outward.length()
        outward.normalize()
        p.pos.addScaledVector(outward, r - distance)
        const normalSpeed = p.velocity.dot(outward)
        if (normalSpeed < 0) {
          p.velocity.addScaledVector(outward, -normalSpeed * (heavy ? 1.015 : 1.09))
          p.velocity.multiplyScalar(heavy ? 0.9 : 0.965)
        }
      }
    }
  }

  function impact(p, channel) {
    const heavy = channel.heavy
    const speed = -p.velocity.y
    const spray = !heavy && speed > 1.1 && Math.random() < 0.58
    const fraction = spray ? 0.12 : 0
    const impulse = !heavy && clock > channel.nextWave ? Math.min(1.45, speed * p.volume * 2.8) : 0
    if (impulse) channel.nextWave = clock + 0.095 + 0.045 * Math.random()
    channel.anchor = p
    pool.deposit(p.pos, p.volume * (1 - fraction), heavy, impulse)
    if (!spray) return
    const count = 1 + Math.floor(Math.random() * 3)
    for (let i = 0; i < count; i++) {
      const angle = TAU * Math.random()
      const lateral = speed * (0.04 + 0.16 * Math.random())
      const velocity = new THREE.Vector3(
        lateral * Math.sin(angle),
        speed * (0.08 + Math.random() * 0.24),
        lateral * Math.cos(angle),
      )
      splash.push({ pos: p.pos.clone(), velocity, volume: (p.volume * fraction) / count })
    }
  }

  function fly(particles, dt, channel) {
    let n = 0
    for (const p of particles) {
      p.pos.addScaledVector(p.velocity, dt)
      p.pos.y -= (G * dt * dt) / 2
      p.velocity.y -= G * dt
      if (channel && p.age < 1.3) contact(p, channel.heavy)
      const y = pool.level(p.pos)
      if (p.pos.y <= y) {
        p.pos.y = y
        if (channel) impact(p, channel)
        else pool.deposit(p.pos, p.volume, false, 0.05)
      } else {
        if (channel) {
          // Release the pinched-off drop with a small velocity perturbation.
          if (p.age < p.life && p.age + dt >= p.life) {
            p.velocity.x += 0.25 * (Math.random() - 0.5)
            p.velocity.z += 0.25 * (Math.random() - 0.5)
            p.velocity.y += 0.41 * (Math.random() - 0.5)
          }
          p.age += dt
        }
        particles[n++] = p
      }
    }
    particles.length = n
  }

  function emit(c, dt, progress) {
    const rate = c.source?.rate || 0
    c.pending += rate * dt
    c.velocity.lerp(c.movement, 1 - Math.exp(-dt * 22))
    // At very low flow the liquid gathers into individual drops at the outlet.
    const continuous = rate >= (c.heavy ? 4 : 3)
    if (!c.pending || (rate && !continuous && c.pending < 0.075)) return
    const pos = c.origin.clone()
    if (c.source) pos.lerp(c.source.position, progress)
    const phase = clock * 58 + c.phase
    const velocity = c.velocity.clone()
    velocity.x += 0.062 * Math.sin(phase * 0.22)
    velocity.z += 0.048 * Math.cos(phase * 0.18)
    velocity.y = Math.min(-0.13, velocity.y * 0.45 - 0.18 - 0.005 * rate)
    const life = continuous
      ? (c.heavy ? 0.08 + 0.009 * rate : 0.117 + 0.017 * rate) + 0.022 * Math.sin(phase * 0.15)
      : 0
    c.jet.push({ pos, velocity, rate, phase, life, age: 0, volume: c.pending })
    c.pending = 0
  }

  function draw() {
    water.begin()
    solids.begin()
    for (const p of splash) water.drop(p)
    for (const c of channels.values()) {
      const batch = c.heavy ? solids : water
      let prev
      for (let i = c.anchor ? -1 : 0; i < c.jet.length; i++) {
        const p = i < 0 ? c.anchor : c.jet[i],
          next = c.jet[i + 1]
        const connected =
          next && p.age < p.life && next.age < next.life && p.pos.distanceToSquared(next.pos) < 0.0064
        if (prev || connected) batch.ring(p, prev, connected ? next : null)
        if (i >= 0 && (!prev || !connected)) batch.drop(p)
        prev = connected ? p : null
      }
    }
    water.finish()
    solids.finish()
  }

  function update(dt, sources = [], contactLegs = []) {
    if (!(dt > 0)) return
    legs = contactLegs
    for (const c of channels.values()) c.source = null
    for (const s of sources) {
      if (!(s.rate > 0)) continue
      const key = s.kind + ':' + s.id
      if (!channels.has(key))
        channels.set(key, {
          heavy: s.kind === 'bowel',
          origin: s.position.clone(),
          velocity: vec(),
          movement: vec(),
          jet: [],
          pending: 0,
          phase: Math.random() * TAU,
          nextWave: 0,
        })
      const c = channels.get(key)
      c.source = s
      c.movement
        .subVectors(s.position, c.origin)
        .multiplyScalar(0.75 / dt)
        .clampLength(0, 1.55)
    }
    const steps = Math.ceil(dt * 120)
    const h = dt / steps
    for (let i = 1; i <= steps; i++) {
      clock += h
      fly(splash, h, null)
      for (const c of channels.values()) {
        c.anchor = null
        fly(c.jet, h, c)
        emit(c, h, i / steps)
      }
    }
    for (const [key, c] of channels) {
      if (c.source) c.origin.copy(c.source.position)
      else if (!c.jet.length) channels.delete(key)
    }
    pool.update(dt)
    draw()
  }

  function reset() {
    channels.clear()
    splash.length = 0
    clock = 0
    pool.reset()
    draw()
  }

  return {
    get deposited() { return pool.deposited },
    update,
    reset,
    dispose() {
      reset()
      pool.dispose()
      water.dispose()
      solids.dispose()
    },
  }
}
