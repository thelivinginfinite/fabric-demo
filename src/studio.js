import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createAthlete } from './athlete.js'
import { createRunoff } from './runoff.js'

function floor(scene) {
  const feet = Array.from({ length: 2 }, () => new THREE.Vector4())
  const material = new THREE.ShaderMaterial({
    uniforms: { feet: { value: feet } },
    transparent: true,
    vertexShader: `
      varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }
    `,
    fragmentShader: `
      varying vec3 point;
      uniform vec4 feet[2];
      float line(float d, float w){
        float aa=fwidth(d)*.65;
        return 1.-smoothstep(w-aa,w+aa,abs(d));
      }
      void main(){
        vec2 p=point.xz;
        float d=length(p);
        float halo=1.-smoothstep(.05,2.2,d);
        vec3 col=mix(vec3(.794,.838,.87),vec3(.914,.94,.956),halo);
        vec2 grid=abs(fract(p*2.+.5)-.5);
        vec2 cell=grid/max(fwidth(p*2.),vec2(.0001));
        float ruling=1.-smoothstep(.08,.85,min(cell.x,cell.y));
        col+=.085*ruling*(1.-.62*halo);
        float angle=atan(p.y,p.x);
        float tick=abs(fract(angle*15.278875+.5)-.5);
        float major=abs(fract(angle*1.2732395+.5)-.5);
        float arc=line(d-.688,.002)+.66*line(d-.777,.0016)
          +line(tick,.038)*line(d-.74,.012);
        col=mix(col,vec3(1.),.94*clamp(arc,0.,1.));
        float accents=step(.956,cos(angle*4.))*line(d-.691,.005)+line(major,.005)*line(d-.736,.028);
        col=mix(col,vec3(.149,.628,.66),.76*clamp(accents,0.,1.));
        col*=1.-.15*exp(-dot(p*vec2(2.75,4.9),p*vec2(2.75,4.9)));
        for(int i=0;i<2;i++){
          vec4 foot=feet[i];
          vec2 delta=(p-foot.xy)*vec2(12.,6.2);
          float r=dot(delta,delta);
          col*=1.-foot.z*(.24*exp(-1.4*r)+.11*exp(-.49*r));
        }
        gl_FragColor=vec4(col,1.-smoothstep(1.6,6.5,d));
      }
    `,
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), material)
  floor.rotation.x = -Math.PI / 2
  floor.renderOrder = -2
  scene.add(floor)
  const shadow = new THREE.Mesh(floor.geometry, new THREE.ShadowMaterial({ color: 0x304559, opacity: 0.19 }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.0004
  shadow.receiveShadow = true
  shadow.renderOrder = -1
  scene.add(shadow)
  return (legs) =>
    legs.forEach(({ ankle, toe }, i) => {
      feet[i].set(
        (ankle.x + toe.x) / 2,
        (ankle.z + toe.z) / 2,
        Math.exp(-12 * Math.max(0, Math.min(ankle.y - 0.09, toe.y - 0.044))),
        0,
      )
    })
}

function lighting(scene, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const studio = new RoomEnvironment()
  scene.environment = pmrem.fromScene(studio, 0.045).texture
  scene.environmentIntensity = 0.35
  studio.dispose()
  pmrem.dispose()
  scene.add(new THREE.HemisphereLight(0xeefaff, 0xffeadb, 0.7))
  const key = new THREE.DirectionalLight(0xfff5ea, 2.06)
  key.position.set(2.5, 4.6, 3.3)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -1.48, right: 1.48, top: 2.4, bottom: -1.3, near: 1, far: 10 })
  key.shadow.normalBias = 0.006
  key.shadow.bias = -0.00018
  key.shadow.radius = 4
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xe7f7ff, 1.75)
  rim.position.set(-3, 2, -3)
  scene.add(rim)
}

export async function createStudio(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 45)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 1.1
  controls.maxDistance = 7
  controls.minPolarAngle = 0.24
  controls.maxPolarAngle = 1.566
  controls.enableDamping = true
  controls.dampingFactor = 0.16
  controls.enablePan = false
  controls.rotateSpeed = 0.64
  controls.zoomSpeed = 0.65
  let tracking = 0,
    floorView = false
  function view(inspect = false) {
    floorView = inspect
    if (inspect) {
      controls.target.set(0, 0.35, 0)
      camera.position.set(-0.67, 1.23, 1.89)
    } else {
      controls.target.set(0, 0.756 + tracking * 0.19, 0)
      camera.position.set(-2.22, 1.52 + tracking * 0.19, 3.89)
    }
    controls.update()
  }
  view()
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  lighting(scene, renderer)
  const updateFeet = floor(scene)
  const runoff = createRunoff(scene)
  const player = new THREE.Group()
  scene.add(player)
  const {pose, addClip} = await createAthlete(player)
  // Prepare hidden outfit variants before the first interactive frame.
  // compileAsync includes invisible meshes but does not upload their maps.
  const maps = new Set()
  scene.traverse(node => {
    if (!node.isSkinnedMesh) return
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) maps.add(value)
      }
    }
  })
  for (const map of maps) renderer.initTexture(map)
  await renderer.compileAsync(scene, camera)
  return {
    renderer, player, pose, addClip, environment: scene.environment,
    field(world, withPlayer = true) {
      controls.enabled = !world
      if (world) {
        if (withPlayer) world.add(player)
      } else {
        scene.add(player)
        player.position.set(0, 0, 0)
        player.rotation.set(0, 0, 0)
        player.updateMatrixWorld(true)
      }
      resize()
    },
    portrait(active,back=false,full=false) {
      controls.minDistance=active ? .5 : 1.1
      if(!active)return view()
      controls.target.set(0,full ? .875 : 1.565,0)
      const distance = full ? 4.1 : 1.19
      camera.position.set(-.38,full ? 1.14 : 1.64,back ? -distance : distance)
      controls.update()
    },
    frame(state, dt) {
      const { sources, legs } = pose(state, dt)
      updateFeet(legs)
      runoff.update(dt, sources, legs)
      if(state.preview){
        camera.zoom=1
        camera.updateProjectionMatrix()
        controls.update()
        renderer.render(scene,camera)
        return
      }
      // Widen framing for overhead motion while preserving user orbit/zoom.
      const target = state.motion === 'jump' ? 1 : state.motion === 'swing' ? 1.25 : 0
      tracking += (target - tracking) * (state.time === 0 ? 1 : 1 - Math.exp(-dt * 6))
      const y = floorView ? 0.35 : 0.756 + 0.19 * tracking
      camera.position.y += y - controls.target.y
      controls.target.y = y
      camera.zoom = floorView ? 1 : 0.997 - 0.21 * tracking
      camera.updateProjectionMatrix()
      controls.update()
      renderer.render(scene, camera)
    },
    reset: runoff.reset,
    view,
    zoom(factor) {
      const offset = camera.position.clone().sub(controls.target)
      camera.position.copy(controls.target).addScaledVector(offset, factor)
      controls.update()
    },
  }
}
