import { AnimationMixer, Group, LoopOnce } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { asset } from './assets.js'
import { GOBLIN_IMPACT } from './adventure.js'

// The club crosses the target halfway through Quaternius' SwordSlash.
function attackPhase(t) {
  return t <= GOBLIN_IMPACT
    ? 0.5 * t / GOBLIN_IMPACT
    : 0.5 + 0.5 * (t - GOBLIN_IMPACT) / (1 - GOBLIN_IMPACT)
}

export async function loadGoblin() {
  const { scene, animations } = await new GLTFLoader().loadAsync(asset('adventure/goblin.glb'))
  const clips = Object.fromEntries(animations.map(clip => [clip.name, clip]))

  return function createGoblin() {
    const root = new Group()
    const model = clone(scene)
    model.scale.setScalar(0.45)
    model.position.y = 0.009
    root.add(model)

    // Share the geometry, but each goblin needs its own skeleton and hit flash.
    const mesh = model.getObjectByProperty('isSkinnedMesh', true)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.material = mesh.material.clone()
    mesh.material.emissive.set(0xff935c)
    mesh.material.emissiveIntensity = 0

    const mixer = new AnimationMixer(model)
    const actions = {
      idle: mixer.clipAction(clips.Idle),
      run: mixer.clipAction(clips.Run),
      attack: mixer.clipAction(clips.SwordSlash),
      dead: mixer.clipAction(clips.Death),
    }
    let current
    function update({x, z, yaw, action, elapsed, duration, flash}, dt) {
      root.visible = action !== 'dead' || elapsed < duration
      if (!root.visible) return
      root.position.set(x, 0, z)
      root.rotation.y = yaw
      const next = actions[action]
      const timed = action === 'attack' || action === 'dead'
      if (next !== current) {
        next.reset().play()
        if (timed) {
          next.setLoop(LoopOnce, 1)
          next.clampWhenFinished = true
          next.paused = true
        }
        if (current === actions.dead) current.stop()
        else if (current) next.crossFadeFrom(current, 0.1)
        current = next
      }
      if (timed) {
        const t = Math.min(1, elapsed / duration)
        next.time = next.getClip().duration * (action === 'attack' ? attackPhase(t) : t)
      }
      mixer.update(dt)
      mesh.material.emissiveIntensity = flash
    }
    return { root, update }
  }
}
