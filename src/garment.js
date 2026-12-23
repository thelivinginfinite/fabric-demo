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

  const position = garment.geometry.attributes.position
  const normal = garment.geometry.attributes.normal
  const panel = [...new Set(lower)].filter(i =>
    Math.abs(rest.getX(i)) < .16 && rest.getY(i) > .72 &&
    rest.getY(i) < 1.04 && rest.getZ(i) < .01)
  let load = 0, sway = 0, compression = 0
  function update(state, dt, phase) {
    if (!state.solid && !load) return
    if (!state.solid) {
      load = sway = compression = 0
      position.copyArray(rest.array)
      normal.copyArray(original.attributes.normal.array)
    } else {
      const follow = 1 - Math.exp(-12 * dt)
      load += (Math.min(state.solid, 320) - load) * follow
      sway += (.009 * Math.sin(phase) - sway) * follow
      const squeeze = state.motion === 'squat' ? .2 : .06
      compression += (squeeze * (1 - Math.cos(phase)) - compression) * follow
      const scale = Math.cbrt(load / 100)
      const width = .043 * (1 + compression) + .019 * scale + .01 * state.spec.seal
      const depth = .069 * scale * (1 - compression) * (1 - .22 * state.spec.seal)
      for (const i of panel) {
        const x = rest.getX(i), y = rest.getY(i), z = rest.getZ(i)
        const rear = 1 - smooth(-.098, .005, z)
        const dx = (x - sway) / width
        const dy = (y - .914 + .014 * scale - .03 * compression) / (.043 + .018 * scale)
        const edge = smooth(.72,.81,y) * (1-smooth(.98,1.04,y)) * (1-smooth(.11,.16,Math.abs(x)))
        const offset = depth * rear * edge * Math.exp(-dx*dx - dy*dy)
        position.setXYZ(i, x + offset*x*1.6, y - offset*.48, z - offset)
      }
      garment.geometry.computeVertexNormals()
      // Keep the original smooth normals at the waist and outside the panel.
      for (let i=0; i<normal.count; i++) {
        if (position.getZ(i) === rest.getZ(i)) normal.copyAt(i, original.attributes.normal, i)
      }
    }
    normal.needsUpdate = position.needsUpdate = true
  }
  return { garment, update }
}

function smooth(a,b,x) {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)))
  return t*t*(3-2*t)
}
