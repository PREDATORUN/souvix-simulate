import { base, ent, equation, metric, obj, p, path, vector, type Model, type V } from '../types'
import { ball, blue, coral, degrees, gravity, ink, mass, masses, pair, sample, teal, violet } from './common'

const motion: Model = {
  id: 'motion',
  name: 'Linear motion',
  domain: 'Mechanics',
  summary: 'Follow a cart with constant acceleration through a change of direction.',
  duration: 6,
  dynamic: true,
  parameters: [
    p('x0', 'Starting position', 'm', -1, -100, 100),
    p('v0', 'Initial velocity', 'm/s', -2, -100, 100),
    p('a', 'Acceleration', 'm/s²', 1, -100, 100),
    mass,
  ],
  entities: [ent('cart', 'body', 'Cart', 'x0', 'v0', 'a', 'mass')],
  assumptions: [
    'One-dimensional motion with constant net force. Wheel and cart dimensions are illustrative.',
  ],
  misconception: 'Velocity can point opposite to acceleration. A zero velocity does not imply zero force.',
  compute({ parameters: { x0, v0, a, mass } }, t) {
    const f = base()
    const x = (s: number) => x0 + s * (v0 + (a * s) / 2)
    const turn = a ? Math.min(6, Math.max(0, -v0 / a)) : 0
    const extent = Math.max(1, Math.abs(x(0)), Math.abs(x(turn)), Math.abs(x(6)))
    const shift = (3 * x(t)) / extent
    const pos: V = [shift, 0, 0],
      speed = v0 + a * t
    path(
      f,
      'rail',
      [
        [-4, -0.43, 0],
        [4, -0.43, 0],
      ],
      ink,
    )
    for (const sign of [-1, 1]) {
      ball(f, 'wheel' + sign, [shift + sign * 0.35, -0.28, 0.25], 0.15, ink, undefined, 'cart')
    }
    obj(f, 'cart', 'cart', 'box', pos, [1.1, 0.45, 0.5], blue, 'Cart')
    vector(f, 'force', 'cart', pos, [a * mass, 0, 0], 'F', 'N', 'applied', 'Net force along rail')
    metric(f, 'x', 'Position', x(t), 'm')
    metric(f, 'v', 'Velocity', speed, 'm/s')
    metric(f, 'a', 'Acceleration', a, 'm/s²')
    metric(f, 'F', 'Net force', mass * a, 'N')
    metric(f, 'K', 'Kinetic energy', (mass * speed ** 2) / 2, 'J')
    equation(f, 'x = x₀ + v₀t + ½at²', 'cart')
    equation(f, 'v = v₀ + at,   F = ma', 'cart')
    f.description = 'Position is measured from the middle of the track. Positive is rightward.'
    return f
  },
}

function ballistic(drop: boolean): Model {
  const name = drop ? 'Free fall' : 'Projectile motion'
  return {
    id: drop ? 'free-fall' : 'projectile',
    name,
    domain: 'Mechanics',
    duration: 5,
    dynamic: true,
    summary: drop
      ? 'Watch gravitational potential energy turn into kinetic energy.'
      : 'Compare flight time, height and range for different launches.',
    parameters: [
      ...(drop
        ? []
        : [p('speed', 'Launch speed', 'm/s', 20, 0, 200), p('angle', 'Launch angle', '°', 45, 0, 90)]),
      p('height', 'Initial height', 'm', drop ? 20 : 0, 0, 500),
      gravity,
      mass,
    ],
    entities: [
      ent('body', 'body', 'Ball', 'height', 'mass', ...(drop ? [] : ['speed', 'angle'])),
      ent('ground', 'surface', 'Ground', 'g'),
    ],
    relationships: [{ id: 'gravity', from: 'ground', to: 'body', kind: 'uniform gravity' }],
    assumptions: [
      'Uniform gravity in a vertical plane, no air resistance. The last state is the instant before first impact. The ball is represented by its centre.',
    ],
    misconception: 'At the top of the arc, vertical speed is zero and the downward acceleration is still g.',
    compute({ parameters: { speed = 0, angle = 0, height, g, mass } }, t) {
      const f = base()
      const vx = angle === 90 ? 0 : speed * Math.cos(angle / degrees)
      const uy = speed * Math.sin(angle / degrees)
      const flight = (uy + Math.sqrt(uy ** 2 + 2 * g * height)) / g
      const range = vx * flight,
        peak = height + uy ** 2 / (2 * g)
      const y = (s: number) => (s >= flight ? 0 : Math.max(0, height + s * (uy - (g * s) / 2)))
      const scale = Math.max(0.2, range / 6, peak / 3.8)
      const at = (s: number): V => [(vx * s - range / 2) / scale, (y(s) - peak / 2) / scale, 0]
      const q = Math.min(t, flight),
        pos = at(q),
        vy = uy - g * q
      const floor = -peak / (2 * scale)
      obj(f, 'ground', 'ground', 'box', [0, floor - 0.23, 0], [7.4, 0.1, 1.4], '#88cbb9')
      path(
        f,
        'trajectory',
        sample(81, (u) => at(u * flight)),
        blue,
        true,
      )
      ball(f, 'body', pos, 0.18, coral, 'Ball')
      vector(f, 'weight', 'body', pos, [0, -mass * g, 0], 'mg', 'N', 'weight', 'Gravity')
      if (!drop)
        vector(f, 'velocity', 'body', pos, [vx, vy, 0], 'v', 'm/s', 'velocity', 'Instantaneous velocity')
      metric(f, 'y', 'Height', y(q), 'm')
      metric(f, 'vy', 'Vertical velocity', vy, 'm/s')
      if (!drop) {
        metric(f, 'range', 'Range', range, 'm')
        metric(f, 'x', 'Horizontal travel', vx * q, 'm')
        metric(f, 'vx', 'Horizontal velocity', vx, 'm/s')
        metric(f, 'peak', 'Maximum height', peak, 'm')
      }
      metric(f, 'flight', 'Flight time', flight, 's')
      metric(f, 'ay', 'Vertical acceleration', -g, 'm/s²')
      metric(f, 'K', 'Kinetic energy', (mass * (vx ** 2 + vy ** 2)) / 2, 'J')
      metric(f, 'U', 'Potential energy', mass * g * y(q), 'J')
      equation(f, drop ? 'y = h − ½gt²' : 'y = h + ut sin θ − ½gt²', 'body')
      if (!drop) equation(f, 'x = ut cos θ,   R = x(tₕᵢₜ)', 'body')
      if (t >= flight)
        f.notes.push('Impact reached. Pre-impact speed and energy are held. No bounce is modeled.')
      f.description = 'Displacement is scaled uniformly to fit the complete trajectory.'
      return f
    },
  }
}

const twoBlocks: Model = {
  id: 'two-blocks',
  name: 'Two blocks in contact',
  domain: 'Mechanics',
  summary: 'Push the first block and measure the contact force on its neighbor.',
  duration: 4,
  dynamic: true,
  parameters: [...masses, p('force', 'Push on A', 'N', 10, 0, 500), gravity],
  entities: [
    ent('A', 'body', 'Block A', 'massA', 'force'),
    ent('B', 'body', 'Block B', 'massB'),
    ent('table', 'surface', 'Table', 'g'),
  ],
  relationships: [
    { id: 'contact', kind: 'compressive contact', from: 'A', to: 'B' },
    ...['A', 'B'].map((to) => ({ id: 'support' + to, kind: 'normal reaction', from: 'table', to })),
  ],
  assumptions: [
    'Smooth level table. The blocks start at rest in contact. A constant horizontal push acts on A toward B. No rotation.',
  ],
  misconception:
    'Only the internal contact force pushes B. A and B have the same acceleration, but usually different net forces.',
  compute({ parameters: { massA, massB, force, g } }, t) {
    const f = base()
    const a = force / (massA + massB),
      contact = massB * a,
      v = a * t,
      x = (t * v) / 2
    const shift = x / Math.max(1, 1.6 * a) - 2.5
    obj(f, 'table', 'table', 'box', [0, -0.6, 0], [8, 0.2, 1.6], '#8fd0be')
    for (const side of [-1, 1]) {
      const first = side === -1,
        id = first ? 'A' : 'B',
        other = first ? 'B' : 'A'
      const centre: V = [shift + 0.5 * side, 0, 0]
      const weight = g * (first ? massA : massB)
      obj(f, id, id, 'box', centre, [1, 1, 1], first ? blue : coral, id)
      vector(f, 'weight' + id, id, centre, [0, -weight, 0], 'mg', 'N', 'weight', 'Gravity')
      vector(f, 'support' + id, id, centre, [0, weight, 0], 'N', 'N', 'normal', 'Table')
      if (first) vector(f, 'push', id, centre, [force, 0, 0], 'F', 'N', 'applied', 'External push')
      f.vectors.push({
        id: 'contact' + id,
        entity: id,
        origin: centre,
        vector: [side * contact, 0, 0],
        family: 'normal',
        source: 'Block ' + other,
        unit: 'N',
        label: 'C',
        other,
        pair: 'contact',
      })
    }
    metric(f, 'a', 'Common acceleration', a, 'm/s²')
    metric(f, 'contact', 'Contact force', contact, 'N')
    metric(f, 'v', 'Speed', v, 'm/s')
    metric(f, 'x', 'Travel', x, 'm')
    metric(f, 'K', 'Kinetic energy', ((massA + massB) * v ** 2) / 2, 'J')
    equation(f, 'a = F / (mₐ + mᵦ),   C = mᵦa', 'A', 'B')
    equation(f, 'F − C = mₐa', 'A')
    f.description =
      'The contact forces cancel for the whole system. Travel is scaled independently of block sizes.'
    return f
  },
}

const incline: Model = {
  id: 'incline',
  name: 'Inclined plane',
  domain: 'Mechanics',
  summary: 'Find the threshold for slipping, then track motion and frictional heat.',
  duration: 5,
  dynamic: true,
  parameters: [
    p('incline', 'Slope angle', '°', 30, 0, 80),
    mass,
    p('force', 'Force uphill', 'N', 0, -100, 100),
    gravity,
    p('muS', 'Static friction coefficient', '', 0.4, 0, 2),
    p('muK', 'Kinetic friction coefficient', '', 0.25, 0, 2),
    p('v0', 'Initial velocity uphill', 'm/s', 0, -20, 20),
  ],
  entities: [
    ent('block', 'body', 'Block', 'mass', 'v0', 'force'),
    ent('plane', 'surface', 'Plane', 'incline', 'muS', 'muK', 'g'),
  ],
  relationships: [{ id: 'contact', kind: 'sliding contact', from: 'plane', to: 'block' }],
  assumptions: [
    'Fixed, unbounded plane with Coulomb friction. Uphill is positive. The external force is parallel to the slope.',
  ],
  misconception: 'Static friction balances the demand up to μₛN. It need not equal its maximum.',
  validate({ parameters: { muK, muS } }) {
    if (muK > muS) throw Error('Kinetic friction must not exceed static friction.')
  },
  compute({ parameters: { incline, mass, force, g, muS, muK, v0 } }, t) {
    const f = base(),
      c = Math.cos(incline / degrees),
      s = Math.sin(incline / degrees)
    const N = mass * g * c,
      drive = force - mass * g * s
    const fromRest = Math.abs(drive) <= muS * N ? -drive : -Math.sign(drive) * muK * N
    const slip = -Math.sign(v0) * muK * N,
      initial = (drive + slip) / mass
    const stop = v0 === 0 ? 0 : v0 * initial < 0 ? -v0 / initial : Infinity
    const at = (u: number) => {
      const run = Math.min(u, stop),
        coast = u - run,
        d1 = run * (v0 + (initial * run) / 2)
      const friction = u >= stop ? fromRest : slip,
        a = (drive + friction) / mass,
        d2 = (a * coast * coast) / 2
      const v = u >= stop ? a * coast : v0 + initial * u
      return { x: d1 + d2, v, a, friction, heat: muK * N * (Math.abs(d1) + Math.abs(d2)) }
    }
    const q = at(t),
      end = at(5).x,
      apex = at(Math.min(5, stop)).x
    const lo = Math.min(0, end, apex),
      hi = Math.max(0, end, apex)
    const distance = (q.x - (hi + lo) / 2) / Math.max(1, (hi - lo) / 4.2)
    const pos: V = [c * distance - 0.38 * s, s * distance + 0.38 * c, 0]
    obj(f, 'plane', 'plane', 'box', [s * 0.1, -c * 0.1, 0], [6.3, 0.2, 1.5], teal, 'Plane', incline / degrees)
    obj(f, 'block', 'block', 'box', pos, [0.95, 0.76, 0.9], violet, 'Block', incline / degrees)
    vector(f, 'weight', 'block', pos, [0, -mass * g, 0], 'mg', 'N', 'weight', 'Gravity')
    vector(f, 'support', 'block', pos, [-s * N, c * N, 0], 'N', 'N', 'normal', 'Plane')
    vector(
      f,
      'friction',
      'block',
      pos,
      [c * q.friction, s * q.friction, 0],
      q.v === 0 && q.a === 0 ? 'fₛ' : 'fₖ',
      'N',
      'friction',
      'Plane',
    )
    vector(f, 'force', 'block', pos, [c * force, s * force, 0], 'F', 'N', 'applied', 'External force')
    metric(f, 'x', 'Displacement', q.x, 'm')
    metric(f, 'v', 'Velocity', q.v, 'm/s')
    metric(f, 'a', 'Acceleration', q.a, 'm/s²')
    metric(f, 'N', 'Normal force', N, 'N')
    metric(f, 'friction', 'Friction uphill', q.friction, 'N')
    metric(f, 'heat', 'Dissipated energy', q.heat, 'J')
    metric(f, 'K', 'Kinetic energy', (mass * q.v ** 2) / 2, 'J')
    metric(f, 'U', 'Potential energy change', mass * g * q.x * s, 'J')
    equation(f, 'ma = F − mg sin θ + f', 'block')
    equation(f, 'N = mg cos θ,   |fₛ| ≤ μₛN', 'plane')
    f.description =
      'At zero speed the static threshold is tested again. The diagram fits the full five-second travel.'
    return f
  },
}

const atwood: Model = {
  id: 'atwood',
  name: 'Atwood machine',
  domain: 'Mechanics',
  summary: 'Compare two hanging masses linked over a single pulley.',
  duration: 3,
  dynamic: true,
  parameters: [...masses, gravity],
  entities: [...pair, ent('wheel', 'pulley', 'Fixed pulley'), ent('rope', 'rope', 'Connecting rope')],
  relationships: ['A', 'B'].map((to) => ({ id: 'suspension' + to, from: 'rope', to, kind: 'ideal rope' })),
  assumptions: [
    'Massless, unstretchable rope and smooth massless pulley. Both masses start from rest. Motion ends at pulley clearance.',
  ],
  misconception: 'The tension is shared but generally differs from the weight of either body.',
  compute({ parameters: { massA, massB, g } }, t) {
    const f = base(),
      a = (g * (massB - massA)) / (massA + massB),
      tension = (2 * g * massA * massB) / (massA + massB)
    const limit = a === 0 ? Infinity : Math.sqrt(3 / Math.abs(a)),
      time = Math.min(t, limit),
      x = (a * time * time) / 2
    obj(f, 'wheel', 'wheel', 'cylinder', [0, 1.85, 0], [0.65, 0.25, 0.65], violet, 'Pulley')
    path(
      f,
      'rope',
      [
        [-0.65, x, 0],
        ...sample<V>(41, (u) => [-0.65 * Math.cos(Math.PI * u), 1.85 + 0.65 * Math.sin(Math.PI * u), 0]),
        [0.65, -x, 0],
      ],
      ink,
    )
    for (const [id, m, side] of [
      ['A', massA, -1],
      ['B', massB, 1],
    ] as const) {
      const pos: V = [0.65 * side, -side * x - 0.35, 0]
      obj(f, id, id, 'box', pos, [0.7, 0.7, 0.7], side < 0 ? blue : coral, id)
      vector(f, 'weight' + id, id, pos, [0, -m * g, 0], 'mg', 'N', 'weight', 'Gravity')
      vector(f, 'tension' + id, id, pos, [0, tension, 0], 'T', 'N', 'tension', 'Rope')
    }
    metric(f, 'x', 'B downward travel', x, 'm')
    metric(f, 'v', 'B downward velocity', a * time, 'm/s')
    metric(f, 'a', 'B downward acceleration', a, 'm/s²')
    metric(f, 'tension', 'Tension', tension, 'N')
    metric(f, 'K', 'Kinetic energy', ((massA + massB) * (a * time) ** 2) / 2, 'J')
    metric(f, 'U', 'Potential energy change', (massA - massB) * g * x, 'J')
    equation(f, 'a = g(mᵦ − mₐ) / (mₐ + mᵦ)', 'A', 'B')
    equation(f, 'T = mₐ(g + a) = mᵦ(g − a)', 'rope')
    if (t >= limit) f.notes.push('Pulley clearance reached. The last state is held.')
    f.description = 'The inextensible rope gives equal and opposite displacements.'
    return f
  },
}

const collision: Model = {
  id: 'collision',
  name: 'Head-on collision',
  domain: 'Mechanics',
  summary: 'Track momentum and energy before and after impact.',
  duration: 4,
  dynamic: true,
  parameters: [
    ...masses,
    p('vA', 'Velocity A', 'm/s', 2, -20, 20),
    p('vB', 'Velocity B', 'm/s', -1, -20, 20),
    p('restitution', 'Restitution', '', 1, 0, 1),
  ],
  entities: [ent('A', 'body', 'Ball A', 'massA', 'vA'), ent('B', 'body', 'Ball B', 'massB', 'vB')],
  relationships: [{ id: 'impact', kind: 'central collision', from: 'A', to: 'B' }],
  assumptions: [
    'Pointlike centres move on a line with a 3 m initial gap between surfaces. An instantaneous central impulse changes velocities. No external horizontal force.',
  ],
  misconception: 'Momentum is conserved even when kinetic energy decreases.',
  compute({ parameters: { massA, massB, vA, vB, restitution } }, t) {
    const f = base(),
      closing = vA - vB,
      hit = closing > 0 ? 3 / closing : Infinity
    const impulse = ((1 + restitution) * closing * massA * massB) / (massA + massB)
    const va = t >= hit ? vA - impulse / massA : vA,
      vb = t >= hit ? vB + impulse / massB : vB
    const before = Math.min(t, hit),
      after = t - before
    // Map the gap and displacement uniformly. Keep the symbol radii readable.
    const scale = Math.max(
      1,
      (1.5 +
        4 *
          Math.max(
            Math.abs(vA),
            Math.abs(vB),
            Math.abs(vA - impulse / massA),
            Math.abs(vB + impulse / massB),
          )) /
        3,
    )
    const xa = (-1.5 + vA * before + va * after) / scale - 0.38,
      xb = (1.5 + vB * before + vb * after) / scale + 0.38
    path(
      f,
      'track',
      [
        [-4, -0.38, 0],
        [4, -0.38, 0],
      ],
      ink,
    )
    for (const [id, x, v] of [
      ['A', xa, va],
      ['B', xb, vb],
    ] as const) {
      ball(f, id, [x, 0, 0], 0.38, id === 'A' ? coral : blue, id)
      vector(f, 'velocity' + id, id, [x, 0, 0], [v, 0, 0], 'v' + id, 'm/s', 'velocity', 'Signed velocity')
    }
    const kinetic = (massA * va * va + massB * vb * vb) / 2
    metric(f, 'vA', 'Velocity A', va, 'm/s')
    metric(f, 'vB', 'Velocity B', vb, 'm/s')
    metric(f, 'momentum', 'Total momentum', massA * va + massB * vb, 'kg·m/s')
    metric(f, 'K', 'Kinetic energy', kinetic, 'J')
    metric(
      f,
      'loss',
      'Impact energy loss',
      Math.max(0, (massA * vA ** 2 + massB * vB ** 2) / 2 - kinetic),
      'J',
    )
    metric(f, 'hit', 'Impact time', Number.isFinite(hit) ? hit : null, 's')
    equation(f, 'vᵦ − vₐ = e(uₐ − uᵦ)', 'A', 'B')
    equation(f, 'mₐuₐ + mᵦuᵦ = mₐvₐ + mᵦvᵦ', 'A', 'B')
    if (hit === Infinity) f.notes.push('The balls are not approaching each other.')
    f.description =
      'The restitution coefficient sets the relative speed after contact. Ball sizes are illustrative.'
    return f
  },
}

export const translation = [ballistic(false), motion, ballistic(true), twoBlocks, incline, atwood, collision]
