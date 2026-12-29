import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
await mkdir('coverage/release', { recursive: true })
const root = new URL('/simulations/', process.env.STUDIO_URL ?? 'http://127.0.0.1:4173/').href
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_EXECUTABLE_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync),
})
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    isMobile: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(root)
  const input = page.getByLabel('Search library')
  await input.waitFor()
  const paths = await page
    .locator('.catalog a[href^="/simulations/"]')
    .evaluateAll((els) => els.map((a) => a.href))
  assert.equal(paths.length, 33)
  await input.fill('bridge')
  assert.equal(await page.locator('.catalog a[href^="/simulations/"]').count(), 1)
  for (const path of paths) {
    await page.goto(path)
    await page.getByLabel('Interactive simulation').waitFor({ timeout: 12000 })
    await page.getByLabel('Simulation time').press('End')
    const info = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      metric: document.querySelectorAll('.readings span').length,
      alert: document.querySelector('[role="alert"]')?.textContent,
    }))
    if (info.width > 360 || !info.metric || info.alert) errors.push({ path, info })
    if (path.endsWith('/bridge/')) {
      await page.getByLabel(/Span/).fill('80')
      await page.getByLabel(/Span/).press('Enter')
      assert.equal(await page.getByLabel(/Span/).inputValue(), '80')
      await page.getByLabel('Reset viewer').click()
      assert.equal(await page.getByLabel(/Span/).inputValue(), '160')
      await page.screenshot({ path: 'coverage/release/phone-viewer.png' })
    }
  }
  console.log(
    'Inspected',
    paths.length,
    'public players at 360px, search, measurement rendering, seeking and parameter reset.',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
