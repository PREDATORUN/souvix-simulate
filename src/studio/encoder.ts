import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  canEncodeVideo,
} from 'mediabunny'
import type { Project } from './project'
import { createRenderer } from './renderer'

export type Settings = Project['export']

export function dimensions({ aspect, resolution }: Settings) {
  const long = (resolution * 16) / 9
  return {
    width: aspect === '16:9' ? long : resolution,
    height: aspect === '9:16' ? long : resolution,
  }
}

export async function codecs(settings: Settings) {
  const options = {
    ...dimensions(settings),
    frameRate: settings.fps,
    quality: QUALITY_HIGH,
  }
  const test = (codec: 'avc' | 'vp9' | 'vp8') => canEncodeVideo(codec, options).catch(() => false)
  const [avc, vp9, vp8] = await Promise.all([test('avc'), test('vp9'), test('vp8')])
  return {
    mp4: avc ? 'avc' : null,
    webm: vp9 ? 'vp9' : vp8 ? 'vp8' : null,
  } as const
}

// The renderer reserves this corner for the emblem and brand lockup.
// Compose directly on the encoded surface. CSS and player controls are irrelevant.
export function watermark(canvas: HTMLCanvasElement, website: string) {
  const ctx = canvas.getContext('2d')
  if (!ctx || ctx.isContextLost?.()) throw Error('The export canvas is unavailable.')
  const { width, height } = canvas
  const scale = Math.min(width, height) / 720
  const brand = 'SOUVIX SIMULATE'
  const brandFont = '850 17px "Urbanist Variable", sans-serif'
  const linkFont = '600 13px "Urbanist Variable", sans-serif'
  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = brandFont
  const wordWidth = ctx.measureText(brand).width
  ctx.font = linkFont
  const textWidth = Math.max(wordWidth, Math.min(255, ctx.measureText(website).width))
  const w = textWidth + 62,
    h = website ? 46 : 40
  ctx.translate((width * 0.965) / scale - w, (height * 0.965) / scale - h)
  ctx.fillStyle = '#111522'
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, 13)
  ctx.fill()
  ctx.save()
  ctx.translate(24, h / 2)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#b9aeff'
  ctx.beginPath()
  ctx.moveTo(0, -12)
  ctx.lineTo(13, -6)
  ctx.lineTo(0, 0)
  ctx.lineTo(-13, -6)
  ctx.closePath()
  ctx.stroke()
  for (const y of [0, 6]) {
    ctx.beginPath()
    ctx.moveTo(-13, y)
    ctx.lineTo(0, y + 6)
    ctx.lineTo(13, y)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = '#fff'
  ctx.font = brandFont
  ctx.fillText(brand, 48, website ? 15 : 20)
  if (website) {
    ctx.fillStyle = '#e3e3fa'
    ctx.font = linkFont
    ctx.fillText(website, 48, 32, textWidth)
  }
  ctx.restore()
}

function encodePng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('Could not encode this image. Try a smaller size.'))),
      'image/png',
    )
  })
}

export function frameCount(seconds: number, fps: number) {
  // Cover the requested interval, including a final fractional frame.
  return Math.ceil(seconds * fps - 1e-9)
}

export async function encode(
  project: Project,
  settings: Settings,
  time: number,
  website: string,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const canvas = Object.assign(document.createElement('canvas'), dimensions(settings))
  const renderer = createRenderer(canvas)
  const { format, fps } = settings
  try {
    if (project.show.equations) await document.fonts.load('18px "STIX Two Math"')
    await document.fonts.ready
    signal.throwIfAborted()
    if (format === 'png') {
      renderer.draw(project, time)
      watermark(canvas, website)
      return await encodePng(canvas)
    }

    const codec = (await codecs(settings))[format]
    signal.throwIfAborted()
    if (!codec) throw Error('This browser cannot encode these settings. Try WebM or a smaller size.')
    const target = new BufferTarget()
    const output = new Output({
      format: format === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target,
    })
    const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH })
    output.addVideoTrack(source, { frameRate: fps })
    const count = frameCount(project.duration, fps)
    try {
      await output.start()
      let lastYield = performance.now()
      for (let i = 0; i < count; i++) {
        signal.throwIfAborted()
        // Video time belongs to the timeline, independent of device rendering speed.
        const t = i / fps
        renderer.draw(project, t)
        watermark(canvas, website)
        await source.add(t, 1 / fps)
        if (performance.now() - lastYield > 40) {
          progress((i + 1) / (count + 1))
          await new Promise((resolve) => setTimeout(resolve, 0))
          lastYield = performance.now()
        }
      }
      signal.throwIfAborted()
      await output.finalize()
      signal.throwIfAborted()
      if (!target.buffer?.byteLength) throw Error('The encoder returned an empty video.')
      return new Blob([target.buffer], { type: 'video/' + format })
    } finally {
      if (output.state === 'started') await output.cancel()
    }
  } finally {
    renderer.dispose()
    canvas.width = canvas.height = 0
  }
}
