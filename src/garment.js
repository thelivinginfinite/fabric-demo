// Split the rendered triangles at the waist. The garment keeps the native
// skin weights and a separate position buffer for pressure and gravity.
export function createGarment(body) {
  const original = body.geometry
  const rest = original.attributes.position
  const upper = [], lower = []
  const indices = original.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i+1], c = indices[i+2]
    const y = Math.min(rest.getY(a), rest.getY(b), rest.getY(c))
    const triangles = y < 1.065 ? lower : upper
    triangles.push(a,b,c)
  }
  const garment = body.clone()
  garment.name = 'Leggings'
  garment.geometry = original.clone()
  garment.geometry.setIndex(lower)
  body.geometry = original.clone()
  body.geometry.setIndex(upper)
  body.parent.add(garment)
  for (const mesh of [body, garment]) mesh.geometry.setAttribute('clothRest', rest)

  return { garment, update: createPanel(garment, original, lower) }
}

export function createPanel(garment, original, lower) {
  const rest = original.attributes.position
  const position = garment.geometry.attributes.position
  const normal = garment.geometry.attributes.normal
  const panel = [...new Set(lower)].filter(i =>
    Math.abs(rest.getX(i)) < .16 && rest.getY(i) > .72 &&
    rest.getY(i) < 1.04 && rest.getZ(i) < .01)
  // Damped mass response in metres. Substeps keep landing impulses stable
  // at high playback speed and preserve the exact paused shape.
  let load = 0, sway = 0, compression = 0, sag = 0
  let lateralSpeed = 0, verticalSpeed = 0
  function update(state, dt, phase) {
    if (!state.solid && !load) return
    if (!state.solid) {
      load = sway = compression = sag = lateralSpeed = verticalSpeed = 0
      position.copyArray(rest.array)
      normal.copyArray(original.attributes.normal.array)
    } else {
      if (!dt) return
      const support = state.spec.seal
      const stride = {walk:.006, run:.012, swing:.009}[state.motion] || 0
      const crouching = state.motion === 'crouch'
      const jump = state.motion === 'jump' ? phase / (2*Math.PI) % 1 : 0
      const impact = jump ? Math.exp(-(((jump-.705)/.042)**2)) : 0
      const flight = jump>.31 && jump<.69
      const squeeze = crouching ? .36*crouchDepth(phase) : .16*impact + stride*4*(1-Math.cos(phase*2))
      const stiffness = 175 + support*170
      const damping = 13 + support*6
      const steps = Math.ceil(dt*120)
      const h = dt/steps
      for(let step=0;step<steps;step++){
        load += (state.solid-load)*(1-Math.exp(-7*h))
        compression += (squeeze-compression)*(1-Math.exp(-13*h))
        const mass = 1-Math.exp(-load/115)
        const targetX = stride*Math.sin(phase)*mass*(1.3-support*.6)
        const gravity = (flight ? .32 : 1) + impact*1.35 + stride*12*Math.cos(phase*2)
        const targetY = .052*mass*gravity*(1-.48*support)*(1-compression)
        lateralSpeed += h*(stiffness*(targetX-sway)-damping*lateralSpeed)
        verticalSpeed += h*(stiffness*(targetY-sag)-damping*verticalSpeed)
        sway += h*lateralSpeed
        sag += h*verticalSpeed
      }
      // Distribute the retained volume over a tapered lower pocket and
      // an upper tension zone. Widening the patch reduces its projection.
      const scale = Math.cbrt(Math.min(load,480)/100)
      const softness = (state.softLoad || 0) / state.solid
      const width = (.028+.023*scale+.008*support)*(1+.65*compression)*(1+.7*softness)
      const height = (.031+.021*scale)*(1+.35*softness)
      const depth = Math.min(.093, .000001*load/(Math.PI*width*height*.48))*(1-.25*support)
      for (const i of panel) {
        const x = rest.getX(i), y = rest.getY(i), z = rest.getZ(i)
        const rear = 1 - smooth(-.098, .005, z)
        const dx = (x - sway) / width
        const dy = (y - .91 + .42*sag - .032*compression) / height
        const edge = smooth(.72,.81,y) * (1-smooth(.98,1.04,y)) * (1-smooth(.11,.16,Math.abs(x)))
        const pocket = Math.exp(-dx*dx - dy*dy)
        const tension = Math.exp(-.65*dx*dx - .72*(dy-.84)**2)
        const pressure = rear*edge*(.8*pocket+.28*tension)
        const offset = depth * pressure
        position.setXYZ(i, x + offset*x*1.6 + sway*pressure, y - sag*pressure, z - offset)
      }
      garment.geometry.computeVertexNormals()
      // Keep the original smooth normals at the waist and outside the panel.
      for (let i=0; i<normal.count; i++) {
        if (position.getZ(i) === rest.getZ(i)) normal.copyAt(i, original.attributes.normal, i)
      }
    }
    normal.needsUpdate = position.needsUpdate = true
  }
  return update
}

export function crouchDepth(phase) {
  return smooth(.08,.92,.5-.5*Math.cos(phase))
}

function smooth(a,b,x) {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)))
  return t*t*(3-2*t)
}

// The Knight export packs trousers and rigid plates in a single indexed
// mesh. Follow the connected surface from the waistband across UV seams.
export function knightPanel(mesh) {
  const original = mesh.geometry
  const p = original.attributes.position
  const index = original.index.array
  const weld = new Map()
  const parent = Array.from({length:p.count},(_,i)=>i)
  function root(i){
    while(parent[i]!==i)i=parent[i]
    return i
  }
  let waist=0
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join('/')
    if(weld.has(key))parent[i]=weld.get(key)
    else weld.set(key,i)
    if(p.getY(i)>p.getY(waist))waist=i
  }
  for(let i=0;i<index.length;i+=3){
    const a=root(index[i])
    parent[root(index[i+1])]=a
    parent[root(index[i+2])]=a
  }
  const cloth=[], metal=[]
  for(let i=0;i<index.length;i+=3){
    const part=root(index[i])===root(waist)?cloth:metal
    part.push(index[i],index[i+1],index[i+2])
  }
  const g=mesh.geometry=original.clone()
  g.setAttribute('clothRest',p)
  g.setIndex([...cloth,...metal])
  g.clearGroups()
  g.addGroup(0,cloth.length,0)
  g.addGroup(cloth.length,metal.length,1)
  return createPanel(mesh,original,cloth)
}
