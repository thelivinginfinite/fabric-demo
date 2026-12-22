import * as THREE from 'three'
import { asset } from './assets.js'
import { makeMaterials } from './materials.js'

const vector = (...args) => new THREE.Vector3(...args)
const quat = () => new THREE.Quaternion()
const { sin, cos, PI, max } = Math

// Periodic, cubic interpolation through hip, shin and toe pitch angles
// from heel strike to push-off, recovery and the next heel strike.
const runCycle = [
  [0.66, 0.04, 0],
  [0.39, -0.31, 0],
  [-0.12, -0.56, 0.41],
  [-0.32, -0.95, 0.89],
  [0.07, -1.62, 1.18],
  [0.73, -1.31, 0.99],
  [1.13, -0.59, 0.32],
  [0.97, -0.08, 0.07],
]
const walkCycle = [
  [0.42, 0.3, -0.13],
  [0.26, -0.01, 0],
  [0.02, -0.08, 0],
  [-0.24, -0.29, 0.07],
  [-0.34, -0.54, 0.34],
  [-0.05, -0.72, 0.62],
  [0.41, -0.32, 0.17],
  [0.51, 0.19, 0],
]
function sample(sequence, t, axis) {
  const i = Math.floor(t)
  const f = t - i
  const read = (j) => sequence[(i + j + 8) % 8][axis]
  const a = read(-1),
    b = read(0),
    c = read(1),
    d = read(2)
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}

// The mesh pack stores metre-scale bind positions, welded normals, UVs,
// four joint indices and weights per vertex, then 16-bit triangle indices.
function geometryFor(data, [, vertices, count, offset]) {
  const g = new THREE.BufferGeometry()
  function read(Type, stride) {
    const a = new Type(data, offset, stride * vertices)
    offset += a.byteLength
    return new THREE.BufferAttribute(a, stride)
  }
  g.setAttribute('position', read(Float32Array, 3))
  g.setAttribute('normal', read(Float32Array, 3))
  g.setAttribute('uv', read(Float32Array, 2))
  g.setAttribute('skinIndex', read(Uint8Array, 4))
  g.setAttribute('skinWeight', read(Float32Array, 4))
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(data, offset, count), 1))
  return g
}

// Warp all facial layers together so enlarged eyes and lashes stay aligned.
function styleFace(geometry, name) {
  const p = geometry.attributes.position
  const smooth = THREE.MathUtils.smoothstep
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    if (y < 1.505 || z < .13) continue
    const side = Math.sign(x)
    const dx = Math.abs(x) - .032, dy = y - 1.635
    const eye = Math.exp(-((dx / .027) ** 2 + (dy / .020) ** 2)) * smooth(z,.16,.19)
    const jaw = smooth(y,1.505,1.55) * (1 - smooth(y,1.565,1.62))
    x *= 1 - jaw * .19
    x += side * dx * .55 * eye
    y += (dy * .76 + dx * .105 - .002) * eye
    z -= .009 * smooth(z,.217,.246) * (1 - smooth(Math.abs(x),.005,.028))
    if (name === 'Eyes') z -= .002
    if (name === 'Brow') y = 1.652 + (y - 1.652) * .71
    p.setXYZ(i,x,y,z)
  }
}

// Model the retained solid as a chain of compressible lobes. Their pressure
// spreads over the seat panel before skinning, including the shadow mesh.
function seatPanel(mesh) {
  const g = mesh.geometry, p = g.attributes.position
  const rest = p.array.slice()
  const panel = []
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) < .16 && p.getY(i) > .69 && p.getY(i) < 1.03 && p.getZ(i) < .115)
      panel.push(i)
  }
  let last = 0, shift = 0, compression = 0
  return (state, dt) => {
    const volume = state.solid
    if (!volume && !last) return
    const speed = {stand:0, walk:5.45, run:9.5, jump:4.13, squat:2.85}[state.motion]
    const phase = speed * state.time
    const follow = 1 - Math.exp(-dt * 12)
    shift += (Math.sin(phase) * .011 - shift) * follow
    compression += ((1 - Math.cos(phase)) * (state.motion === 'squat' ? .22 : .09) - compression) * follow
    const scale = Math.cbrt(Math.min(volume,320) / 100)
    const width = .041 * (1 + compression) + .021 * scale + .01 * state.spec.seal
    const depth = .066 * scale * (1 - compression) * (1 - .22 * state.spec.seal)
    for (const i of panel) {
      const x = rest[i*3], y = rest[i*3+1], z = rest[i*3+2]
      const rear = 1 - THREE.MathUtils.smoothstep(z,.008,.11)
      const along = y - .857 + .018 * scale - .035 * compression
      let pressure = 0
      for (let j = -1; j <= 1; j++) {
        const dx = (x - shift - j * .009) / width
        const dy = (along - j * .038 * scale) / (.037 + .011 * scale)
        pressure += Math.exp(-dx*dx-dy*dy) * (j === 0 ? .61 : .43)
      }
      const offset = depth * rear * pressure
      p.setXYZ(i,x + offset*x*1.9,y - offset*.48,z - offset)
    }
    last = volume
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}

function makeRig(scene, data, kit, materials) {
  const bones = {},
    rest = {},
    meshes = {}
  const group = new THREE.Group()
  for (const [name, , point] of kit.joints) {
    const b = (bones[name] = new THREE.Bone())
    b.name = name
    rest[name] = vector(...point)
    b.position.copy(rest[name])
  }
  for (const [name, parent] of kit.joints) {
    if (parent) {
      bones[name].position.sub(rest[parent])
      bones[parent].add(bones[name])
    } else group.add(bones[name])
  }
  group.updateMatrixWorld(true)
  const rig = new THREE.Skeleton(kit.joints.map(([name]) => bones[name]))
  for (const info of kit.meshes) {
    const name = info[0]
    const mesh = new THREE.SkinnedMesh(geometryFor(data, info), materials[name])
    if (['Top','Brow','Eyes','Lash'].includes(name)) styleFace(mesh.geometry, name)
    group.add(mesh)
    mesh.bind(rig)
    mesh.frustumCulled = false
    mesh.castShadow = !['Eyes', 'Lash', 'Brow'].includes(name)
    mesh.receiveShadow = true
    if (name === 'Hair')
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: materials.Hair.map,
        alphaTest: 0.4,
      })
    meshes[name] = mesh
  }
  scene.add(group)
  return { bones, rest, meshes, group }
}

// Solve limb rotations from the measured neutral pose, preserving the rig's
// bone lengths. Positions for both feet are evaluated before grounding.
function motionController({ bones: b, rest: r, group }) {
  const blend = { stand: 1, walk: 0, run: 0, jump: 0, squat: 0 }
  let stride = 0,
    exercise = 0,
    previous = 'stand'
  const sides = [1, -1].map((s) => {
    const suffix = s > 0 ? '.L' : '.R'
    const joint = (k) => b[k + suffix]
    const segment = (a, c) => r[c + suffix].clone().sub(r[a + suffix])
    const thigh = segment('upperleg01', 'lowerleg01')
    const calf = segment('lowerleg01', 'foot')
    const arm = segment('upperarm01', 'lowerarm01')
    const forearm = segment('lowerarm01', 'wrist')
    return { s, joint, thigh, calf, arm, forearm }
  })
  const target = vector(),
    upper = quat(),
    lower = quat(),
    body = quat()
  const orientation = (q, segment, x, z, a) => {
    target.set(x, -cos(a), sin(a) + z).normalize()
    return q.setFromUnitVectors(segment.clone().normalize(), target)
  }
  return function pose(state, dt) {
    const { time, motion } = state
    if (previous !== motion || time === 0) exercise = 0
    if (time === 0) stride = 0
    previous = motion
    for (const k in blend) {
      const factor = time === 0 ? 1 : 1 - Math.exp(-dt * 10)
      blend[k] += ((motion === k ? 1 : 0) - blend[k]) * factor
    }
    const { run, walk, jump, squat, stand } = blend
    stride += dt * (run * 9.5 + walk * 5.45)
    exercise += dt
    const deep = squat * (0.5 - 0.5 * cos(2.85 * exercise))
    const jumpCycle = (exercise % 1.52) / 1.52
    const crouch =
      jump *
      (jumpCycle < 0.3
        ? sin((jumpCycle * PI) / 0.3) ** 2
        : jumpCycle > 0.65 && jumpCycle < 0.95
          ? sin(((jumpCycle - 0.65) * PI) / 0.3) ** 2
          : 0)
    const flight = jump * max(0, 1 - ((jumpCycle - 0.475) / 0.175) ** 2)
    const tilt = 0.5 * deep + 0.31 * crouch + 0.18 * run + 0.045 * walk + 0.013 * sin(time * 2.6)
    const twist = (0.12 * walk + 0.235 * run) * cos(stride) + 0.038 * stand
    const lean = 0.027 * stand + 0.036 * walk * sin(stride)
    b.spine04.rotation.set(0.45 * tilt, twist * 0.5, lean * 0.55)
    b.spine02.rotation.set(0.55 * tilt, twist * 0.5, lean * 0.45)
    b.neck01.rotation.set(-tilt * 0.46, -twist * 0.4, -lean * 0.4)
    b.head.rotation.set(-tilt * 0.39 - 0.017, -twist * 0.29 + 0.075 * stand, -lean * 0.5)
    body.copy(b.spine04.quaternion).multiply(b.spine02.quaternion)
    let ground = -Infinity
    for (const { s, joint, thigh, calf, arm, forearm } of sides) {
      const cycle = s * cos(stride + 0.62)
      const phase = (stride * 4) / PI + (s > 0 ? 0 : 4)
      const angle = (k) => run * sample(runCycle, phase, k) + walk * sample(walkCycle, phase, k)
      const hip = 0.037 + angle(0) + 1.18 * deep + 0.64 * crouch + 0.24 * flight + 0.065 * stand * s
      const knee = -0.023 + angle(1) - 0.55 * deep - 0.41 * crouch - 0.1 * flight + 0.065 * stand * s
      const toePitch = angle(2) + 0.49 * flight
      orientation(
        upper,
        thigh,
        s * (0.128 * stand + 0.07 * jump + 0.116 * squat + 0.17 * deep + 0.025 * walk - 0.045 * run),
        0,
        hip,
      )
      orientation(lower, calf, s * (0.069 * stand + 0.046 * jump + 0.12 * squat - 0.154 * deep), 0, knee)
      joint('upperleg01').quaternion.copy(upper)
      joint('lowerleg01').quaternion.copy(upper).invert().multiply(lower)
      const foot = quat().setFromEuler(new THREE.Euler(toePitch, 0.08 * s, 0))
      joint('foot').quaternion.copy(lower).invert().multiply(foot)
      const dy = -thigh.clone().applyQuaternion(upper).y - calf.clone().applyQuaternion(lower).y
      const height =
        toePitch < 0 ? 0.086 - 0.031 * sin(toePitch) : 0.086 * cos(toePitch) + 0.147 * sin(toePitch)
      ground = max(ground, dy + height)
      // Counter-swing at the shoulders. The hands curl during running.
      const swing = -(0.43 * walk + 0.73 * run) * cycle
      const lift = 1.65 * deep - 0.67 * crouch + 2.53 * flight
      const armPitch = -0.14 + swing + lift - 0.24 * run + 0.055 * stand * s + 0.019 * sin(time * 2.4)
      const elbowPitch = armPitch + 0.25 + 0.14 * walk + 1.14 * run + 0.12 * crouch
      orientation(upper, arm, s * (0.31 + 0.25 * flight - 0.07 * run), 0, armPitch)
      orientation(lower, forearm, s * (0.12 - 0.4 * deep - 0.52 * run - 0.16 * walk), 0, elbowPitch)
      joint('upperarm01').quaternion.copy(body).invert().multiply(upper)
      joint('lowerarm01').quaternion.copy(upper).invert().multiply(lower)
      joint('wrist').rotation.set(0.03, -0.13 * s, -s * 0.017)
      for (let digit = 2; digit <= 5; digit++) {
        for (let link = 1; link <= 3; link++)
          joint('finger' + digit + '-' + link).rotation.z = -s * (0.26 + 0.52 * run + 0.032 * (digit - 2))
      }
    }
    const sit = -0.395 * sin(1.18 * deep + 0.64 * crouch) + 0.423 * sin(0.55 * deep + 0.41 * crouch)
    group.position.set(
      0.021 * sin(stride) * (run + walk) + 0.017 * stand,
      ground - 0.9137 + 0.239 * flight + 0.045 * run * sin(stride) ** 2,
      -0.09 + sit,
    )
    group.updateMatrixWorld(true)
  }
}

function outlets(mesh, uniforms) {
  const vertices = mesh.geometry.attributes.position
  function find(x, y, z) {
    let dist = Infinity,
      nearest
    const aim = vector(x, y, z),
      p = vector()
    for (let i = 0; i < vertices.count; i++) {
      const d = p.fromBufferAttribute(vertices, i).distanceToSquared(aim)
      if (d < dist) {
        dist = d
        nearest = i
      }
    }
    return nearest
  }
  function at(index) {
    const p = vector().fromBufferAttribute(vertices, index)
    return mesh.localToWorld(mesh.applyBoneTransform(index, p))
  }
  // Store the very same seam samples in the shader and on the animated
  // mesh. This keeps the moving wet front attached to its dripping edge.
  const samples = new Float32Array(35 * 4 * 4)
  const texture = new THREE.DataTexture(samples, 35, 4, THREE.RGBAFormat, THREE.FloatType)
  const tracks = ['bladder', 'bowel'].map((kind, k) => {
    const dir = kind === 'bladder' ? 1 : -1
    const seat = find(0, 0.816, 0.089 + dir * 0.029)
    const path = [-1, 1].map((s, j) =>
      Array.from({ length: 35 }, (_, i) => {
        const y = 0.811 - 0.019 * i
        const x =
          0.097 +
          (0.91 - y) * 0.109 -
          0.066 +
          (0.042 * (0.815 - y)) / 0.7 +
          0.014 * sin(y * 14 + s) +
          0.01 * sin(y * 36 + s) +
          0.006
        const vertex = find(s * x, y, 0.093 + dir * 0.053)
        vector()
          .fromBufferAttribute(vertices, vertex)
          .toArray(samples, 4 * (35 * (2 * k + j) + i))
        return vertex
      }),
    )
    return { kind, seat, path }
  })
  uniforms.seams.value = texture
  texture.needsUpdate = true
  return function sources(state) {
    const result = []
    for (const { kind, seat, path } of tracks) {
      const rate = state.flow[kind]
      if (rate < 0.001) continue
      const fraction = kind === 'bladder' ? 0.34 : 0.15
      const p = at(seat)
      p.y -= 0.007 + state.spec.thickness
      result.push({ id: 'center', position: p, kind, rate: rate * (1 - fraction) })
      for (let i = 0; i < 2; i++) {
        const reach =
          (0.018 + Math.sqrt(state.stain[kind]) * (kind === 'bladder' ? 0.063 : 0.033)) * (i ? 0.85 : 1.15)
        const index = Math.min(33.99, reach / 0.019)
        const a = Math.floor(index)
        const leg = at(path[i][a]).lerp(at(path[i][a + 1]), index - a)
        result.push({ id: 'leg' + i, position: leg, kind, rate: rate * fraction * (i ? 0.33 : 0.67) })
      }
    }
    return result
  }
}

export async function createAthlete(scene) {
  const [kit, data, { materials, uniforms }] = await Promise.all([
    fetch(asset('athlete/kit.json')).then((r) => r.json()),
    fetch(asset('athlete/kit.bin')).then((r) => r.arrayBuffer()),
    makeMaterials(),
  ])
  const rig = makeRig(scene, data, kit, materials)
  const pose = motionController(rig)
  const sources = outlets(rig.meshes.Pants, uniforms)
  const deform = seatPanel(rig.meshes.Pants)
  const legs = ['L', 'R'].map((side) => {
    const joints = ['upperleg01', 'lowerleg01', 'foot'].map((k) => rig.bones[k + '.' + side])
    const [hip, knee, ankle, toe] = Array.from({ length: 4 }, () => vector())
    return {
      toe,
      ankle,
      segments: [
        [hip, knee, 0.086, 0.057],
        [knee, ankle, 0.056, 0.032],
        [ankle, toe, 0.056, 0.048],
      ],
      update() {
        joints[0].getWorldPosition(hip)
        joints[1].getWorldPosition(knee)
        joints[2].getWorldPosition(ankle)
        joints[2].localToWorld(toe.set(0, -0.04, 0.138))
      },
    }
  })
  return (state, dt) => {
    pose(state, dt)
    deform(state, dt)
    legs.forEach((leg) => leg.update())
    uniforms.clock.value = state.time
    uniforms.wet.value.set(state.stain.bladder, state.stain.bowel)
    uniforms.draining.value.set(state.flow.bladder, state.flow.bowel)
    uniforms.padding.value = state.spec.thickness + state.saturation * 0.006
    uniforms.overlay.value = state.overlay
    uniforms.fit.value = state.spec.fit
    uniforms.core.value.set(state.core.bladder, state.core.bowel).divideScalar(state.spec.capacity)
    return { sources: sources(state), legs }
  }
}
