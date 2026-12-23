import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createGarment } from '../src/garment.js'

test('solid loading moves the garment, preserves the body and resets cleanly', () => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0,.90,-.13, .04,.91,-.14, .01,.93,-.12,
    0,1.1,0, .05,1.12,0, .02,1.15,0,
  ], 3))
  geometry.setIndex([0,1,2,3,4,5])
  geometry.computeVertexNormals()
  const body = new THREE.SkinnedMesh(geometry)
  new THREE.Group().add(body)
  const original = geometry.attributes.position.array.slice()
  const { garment, update } = createGarment(body)
  const p = garment.geometry.attributes.position
  const state = { solid:100, motion:'stand', spec:{seal:.46} }
  update(state,1,0)
  assert.ok(p.getY(0) < original[1])
  assert.ok(p.getZ(0) < original[2])
  const loaded = p.getZ(0)
  state.motion = 'squat'
  update(state,1,Math.PI)
  assert.ok(p.getZ(0) > loaded)
  assert.deepEqual(body.geometry.attributes.position.array,original)
  assert.deepEqual(garment.geometry.attributes.clothRest.array,original)
  state.solid = 0
  update(state,0,0)
  assert.deepEqual(p.array,original)
  assert.deepEqual(garment.geometry.attributes.normal.array,geometry.attributes.normal.array)
})
