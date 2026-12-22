import { describe, expect, it } from 'vitest'
import { codecs, dimensions, frameCount, type Settings } from '../src/studio/encoder'

const defaults: Settings = { format: 'mp4', resolution: 720, aspect: '16:9', fps: 30 }

describe('Export profiles', () => {
  for (const [resolution, long] of [
    [720, 1280],
    [1080, 1920],
    [2160, 3840],
  ] as const) {
    it('keeps a ' + resolution + 'px short edge in every orientation', () => {
      const options = { ...defaults, resolution }
      expect(dimensions(options)).toEqual({ width: long, height: resolution })
      expect(dimensions({ ...options, aspect: '9:16' })).toEqual({ width: resolution, height: long })
      expect(dimensions({ ...options, aspect: '1:1' })).toEqual({ width: resolution, height: resolution })
    })
  }
  it('samples [0, duration) even when the end is between frames', () => {
    expect(frameCount(0.1, 30)).toBe(3)
    expect(frameCount(0.1 + 0.2, 60)).toBe(18)
    expect(frameCount(1.025, 30)).toBe(31)
    expect(frameCount(120, 60)).toBe(7200)
  })
  it('does not promise an encoder where WebCodecs is unavailable', async () => {
    expect(await codecs(defaults)).toEqual({ mp4: null, webm: null })
  })
})
