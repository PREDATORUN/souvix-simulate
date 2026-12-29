import {
  base,
  ent,
  equation,
  metric,
  obj,
  p,
  path,
  vector,
  type Model,
  type ScienceScene,
  type V,
} from '../types'
import { ball, blue, coral, gravity, ink, masses } from './common'

// Random access for playback, seeking, plots and export. A fractional step is
// never fed back into the fixed-step history. Cache only at 16-step intervals.
function trajectory<S>(
  step: number,
  initial: (s: ScienceScene) => S,
  advance: (state: S, dt: number, s: ScienceScene) => void,
) {
  const cache = new WeakMap<ScienceScene, { key: string; states: S[] }>()
  return (s: ScienceScene, t: number) => {
    const key = JSON.stringify(s.parameters)
    let run = cache.get(s)
    if (!run || run.key !== key) {
      run = { key, states: [initial(s)] }
      cache.set(s, run)
    }
    const count = Math.floor(t / step),
      block = Math.floor(count / 16)
    while (run.states.length <= block) {
      const state = structuredClone(run.states.at(-1)!)
      for (let i = 0; i < 16; i++) advance(state, step, s)
      run.states.push(state)
    }
    const state = structuredClone(run.states[block])
    for (let i = block * 16; i < count; i++) advance(state, step, s)
    if (t > count * step) advance(state, t - count * step, s)
    return state
  }
}
const G = 6.6743e-11,
  AU = 149597870700,
  year = 31557600
type Body = { x: number; y: number; vx: number; vy: number; m: number }
function accelerations(bodies: Body[]) {
  const a = bodies.map(() => ({ x: 0, y: 0 }))
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[i],
        c = bodies[j],
        x = c.x - b.x,
        y = c.y - b.y,
        r = Math.hypot(x, y)
      if (r < 0.05 * AU) throw Error('Close approach outside the integrator range.')
      const k = G / r ** 3
      a[i].x += c.m * k * x
      a[i].y += c.m * k * y
      a[j].x -= b.m * k * x
      a[j].y -= b.m * k * y
    }
  return a
}
const orbit = trajectory<Body[]>(
  year / 2048,
  ({ parameters: { M, massA, massB, inner, outer } }) => {
    const bodies = [
      { m: M, x: 0, y: 0, vx: 0, vy: 0 },
      { m: massA, x: inner * AU, y: 0, vx: 0, vy: Math.sqrt((G * (M + massA)) / (inner * AU)) },
      { m: massB, x: -outer * AU, y: 0, vx: 0, vy: -Math.sqrt((G * (M + massB)) / (outer * AU)) },
    ]
    for (const k of ['x', 'vy'] as const) {
      const average = bodies.reduce((n, b) => n + b[k] * b.m, 0) / (M + massA + massB)
      for (const b of bodies) b[k] -= average
    }
    return bodies
  },
  (bodies, dt) => {
    const kick = () => {
      const a = accelerations(bodies)
      bodies.forEach((b, i) => {
        b.vx += 0.5 * dt * a[i].x
        b.vy += 0.5 * dt * a[i].y
      })
    }
    kick()
    for (const b of bodies) {
      b.x += b.vx * dt
      b.y += b.vy * dt
    }
    kick()
  },
)
const planetary: Model = {
  id: 'gravity-system',
  name: 'Interacting planets',
  domain: 'Gravitation',
  duration: 2 * year,
  rate: year / 8,
  dynamic: true,
  summary: 'Integrate mutual Newtonian gravity for a star and two planets in the center-of-mass frame.',
  parameters: [
    p('M', 'Star mass', 'kg', 1.98847e30, 1e30, 3e30),
    p('massA', 'First planet mass', 'kg', 5.972e24, 1e20, 1e27),
    p('massB', 'Second planet mass', 'kg', 6.417e23, 1e20, 1e27),
    p('inner', 'Inner radius', 'AU', 1, 0.75, 2),
    p('outer', 'Outer radius', 'AU', 1.524, 1.1, 4),
  ],
  entities: [
    ent('star', 'body', 'Star', 'M'),
    ent('inner', 'body', 'First planet', 'inner', 'massA'),
    ent('outer', 'body', 'Second planet', 'outer', 'massB'),
  ],
  relationships: [
    ['star', 'inner'],
    ['star', 'outer'],
    ['inner', 'outer'],
  ].map(([from, to]) => ({ id: from + to, kind: 'mutual gravitation', from, to })),
  assumptions: [
    'Planar point masses. Initially opposed, with two-body circular speeds relative to the star. Velocity Verlet integration at 2048 steps per Julian year. Eight playback seconds per year. Body sizes exaggerated. No relativity or impacts.',
  ],
  misconception: 'The star accelerates too. Neither planet follows an exact two-body ellipse.',
  validate({ parameters: q }) {
    if (q.outer < 1.45 * q.inner)
      throw Error('Keep the outer radius at least 1.45 times the inner radius to avoid close encounters.')
  },
  compute(s, t) {
    const f = base(),
      bodies = orbit(s, t),
      a = accelerations(bodies)
    let energy = 0,
      L = 0
    bodies.forEach((b, i) => {
      const id = ['star', 'inner', 'outer'][i],
        scale = 3 / (AU * s.parameters.outer)
      const v: V = [b.x * scale, b.y * scale, 0]
      ball(
        f,
        id,
        v,
        i ? 0.135 : 0.25,
        ['#ffb130', blue, coral][i],
        ['Star', 'First planet', 'Second planet'][i],
      )
      vector(
        f,
        id + 'force',
        id,
        v,
        [a[i].x * b.m, a[i].y * b.m, 0],
        'Net gravity',
        'N',
        'weight',
        'Other bodies',
      )
      if (i)
        metric(
          f,
          id + 'Speed',
          i === 1 ? 'First planet speed' : 'Second planet speed',
          Math.hypot(b.vx, b.vy),
          'm/s',
        )
      energy += 0.5 * b.m * (b.vx ** 2 + b.vy ** 2)
      L += b.m * (b.x * b.vy - b.y * b.vx)
      for (const c of bodies.slice(0, i)) energy -= (G * b.m * c.m) / Math.hypot(c.x - b.x, c.y - b.y)
    })
    metric(f, 'energy', 'Total energy', energy, 'J')
    metric(f, 'angular', 'Angular momentum', L, 'kg·m²/s')
    equation(f, 'aᵢ = Σⱼ≠ᵢ Gmⱼ (rⱼ − rᵢ)/|rⱼ − rᵢ|³', 'star', 'inner', 'outer')
    f.description =
      'Each pair exchanges equal and opposite impulses. Inspect total energy and angular momentum for numerical drift.'
    return f
  },
}

type Disk = Body & { spin: number; angle: number }
const R = 0.34
// Normal points from the other body into A. For solid disks I=mR²/2.
// The tangent impulse includes the rotational effective mass of each disk.
function contact(a: Disk, b: Disk | null, nx: number, ny: number, overlap: number, mu: number, e: number) {
  if (overlap < 0) return
  const ma = 1 / a.m,
    mb = b ? 1 / b.m : 0,
    inv = ma + mb
  a.x += (nx * overlap * ma) / inv
  a.y += (ny * overlap * ma) / inv
  if (b) {
    b.x -= (nx * overlap * mb) / inv
    b.y -= (ny * overlap * mb) / inv
  }
  const vx = a.vx - (b?.vx ?? 0),
    vy = a.vy - (b?.vy ?? 0),
    vn = vx * nx + vy * ny
  if (vn >= 0) return
  const J = (-(1 + (vn < -0.045 ? e : 0)) * vn) / inv
  const vt = vy * nx - vx * ny - R * (a.spin + (b?.spin ?? 0))
  const T = Math.max(-mu * J, Math.min(mu * J, -vt / (3 * inv)))
  const ix = J * nx - T * ny,
    iy = J * ny + T * nx
  a.vx += ix * ma
  a.vy += iy * ma
  a.spin -= (2 * T * ma) / R
  if (b) {
    b.vx -= ix * mb
    b.vy -= iy * mb
    b.spin -= (2 * T * mb) / R
  }
}
const rigid = trajectory<Disk[]>(
  1 / 480,
  ({ parameters: q }) => [
    { x: -2, y: q.height, vx: q.vA, vy: 0, spin: q.spin, angle: 0, m: q.massA },
    { x: 2, y: q.height, vx: q.vB, vy: 0, spin: 0, angle: 0, m: q.massB },
  ],
  (bodies, h, { parameters: { g, mu, restitution: e } }) => {
    for (const b of bodies) {
      b.vy -= g * h
      b.x += h * b.vx
      b.y += h * b.vy
      b.angle += h * b.spin
    }
    for (let i = 0; i < 4; i++) {
      const [a, b] = bodies,
        x = a.x - b.x,
        y = a.y - b.y,
        r = Math.hypot(x, y)
      if (r > 0 && r <= 2 * R) contact(a, b, x / r, y / r, 2 * R - r, mu, e)
      for (const disk of bodies) {
        contact(disk, null, 0, 1, R - disk.y, mu, e)
        contact(disk, null, 1, 0, R - 4 - disk.x, mu, e)
        contact(disk, null, -1, 0, R - 4 + disk.x, mu, e)
      }
    }
  },
)
const disks: Model = {
  id: 'disks',
  name: 'Rigid disk collisions',
  domain: 'Mechanics',
  duration: 6,
  dynamic: true,
  summary: 'Explore impacts, spin and Coulomb friction between solid disks and fixed walls.',
  parameters: [
    ...masses,
    p('vA', 'Speed A', 'm/s', 3, -8, 8),
    p('vB', 'Speed B', 'm/s', -2, -8, 8),
    p('height', 'Release height', 'm', 2.3, R, 4),
    p('spin', 'Initial spin A', 'rad/s', -3, -20, 20),
    { ...gravity, min: 0 },
    p('mu', 'Friction', '', 0.25, 0, 1),
    p('restitution', 'Restitution', '', 0.77, 0, 1),
  ],
  entities: [
    ent('A', 'body', 'Disk A', 'massA', 'vA', 'spin'),
    ent('B', 'body', 'Disk B', 'massB', 'vB'),
    ent('wall', 'boundary', 'Walls', 'mu', 'restitution', 'g', 'height'),
  ],
  relationships: [
    ['A', 'B'],
    ['A', 'wall'],
    ['B', 'wall'],
  ].map(([from, to]) => ({ id: from + to, kind: 'frictional contact', from, to })),
  assumptions: [
    'Approximate planar rigid bodies, radius 0.34 m. Semi-implicit Euler at 480 Hz, four sequential impulse passes, Coulomb friction and position projection. Normal closing speeds below 0.045 m/s use zero restitution. Contact impulses are instantaneous.',
  ],
  misconception:
    'A tangential impulse can transfer translational energy into spin. A perfectly elastic normal impact alone does not guarantee constant kinetic energy when friction acts.',
  compute(s, t) {
    const f = base(),
      bodies = rigid(s, t)
    path(
      f,
      'wall',
      [
        [-4, 4, 0],
        [-4, 0, 0],
        [4, 0, 0],
        [4, 4, 0],
      ],
      ink,
    )
    let E = 0
    bodies.forEach((b, i) => {
      const id = i ? 'B' : 'A',
        v: V = [b.x, b.y, 0]
      obj(f, id, id, 'cylinder', v, [R, 0.14, R], i ? coral : blue, id)
      obj(
        f,
        id + 'mark',
        id,
        'box',
        [b.x + 0.16 * Math.cos(b.angle), b.y + 0.16 * Math.sin(b.angle), 0.08],
        [0.29, 0.045, 0.02],
        '#ffffff',
        undefined,
        b.angle,
      )
      vector(f, id + 'v', id, v, [b.vx, b.vy, 0], 'Velocity', 'm/s', 'velocity', 'Motion')
      metric(f, id + 'x', id + ' horizontal velocity', b.vx, 'm/s')
      metric(f, id + 'Spin', id + ' spin', b.spin, 'rad/s')
      E += b.m * (0.5 * (b.vx ** 2 + b.vy ** 2) + 0.25 * (R * b.spin) ** 2 + s.parameters.g * b.y)
    })
    metric(f, 'energy', 'Mechanical energy', E, 'J')
    equation(f, 'Jₙ = −(1 + e) vₙ / (1/m₁ + 1/m₂),   |Jₜ| ≤ μ Jₙ', 'A', 'B')
    f.description =
      'Resolve closing contacts along the normal, then reduce tangential slip subject to the Coulomb limit.'
    return f
  },
}
export const integrators = [planetary, disks]
