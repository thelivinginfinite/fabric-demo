import * as THREE from 'three'

const { sin, cos, PI } = Math

// The organ previews share an orthographic studio light rig. The custom shader
// shades the contents through the tissue in a single pass without depth sorting.
const vertexShader = /* glsl */ `
  #ifdef BLADDER
    attribute vec3 spherePosition;
  #endif
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec2 vUv;
  uniform float fullness;
  void main() {
    #ifdef BLADDER
      vLocal = spherePosition;
    #else
      vLocal = position;
    #endif
    vNormal = normalMatrix * normal;
    vUv = uv;
    vec3 p = position;
    #ifdef COLON
      float bulk = smoothstep(-.025, .025, fullness - (1. - uv.x));
      p += normal * (.018 * bulk);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vLocal;
  varying vec2 vUv;
  uniform float fullness;
  uniform float surfaceHeight;
  uniform float slope;

  void main() {
    vec3 n = normalize(vNormal);
    float facing = clamp(n.z, 0., 1.);
    vec3 key = normalize(vec3(-.48, .78, .6));
    float diffuse = smoothstep(-.86, .98, dot(n, key));
    float edge = pow(1. - facing, 2.);
    vec3 skin = mix(vec3(.66, .265, .26), vec3(1., .765, .665), diffuse);
    skin += vec3(.1, .047, .047) * max(0., dot(n, normalize(vec3(.9, .55, -.2))));
    skin -= vec3(.09,.15,.08) * edge;

    #ifdef BLADDER
      // Trace the near and far contacts of the inner wall in a slightly
      // elevated view so that the upper surface of the fluid is visible.
      vec2 q = vLocal.xy;
      float depth = sqrt(max(.0, .80 - dot(q,q)));
      float height = surfaceHeight + slope * q.x + .025 * dot(q,q);
      float front = q.y - height + .17 * depth;
      float back = q.y - height - .17 * depth;
      float inFluid = 1. - smoothstep(-.007, .007, back);
      float top = smoothstep(-.008, .008, front);
      vec3 liquid = mix(vec3(.96, .46, .028), vec3(1., .81, .20), depth);
      liquid -= .1 * (q.x - .4 * q.y);
      liquid = mix(liquid, vec3(1., .85, .40) - .06 * q.x, top);
      liquid += .24 * exp(-abs(front)*99.) + .14 * exp(-abs(back)*105.);
      vec3 cavity = mix(skin + vec3(.055,.095,.055), liquid, inFluid);
      skin = mix(skin, cavity, smoothstep(.0, .49, depth));
      skin += .048 * exp(-abs(depth - .18)*17.);
      float angle = atan(q.x, q.y);
      float fibers = sin(40.*angle + 2.*sin(9.*q.x + q.y*15.));
      skin -= vec3(.028,.09,.06) * pow(abs(fibers), 6.) * (1. - smoothstep(.02, .57, depth));
    #endif

    #ifdef COLON
      // The cutaway fills along the centreline, beginning at the rectum.
      float bulk = smoothstep(-.014, .014, fullness - (1. - vUv.x));
      float window = smoothstep(.53, .97, facing);
      vec3 content = mix(vec3(.42,.206,.155), vec3(.85,.51,.24), diffuse);
      skin = mix(skin, content, bulk * window * .93);
      skin *= 1. - .21 * vUv.y;
    #endif

    vec3 halfLight = normalize(key + vec3(0., 0., 1.));
    float h = max(0., dot(n,halfLight));
    float reflection = pow(h, 90.) * .28 + pow(h, 13.) * .074;
    reflection += .21 * pow(max(0., dot(n, vec3(.88,.27,.39))), 20.);
    gl_FragColor = vec4(skin + reflection, 1.);
  }
`

// Sweep variable cross sections along a spline, keeping the radially offset
// vertices of adjacent rings aligned with the curve's transported frame.
function tube(points, radius, segments = 32, folded = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const sides = folded ? 24 : 12
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides)
  const { position, uv } = geometry.attributes
  const vertex = new THREE.Vector3()
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const center = curve.getPointAt(t)
    for (let j = 0; j <= sides; j++) {
      const index = i * (sides + 1) + j
      const theta = (2 * PI * j) / sides
      let r = radius(t)
      if (folded) {
        // Offset the haustra around the tube so the folds do not line up
        // like the ridges of a hose.
        const phase = 21 * PI * t + 0.56 * sin(32 * t) + 0.34 * cos(3 * theta + 6 * t)
        const fold = Math.exp(-3.6 * sin(phase) ** 2) * (1 - THREE.MathUtils.smoothstep(t, 0.84, 0.96))
        r *= 1 - 0.21 * fold + 0.033 * sin(3 * theta + 5 * t)
        uv.setY(index, fold)
      }
      vertex.fromBufferAttribute(position, index).sub(center).multiplyScalar(r).add(center)
      position.setXYZ(index, vertex.x, vertex.y, vertex.z)
    }
  }
  // Share vertices at the texture seam for a continuous specular highlight.
  const indices = geometry.index.array
  for (let i = 0; i < indices.length; ++i) {
    if (indices[i] % (sides + 1) === sides) indices[i] -= sides
  }
  geometry.computeVertexNormals()
  return geometry
}

function makeBowel(add) {
  const colon = [
    [-0.71, -0.56, 0.04],
    [-0.76, -0.31, 0.04],
    [-0.76, -0.04, -0.03],
    [-0.72, 0.24, -0.02],
    [-0.74, 0.53, 0.02],
    [-0.6, 0.67, 0.04],
    [-0.36, 0.63, 0.1],
    [-0.02, 0.55, 0.17],
    [0.31, 0.59, 0.12],
    [0.59, 0.74, 0.03],
    [0.74, 0.66, -0.04],
    [0.75, 0.42, -0.09],
    [0.7, 0.15, -0.08],
    [0.73, -0.1, -0.06],
    [0.7, -0.32, 0.02],
    [0.55, -0.44, 0.08],
    [0.38, -0.35, 0.09],
    [0.16, -0.25, 0.06],
    [-0.035, -0.35, 0],
    [-0.025, -0.57, -0.06],
    [0.01, -0.78, -0.07],
    [0.0, -0.95, -0.06],
  ]
  add(
    tube(
      colon,
      (t) => {
        const taper = THREE.MathUtils.smoothstep(t, 0.42, 0.9)
        const tip = THREE.MathUtils.smoothstep(t, 0.94, 1)
        return (0.213 - 0.054 * taper - 0.075 * tip) * Math.sqrt(1 - Math.max(0, 1 - 29 * t) ** 2)
      },
      290,
      true,
    ),
    'COLON',
  )
  add(
    tube(
      [
        [-0.76, -0.37, 0],
        [-0.73, -0.53, 0],
        [-0.59, -0.66, 0.04],
        [-0.58, -0.78, 0.05],
      ],
      (t) => 0.048 * (1 - t ** 7),
    ),
  )
  add(
    tube(
      [
        [-0.72, -0.24, 0],
        [-0.48, -0.29, -0.05],
        [-0.36, -0.19, -0.1],
        [-0.29, -0.1, -0.13],
      ],
      (t) => 0.109 - 0.023 * t,
    ),
  )
}

const bladderRadius = (y) => 0.85 + 0.17 * y - 0.07 * y * y

function makeBladder(add) {
  const sac = new THREE.SphereGeometry(1, 64, 48)
  const { position } = sac.attributes
  sac.setAttribute('spherePosition', position.clone())
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    const r = bladderRadius(y)
    position.setXYZ(i, r * position.getX(i), y, 0.94 * r * position.getZ(i))
  }
  sac.computeVertexNormals()
  const body = add(sac, 'BLADDER')
  for (const s of [-1, 1]) {
    add(
      tube(
        [
          [s * 0.91, 0.92, -0.36],
          [s * 0.775, 0.53, -0.38],
          [s * 0.72, 0.15, -0.41],
          [s * 0.55, -0.05, -0.39],
          [s * 0.25, -0.25, -0.21],
        ],
        (t) => 0.068 + 0.025 * t,
      ),
    )
  }
  add(
    tube(
      [
        [0.0, -0.46, 0],
        [0.0, -0.72, 0.01],
        [0.0, -0.96, 0.045],
      ],
      (t) => 0.095 + 0.18 * (1 - t) ** 3,
    ),
  )
  return body
}

// Integrate horizontal slices of the inner ellipsoid to map volume to height.
function fluidHeight(fraction) {
  let low = -1,
    high = 1
  for (let i = 0; i < 12; i++) {
    const y = (low + high) * 0.5
    if (0.5 + y * (0.75 - 0.25 * y * y) < fraction) low = y
    else high = y
  }
  return 0.93 * (low + high) * 0.5
}

export function createOrgan(canvas, kind) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setSize(224, 224, false)
  const camera = new THREE.OrthographicCamera(-1.06, 1.06, 1.06, -1.06, 0.1, 10)
  camera.position.z = 4
  const scene = new THREE.Scene()
  const uniforms = { fullness: { value: 0 }, surfaceHeight: { value: 0 }, slope: { value: 0 } }
  function add(geometry, part = 'TUBE') {
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      defines: { [part]: 1 },
    })
    const mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)
    return mesh
  }

  const body = kind === 'bladder' ? makeBladder(add) : makeBowel(add)
  let previous = -1,
    lastChange = -Infinity,
    lastRender = -Infinity
  const invalidate = () => {
    previous = -1
  }
  canvas.addEventListener('webglcontextrestored', invalidate)
  return {
    update(fraction, timeSeconds = 0) {
      // Tiny changes in continuous fill do not require an extra GPU pass.
      fraction = Math.round(THREE.MathUtils.clamp(fraction, 0, 1) * 1000) / 1000
      const changed = fraction !== previous
      if (changed && previous !== -1) lastChange = timeSeconds
      const sinceChange = timeSeconds - lastChange
      if (!changed && (!body || lastRender - lastChange >= 1 || timeSeconds - lastRender < 1 / 20)) return
      if (body) {
        const scale = Math.cbrt(fraction)
        body.scale.set(0.68 + 0.17 * scale, 0.5 + 0.21 * scale, 0.6 + 0.1 * scale)
        body.position.y = body.scale.y - 0.67
        uniforms.surfaceHeight.value = fluidHeight(fraction)
        uniforms.slope.value =
          sinceChange >= 0 && sinceChange < 1
            ? 0.05 * Math.sin(11 * timeSeconds) * Math.exp(-4 * sinceChange)
            : 0
      }
      uniforms.fullness.value = fraction
      previous = fraction
      lastRender = timeSeconds
      renderer.render(scene, camera)
    },
    dispose() {
      canvas.removeEventListener('webglcontextrestored', invalidate)
      scene.children.forEach((mesh) => {
        mesh.geometry.dispose()
        mesh.material.dispose()
      })
      renderer.dispose()
    },
  }
}
