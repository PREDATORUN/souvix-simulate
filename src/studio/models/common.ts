import { ent, obj, p, path, type Frame, type V } from '../types'

export const tau = 2 * Math.PI
export const degrees = 360 / tau
export const gravity = p('g', 'Gravity', 'm/s²', 9.81, 0.1, 30)
export const mass = p('mass', 'Mass', 'kg', 1, 0.01, 100)
export const masses = [p('massA', 'Mass A', 'kg', 2, 0.05, 100), p('massB', 'Mass B', 'kg', 3, 0.05, 100)]
export const pair = [ent('A', 'body', 'Body A', 'massA'), ent('B', 'body', 'Body B', 'massB')]

export const blue = '#6588ef',
  violet = '#9470e8',
  coral = '#eb875f',
  teal = '#2faba1',
  ink = '#6983ac'
export const origin: V = [0, 0, 0]

export function sample<T>(count: number, fn: (u: number) => T) {
  return Array.from({ length: count }, (_, i) => fn(i / (count - 1)))
}

export function ball(f: Frame, id: string, pos: V, r: number, color: string, label?: string, entity = id) {
  obj(f, id, entity, 'sphere', pos, [r, r, r], color, label)
}

export function axes(f: Frame, depth = false) {
  path(
    f,
    'axis-x',
    [
      [-3.8, 0, 0],
      [3.8, 0, 0],
    ],
    ink,
  )
  path(
    f,
    'axis-y',
    [
      [0, -2.6, 0],
      [0, 2.6, 0],
    ],
    ink,
  )
  if (depth)
    path(
      f,
      'axis-z',
      [
        [0, 0, -2.6],
        [0, 0, 2.6],
      ],
      ink,
    )
}

export function options(key: string, label: string, labels: string[]) {
  return {
    ...p(key, label, '', 0, 0, labels.length - 1),
    options: labels.map((label, value) => ({ label, value })),
  }
}
