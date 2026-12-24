import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#loading', { state: 'hidden' })
  const value = async (id) => Number(await page.locator(id).getAttribute('data-amount'))
  const set = async (selector, value) =>
    page.locator(selector).evaluate((el, n) => {
      el.value = n
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
  const wait = async () => page.waitForFunction(() => !document.querySelector('#release.stop'))
  const click = (selector) => page.locator(selector).click()
  await click('#appearance')
  const armor = page.locator('#armorControls input')
  assert.equal(await page.locator('[data-option=Armored]').getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('#armorControls input:checked').count(),7)
  for(let i=0;i<7;i++) await armor.nth(i).uncheck()
  await click('#apply')
  await click('#appearance')
  assert.equal(await page.locator('#armorControls input:checked').count(),0)
  await click('#original')
  assert.equal(await page.locator('#armorControls input:checked').count(),7)
  for(const option of ['Ranger','Armored','Peasant','1','2','3','4','Copper','Deep']) await click('[data-option="'+option+'"]')
  await click('#turn')
  await click('#apply')
  await click('#appearance')
  await click('#original')
  assert.equal(await page.locator('#colorValue').textContent(),'Blonde')
  assert.equal(await page.locator('#toneValue').textContent(),'Fair')
  await click('#cancel')
  await click('#appearance')
  assert.equal(await page.locator('#toneValue').textContent(),'Deep')
  await click('#original')
  assert.equal(await page.locator('#colorValue').textContent(),'Blonde')
  assert.equal(await page.locator('#toneValue').textContent(),'Fair')
  await click('#apply')
  await click('#speed')
  await click('[data-rate="2"]')
  await click('#release')
  await page.waitForFunction(() => Number(document.querySelector('#runoff').dataset.amount) > 0)
  await click('#pause')
  const frozen = await page.locator('#bladder').inputValue()
  await page.waitForTimeout(320)
  assert.equal(await page.locator('#bladder').inputValue(), frozen)
  await click('#floor')
  await click('#pause')
  await wait()
  assert.equal(await value('#retained'), 120)
  assert.equal(await page.locator('#bladder').inputValue(), '125')
  await click('#home')
  await set('#severity', 0)
  await click('#overlay')
  for (const activity of ['walk', 'run', 'jump', 'crouch','swing', 'stand']) {
    const target = '[data-motion="' + activity + '"]'
    await click(target)
    assert.equal(await page.locator(target).getAttribute('aria-pressed'), 'true')
    await page.waitForTimeout(260)
  }
  for (const product of ['pad', 'brief', 'pullup']) {
    await click('[data-product="' + product + '"]')
    assert.equal(await value('#retained'), 0)
    assert.equal(await value('#runoff'), 0)
  }
  await click('[data-fluid="semi"]')
  assert.equal(await page.locator('[data-fluid="semi"]').getAttribute('aria-pressed'), 'true')
  await click('[data-fluid="bowel"]')
  await set('#bowel', 220)
  await set('#amount', 40)
  await click('#release')
  await wait()
  assert.equal(await page.locator('#bowel').inputValue(), '180')
  assert.ok((await value('#retained')) > 0)
  await click('#expand')
  assert.equal(await page.locator('.setup').isVisible(), false)
  await page.keyboard.press('Escape')
  await click('#reset')
  assert.equal(await page.locator('#bladder').inputValue(), '375')
  assert.equal(await value('#fabric'), 0)
  assert.equal(await page.locator('#overlay').getAttribute('aria-pressed'), 'false')
  await click('#help')
  await click('#close')
  await set('#severity', 100)
  await click('[data-motion="run"]')
  await page.waitForFunction(() => Number(document.querySelector('#bladder').value) < 375)
  await click('#reset')

  await click('[data-product=pad]')
  await click('#adventure')
  await page.waitForSelector('#wash')
  await page.keyboard.down('w')
  await page.waitForFunction(() => document.querySelector('#location').textContent === 'Briarwood')
  await page.keyboard.up('w')
  assert.equal(await page.locator('#wash').isVisible(), false)
  await page.waitForSelector('.foe.warning')
  await page.keyboard.press('Escape')
  const life = await page.locator('#hp').textContent()
  await page.waitForTimeout(800)
  assert.equal(await page.locator('#hp').textContent(), life)
  await click('#resumeGame')
  await page.waitForFunction(() => document.querySelector('#hp').textContent === '88 / 100')
  await page.waitForSelector('#hud .fear-bubble')
  await page.keyboard.down('f')
  await page.waitForFunction(() => document.querySelector('#kills').textContent === '1')
  await page.keyboard.up('f')
  assert.equal(await page.locator('#experience').textContent(), '25 / 75 XP')
  await click('#rts')
  await page.waitForSelector('#orders')
  await click('[data-unit="1"]')
  await click('#hold')
  await page.keyboard.press('t')
  assert.equal(await page.locator('#orders').isVisible(), false)
  assert.equal(await page.locator('#experience').textContent(), '25 / 75 XP')
  assert.notEqual(await page.locator('#cleanliness').textContent(), 'Clean')
  await page.keyboard.down('s')
  await page.waitForSelector('#wash')
  await page.keyboard.up('s')
  await page.keyboard.press('e')
  await page.waitForFunction(() => document.querySelector('#cleanliness').textContent === 'Clean')
  assert.equal(await page.locator('#hp').textContent(), '100 / 100')
  await click('#returnLab')
  assert.equal(await page.locator('[data-product=pad]').getAttribute('aria-pressed'), 'true')
  for (const field of ['#retained', '#fabric', '#runoff']) assert.equal(await value(field), 0)

  await page.setViewportSize({ width: 390, height: 844 })
  await click('#adventure')
  assert.equal(await page.locator('#kills').textContent(), '1')
  const stick = await page.locator('.joystick').boundingBox()
  await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2)
  await page.mouse.down()
  await page.mouse.move(stick.x + stick.width / 2, stick.y)
  await page.waitForSelector('#wash', {state:'hidden'})
  await page.mouse.up()
  await click('#roll')
  await page.waitForSelector('#roll.cooling')
  await click('#gamePause')
  await click('#labExit')

  await click('#battle')
  await page.waitForSelector('#battleHud')
  assert.equal(await page.locator('#battleRoster button').count(), 4)
  assert.equal(await page.locator('.enemy-tag').count(), 4)
  await click('[data-pace="4"]')
  await page.waitForFunction(() => Number(document.querySelector('#changeCount').textContent) > 0 &&
    parseInt(document.querySelector('#puddleVolume').textContent) > 0)
  await page.keyboard.press('Escape')
  const changes = Number(await page.locator('#changeCount').textContent())
  const perWarrior = await page.locator('#battleRoster em').allTextContents()
  assert.equal(changes, perWarrior.reduce((sum, value) => sum + Number(value), 0))
  assert.ok(parseInt(await page.locator('#puddleVolume').textContent()) > 0)
  const clock = await page.locator('#battleClock').textContent()
  await click('#battleRoster button:first-child')
  assert.equal(await page.locator('#battleRoster button:first-child').getAttribute('aria-pressed'), 'true')
  await click('#battleTown')
  await click('#battleAuto')
  await click('#battleLab')
  assert.equal(await page.locator('[data-product=pad]').getAttribute('aria-pressed'), 'true')
  await click('#battle')
  assert.equal(await page.locator('#battleClock').textContent(), clock)
  await click('#battlePause')
  await page.waitForSelector('#battleResult', { timeout: 60000 })
  const total = await page.locator('#changeCount').textContent()
  assert.equal(await page.locator('#battleResult span').textContent(), total + ' changes requested')
  await click('#nextBattle')
  await click('#battleHistory')
  assert.equal(await page.locator('#battleLog tbody tr').count(), 2)
  assert.equal(await page.locator('#battleLog tbody tr:last-child td:last-child').textContent(), total)
  assert.equal(await page.locator('#changeCount').textContent(), '0')
  assert.equal(await page.locator('#puddleVolume').textContent(), '0 mL')
  await page.keyboard.press('Escape')
  await click('#battleLab')
  await click('#reset')
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [820, 1100],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    const layout = await page.evaluate(() => ({
      tooWide: document.documentElement.scrollWidth > innerWidth,
      overlap: [...document.querySelectorAll('section')].some((el) => el.scrollHeight > el.clientHeight + 1),
      hiddenControls: [...document.querySelectorAll('button:not([hidden])')]
        .filter((el) => {
          const rc = el.getBoundingClientRect()
          if (!rc.width || rc.top > innerHeight || rc.bottom > innerHeight) return false
          return !el.contains(document.elementFromPoint(rc.left + rc.width / 2, rc.top + rc.height / 2))
        })
        .map((el) => el.id || el.innerText),
    }))
    assert.deepEqual(
      layout,
      { tooWide: false, overlap: false, hiddenControls: [] },
      'Unexpected layout at ' + width + 'px: ' + JSON.stringify(layout),
    )
  }
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed for the lab, layout, RPG and squad battles, including runoff and change history.',
  )
} finally {
  await browser?.close()
  server.httpServer.close()
}
