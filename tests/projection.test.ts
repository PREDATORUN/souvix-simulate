import { describe, expect, it } from 'vitest'
import { projection, rotate, dot } from '../src/studio/projection'
import type { V } from '../src/studio/types'

describe('Studio world and screen coordinates', () => {
  it('rotates around each local axis and preserves distances', () => {
    const quarter = Math.PI / 2
    const roll = rotate([0, 0, quarter])([1, 0, 0])
    expect(roll[0]).toBeCloseTo(0, 12)
    expect(roll[1]).toBeCloseTo(1, 12)
    const turn = rotate([-0.46, 0.12, 0.71])
    const x = turn([1, 0, 0]),
      y = turn([0, 1, 0])
    expect(dot(x, y)).toBeCloseTo(0, 12)
    expect(dot(x, x)).toBeCloseTo(1, 12)
  })
  it('preserves parallel lines in an orthographic camera and foreshortens in perspective', () => {
    for (const perspective of [true, false]) {
      const view = projection(1000, 500, [0, 0, 0], 0, 0, 10, perspective)
      const centre = view.project([0, 0, 0])
      const near = view.project([1, 1, 2])
      const far = view.project([1, 1, -2])
      expect(centre.x).toBe(500)
      expect(centre.y).toBe(250)
      if (perspective) {
        expect(near.x).toBeGreaterThan(far.x)
        expect(near.y).toBeLessThan(far.y)
      } else {
        expect(near.x).toBe(far.x)
        expect(near.y).toBe(far.y)
      }
    }
  })
  it('projects and picks on the original depth plane at different aspect ratios and views', () => {
    const position: V = [-1, 0.2, 0.6]
    for (const [width, height] of [
      [360, 700],
      [768, 768],
      [1440, 840],
    ])
      for (const perspective of [true, false])
        for (const yaw of [-0.5, 0, 0.76]) {
          const view = projection(width, height, [0.8, -0.2, 0], yaw, -0.2, 9, perspective)
          const { x, y } = view.project(position)
          const actual = view.unproject(x / width, y / height, position[2])
          position.forEach((v, i) => expect(actual[i]).toBeCloseTo(v, 11))
        }
  })
})
