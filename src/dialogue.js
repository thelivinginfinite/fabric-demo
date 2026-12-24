import { Vector3 } from 'three'

const alarm = ['They’re too strong!', 'Help! Over here!', 'Watch out!', 'Get it away from me!']
const retreat = ['Back to town!', 'I need to get out!', 'I can’t hold them!', 'Cover my retreat!']

// One voice at a time keeps the battlefield readable during group retreats.
export function dialogue(parent) {
  const bubble = document.createElement('div')
  bubble.className = 'fear-bubble'
  bubble.setAttribute('role','status')
  bubble.hidden = true
  parent.append(bubble)
  const pos = new Vector3()
  let speaker, until = -1, priority = false
  function speak(unit, time, fleeing = false) {
    if (time < until + .8 && (!fleeing || priority)) return
    priority = fleeing
    speaker = unit
    const lines = fleeing ? retreat : alarm
    bubble.textContent = lines[Math.floor(Math.random()*lines.length)]
    until = time + 1.65
  }
  function update(camera, time) {
    bubble.hidden = !speaker || time >= until
    if (bubble.hidden) return
    pos.set(speaker.x, 2.15, speaker.z).project(camera)
    bubble.hidden = pos.z > 1 || pos.z < 0 || Math.abs(pos.x)>1 || Math.abs(pos.y)>1
    bubble.style.left = 'clamp(85px,' + (pos.x+1)*50 + '%,calc(100% - 85px))'
    bubble.style.top = (1-pos.y)*50 + '%'
  }
  return { speak, update, reset() { speaker = null; until = -1 } }
}
