import { Vector3 } from 'three'
import { dialogue } from './dialogue.js'
import { createElement, Castle, Crosshair, FlaskConical, History, Pause, Play,
  RotateCcw, Shield, Shirt, Skull, Swords, Waves, X } from 'lucide'
import { BATTLE_LIMIT } from './battle.js'

const icon = shape => createElement(shape, { 'aria-hidden': true }).outerHTML
const status = { fleeing: 'To town', changing: 'Changing', returning: 'Returning', town: 'In town' }
const clock = seconds => '0:' + String(Math.ceil(seconds)).padStart(2, '0')
const set = (el, value) => {
  if (el.textContent !== String(value)) el.textContent = value
}

const markup = `
  <div class="battle-nav">
    <button id="battleLab" aria-label="Return to lab" title="Return to lab">${icon(FlaskConical)} Lab</button>
    <button id="battleHistory" aria-label="Battle history" title="Battle history">${icon(History)}</button>
  </div>
  <div class="battle-score">
    <div title="Warriors on the field">${icon(Shield)} Warriors <b id="warriorCount"></b></div>
    <div class="battle-time"><small id="battleNumber"></small><strong id="battleClock"></strong></div>
    <div title="Goblins remaining"><b id="goblinCount"></b> Goblins ${icon(Skull)}</div>
  </div>
  <div class="battle-totals">
    <div>${icon(Shirt)} Changes requested <b id="changeCount"></b></div>
    <div>${icon(Waves)} Puddles <b id="puddleVolume"></b></div>
  </div>
  <div class="battle-labels"></div>
  <div id="battleResult" hidden>
    <small></small><strong role="status"></strong><span></span>
    <button id="nextBattle">${icon(Swords)} New battle</button>
  </div>
  <div class="battle-dock">
    <div class="battle-camera">
      <button id="battleAuto" title="Follow the action" aria-label="Follow the action">${icon(Crosshair)}</button>
      <button id="battleTown" title="View town" aria-label="View town">${icon(Castle)}</button>
    </div>
    <div id="battleRoster" aria-label="Select a warrior to follow"></div>
    <div class="battle-playback">
      <button id="battlePause"></button>
      ${[1, 2, 4].map(n => `<button data-pace="${n}">${n}×</button>`).join('')}
    </div>
  </div>
  <dialog id="battleLog" aria-labelledby="logTitle">
    <h2 id="logTitle">${icon(History)} Battle history <button aria-label="Close history">${icon(X)}</button></h2>
    <table><thead><tr><th>Battle</th><th>Result</th><th>Changes requested</th></tr></thead><tbody></tbody></table>
    <p>Warriors have ${BATTLE_LIMIT} seconds to defeat the goblins. At 25% health or less, a warrior requests a change and runs to the fountain. She returns fully healed in a fresh outfit.</p>
    <p>History lasts until you reload the page.</p>
    <button id="restartBattle">${icon(RotateCcw)} End &amp; start new battle</button>
  </dialog>`

export function createBattleHud(canvas, initial, exit, restart, resetCamera) {
  const hud = document.createElement('div')
  hud.id = 'battleHud'
  hud.hidden = true
  hud.innerHTML = markup
  canvas.parentElement.append(hud)
  const $ = selector => hud.querySelector(selector)
  const log = $('#battleLog')
  const speech = dialogue(hud)
  const description = canvas.getAttribute('aria-label')
  const history = []
  let battle, paused = false, speed, view
  const cards = initial.warriors.map((_, i) => {
    const el = document.createElement('button')
    el.innerHTML = `<span><i></i><b></b>${icon(Shirt)}<em></em></span><div></div><small></small>`
    el.onclick = () => watch(view === i ? 'auto' : i)
    $('#battleRoster').append(el)
    return el
  })
  const labels = initial.actors.map(a => {
    const el = document.createElement('div')
    el.className = a.sim ? 'ally-tag' : 'enemy-tag'
    el.innerHTML = a.sim ? '<span></span><i></i>' : '<i></i>'
    $('.battle-labels').append(el)
    return el
  })

  function watch(mode) {
    view = mode
    $('#battleTown').setAttribute('aria-pressed', mode === 'town')
    $('#battleAuto').setAttribute('aria-pressed', mode === 'auto')
    cards.forEach((card, i) => card.setAttribute('aria-pressed', mode === i))
  }
  function pace(rate) {
    speed = rate
    for (const el of hud.querySelectorAll('[data-pace]')) el.setAttribute('aria-pressed', +el.dataset.pace === speed)
  }
  function pause(on) {
    paused = on
    const button = $('#battlePause')
    button.innerHTML = icon(on ? Play : Pause)
    button.title = (on ? 'Resume' : 'Pause') + ' battle'
    button.setAttribute('aria-label', button.title)
    hud.classList.toggle('battle-paused', on)
  }
  function result() {
    return battle.winner ? battle.winner + ' won' : 'In progress'
  }
  function newBattle() {
    history.push({ result: battle.winner ? result() : 'Ended early', changes: battle.changes })
    log.close()
    restart()
    canvas.focus({ preventScroll: true })
  }
  function start(next) {
    battle = next
    speech.reset()
    set($('#battleNumber'), 'Battle ' + (history.length + 1))
    cards.forEach((card, i) => {
      const w = battle.warriors[i]
      for (const el of [card, labels[i]]) el.style.setProperty('--dye', w.look.tint)
      set(card.querySelector('b'), w.name)
      set(labels[i].querySelector('span'), w.name)
    })
    $('#battleResult').hidden = true
    watch('auto')
    pace(speed || 1)
    pause(false)
  }
  $('#battleLab').onclick = exit
  $('#battleTown').onclick = () => watch('town')
  $('#battleAuto').onclick = () => {
    resetCamera()
    watch('auto')
  }
  $('#battlePause').onclick = () => pause(!paused)
  for (const el of hud.querySelectorAll('[data-pace]')) el.onclick = () => pace(+el.dataset.pace)
  $('#nextBattle').onclick = $('#restartBattle').onclick = newBattle
  $('#battleHistory').onclick = () => {
    const entries = [...history, { result: result(), changes: battle.changes }]
    $('tbody').innerHTML = entries.map(({ result, changes }, i) =>
      `<tr><td>#${i + 1}</td><td>${result}</td><td>${changes}</td></tr>`).reverse().join('')
    $('#restartBattle').innerHTML = icon(RotateCcw) + (battle.winner ? 'New battle' : 'End &amp; start new battle')
    log.showModal()
    log.scrollTop = 0
  }
  $('h2 button').onclick = () => log.close()
  window.addEventListener('keydown', e => {
    if (hud.hidden || log.open || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'Escape' || (e.code === 'Space' && !e.target.matches('button:focus-visible'))) {
      e.preventDefault()
      pause(!paused)
    }
  })
  window.addEventListener('blur', () => { if (!hud.hidden) pause(true) })

  const pos = new Vector3()
  function update(camera, deposited, events) {
    const now = battle.warriors[0].sim.time
    for (const {type,target} of events) {
      if (type === 'request') speech.speak(target, now, true)
      else if (type === 'damage' && target.sim) speech.speak(target, now)
    }
    speech.update(camera, now)
    set($('#warriorCount'), battle.warriors.filter(w => w.state === 'field').length)
    set($('#goblinCount'), battle.goblins.filter(g => g.hp).length)
    set($('#battleClock'), clock(BATTLE_LIMIT - battle.time))
    set($('#changeCount'), battle.changes)
    set($('#puddleVolume'), Math.round(deposited) + ' mL')
    battle.actors.forEach((a, i) => {
      const label = labels[i]
      const life = 100 * a.hp / a.maxHp + '%'
      pos.set(a.x, a.sim ? 1.95 : 1.72, a.z).project(camera)
      label.hidden = !a.hp || pos.z > 1 || pos.z < 0 || Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1
      if (!label.hidden) {
        label.style.left = (pos.x + 1) * 50 + '%'
        label.style.top = (1 - pos.y) * 50 + '%'
        label.style.setProperty('--life', life)
      }
      if (!a.sim) return
      const card = cards[i]
      const action = status[a.state] || (a.action === 'attack' ? 'Fighting' : a.action === 'run' ? 'Advancing' : 'On guard')
      set(card.querySelector('small'), action)
      set(card.querySelector('em'), a.changes)
      card.style.setProperty('--life', life)
      card.title = `Follow ${a.name} · ${a.look.outfit} · ${a.hp} HP · ${a.changes} changes requested`
    })
    if (battle.winner && $('#battleResult').hidden) {
      set($('#battleResult small'), 'Battle ' + (history.length + 1))
      set($('#battleResult strong'), battle.winner + ' win')
      set($('#battleResult span'), battle.changes + ' changes requested')
      $('#battleResult').hidden = false
    }
  }
  start(initial)
  return {
    start, update,
    get view() { return view },
    get speed() { return speed },
    get paused() { return paused || log.open },
    enter() {
      hud.hidden = false
      canvas.tabIndex = -1
      canvas.setAttribute('aria-label', 'Squad battle. Drag to orbit, scroll to zoom, Escape to pause.')
      canvas.focus({ preventScroll: true })
    },
    leave() {
      hud.hidden = true
      canvas.removeAttribute('tabindex')
      canvas.setAttribute('aria-label', description)
    },
  }
}
