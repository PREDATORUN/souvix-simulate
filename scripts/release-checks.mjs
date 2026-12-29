import { createServer } from 'node:http'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root = process.env.STUDIO_URL ?? 'http://127.0.0.1:4173/'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_EXECUTABLE_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync),
})
const dir = 'coverage/release/'
await mkdir(dir, { recursive: true })
const errors = []
const fixture = createServer()
try {
  const context = await browser.newContext({
    viewport: { width: 820, height: 1024 },
    hasTouch: true,
    isMobile: true,
  })
  let page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const label = (name) => page.getByLabel(name, { exact: true })
  const shot = async (name) => {
    await page.screenshot({ path: dir + name + '.png', animations: 'disabled' })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name)
  }
  await page.goto(root)
  await label('What do you want to simulate?').waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await button('AI settings').tap()
  await page.locator('select').first().selectOption('browser')
  await shot('provider')
  await button('Close AI settings').tap()
  await label('What do you want to simulate?').fill('Construct a working suspension bridge model')
  await button('Generate scene').tap()
  await label('Simulation viewport').waitFor()
  await button('Inspector').tap()
  assert.equal(await label('Span').inputValue(), '160')
  await button('Close inspector').tap()
  await shot('bridge')
  const canvas = label('Simulation viewport')
  const box = await canvas.boundingBox()
  const cdp = await context.newCDPSession(page)
  const x = box.x + box.width * 0.5,
    y = box.y + box.height * 0.67
  const before = await canvas.evaluate((c) => c.toDataURL())
  for (const [type, dx] of [
    ['touchStart', 0],
    ['touchMove', 30],
    ['touchMove', 90],
    ['touchEnd', 90],
  ]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y }],
    })
  }
  await page.waitForFunction((data) => document.querySelector('canvas').toDataURL() !== data, before)
  await button('Undo').tap()
  await page.goto(root + '#projects')
  await button('Options for Suspension bridge').tap()
  await button('Share link').tap()
  const code = await label('Embed player').inputValue()
  assert(code.includes('?viewer#share='))
  const viewerUrl = code.match(/src="([^"]+)"/)[1]
  const receiver = await browser.newContext({ viewport: { width: 360, height: 800 } })
  const host = await receiver.newPage()
  host.on('console', (m) => {
    if (m.type() === 'error') console.log('embed console', m.text())
  })
  host.on('pageerror', (e) => errors.push(e.message))
  fixture.on('request', (_, res) => {
    res.setHeader('content-type', 'text/html')
    res.end('<!doctype html>' + code)
  })
  await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
  await host.goto('http://127.0.0.1:' + fixture.address().port + '/')
  const frame = host.frameLocator('iframe')
  await frame
    .getByRole('heading', { name: 'Suspension bridge' })
    .waitFor({ timeout: 6000 })
    .catch(async (error) => {
      console.log(await frame.locator('body').innerText({ timeout: 2000 }), errors)
      throw error
    })
  await frame.getByRole('button', { name: 'Play', exact: true }).click()
  await frame.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await host.goto(viewerUrl)
  await host.getByLabel('Interactive simulation').waitFor()
  assert.deepEqual(await host.evaluate(async () => await indexedDB.databases()), [])
  await host.getByRole('button', { name: 'Remix' }).click()
  await host.getByLabel('Simulation viewport').waitFor()
  await receiver.close()
  console.log('Touch orbit, share, embedded player, private viewing and remix passed.')
  await page.goto(root + 'simulations/')
  await page.getByRole('heading', { name: 'Interactive simulations' }).waitFor()
  assert.equal(await page.locator('.catalog a:not(.pill)').count(), 33)
  await context.setOffline(true)
  for (const id of ['gravity-system', 'gears', 'pipe', 'disks', 'cooling', 'reaction', 'stack', 'bridge']) {
    await page.goto(root + 'simulations/' + id + '/')
    await label('Interactive simulation').waitFor()
    assert((await page.locator('.readings span').count()) > 0)
    await label('Simulation time').press('End')
    assert(
      await page.evaluate(() => document.querySelector('canvas').getBoundingClientRect().width <= 820),
      'viewer escaped viewport',
    )
    await shot(id + '-public')
  }
  await page.goto(root)
  await label('What do you want to simulate?').fill('A pavilion with 8 columns on rolling terrain')
  await button('Generate scene').tap()
  await label('Simulation viewport').waitFor()
  await shot('pavilion')
  await context.setOffline(false)
  console.log('Offline static pages, solvers and procedural generation passed.')
  await page.close()
  page = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(root + '#home')
  await label('What do you want to simulate?').waitFor()
  await shot('phone')
  if (process.env.LIVE_AI) {
    await button('AI settings').tap()
    const cloud = process.env.LIVE_AI === 'cloud'
    const providerChoice = page.getByLabel('Planning provider')
    if (cloud) await providerChoice.locator('option[value="cloud"]').waitFor({ state: 'attached' })
    await providerChoice.selectOption(cloud ? 'cloud' : 'llama')
    if (!cloud && process.env.AI_URL) await label('Server address').fill(process.env.AI_URL)
    if (cloud) {
      assert.equal(await label('Server address').inputValue(), new URL('/_souvix-ai', root).href)
      const modelsPath = '**/_souvix-ai/v1/models'
      await page.route(modelsPath, (route) => route.fulfill({ status: 503 }))
      await button('Test connection').tap()
      await page
        .getByRole('status')
        .getByText(/Cloud AI is starting or unavailable/)
        .waitFor()
      await page.unroute(modelsPath)
    }
    await page.getByRole('checkbox').check()
    await button('Test connection').tap()
    await page.getByText(/models? detected/).waitFor({ timeout: 10000 })
    await shot('connected')
    await button('Use provider').tap()
    await label('What do you want to simulate?').fill('Show me how a pendulum swings with a length of 3 m.')
    await button('Generate scene').tap()
    await button('Apply scene').waitFor({ timeout: 130000 })
    assert.match(await page.locator('.proposal').innerText(), /AI · Check/)
    await shot('ai-proposal')
    await button('Apply scene').tap()
    await button('Inspector').tap()
    assert.equal(await label('Length').inputValue(), '3')
    await button('Close inspector').tap()
    await label('Edit with a prompt').fill('Set the length to 1.7 m')
    await button('Apply prompt').tap()
    await button('Apply scene').waitFor({ timeout: 130000 })
    assert.match(await page.locator('.proposal').innerText(), /AI · Check/)
    await button('Apply scene').tap()
    await button('Inspector').tap()
    assert.equal(await label('Length').inputValue(), '1.7')
    await button('Close inspector').tap()
    await button('Undo').tap()
    await button('Inspector').tap()
    assert.equal(await label('Length').inputValue(), '3')
    console.log(
      'Real llama.cpp browser connection, inference, follow-up and undo passed via',
      cloud ? 'Cloud AI' : 'the direct adapter',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  fixture.close()
  await browser.close()
}
