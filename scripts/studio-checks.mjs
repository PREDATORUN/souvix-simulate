// Real Chromium UI journeys. Each context gets its own empty browser storage.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'

const root = process.env.STUDIO_URL ?? 'http://127.0.0.1:5173/'
const executablePath =
  process.env.CHROMIUM_EXECUTABLE_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync)
const browser = await chromium.launch({ headless: true, executablePath })
const dir = 'coverage/studio'
await mkdir(dir, { recursive: true })
const errors = []

async function journey(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width <= 1024,
    reducedMotion: width === 360 ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  function watch(p) {
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
  }
  watch(page)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const nav = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
  const input = (label) => page.getByLabel(label, { exact: true })
  const scene = page.getByLabel('Simulation viewport', { exact: true })
  const value = async (label, n) => {
    await input(label).fill(String(n))
    await input(label).press('Enter')
  }
  const prompt = async (text) => {
    await input('Edit with a prompt').fill(text)
    await button('Apply prompt').click()
  }
  const panel = async (label) => {
    if (width < 1030) await button(label).click()
  }
  const screenshot = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: dir + '/' + name + '-' + width + '.png', animations: 'disabled' })
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow at ' + width + ' in ' + name,
    )
  }
  const waitSave = () => page.getByText('Saved locally', { exact: true }).waitFor()
  async function download(locator, name) {
    const pending = page.waitForEvent('download')
    await locator.click()
    const file = dir + '/' + name
    await (await pending).saveAs(file)
    return file
  }
  try {
    await page.goto(root)
    const composer = input('What do you want to simulate?')
    await composer.waitFor()
    await screenshot('home')
    await nav('Explore')
    await page.getByRole('heading', { name: 'Explore' }).waitFor()
    assert.equal(await page.locator('.example').count(), 26)
    await page.getByRole('button', { name: /Flywheel assembly/ }).click()
    await button('Play preview').click()
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Preview time"]').valueAsNumber > 0.05,
    )
    await button('Pause preview').click()
    await input('Preview time').press('End')
    await button('Close preview').click()
    await button('Optics').click()
    await page.getByRole('button', { name: /Thin lens/ }).click()
    await page.getByRole('dialog', { name: 'Thin lens' }).waitFor()
    await button('Share').click()
    assert.match(await input('Example link').inputValue(), /#share=/)
    await button('Close preview').click()
    await nav('Settings')
    if (width === 1440) {
      await input('Official website').fill('http://example.org')
      await button('Save').click()
      await page.getByText(/Use a short HTTPS/).waitFor()
      await input('Official website').fill('https://example.org/')
      await button('Save').click()
      await page.getByText('Watermark updated.').waitFor()
      await page.reload()
      assert.equal(await input('Official website').inputValue(), 'https://example.org')
      await input('Official website').fill('')
      await button('Save').click()
    }
    await input('Appearance').selectOption('Dark')
    await screenshot('dark-settings')
    await page.goBack()
    await page.getByRole('heading', { name: 'Explore' }).waitFor()
    await page.goForward()
    await input('Appearance').selectOption('Light')
    await nav('My Projects')
    await page.getByText('Your first scene starts here').waitFor()
    await nav('Home')
    await composer.fill('Two blocks with a rope')
    await button('Generate scene').click()
    await page.getByText(/Which connection/).waitFor()
    await button('Dismiss').click()
    await composer.fill('A projectile at 20 m/s and 45 degrees with g = 10 and equations')
    await button('Generate scene').click()
    await scene.waitFor()
    await screenshot('studio')
    assert.ok(await scene.evaluate((c) => c.width > 250 && c.height > 120))
    await panel('Inspector')
    const range = page.getByRole('row', { name: /Range/ })
    assert.match(await range.innerText(), /40/)
    await value('Launch speed', 10)
    assert.match(await range.innerText(), /10/)
    await panel('Close inspector')
    await button('Undo').click()
    await panel('Inspector')
    assert.equal(await input('Launch speed').inputValue(), '20')
    await panel('Close inspector')
    await button('Redo').click()
    await prompt('Set speed to 15 m/s')
    await panel('Inspector')
    assert.equal(await input('Launch speed').inputValue(), '15')
    await button('Study').click()
    await input('Graph quantity').selectOption('vy')
    await input('Inspect graph sample').press('End')
    await screenshot('study')
    if (width === 1440)
      assert.match(
        await readFile(await download(button('Export CSV'), 'graph.csv'), 'utf8'),
        /Vertical velocity/,
      )
    await panel('Close inspector')
    await input('Workspace mode').selectOption('Research')
    await panel('Inspector')
    await button('Pin as baseline').click()
    await value('Launch speed', 20)
    await page.getByRole('columnheader', { name: 'Baseline' }).waitFor()
    await panel('Close inspector')
    await button('Switch to 2D').click()
    await button('FBD').click()
    await button('Scene').click()
    await button('Next frame').click()
    assert.ok(Math.abs(+(await input('Playhead').inputValue()) - 1 / 30) < 1e-6)
    await button('Previous frame').click()
    await button('Play').click()
    await page.waitForFunction(() => document.querySelector('[aria-label=Playhead]').valueAsNumber > 0.06)
    await button('Pause').click()
    await button('Restart').click()
    await button('Focus mode').click()
    await button('Exit focus mode').click()
    await input('Workspace mode').selectOption('Creator')
    await button('Add keyframe').click()
    await input('Playhead').press('End')
    await button('Zoom in').click()
    assert.equal(await page.locator('.track button').count(), 2)
    await button('Zoom timeline in').click()
    await button('Zoom timeline out').click()
    await waitSave()
    const url = page.url()
    await page.reload()
    await scene.waitFor()
    assert.equal(await input('Workspace mode').inputValue(), 'Creator')
    assert.equal(await page.locator('.track button').count(), 2)
    await page.getByRole('link', { name: 'Back to Home' }).click()
    await nav('Studio')
    await scene.waitFor()
    assert.equal(page.url(), url)
    await button('Project menu').click()
    await page.getByRole('link', { name: 'My Projects' }).click()
    const options = () =>
      page
        .getByRole('button', { name: /Options for/ })
        .first()
        .click()
    await options()
    await button('Rename').click()
    await input('Project name').fill('Reference run')
    await button('Save name').click()
    await button('Options for Reference run').waitFor()
    await options()
    await button('Duplicate').click()
    await button('Options for Reference run (copy)').waitFor()
    await input('Search projects').fill('(copy)')
    assert.equal(await page.locator('.sp-open').count(), 1)
    await options()
    await button('Delete').click()
    await button('Delete project').click()
    await page.getByText('No projects match').waitFor()
    await button('Clear filters').click()
    await options()
    await button('Share link').click()
    const link = await input('Project link').inputValue()
    const copy = await context.newPage()
    watch(copy)
    await copy.goto(link)
    await copy.getByLabel('Simulation viewport').waitFor()
    assert.notEqual(copy.url(), url)
    assert.equal(await copy.getByLabel('Project title').inputValue(), 'Reference run')
    await copy.close()
    await button('Close').click()
    await options()
    const file = await download(button('Download project JSON'), 'project-' + width + '.json')
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    assert.equal(parsed.title, 'Reference run')
    await input('Project JSON file').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{'),
    })
    await page.getByText(/invalid JSON/).waitFor()
    await input('Project JSON file').setInputFiles(file)
    await scene.waitFor()
    await waitSave()
    assert.notEqual(page.url(), url)
    await page.getByRole('link', { name: 'Back to Home' }).click()
    await button('Blank scene').click()
    await button('Add a box').click()
    await prompt('Move the box right 25 cm')
    await panel('Inspector')
    assert.equal(await input('Position X').inputValue(), '0.25')
    await value('Position X', 1)
    await panel('Close inspector')
    await page.keyboard.press('Control+d')
    await panel('Scene hierarchy')
    await button('Box 1 (copy)').waitFor()
    await button('Delete').click()
    await button('Box 1 (copy)').waitFor({ state: 'detached' })
    await input('Reference image').setInputFiles(dir + '/home-' + width + '.png')
    await page.getByAltText('Image reference').waitFor()
    await waitSave()
    if (width === 1440) {
      await button('Project menu').click()
      await page.getByRole('link', { name: 'My Projects' }).click()
      await button('Options for Untitled scene').click()
      const html = await download(button('Download interactive HTML'), 'demo.html')
      const player = await context.newPage()
      watch(player)
      await player.route('**/*', (route) => route.abort())
      await player.setContent(await readFile(html, 'utf8'))
      await player.getByLabel('Snapshot').press('End')
      assert.match(await player.locator('output').innerText(), /6.00/)
      assert.ok(
        await player.locator('img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 0
        }),
      )
      await player.close()
      // Corrupt only the disposable browser's latest revision, keeping the last valid one.
      await page.evaluate(async () => {
        await new Promise((resolve, reject) => {
          const request = indexedDB.open('souvix-simulate')
          request.onsuccess = () => {
            const tx = request.result.transaction('projects', 'readwrite')
            const store = tx.objectStore('projects')
            const records = store.getAll()
            records.onsuccess = () => {
              const record = records.result.find((r) => r.previous && r.current.title === 'Untitled scene')
              if (!record) {
                reject(Error('No local backup'))
                return
              }
              store.put({ ...record, current: { ...record.current, version: 400 } })
            }
            tx.oncomplete = () => {
              request.result.close()
              resolve()
            }
            tx.onabort = () => reject(tx.error)
          }
        })
      })
      await page.reload()
      await page.getByText(/1 restored from backups/).waitFor()
      await button('Open Untitled scene').click()
      await scene.waitFor()
      const heap = await context.newCDPSession(page)
      await heap.send('HeapProfiler.collectGarbage')
      const start = await heap.send('Runtime.getHeapUsage')
      for (let i = 0; i < 6; i++) {
        await page.getByRole('link', { name: 'Back to Home' }).click()
        await nav('Studio')
        await scene.waitFor()
      }
      await heap.send('HeapProfiler.collectGarbage')
      const end = await heap.send('Runtime.getHeapUsage')
      console.log('Retained JS heap delta after six navigation loops', end.usedSize - start.usedSize)
      assert.ok(end.usedSize - start.usedSize < 8 * 1024 ** 2)
      assert.equal(await page.locator('canvas').count(), 1)
      await page.getByRole('link', { name: 'Back to Home' }).click()
      await page.getByRole('link', { name: 'Open the original 3D editor' }).click()
      await page.getByRole('link', { name: 'Back to Creator Studio' }).click()
      await composer.waitFor()
    }
    assert.deepEqual(errors, [])
    console.log(width + 'px workflow passed')
  } catch (e) {
    console.log('At', page.url(), errors, (await page.locator('body').innerText()).slice(0, 1350))
    await page.screenshot({ path: dir + '/failed.png' })
    throw e
  } finally {
    await context.close()
  }
}
try {
  for (const [w, h] of [
    [1440, 920],
    [360, 800],
    [768, 1024],
    [1024, 768],
  ]) {
    if (!process.env.STUDIO_WIDTH || w === Number(process.env.STUDIO_WIDTH)) await journey(w, h)
  }
} finally {
  await browser.close()
}
