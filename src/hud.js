import { Vector3, MathUtils, Plane, Raycaster } from 'three'
import { dialogue } from './dialogue.js'
import { createElement, FlaskConical, Pause, Heart, Shirt, Skull, Sword, Wind, Droplets, Mouse, ShieldCheck, Play, Castle, Trees } from 'lucide'
import { FOUNTAIN, TOWN_RADIUS, DODGE_COOLDOWN, GOBLIN_IMPACT } from './adventure.js'

const symbol = shape => createElement(shape, {'aria-hidden':true}).outerHTML
const markup = `
  <div class="vitals">
    <div class="level"><small>LV</small><strong id="rank"></strong></div>
    <div class="meters">
      <div class="health"><i></i><span>${symbol(Heart)}<b id="hp"></b></span></div>
      <div class="xp"><i></i><span id="experience"></span></div>
    </div>
    <div class="condition">${symbol(Shirt)}<span id="cleanliness"></span>
      <span class="tally">${symbol(Skull)}<b id="kills"></b></span>
      <span class="tally" title="Ground puddles">${symbol(Droplets)}<b id="fieldPool"></b></span>
    </div>
  </div>
  <div class="locality">
    <div><span id="location"></span></div>
    <small id="zone"></small>
  </div>
  <div class="map-corner">
    <div class="field-menu">
      <button id="gamePause" title="Pause and controls (Esc)" aria-label="Pause game">${symbol(Pause)}</button>
      <button id="returnLab" title="Return to lab" aria-label="Return to lab">${symbol(FlaskConical)} Lab</button>
      <button id="rts" title="Switch control mode (T)" aria-pressed="false">RTS</button>
    </div>
    <div class="atlas"><canvas width="320" height="320" aria-label="Map with red goblins and a blue fountain"></canvas></div>
  </div>
  <div class="guidance">
    <span><kbd>WASD</kbd> Move</span><span><kbd>Shift</kbd> Walk</span>
    <span>${symbol(Mouse)} Drag to orbit</span>
  </div>
  <div id="orders" hidden>
    <div id="orderHint">Select units · Tap ground to move or a goblin to attack</div>
    <div><button data-unit="-1">Squad</button><button data-unit="0">Hero</button>
      <button data-unit="1">Mira</button><button data-unit="2">Iris</button></div>
    <div><button id="hold">Hold</button><button id="retreat">${symbol(Castle)} Retreat &amp; heal</button></div>
  </div>
  <div class="joystick" aria-label="Drag to move"><div></div></div>
  <div class="skills">
    <button id="roll" title="Dodge (Space)" aria-label="Dodge"><div>${symbol(Wind)}<kbd>Space</kbd></div>Dodge</button>
    <button id="strike" title="Attack (F or click)" aria-label="Attack"><div>${symbol(Sword)}<kbd>F</kbd></div>Attack</button>
  </div>
  <div class="waypoint">${symbol(Droplets)}</div>
  <button id="wash"><kbd>E</kbd>${symbol(Droplets)}<span>Clean up &amp; heal</span></button>
  <div class="message" role="status" hidden></div>
  <div class="damage-glow"></div>
  <div id="pauseSheet" hidden>
    <div class="sheet">
      ${symbol(ShieldCheck)}
      <h2>Adventure paused</h2>
      <p>Follow the banners north to hunt goblins. Red dots mark them on the map. Return to the blue fountain in Willowbrook to clean up and heal.</p>
      <p>Move with WASD, arrow keys or the stick. Drag to look around. Hold F or Attack to swing, press Space to dodge and use E at the fountain.</p>
      <p>Press T or select RTS to command your squad. Select a unit, then tap the ground to move or a goblin to attack. Retreat sends the selected units to the fountain. Press T again to resume direct control.</p>
      <button id="resumeGame">${symbol(Play)} Resume</button>
      <button id="labExit">${symbol(FlaskConical)} Return to lab</button>
    </div>
  </div>`

function minimap(canvas, terrain, game) {
  const ctx = canvas.getContext('2d')
  const {hero,goblins,obstacles} = game
  const size = 720
  const chart = document.createElement('canvas')
  chart.width = chart.height = size
  const c = chart.getContext('2d')
  c.drawImage(terrain,0,0,size,size)
  c.translate(size/2,size/2)
  c.scale(size/96,size/96)
  c.fillStyle = '#132e2b82'
  c.fillRect(-48,-48,96,96)
  c.lineWidth = .15
  c.strokeStyle = '#f6d59d'
  c.beginPath()
  c.arc(0,0,TOWN_RADIUS,0,2*Math.PI)
  c.stroke()
  for (const {x,z,r} of obstacles) {
    if (r>1.25) {
      c.fillStyle = '#57392e'
      c.fillRect(x-r,z-r,2*r,2*r)
      c.fillStyle = '#d5a36f'
      c.fillRect(x-r+.2,z-r+.2,2*r-.4,2*r-.4)
    } else if (r>.25) {
      c.fillStyle = '#214f39'
      c.beginPath()
      c.arc(x,z,r*2.15,0,2*Math.PI)
      c.fill()
    }
  }
  function marker(point, color, edge) {
    let x = (point.x-hero.x)*8, y = (point.z-hero.z)*8
    const d = Math.hypot(x,y)
    if (d>144 && !edge) return
    if (d>144) { x *= 144/d; y *= 144/d }
    ctx.fillStyle = color
    ctx.lineWidth = edge ? 3.8 : 2.6
    ctx.strokeStyle = edge ? 'white' : '#451b22'
    ctx.beginPath()
    ctx.arc(x,y,edge ? 10:7.5,0,Math.PI*2)
    ctx.fill()
    ctx.stroke()
  }
  return yaw => {
    ctx.setTransform(1,0,0,1,160,160)
    ctx.fillStyle = '#112e28'
    ctx.fillRect(-160,-160,320,320)
    ctx.rotate(yaw)
    ctx.drawImage(chart, -384-8*hero.x,-384-8*hero.z,768,768)
    for (const g of goblins) if (g.hp) marker(g,'#ff6046',false)
    marker(FOUNTAIN,'#14bfff',true)
    for (const unit of game.party) if (unit.slot && unit.hp) marker(unit,unit.slot<0?'#36c8df':'#eeb33c',true)
    ctx.font = 'bold 28px Georgia'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff3bf'
    ctx.strokeStyle = '#213735'
    ctx.strokeText('N',0,-135)
    ctx.fillText('N',0,-135)
    ctx.rotate(Math.PI-hero.yaw)
    ctx.beginPath()
    ctx.moveTo(0,-18)
    ctx.lineTo(12,13)
    ctx.lineTo(0,8)
    ctx.lineTo(-12,13)
    ctx.closePath()
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillStyle = '#fff8d9'
    ctx.fill()
  }
}

export function createHud(game, canvas, terrain, exit, tactics, camera) {
  const hud = document.createElement('div')
  hud.id = 'hud'
  hud.hidden = true
  hud.innerHTML = markup
  canvas.parentElement.append(hud)
  const $ = selector => hud.querySelector(selector)
  const { hero, goblins } = game
  const view = {yaw:0, pitch:.24, distance:6.5, overhead:18}
  const speech = dialogue(hud)
  const units = [...hud.querySelectorAll('[data-unit]')]
  const tags = tactics.units.map((unit,i) => {
    const tag = document.createElement('div')
    tag.className = 'unit-tag'
    tag.innerHTML = units[i+1].textContent + '<i></i>'
    tag.hidden = true
    hud.append(tag)
    return tag
  })
  const marker = document.createElement('div')
  marker.className = 'order-marker'
  marker.hidden = true
  hud.append(marker)
  function select(i) {
    tactics.selected = i
    for (const el of units) el.setAttribute('aria-pressed', +el.dataset.unit === i)
  }
  for (const el of units) el.onclick = () => select(+el.dataset.unit)
  $('#hold').onclick = () => tactics.command('hold')
  $('#retreat').onclick = () => {
    tactics.command('retreat')
    speech.speak(tactics.units[tactics.selected] || hero, game.time, true)
  }
  $('#rts').onclick = () => {
    clear()
    tactics.toggle()
    select(-1)
    hud.classList.toggle('commanding', tactics.active)
    $('#orders').hidden = !tactics.active
    $('#rts').setAttribute('aria-pressed', tactics.active)
    $('#rts').textContent = tactics.active ? 'RPG' : 'RTS'
    canvas.focus({preventScroll:true})
  }
  const ground = new Plane(new Vector3(0,1,0),0)
  const ray = new Raycaster()
  function issue(e) {
    const rect = canvas.getBoundingClientRect()
    const x = (e.clientX-rect.left)/rect.width*2-1
    const y = 1-(e.clientY-rect.top)/rect.height*2
    const p = new Vector3()
    for (const g of goblins) {
      if (!g.hp) continue
      for (const height of [.75,1.85]) {
        p.set(g.x,height,g.z).project(camera)
        if (p.z<1 && Math.hypot((x-p.x)*rect.width/2,(y-p.y)*rect.height/2)<28)
          return tactics.command('attack',g)
      }
    }
    ray.setFromCamera({x,y},camera)
    if (ray.ray.intersectPlane(ground,p)) tactics.command('move',{x:p.x,z:p.z})
  }
  const drawMap = minimap($('.atlas canvas'),terrain,game)
  const labels = goblins.map(() => {
    const el = document.createElement('div')
    el.className = 'foe'
    el.innerHTML = 'Goblin<i></i>'
    hud.append(el)
    return el
  })
  let active = false, paused = false, drag, stick, attacking, dodge, wash, swing
  const keys = new Set()
  const axis = { x:0, z:0 }
  function clear() {
    keys.clear()
    drag = stick = attacking = null
    dodge = wash = swing = false
    axis.x = axis.z = 0
    $('.joystick div').style.transform = ''
  }
  function pause(on) {
    clear()
    paused = on
    $('#pauseSheet').hidden = !on
    hud.classList.toggle('suspended', on)
    if (on) $('#resumeGame').focus()
    else canvas.focus({preventScroll:true})
  }
  $('#labExit').onclick = $('#returnLab').onclick = exit
  $('#gamePause').onclick = () => pause(true)
  $('#resumeGame').onclick = () => pause(false)
  $('#wash').onclick = () => {wash=true}
  $('#roll').onclick = () => {dodge=true}
  $('#strike').onpointerdown = e => {
    e.currentTarget.setPointerCapture(e.pointerId)
    attacking = e.pointerId
    swing = true
  }
  $('#strike').onlostpointercapture = () => {attacking=null}
  $('#strike').onclick = e => {if(!e.detail) swing=true}
  const joystick = $('.joystick')
  function move(e){
    const box = joystick.getBoundingClientRect()
    const x = e.clientX-box.x-box.width/2, z = e.clientY-box.y-box.height/2
    const r = box.width*.33
    const length = Math.max(r,Math.hypot(x,z))
    axis.x = x/length
    axis.z = z/length
    joystick.firstElementChild.style.transform = 'translate('+axis.x*r+'px,'+axis.z*r+'px)'
  }
  joystick.onpointerdown = e => {
    stick = e.pointerId
    joystick.setPointerCapture(stick)
    move(e)
  }
  joystick.onpointermove = e => {if(e.pointerId===stick) move(e)}
  joystick.onlostpointercapture = () => {
    stick = null
    axis.x=axis.z=0
    joystick.firstElementChild.style.transform = ''
  }
  window.addEventListener('keydown', e => {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code==='Escape') {
      if (!e.repeat) pause(!paused)
      return
    }
    if (paused) return
    if (e.code === 'KeyT' && !e.repeat) $('#rts').click()
    if (e.code==='Space' || e.code.startsWith('Arrow')) e.preventDefault()
    keys.add(e.code)
    if (e.repeat) return
    if (e.code==='KeyF') swing=true
    if (e.code==='Space') dodge=true
    if (e.code==='KeyE') wash=true
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => {if(active) pause(true)})
  canvas.addEventListener('pointerdown', e => {
    if (!active || paused || drag) return
    canvas.setPointerCapture(e.pointerId)
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY,moved:0}
  })
  canvas.addEventListener('pointermove', e => {
    if (drag?.id!==e.pointerId) return
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y
    drag.moved += Math.hypot(dx,dy)
    drag.x=e.clientX
    drag.y=e.clientY
    view.yaw -= dx*.006
    view.pitch = MathUtils.clamp(view.pitch + dy*.005,.12,1.25)
  })
  canvas.addEventListener('pointerup', e => {
    if (drag?.id!==e.pointerId || drag.moved>=6) return
    if (tactics.active) issue(e)
    else if (!e.button) swing=true
  })
  canvas.addEventListener('lostpointercapture', e => {if(drag?.id===e.pointerId) drag=null})
  canvas.addEventListener('contextmenu', e => { if (active && tactics.active) e.preventDefault() })
  canvas.addEventListener('wheel',e=>{
    if (!active || paused) return
    e.preventDefault()
    if (tactics.active) view.overhead = MathUtils.clamp(view.overhead+e.deltaY*.012,8,28)
    else view.distance = MathUtils.clamp(view.distance+e.deltaY*.005,3.9,11)
  },{passive:false})

  function input() {
    if (tactics.active) return paused ? {} : tactics.input()
    const down = (a,b) => Number(keys.has(a)||keys.has(b))
    const x = axis.x + down('KeyD','ArrowRight') - down('KeyA','ArrowLeft')
    const z = axis.z + down('KeyS','ArrowDown') - down('KeyW','ArrowUp')
    const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw)
    const result = {
      x:x*cos+z*sin, z:z*cos-x*sin, walk:down('ShiftLeft','ShiftRight'),
      attack:swing || attacking!=null || keys.has('KeyF'), dodge, wash,
    }
    dodge=wash=swing=false
    return result
  }

  let until = 0, town
  const point = new Vector3(), floats = []
  function pin(el, camera, at, y) {
    point.set(at.x,y,at.z).project(camera)
    el.hidden = point.z>1 || point.z<0 || Math.abs(point.x)>1 || Math.abs(point.y)>1
    el.style.left = (point.x+1)*50+'%'
    el.style.top = (1-point.y)*50+'%'
  }
  function show(text) {
    $('.message').textContent = text
    until = game.time+2.3
  }
  const set = (selector,value) => {
    const node = $(selector)
    if (node.textContent !== String(value)) node.textContent = value
  }
  function update(camera, events, sim, deposited) {
    set('#fieldPool', Math.round(deposited)+' mL')
    marker.hidden = true
    tactics.units.forEach((unit,i) => {
      const tag = tags[i]
      tag.hidden = true
      if (!tactics.active || !unit.hp) return
      pin(tag,camera,unit,2)
      tag.style.setProperty('--life',unit.hp/unit.maxHp*100+'%')
      tag.classList.toggle('chosen',tactics.selected===-1 || tactics.selected===i)
    })
    if (tactics.active) {
      const order = (tactics.units[tactics.selected] || hero).order
      if (order) {
        pin(marker,camera,order.goal,.06)
        marker.classList.toggle('hostile', order.kind==='attack')
      }
      set('#orderHint', order ? {move:'Moving',attack:'Attacking goblin',retreat:'Returning to the fountain'}[order.kind]
        : 'Select units · Tap ground to move or a goblin to attack')
    }
    for (const e of events) {
      if (e.type==='damage' && game.party.includes(e.target)) speech.speak(e.target,game.time)
    }
    speech.update(camera,game.time)
    for (const {type,amount,target} of events) {
      if (type==='damage') {
        const el = document.createElement('b')
        el.className = 'hit' + (game.party.includes(target)?' hurt':'')
        el.textContent = '−'+amount
        hud.append(el)
        floats.push({el,x:target.x,z:target.z,start:game.time})
      }
      if (type==='kill') show('Goblin defeated   +'+amount+' XP')
      if (type==='level') show('Level '+amount+'   ·   Health and damage increased')
      if (type==='washed') show(target===hero ? 'Clean and fully healed' : 'Ally healed')
      if (type==='respawn') show(target===hero ? 'Back in Willowbrook' : 'Ally returned to town')
    }
    for(let i=floats.length-1;i>=0;i--){
      const f = floats[i], age = game.time-f.start
      pin(f.el,camera,f,1.6+age*1.55)
      f.el.style.opacity = Math.min(1, (1-age)*3)
      if(age>1){f.el.remove();floats.splice(i,1)}
    }
    if (!hero.hp) show('Defeated  ·  Returning to town')
    $('.message').hidden = game.time>=until
    set('#rank', game.level)
    set('#hp', hero.hp+' / '+hero.maxHp)
    set('#experience', game.xp+' / '+game.nextXp+' XP')
    set('#kills', game.kills)
    set('#cleanliness', sim.solid>0 ? 'Soiled' : sim.stain.bladder>.02 ? 'Wet' : sim.released ? 'Used' : 'Clean')
    if (town!==game.inTown) {
      town = game.inTown
      set('#location', town?'Willowbrook':'Briarwood')
      $('#zone').innerHTML = town ? symbol(Castle)+' Safe town' : symbol(Trees)+' Goblin territory'
    }
    $('.health i').style.width = hero.hp/hero.maxHp*100+'%'
    $('.xp i').style.width = game.xp/game.nextXp*100+'%'
    $('.damage-glow').style.opacity = hero.flash
    $('#roll').classList.toggle('cooling', hero.dodgeCooldown>0)
    $('#roll').style.setProperty('--wait', hero.dodgeCooldown/DODGE_COOLDOWN*100+'%')
    $('#strike').classList.toggle('swinging',hero.action==='attack')
    const washing = hero.action==='wash'
    $('#wash').hidden = !game.canWash && !washing
    $('#wash').disabled = washing
    set('#wash span',washing?'Cleaning up…':'Clean up & heal')
    pin($('.waypoint'),camera,FOUNTAIN,2.36+.06*Math.sin(game.time*2))
    goblins.forEach((g,i)=>{
      const el = labels[i]
      if (!g.hp || (!tactics.active && Math.hypot(g.x-hero.x,g.z-hero.z)>9)) {el.hidden=true;return}
      pin(el,camera,g,1.7)
      el.style.setProperty('--life',g.hp/g.maxHp*100+'%')
      el.classList.toggle('warning',g.action==='attack' && g.elapsed<g.duration*GOBLIN_IMPACT)
    })
    drawMap(view.yaw)
  }

  const description = canvas.getAttribute('aria-label')
  return {
    enter(){
      active=true
      hud.hidden=false
      canvas.tabIndex=-1
      canvas.setAttribute('aria-label','Action RPG. Escape for controls.')
      pause(false)
    },
    leave(){
      clear()
      active=false
      hud.hidden=true
      canvas.removeAttribute('tabindex')
      canvas.setAttribute('aria-label',description)
    },
    get paused(){return paused},
    input, view, update,
  }
}
