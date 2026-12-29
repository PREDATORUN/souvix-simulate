// Run against a local Vite dev or preview server. ffprobe and ffmpeg inspect
// actual downloads independently of the browser's decoder and player controls.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const root = process.env.STUDIO_URL ?? 'http://127.0.0.1:5173/'
const dir = 'coverage/exports'
await mkdir(dir, { recursive: true })
const executablePath =
  process.env.CHROMIUM_EXECUTABLE_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync)
const browser = await chromium.launch({ executablePath, headless: true })
const seconds = 0.5

function checkFile(file, width, height, fps) {
  const probe = JSON.parse(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-count_frames',
      '-show_entries',
      'stream=codec_name,width,height,nb_read_frames,r_frame_rate:format=duration',
      '-of',
      'json',
      file,
    ]),
  )
  const track = probe.streams[0]
  assert.equal(track.width, width)
  assert.equal(track.height, height)
  if (!fps) {
    assert.equal(track.codec_name, 'png')
  } else {
    assert.equal(Number(track.nb_read_frames), seconds * fps)
    assert.ok(Math.abs(Number(probe.format.duration) - seconds) < 0.005)
    assert.equal(track.r_frame_rate, fps + '/1')
    assert.ok(file.endsWith('mp4') ? track.codec_name === 'h264' : /^vp[89]$/.test(track.codec_name))
  }
  const frames = fps ? seconds * fps : 1
  // Inspect every decoded frame at a common scale. The lower-right wordmark
  // has a dark backing, light lettering and the lavender layers. Check visible
  // motion separately, excluding the reserved strip and the player UI.
  const scale = 720 / Math.min(width, height)
  const w = width * scale,
    h = height * scale
  const pixels = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vf', 'scale=' + w + ':' + h, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 100 * 1024 * 1024 },
  )
  const size = w * h * 3
  assert.equal(pixels.length, size * frames)
  let moved = 0
  for (let frame = 0; frame < frames; frame++) {
    let dark = 0,
      light = 0,
      lavender = 0
    const right = Math.floor(w * 0.965),
      bottom = Math.floor(h * 0.965)
    for (let y = bottom - 46; y < bottom; y++) {
      for (let x = right - 318; x < right; x++) {
        const i = frame * size + 3 * (y * w + x)
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2]
        if (r < 45 && g < 50 && b < 60) dark++
        if (x > right - 144 && r > 215 && g > 215 && b > 220) light++
        if (r > 115 && r < 218 && g > 107 && b > 175 && b > r + 24) lavender++
      }
    }
    assert.ok(dark > 3800 && light > 250 && lavender > 40, 'Missing watermark at frame ' + frame)
  }
  if (!fps) return console.log(file, 'PNG branding verified')
  const lastFrame = pixels.length - size
  for (let i = 0; i < size * 0.88; i += 3) if (Math.abs(pixels[i] - pixels[i + lastFrame]) > 50) moved++
  assert.ok(moved > 100, 'The projectile must visibly advance in the scene.')
  console.log(file, track.codec_name, width, height, fps, 'fps,', moved, 'changed pixels')
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(root)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page
    .getByLabel('What do you want to simulate?')
    .fill('Projectile at 20 m/s and 45 degrees with g = 10')
  await button('Generate scene').click()
  await button('Export').click()
  const dialog = page.getByRole('dialog', { name: 'Export scene' })
  await dialog.waitFor()
  await button('Render video').click()
  await button('Cancel export').click()
  await button('Render video').waitFor()
  assert.equal(await dialog.getByRole('link').count(), 0)
  await button('Close export').click()

  const duration = page.getByLabel('Duration (s)', { exact: true })
  await duration.fill(String(seconds))
  await duration.press('Enter')
  await button('Export').click()
  await dialog.waitFor()
  for (const [type, ratio, width, height, fps] of [
    ['MP4', '16:9', 1280, 720, 30],
    ['WebM', '9:16', 720, 1280, 60],
    ['MP4', '1:1', 1080, 1080, 30],
    ['MP4', '16:9', 3840, 2160, 30],
    ['PNG', '9:16', 1080, 1920, 0],
  ]) {
    if (!fps) await page.setViewportSize({ width: 360, height: 740 })
    await dialog.getByRole('button', { name: ratio }).click()
    await dialog.getByLabel('Resolution').selectOption(String(Math.min(width, height)))
    if (fps) await dialog.getByLabel('Frame rate').selectOption(String(fps))
    await dialog.getByRole('button', { name: type, exact: true }).click()
    await button(fps ? 'Render video' : 'Create PNG').click()
    const link = dialog.getByRole('link', { name: /Download/i })
    await link.waitFor({ timeout: 120000 })
    if (fps) {
      const info = await dialog.locator('video').evaluate(async (video) => {
        video.muted = true
        await video.play()
        return [video.videoWidth, video.videoHeight, video.duration]
      })
      assert.deepEqual(info.slice(0, 2), [width, height])
      assert.ok(Math.abs(info[2] - seconds) < 0.005)
    }
    assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth))
    const pending = page.waitForEvent('download')
    await link.click()
    const download = await pending
    const file = dir + '/projectile-' + width + 'x' + height + '.' + type.toLowerCase()
    await download.saveAs(file)
    checkFile(file, width, height, fps)
  }
  assert.deepEqual(errors, [])
  console.log('Export workflow passed, including cancellation, playback, downloads and PNG.')
} finally {
  await browser.close()
}
