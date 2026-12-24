import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { createRunoff } from '../src/runoff.js'

// Read a depth sample using the same world-to-texture mapping as the shader.
function sample(scene, x, z) {
  const pool = scene.getObjectByName('Surface film')
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
  pool.material.onBeforeCompile(shader)
  const { poolField, poolWidth, poolOriginZ } = shader.uniforms
  const { data, width } = poolField.value.image
  const pixel = v => Math.floor((v / poolWidth.value + 0.5) * width)
  const index = 4 * (pixel(x) + pixel(z - poolOriginZ.value) * width)
  return data[index] + data[index + 1]
}

test('separate warriors leave persistent puddles in the field and town until battle reset', () => {
  const scene = new Scene()
  const runoff = createRunoff(scene, { battlefield: true })
  const sources = [
    { id: 'a', kind: 'bladder', position: new Vector3(-4, 0.7, -19), rate: 42 },
    { id: 'b', kind: 'bladder', position: new Vector3(3, 0.7, -13), rate: 30 },
  ]
  runoff.update(0.1, sources)
  assert.equal(runoff.deposited, 0)
  for (let i = 0; i < 9; i++) runoff.update(0.1, sources)
  runoff.update(1)
  assert.ok(Math.abs(runoff.deposited - 72) < 1e-6)

  sources[0].position.set(0, 0.7, 1)
  runoff.update(0.5, [sources[0]])
  runoff.update(1)
  assert.ok(Math.abs(runoff.deposited - 93) < 1e-6)
  assert.ok(sample(scene, -4, -19) > 0)
  assert.ok(sample(scene, 3, -13) > 0)
  assert.ok(sample(scene, 0, 1) > 0)
  assert.equal(sample(scene, 0, -6), 0)

  runoff.update(0.1, sources)
  runoff.reset()
  runoff.update(1)
  assert.equal(runoff.deposited, 0)
  assert.equal(sample(scene, 3, -13), 0)
  assert.ok(scene.children.every(mesh => !mesh.visible))
  runoff.dispose()
  assert.equal(scene.children.length, 0)
})
