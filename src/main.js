import './style.css'
import './appearance.css'
import './adventure.css'
import './battle.css'
import './tactics.css'
import {styles,colors,tones,look,defaults,armorPieces} from './appearance.js'
import { asset } from './assets.js'
import {
  createElement,
  Check,
  Pause,
  Play,
  Droplets,
  Droplet,
  CircleHelp,
  Shirt,
  ChevronDown,
  ShieldCheck,
  RotateCcw,
  Waves,
  Layers,
  Plus,
  Minus,
  Maximize,
  Minimize,
  X,
  Activity,
  ChartColumn,
  Orbit,
  LocateFixed,
  Eye,
  EyeOff,
  Square,
  UserRound,
  Swords,
  Flag,
} from 'lucide'
import { createStudio } from './studio.js'
import { createOrgan } from './anatomy.js'
import { Simulation, organs, products } from './simulation.js'
import { motionIcons } from './motions.js'

const $ = (selector) => document.querySelector(selector)
const all = (selector) => document.querySelectorAll(selector)
const sim = new Simulation()
const amounts = { bladder: 250, bowel: 100 }
const speeds = [0.25, 0.5, 1, 2]
const activities = Object.keys(motionIcons)
let fluid = 'bladder',
  speed = 1,
  paused = false,
  studio
const dialog = $('dialog')
const icon = (shape) =>
  createElement(shape, { width: 20, height: 20, 'stroke-width': 1.9, 'aria-hidden': 'true' })
const upper = (text) => text[0].toUpperCase() + text.slice(1)
const symbols = {
  flag: Flag,
  swords: Swords,
  user: UserRound,
  'circle-help': CircleHelp,
  'chevron-down': ChevronDown,
  'shield-check': ShieldCheck,
  'rotate-ccw': RotateCcw,
  'chart-column': ChartColumn,
  shirt: Shirt,
  droplets: Droplets,
  droplet: Droplet,
  layers: Layers,
  waves: Waves,
  activity: Activity,
  plus: Plus,
  minus: Minus,
  maximize: Maximize,
  x: X,
  orbit: Orbit,
  locate: LocateFixed,
  eye: Eye,
}
for (const el of all('[data-icon]')) el.replaceWith(icon(symbols[el.dataset.icon]))
$('#products').innerHTML = Object.entries(products)
  .map(
    ([key, p]) => `
  <button class="product" data-product="${key}">
    <span class="check">${icon(Check).outerHTML}</span>
    <img src="${asset('products/' + key + '.svg')}" alt="">${p.name}
    <small>${p.capacity} mL</small>
  </button>`,
  )
  .join('')
$('#organs').innerHTML = Object.keys(organs)
  .map(
    (key) => `
  <div class="organ">
    <div class="organ-info">
      <canvas aria-label="${upper(key)} fullness in 3D" id="${key}-model"></canvas>
      <div>
        <div class="row"><label for="${key}">${upper(key)}</label><output for="${key}"></output></div>
        <small id="${key}-ml"></small>
      </div>
    </div>
    <input type="range" id="${key}" aria-label="${upper(key)} fullness" min="0" max="${organs[key]}">
  </div>`,
  )
  .join('')
$('#motions').innerHTML = activities
  .map(
    (key) => `
  <button data-motion="${key}">${motionIcons[key]}${upper(key)}</button>`,
  )
  .join('')
$('#rates').innerHTML = speeds.map((n) => `<button data-rate="${n}">${n}×</button>`).join('')

function mark(group, key) {
  for (const el of all('[data-' + group + ']'))
    el.setAttribute('aria-pressed', el.dataset[group] === String(key))
}

const views = {}
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text
}
function slider(el, value, maximum) {
  el.max = maximum
  el.value = value
  el.style.setProperty('--fill', (maximum ? (100 * value) / maximum : 0) + '%')
  el.setAttribute('aria-valuetext', value + ' mL')
}
function setAmount() {
  const limit = sim.event?.amount ?? Math.floor(sim.volume[fluid] + 0.0001)
  const dose = sim.event ? Math.ceil(sim.event.remaining) : Math.min(limit, amounts[fluid])
  slider($('#amount'), dose, limit)
  setText($('#dose'), dose + (sim.event ? ' mL left' : ' mL'))
  $('#amount').disabled = !!sim.event || !limit
  $('#release').disabled = !studio || (!sim.event && !dose)
}
function buttons() {
  if (sim.event?.automatic) fluid = sim.event.kind
  const percent = Math.round(sim.severity * 100)
  $('#severity').value = percent
  $('#severity').style.setProperty('--fill', percent + '%')
  $('#level').textContent = percent ? percent + '%' : 'Off'
  mark('motion', sim.motion)
  mark('product', sim.product)
  mark('fluid', fluid === 'bowel' && sim.semiSolid ? 'semi' : fluid)
  mark('rate', speed)
  document.body.classList.toggle('paused', paused)
  $('.status span').textContent = paused ? 'Paused' : 'Live'
  const pause = $('#pause')
  pause.replaceChildren(icon(paused ? Play : Pause))
  const action = (paused ? 'Resume' : 'Pause') + ' simulation'
  pause.setAttribute('aria-label', action)
  pause.title = action + ' (Space)'
  const release = $('#release')
  const running = !!sim.event
  $('.volume label').textContent = sim.event?.automatic ? 'Exertion' : 'Volume'
  release.classList.toggle('stop', running)
  for (const el of all('[data-fluid]')) el.disabled = running
  for (const key of Object.keys(organs)) $('#' + key).disabled = key === sim.event?.kind
  release.querySelector('svg').replaceWith(icon(running ? Square : Droplet))
  release.querySelector('span').textContent = running ? 'Stop release' : 'Trigger release'
  setAmount()
}

function measurements() {
  for (const [key, max] of Object.entries(organs)) {
    const value = Math.round(sim.volume[key])
    const fraction = sim.volume[key] / max
    views[key]?.update(fraction, sim.time)
    slider($('#' + key), value, max)
    setText($(`output[for="${key}"]`), Math.round(fraction * 100) + '%')
    setText($('#' + key + '-ml'), value + ' / ' + max + ' mL')
  }
  const sat = Math.round(sim.saturation * 100)
  $('#retained').title = Math.round(sim.retained) + ' mL in core, ' + Math.round(sim.solid - sim.softLoad) + ' mL solid, ' + Math.round(sim.softLoad) + ' mL semi-solid'
  setText($('#percent'), sat + '%')
  const color = sat >= 95 ? '#c07123' : 'var(--teal)'
  $('#percent').style.color = color
  $('.gauge div').style.cssText = 'width:' + sat + '%;background:' + color
  for (const [id, n] of Object.entries({
    retained: sim.retained + sim.solid,
    fabric: sim.fabric.bladder + sim.fabric.bowel,
    runoff: sim.spilled,
  })) {
    const el = $('#' + id)
    const amount = n > 0 && n < 0.95 ? n.toFixed(1) : Math.round(n).toString()
    if (el.dataset.amount !== amount) {
      el.dataset.amount = amount
      el.innerHTML = amount + ' <small>mL</small>'
    }
  }
  if (sim.event) setAmount()
}

function motion(key) {
  sim.motion = key
  paused = false
  buttons()
}
function reset(product) {
  const activity = sim.motion
  sim.reset(product)
  studio?.reset()
  if (product) sim.motion = activity
  else {
    sim.severity = 0.55
    sim.semiSolid = false
    fluid = 'bladder'
    speed = 1
    amounts.bladder = 250
    amounts.bowel = 100
    $('#speed span').textContent = '1×'
    setOverlay(false)
    setFloor(false)
  }
  paused = false
  measurements()
  buttons()
}
function pause() {
  paused = !paused
  buttons()
  measurements()
}
function setOverlay(on) {
  sim.overlay = on
  const el = $('#overlay')
  el.setAttribute('aria-pressed', on)
  el.title = (on ? 'Hide' : 'Show') + ' product overlay'
  el.replaceChildren(icon(on ? EyeOff : Eye))
}
function setFloor(on) {
  $('#floor').setAttribute('aria-pressed', on)
  studio?.view(on)
}
function hideMenu() {
  $('#rates').hidden = true
  $('#speed').setAttribute('aria-expanded', 'false')
}
function expand() {
  const on = document.body.classList.toggle('focus')
  const el = $('#expand')
  el.setAttribute('aria-pressed', on)
  el.title = on ? 'Exit focus mode' : 'Focus mode'
  el.replaceChildren(icon(on ? Minimize : Maximize))
}

for (const el of all('[data-motion]')) el.onclick = () => motion(el.dataset.motion)
for (const el of all('[data-product]'))
  el.onclick = () => {
    if (el.dataset.product !== sim.product) reset(el.dataset.product)
  }
for (const el of all('[data-fluid]'))
  el.onclick = () => {
    const choice = el.dataset.fluid
    if (choice !== 'bladder') sim.semiSolid = choice === 'semi'
    fluid = choice === 'semi' ? 'bowel' : choice
    buttons()
  }
for (const key of Object.keys(organs)) {
  $('#' + key).oninput = (e) => {
    sim.volume[key] = Number(e.target.value)
    measurements()
    if (!sim.event) setAmount()
  }
}
$('#amount').oninput = (e) => {
  amounts[fluid] = Number(e.target.value)
  setAmount()
}
$('#severity').oninput = e => {
  sim.severity = Number(e.target.value) / 100
  if (!sim.severity && sim.event?.automatic) sim.event = null
  buttons()
}
$('#release').onclick = () => {
  if (sim.event) {
    sim.event = null
    sim.cooldown = 2
  }
  else {
    sim.start(fluid, Number($('#amount').value))
    paused = false
  }
  buttons()
}
$('#pause').onclick = pause
$('#reset').onclick = () => reset()
$('#help').onclick = () => dialog.showModal()
$('#close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog && !dialog.matches(':hover')) dialog.close()
}
$('#zoom-out').onclick = () => studio?.zoom(1.2)
$('#zoom-in').onclick = () => studio?.zoom(1 / 1.2)
$('#expand').onclick = expand
$('#overlay').onclick = () => setOverlay(!sim.overlay)
$('#floor').onclick = () => setFloor($('#floor').getAttribute('aria-pressed') !== 'true')
$('#home').onclick = () => setFloor(false)
$('#speed').onclick = () => {
  $('#rates').hidden = !$('#rates').hidden
  $('#speed').setAttribute('aria-expanded', !$('#rates').hidden)
}
for (const el of all('[data-rate]'))
  el.onclick = () => {
    speed = Number(el.dataset.rate)
    $('#speed span').textContent = speed + '×'
    mark('rate', speed)
    hideMenu()
  }
document.addEventListener('click', (e) => {
  if (!e.target.closest('.speed')) hideMenu()
})
let saved, back=false
const preview = Object.assign(Object.create(sim), {time:0, motion:'stand',preview:true})
$('#looks').innerHTML = [
  ['outfit','Outfit',['Athletic','Ranger','Peasant','Armored']],['style','Hairstyle',styles],['color','Hair color',Object.keys(colors)],['tone','Skin tone',Object.keys(tones)]
].map(([key,title,items])=>`<div><h3>${title}<output id="${key}Value"></output></h3>
  <div class="palette ${key}">${items.map((item,i)=>`<button data-key="${key}" data-option="${key==='style'?i:item}"
    title="${item}" aria-label="${item}" style="--sample:${(key==='tone'?tones[item][0]:colors[item])||'transparent'}">${key==='style'||key==='outfit'?item:''}</button>`).join('')}</div></div>`).join('')
const armorControls = document.createElement('fieldset')
armorControls.id='armorControls'
armorControls.innerHTML='<legend>Armor pieces</legend>'+Object.entries(armorPieces).map(([id,label])=>
  `<label><input type="checkbox" value="${id}">${label}</label>`).join('')
$('#looks').firstElementChild.after(armorControls)
armorControls.onchange=()=>{
  look.armor=Array.from(armorControls.querySelectorAll(':checked'),el=>el.value).join(',')
  if(!fullLook) studio.portrait(true,back,true)
  fullLook=true
}
let fullLook = false
function refreshLook(){
  armorControls.hidden=look.outfit!=='Armored'
  const active = look.armor.split(',')
  for(const el of armorControls.querySelectorAll('input'))el.checked=active.includes(el.value)
  for(const el of all('[data-key]')){
    const key=el.dataset.key
    el.setAttribute('aria-pressed',String(look[key])===el.dataset.option)
    $('#'+key+'Value').textContent=key==='style'||key==='outfit'?'':look[key]
  }
}
for(const el of all('[data-key]'))el.onclick=()=>{
  const {key,option}=el.dataset
  look[key]=key==='style'?Number(option):option
  fullLook=key==='outfit'
  studio.portrait(true,back,fullLook)
  refreshLook()
}
function finish(apply){
  if(!apply)Object.assign(look,saved)
  saved=null
  document.body.classList.remove('editing')
  $('#stylist').hidden=$('#turn').hidden=true
  studio.portrait(false)
  $('#appearance').focus()
}
$('#appearance').onclick=()=>{
  if(saved)return finish(false)
  saved={...look}
  fullLook=look.outfit==='Armored'
  back=false
  setFloor(false)
  document.body.classList.add('editing')
  $('#stylist').hidden=$('#turn').hidden=false
  $('#turn span').textContent='Back view'
  refreshLook()
  studio.portrait(true,back,fullLook)
  window.scrollTo(0,0)
}
$('#turn').onclick=()=>{
  back=!back
  studio.portrait(true,back,fullLook)
  $('#turn span').textContent=back?'Front view':'Back view'
}
$('#original').onclick=()=>{Object.assign(look,defaults);refreshLook();fullLook=true;studio.portrait(true,back,true)}
$('#cancel').onclick=()=>finish(false)
$('#apply').onclick=()=>finish(true)
document.addEventListener('keydown', (e) => {
  if (inGame) return
  if(saved){
    if(e.key==='Escape')finish(false)
    return
  }
  if (dialog.open || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === 'Escape') {
    if (!$('#rates').hidden) hideMenu()
    else if (document.body.classList.contains('focus')) expand()
  }
  if (e.code === 'Space' && !e.repeat && !e.target.matches('button:focus-visible')) {
    e.preventDefault()
    pause()
  }
  if (activities[e.key - 1]) motion(activities[e.key - 1])
})
let game, labMotion, inGame = false, launcher
const modes = {
  adventure: async () => (await import('./game.js')).createGame(studio, sim, leaveGame),
  battle: async () => (await import('./battleView.js')).createBattleView(studio, leaveGame),
}
const games = {}
const launchers = all('#adventure, #battle')
for (const button of launchers) button.onclick = async () => {
  if (inGame || saved) return
  hideMenu()
  for (const el of launchers) el.disabled = true
  const label = button.querySelector('span')
  const title = label.textContent
  label.textContent = 'Loading…'
  try {
    games[button.id] ??= await modes[button.id]()
    if (saved || dialog.open) return
    game = games[button.id]
    launcher = button
    labMotion = sim.motion
    inGame = true
    document.body.classList.add('playing')
    window.scrollTo(0, 0)
    game.enter()
  } catch (error) {
    console.error(error)
    if (inGame) leaveGame()
    $('#loading').textContent = 'Could not load ' + title + '. Try again.'
    $('#loading').hidden = false
    setTimeout(() => { $('#loading').hidden = true }, 3500)
  } finally {
    for (const el of launchers) el.disabled = false
    label.textContent = title
  }
}
function leaveGame() {
  inGame = false
  sim.motion = labMotion
  document.body.classList.remove('playing')
  game.leave()
  buttons()
  measurements()
  launcher.focus()
}
function start() {
  let last = performance.now(),
    next = 0
  function frame(now) {
    const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    if (inGame) {
      game.frame(elapsed)
      requestAnimationFrame(frame)
      return
    }
    const dt = paused || dialog.open || saved ? 0 : elapsed * speed
    const active = !!sim.event
    sim.step(dt)
    if (active !== !!sim.event) buttons()
    studio.frame(saved?preview:sim, dt)
    if (now > next || active !== !!sim.event) {
      next = now + 48
      const clock = [Math.floor(sim.time / 60), Math.floor(sim.time % 60)]
      setText($('#elapsed'), clock.map((v) => String(v).padStart(2, 0)).join(':'))
      measurements()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
buttons()
measurements()
async function init() {
  try {
    studio = await createStudio($('#scene'))
    for (const el of launchers) el.disabled = false
    $('#appearance').disabled=false
    for (const kind of Object.keys(organs)) views[kind] = createOrgan($('#' + kind + '-model'), kind)
    studio.frame(sim, 0)
    $('#loading').hidden = true
    buttons()
    start()
  } catch (error) {
    console.error(error)
    $('#loading').textContent = 'Unable to load the 3D view. Check WebGL 2 support and reload.'
  }
}
init()
