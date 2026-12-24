import * as THREE from 'three'
import { FOUNTAIN, LIMIT } from './adventure.js'

// The same paths determine ground cover, paving, tree placement and the map.
function road(x, z) {
  const ns = Math.abs(x - Math.sin(z * .32) * Math.max(0, Math.abs(z) - 10) * .18)
  const ew = Math.abs(z - 1.2 - Math.sin(x * .24) * Math.max(0, Math.abs(x) - 6) * .22)
  return Math.min(ns - 1.45, ew - 1.1, Math.hypot(x, z) - 5.6)
}

function ground(scene, random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(2048, 2048)
  const { data } = pixels
  const size = 96, scale = size / 2048
  const { sin, cos, min, max } = Math
  for (let row = 0, i = 0; row < 2048; row++) {
    const z = (row - 1024) * scale
    for (let col = 0; col < 2048; col++) {
      const x = (col - 1024) * scale
      const patch = sin(x * .77 + sin(z * .53)) * cos(z * .83) + .38 * sin(x * 2.2 + z) * sin(z * 2.5)
      const grain = random() - .5
      const dirt = min(1, max(0, .5 - 1.7 * road(x, z) + .45 * patch + grain * .6))
      const v = grain * 13 + 6 * sin(z * .21 + x * .37) + patch * (13 - dirt * 5)
      data[i++] = 125 + 87 * dirt + v
      data[i++] = 164 + 10 * dirt + v
      data[i++] = 71 + 48 * dirt + v
      data[i++] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.translate(1024, 1024)
  ctx.scale(1 / scale, 1 / scale)
  for (let i = 0; i < 34000; i++) {
    const x = random() * 76 - 38, z = random() * 76 - 38
    const r = .025 + random() ** 4 * .17
    ctx.fillStyle = random() < .5 ? '#eaffba36' : '#633f2222'
    ctx.beginPath()
    ctx.ellipse(x, z, r, r * .52, random() * 3, 0, Math.PI * 2)
    ctx.fill()
  }
  // Draw the square at a higher resolution than the surrounding forest.
  const square = document.createElement('canvas')
  square.width = square.height = 2048
  const paving = square.getContext('2d')
  paving.translate(1024,1024)
  paving.scale(96,96)
  // Worn sandstone setts taper into the four dirt tracks outside the square.
  for (let j = -31; j <= 31; j++) {
    for (let i = -18; i <= 18; i++) {
      const x = (i + (j % 2) * .5) * .57, z = j * .34
      const distance = Math.hypot(x, z)
      if (road(x, z) > -.12 || random() < (distance - 4.5) / 5) continue
      paving.save()
      paving.translate(x, z)
      paving.rotate((random() - .5) * .08)
      const w = .51 + random() * .05, h = .285 + random() * .04
      paving.fillStyle = '#745840bb'
      paving.beginPath()
      paving.roundRect(-w / 2, -h / 2, w, h + .025, .066)
      paving.fill()
      paving.fillStyle = ['#c1ab8d','#d7c2a6','#c8b8a3','#c2ac97','#d1bda2'][Math.floor(random() * 5)]
      paving.beginPath()
      paving.roundRect(-w / 2, -h / 2, w, h, .06)
      paving.fill()
      paving.restore()
    }
  }
  const stones = new THREE.CanvasTexture(square)
  stones.colorSpace = THREE.SRGBColorSpace
  stones.anisotropy = 4
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(2048/96,2048/96),
    new THREE.MeshLambertMaterial({map:stones, alphaTest:.4, polygonOffset:true, polygonOffsetFactor:-1}))
  plaza.rotation.x = -Math.PI/2
  plaza.receiveShadow = true
  scene.add(plaza)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const land = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map }))
  land.rotation.x = -Math.PI / 2
  land.receiveShadow = true
  scene.add(land)
  return canvas
}

function sky(scene, random) {
  scene.fog = new THREE.Fog(0xc2e7ef, 9, 48)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(132, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 sky;
      void main() {
        sky = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 sky;
      void main(){
        vec3 v = normalize(sky);
        vec3 col = mix(vec3(.85,.94,.91),vec3(.21,.69,.95),smoothstep(-.09,.34,v.y));
        col += vec3(.54,.4,.17) * pow(max(0.,dot(v, normalize(vec3(-.65,.54,-.84)))),15.);
        gl_FragColor = vec4(col,1.);
      }`,
  }))
  scene.add(dome)
  const mountain = new THREE.ConeGeometry(1, 1, 7, 3).toNonIndexed()
  const color = new THREE.Color()
  const colors = []
  for (let i=0; i<mountain.attributes.position.count; i++) {
    const y = mountain.attributes.position.getY(i)
    color.set(y > .1 ? 0xe5f1f2 : y > -.3 ? 0x839bb5 : 0xcde9e9)
    colors.push(color.r, color.g, color.b)
  }
  mountain.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const range = new THREE.InstancedMesh(mountain,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false }), 36)
  const pose = new THREE.Object3D()
  for (let i=0; i<range.count; i++) {
    const a = i * Math.PI * 2 / range.count
    const h = 12 + 19 * random()
    pose.position.set(Math.cos(a) * 64, h * .5 - 3, Math.sin(a) * 64)
    pose.scale.set(13 + random() * 10, h, 17)
    pose.rotation.y = random() * 6
    pose.updateMatrix()
    range.setMatrixAt(i, pose.matrix)
  }
  scene.add(range)
  return dome
}

function light(scene) {
  scene.add(new THREE.HemisphereLight(0xd1eaff, 0xffdab9, 1.12))
  const sun = new THREE.DirectionalLight(0xffedd1, 2.05)
  Object.assign(sun.shadow.camera, { left:-16, right:16, top:16, bottom:-16, near:1, far:65 })
  sun.shadow.normalBias = .024
  sun.shadow.bias = -.00032
  sun.shadow.mapSize.set(2048, 2048)
  sun.castShadow = true
  scene.add(sun, sun.target)
  return hero => {
    const x = Math.round(hero.x), z = Math.round(hero.z)
    sun.target.position.set(x, 0, z)
    sun.position.set(x - 14, 28, z + 9)
  }
}

function cylinder(parent, top, base, height, y, color, sides=12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, base, height, sides),
    new THREE.MeshStandardMaterial({ color, flatShading:true }))
  m.position.y = y
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

function fountain(scene) {
  const group = new THREE.Group()
  group.position.set(FOUNTAIN.x, 0, FOUNTAIN.z)
  scene.add(group)
  const stone = 0xa39987, pale = 0xede1c6, gold = 0xf6ba51
  cylinder(group, 1.17, 1.26, .16, .08, stone)
  cylinder(group, 1.05, 1.13, .12, .22, pale)
  cylinder(group, 1.07, .96, .29, .42, stone)
  cylinder(group, 1.14, 1.14, .11, .6, pale)
  const water = cylinder(group, .98, .98, .03, .66, 0x17ced2)
  water.material.emissive.set(0x086874)
  cylinder(group, .17, .29, .75, .97, pale)
  cylinder(group, .53, .22, .22, 1.32, stone)
  cylinder(group, .55, .55, .07, 1.46, pale)
  cylinder(group, .47, .47, .035, 1.51, 0x43dcf5)
  cylinder(group, .085, .15, .23, 1.63, gold, 8)
  cylinder(group, 0, .11, .22, 1.85, gold, 8)
  const foam = new THREE.MeshBasicMaterial({color:0xceffff, transparent:true, opacity:.76})
  const arc = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(.39,1.52,0), new THREE.Vector3(.72,1.62,0), new THREE.Vector3(.77,.67,0))
  const stream = new THREE.TubeGeometry(arc,10,.027,5)
  const ripples = []
  for(let i = 0; i<8; i++){
    const a = i * Math.PI / 4
    const jet = new THREE.Mesh(stream, foam)
    jet.rotation.y = a
    group.add(jet)
    const ring = new THREE.Mesh(new THREE.RingGeometry(.14,.151,12),foam)
    ring.rotation.x = -Math.PI / 2
    ring.position.set(.77 * Math.cos(a),.68,-.77 * Math.sin(a))
    group.add(ring)
    ripples.push(ring)
  }
  return time => ripples.forEach((ring,i) => ring.scale.setScalar(.72 + .34 * Math.sin(time*7+i*2)))
}

// A pair of gold-trimmed pennants marks the north road.
function banner(scene, x, z) {
  const pole = new THREE.Group()
  scene.add(pole)
  pole.position.set(x,0,z)
  cylinder(pole,.055,.08,3.85,1.925,0x6d4126,7)
  cylinder(pole,.15,.21,.41,.205,0x797567,7)
  cylinder(pole,0,.095,.31,4,0xffbd48,6)
  cylinder(pole,.04,.04,1.27,3.64,0xcf8539,6).rotation.z = Math.PI / 2
  const colors = [0xffc04f, 0x036175, 0xffdc78]
  const shape = [[-.48,3.62],[.48,3.62],[.48,2.17],[0,1.79],[-.48,2.17]]
  const designs = [shape, shape.map(([a,b]) => [a*.86,2.86 + (b-2.86)*.92]),
    [[0,3.41],[.09,2.98],[.32,2.89],[.09,2.79],[0,2.38],[-.09,2.79],[-.32,2.89],[-.09,2.98]]]
  for (const [i, vertices] of designs.entries()) {
    const geometry = new THREE.ShapeGeometry(new THREE.Shape(vertices.map(p => new THREE.Vector2(...p))))
    const flag = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({color: colors[i], side:THREE.DoubleSide}))
    flag.position.z = .09 + .008 * i
    flag.castShadow = true
    pole.add(flag)
  }
  return pole
}

export function landscape(scene, models, battlefield = false) {
  let seed = 183
  function random() {
    seed = Math.imul(1664525,seed) + 1013904223 >>> 0
    return seed / 4294967296
  }
  const sun = light(scene), dome = sky(scene, random)
  const terrain = ground(scene, random)
  // Reserve the north meadow for the two squads and leave the road to town open.
  const clearing = (x,z) => battlefield && z < -7 && z > -20 && Math.abs(x) < 6
  const obstacles = [{ ...FOUNTAIN, r: 1.2 }]
  const streams = fountain(scene)
  const cover = []
  // Split the vegetation into patches so the renderer can cull whole sections.
  const batches = new Map(), patches = []
  const placement = new THREE.Object3D()
  function place(name, x, z, scale, yaw, r=0, hide=0) {
    placement.position.set(x,0,z)
    placement.scale.setScalar(scale)
    placement.rotation.y = yaw
    placement.updateMatrix()
    if(r) obstacles.push({x,z,r})
    if(hide){
      const obj = models.getObjectByName(name).clone()
      obj.applyMatrix4(placement.matrix)
      obj.castShadow = obj.receiveShadow = true
      cover.push({obj,x,z,r:hide})
      scene.add(obj)
    } else {
      const key = [name,Math.floor(x/12),Math.floor(z/12)].join(':')
      if (!batches.has(key)) batches.set(key, { name, matrices:[] })
      batches.get(key).matrices.push(placement.matrix.clone())
    }
  }

  place('house', -6.5, -3.5, .87, .98, 2.92, 4.2)
  place('cottage', 6.4, -4.6, .98, -.55, 2.83, 4)
  place('tower', -9.8, -8.6, .9, .2, 2.35, 3)
  place('inn', 9.8, 6.2, .77, -1.87, 4.15, 5.6)
  place('cottage', -8, 7.6, .88, 2.55, 2.5, 3.5)
  place('market', 4.35, .05, .88, -1.2, 1.29, 1.84)
  place('crate', 3.4, 1.63, .95, .2, .39)
  place('barrel', 4.17, 1.92, 1, 0, .38)
  place('barrel', -4, -.63, 1, 0, .36)
  place('crate', -4.93, -.18, 1, .38, .42)
  place('well', 12, 13, .94, -1.2, .87, 1.5)
  place('bench', -4.5, 3.55, 1, 2.15, .74)
  for (const [x,z] of [[10,-19],[-13,-16],[22,-5],[-24,5],[14,17],[-14,23]]) {
    place('fire',x,z,1,0,.46)
    place('crate',x+1.5,z-1.8,.9,.7,.38)
    place('barrel',x+2.15,z-1.36,.92,1,.35)
  }
  for (const side of [-1,1]) {
    const x = side * 2.25, z = -6.9
    const obj = banner(scene, x, z)
    cover.push({obj,x,z,r:.63})
    obstacles.push({x,z,r:.16})
    place('fence', side * 3.64, -7.1, 1, side * .19, 0)
    for (let j=0; j<4; j++) obstacles.push({ x: side*(2.75+j*.58), z:-7.12, r:.22 })
  }
  // Grove edges frame the meadow. Keep the approach from town clear.
  for (let i=0; i<390; i++) {
    let x = random() * 66 - 33, z = random() * 66 - 33
    const edge = i < 236
    if(edge) {
      const d = (LIMIT + 1 + random() * 10) * (i % 2 ? -1 : 1)
      if (i % 4 < 2) x = d
      else z = d
    }
    if(!edge && (clearing(x,z) || road(x,z) < 2 || Math.hypot(x,z)<10 ||
      obstacles.some(o=>Math.hypot(o.x-x,o.z-z) < o.r+2.1))) continue
    const s = .66 + random() * .74
    const name = random()<.6 ? 'pine':'tree'
    place(name, x, z, s, random()*6, edge ? 0 : .32*s, 1.68*s)
    if(!edge) place('bush', x+.65, z+.36, s*.9, random()*6)
  }
  for(let i=0;i<940;i++){
    const x = random()*66-33, z = random()*66-33
    if (clearing(x,z) || road(x,z) < .12 || Math.hypot(x,z) < 5.6) continue
    const s = .38 + random() * .7
    if(i%9===0) place('rock',x,z,s,random()*6,.52*s)
    else if (i%6===0) place('bush',x,z,s,random()*6)
    else place('flowers',x,z,s,random()*6)
  }
  for(let i=0;i<2800;i++) {
    const x = random()*65-32.5, z = random()*65-32.5
    if (road(x,z) > -.04) place('grass',x,z,.35+random()*.54,random()*6)
  }
  for (const [x,z] of [[-2.75,-6.5],[2.8,-6.42],[-3.67,2.8],[4.49,2.65],[-4.3,1.51]]) {
    place('bush',x,z,.78,0)
    for (let i=0; i<14; i++) {
      place(i%3 ? 'grass':'flowers',x+.98*random()-.5,z+.39+random()*.47,.48+random()*.5,random()*6)
    }
  }
  for(const {name, matrices} of batches.values()){
    const {geometry,material} = models.getObjectByName(name)
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
    matrices.forEach((m,i) => mesh.setMatrixAt(i,m))
    mesh.castShadow = !['grass','flowers'].includes(name)
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    const far = { grass:14, flowers:22 }[name] ?? 40
    patches.push({mesh,range:far + mesh.boundingSphere.radius})
    scene.add(mesh)
  }
  return {
    obstacles, terrain,
    update(hero, camera, time) {
      sun(hero)
      streams(time)
      dome.position.copy(camera.position)
      if (battlefield) {
        scene.fog.near = camera.position.distanceTo(hero) + 2
        scene.fog.far = scene.fog.near + 35
      }
      for(const {mesh,range} of patches)
        mesh.visible = mesh.boundingSphere.center.distanceToSquared(camera.position) < range*range
      // Cut away foreground roofs and foliage when the camera passes behind them.
      const dx = camera.position.x - hero.x, dz = camera.position.z - hero.z
      for (const {obj,x,z,r} of cover) {
        const t = ((x-hero.x)*dx+(z-hero.z)*dz)/(dx*dx+dz*dz)
        const clearance = battlefield ? r + 2 : r
        obj.visible = Math.hypot(x-camera.position.x,z-camera.position.z)<50 &&
          (t<0 || Math.hypot(hero.x+Math.min(1,t)*dx-x,hero.z+Math.min(1,t)*dz-z)>clearance)
      }
    },
  }
}
