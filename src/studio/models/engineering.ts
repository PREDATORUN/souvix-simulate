import { base, ent, equation, metric, obj, p, path, vector, type Model, type V } from '../types'
import { ball, blue, teal, coral, ink, violet, sample, tau, gravity, masses } from './common'

const bridge: Model = {
  id: 'bridge',
  name: 'Suspension bridge',
  domain: 'Structures',
  duration: 1,
  dynamic: false,
  summary: 'Inspect cable tension along a uniformly loaded suspension bridge.',
  parameters: [
    p('span', 'Span', 'm', 160, 10, 3000),
    p('sag', 'Cable sag', 'm', 20, 0.5, 600),
    p('load', 'Distributed load', 'N/m', 12000, 1, 1e6),
  ],
  entities: [
    ent('cable', 'constraint', 'Main cable', 'sag'),
    ent('deck', 'beam', 'Deck', 'span', 'load'),
    ent('supports', 'anchor', 'Towers'),
  ],
  relationships: [
    { id: 'hangers', from: 'deck', to: 'cable', kind: 'distributed vertical load' },
    { id: 'anchorage', from: 'cable', to: 'supports', kind: 'pinned ends' },
  ],
  assumptions: [
    'Static equilibrium of one weightless flexible cable with uniform vertical load per horizontal metre. Equal-height supports. Hangers are schematic. No deck bending, strength, anchorage or wind analysis.',
  ],
  misconception: 'Decreasing sag increases the required horizontal tension, even at constant load.',
  validate({ parameters: q }) {
    if (q.sag > q.span / 2) throw Error('Choose sag no greater than half the span.')
  },
  compute({ parameters: { span: L, sag: d, load: w } }) {
    const f = base(),
      H = (w * L * L) / (8 * d),
      V = (w * L) / 2
    const tension = (x: number) => Math.hypot(H, w * (x - L / 2))
    const y = (u: number) => 0.25 + ((8 * d) / L) * (2 * u - 1) ** 2
    const height = y(1)
    obj(f, 'deck', 'deck', 'box', [0, -0.09, 0], [8.6, 0.18, 1], blue, 'Deck')
    for (const side of [-1, 1]) {
      obj(
        f,
        'tower' + side,
        'supports',
        'box',
        [4 * side, height / 2 - 0.4, 0],
        [0.26, height + 1.2, 0.55],
        ink,
      )
      vector(
        f,
        'reaction' + side,
        'cable',
        [4 * side, height, 0],
        [side * H, V, 0],
        'Support',
        'N',
        'tension',
        'Tower',
      )
    }
    path(
      f,
      'cable',
      sample(101, (u) => [8 * u - 4, y(u), 0] as V),
      violet,
    )
    for (let i = 1; i < 24; i++) {
      const u = i / 24,
        x = u * 8 - 4
      path(
        f,
        'hanger' + i,
        [
          [x, 0, 0],
          [x, y(u), 0],
        ],
        teal,
      )
    }
    metric(f, 'horizontal', 'Horizontal tension', H, 'N')
    metric(f, 'reaction', 'Vertical reaction per tower', V, 'N')
    metric(f, 'peak', 'Peak cable tension', tension(L), 'N')
    equation(f, 'H = wL²/(8d),   T(x) = √(H² + w²(x−L/2)²)', 'cable')
    f.plot = {
      label: 'Cable tension',
      xLabel: 'Position (m)',
      yLabel: 'Tension (N)',
      points: sample(81, (u) => [L * u, tension(L * u)]),
    }
    f.description =
      'Balance the vertical load at each support. Integrating the cable slope yields a parabola.'
    return f
  },
}

const gears: Model = {
  id: 'gears',
  name: 'Interconnected gears',
  domain: 'Mechanics',
  duration: 8,
  dynamic: true,
  summary: 'Couple two to five external spur gears and vary tooth counts and input speed.',
  parameters: [
    p('speed', 'Input speed', 'rpm', 12, -90, 90),
    p('count', 'Gear count', '', 3, 2, 5),
    ...Array.from({ length: 5 }, (_, i) =>
      p('teeth' + (i + 1), 'Gear ' + (i + 1) + ' teeth', '', [18, 28, 14, 24, 16][i], 10, 48),
    ),
  ],
  entities: [
    ent(
      'train',
      'mechanism',
      'Gear train',
      'speed',
      'count',
      'teeth1',
      'teeth2',
      'teeth3',
      'teeth4',
      'teeth5',
    ),
  ],
  assumptions: [
    'Ideal kinematic constraint with fixed shafts and a common pitch. Rectangular teeth are schematic. No backlash, inertia, contact stress or power loss. Only the first count gears engage.',
  ],
  misconception:
    'An idler reverses direction at each mesh. Only the first and last tooth counts affect the magnitude of the ratio.',
  validate({ parameters: q }) {
    if (Object.entries(q).some(([k, v]) => k !== 'speed' && !Number.isInteger(v)))
      throw Error('Counts must be whole numbers.')
  },
  compute({ parameters: q }, t) {
    const f = base(),
      sum = Array.from({ length: q.count }, (_, i) => q['teeth' + (i + 1)]).reduce((a, b) => a + b)
    const pitch = 4 / sum
    let x = -4,
      phase = 0
    for (let i = 0; i < q.count; i++) {
      const n = q['teeth' + (i + 1)],
        r = pitch * n,
        color = [blue, coral, teal, violet, ink][i]
      const rpm = (q.speed * (-1) ** i * q.teeth1) / n,
        angle = phase + (rpm * t * tau) / 60
      x += r
      const id = 'gear' + (i + 1)
      obj(f, id, 'train', 'cylinder', [x, 0, 0], [r - pitch, 0.32, r - pitch], color, 'Gear ' + (i + 1))
      for (let j = 0; j < n; j++) {
        const a = angle + (tau * j) / n
        obj(
          f,
          id + 'tooth' + j,
          'train',
          'box',
          [x + r * Math.cos(a), r * Math.sin(a), 0],
          [2.2 * pitch, 2.5 * pitch, 0.28],
          color,
          undefined,
          a,
        )
      }
      obj(
        f,
        id + 'mark',
        'train',
        'box',
        [x + r * 0.45 * Math.cos(angle), r * 0.45 * Math.sin(angle), 0.178],
        [0.8 * r, 0.07, 0.03],
        '#ffffff',
        undefined,
        angle,
      )
      ball(f, id + 'hub', [x, 0, 0.18], r * 0.19, ink, undefined, 'train')
      metric(f, id + 'Angle', 'Gear ' + (i + 1) + ' rotation', (rpm * t * tau) / 60, 'rad')
      metric(f, id + 'Speed', 'Gear ' + (i + 1) + ' speed', rpm, 'rpm')
      x += r
      if (i + 1 < q.count) phase = Math.PI + (Math.PI - phase * n) / q['teeth' + (i + 2)]
    }
    equation(f, 'ω₂ = −ω₁ N₁/N₂', 'train')
    f.description =
      'At each pitch point the tangential velocities match. Connected gears turn in opposite directions.'
    return f
  },
}

const pipe: Model = {
  id: 'pipe',
  name: 'Laminar pipe flow',
  domain: 'Fluids',
  dynamic: true,
  duration: 10,
  summary: 'Track fluid tracers in pressure-driven flow through a circular pipe.',
  parameters: [
    p('pressure', 'Pressure drop', 'Pa', 20, 0, 50000),
    p('radius', 'Radius', 'm', 0.005, 0.0001, 0.1),
    p('length', 'Pipe length', 'm', 1, 0.01, 100),
    p('viscosity', 'Dynamic viscosity', 'Pa·s', 0.001, 0.0001, 10),
    p('density', 'Density', 'kg/m³', 1000, 0.5, 20000),
  ],
  entities: [
    ent('pipe', 'boundary', 'Pipe', 'length', 'radius'),
    ent('flow', 'fluid', 'Fluid', 'pressure', 'viscosity', 'density'),
  ],
  relationships: [{ id: 'wall', kind: 'no slip', from: 'flow', to: 'pipe' }],
  assumptions: [
    'Hagen–Poiseuille flow of a Newtonian, incompressible fluid in a straight horizontal pipe. Fully developed and steady, no slip, Re below 2300. Radial scale exaggerated. Tracers repeat at inlet.',
  ],
  misconception:
    'At fixed pressure drop, doubling the radius multiplies volumetric flow by sixteen if flow stays laminar.',
  validate({ parameters: q }) {
    if ((q.density * q.pressure * q.radius ** 3) / (4 * q.viscosity ** 2 * q.length) >= 2300)
      throw Error('Reynolds number exceeds the laminar model. Reduce pressure or radius.')
  },
  compute({ parameters: { pressure: P, radius: R, length: L, viscosity: mu, density: rho } }, t) {
    const f = base(),
      avg = (P * R * R) / (8 * mu * L)
    for (const side of [-1, 1]) obj(f, 'wall' + side, 'pipe', 'box', [0, 1.6 * side, 0], [8, 0.12, 0.45], ink)
    for (let i = -5; i <= 5; i++) {
      const s = i / 5,
        y = s * 1.54,
        u = 2 * avg * (1 - s * s)
      for (let k = 0; k < 8; k++)
        ball(
          f,
          'particle' + i + '-' + k,
          [8 * ((k / 8 + (u * t) / L) % 1) - 4, y, 0],
          0.073,
          i % 2 ? teal : blue,
          undefined,
          'flow',
        )
    }
    path(
      f,
      'profile',
      sample(51, (u) => [1 - 2 * (u * 2 - 1) ** 2, 1.54 * (u * 2 - 1), 0] as V),
      coral,
    )
    vector(
      f,
      'center',
      'flow',
      [1, 0, 0],
      [2 * avg, 0, 0],
      'Centerline',
      'm/s',
      'velocity',
      'Pressure gradient',
    )
    metric(f, 'volume', 'Delivered volume', avg * Math.PI * R * R * t, 'm³')
    metric(f, 'flow', 'Volume flow rate', avg * Math.PI * R * R, 'm³/s')
    metric(f, 'mean', 'Mean velocity', avg, 'm/s')
    metric(f, 'peak', 'Centerline velocity', 2 * avg, 'm/s')
    metric(f, 'Re', 'Reynolds number', (rho * 2 * R * avg) / mu, '')
    equation(f, 'Q = π Δp R⁴/(8 μ L)', 'flow')
    f.description =
      'Viscous stress balances the pressure gradient. Velocity is parabolic, zero at the wall and twice the mean at the center.'
    return f
  },
}
function decay(thermal: boolean): Model {
  return {
    id: thermal ? 'cooling' : 'reaction',
    name: thermal ? 'Newton cooling' : 'First-order reaction',
    domain: thermal ? 'Thermal' : 'Chemistry',
    dynamic: true,
    duration: 60,
    rate: 5,
    summary: thermal
      ? 'Model heat exchange with a constant-temperature environment.'
      : 'Follow an irreversible first-order conversion of A to B.',
    parameters: thermal
      ? [
          p('initial', 'Initial temperature', '°C', 90, -273.15, 2000),
          p('ambient', 'Ambient temperature', '°C', 20, -273.15, 2000),
          p('k', 'Cooling constant', '1/s', 0.05, 0.0001, 2),
        ]
      : [
          p('initial', 'Initial concentration', 'mol/m³', 2, 0.0001, 1000),
          p('k', 'Rate constant', '1/s', 0.08, 0.0001, 2),
        ],
    entities: [
      ent('A', 'sample', thermal ? 'Sample' : 'Reactant', 'initial', 'k'),
      ent(
        'B',
        thermal ? 'environment' : 'sample',
        thermal ? 'Environment' : 'Product',
        ...(thermal ? ['ambient'] : []),
      ),
    ],
    relationships: [
      { id: 'transfer', kind: thermal ? 'linear exchange' : 'one-to-one conversion', from: 'A', to: 'B' },
    ],
    assumptions: [
      thermal
        ? 'Lumped uniform temperature and constant heat transfer coefficient. No phase changes. Five model seconds per playback second.'
        : 'Ideal well-mixed, isothermal, constant-volume system. One product molecule per reactant, no reverse reaction. Five model seconds per playback second.',
    ],
    misconception: thermal
      ? 'Temperature approaches the ambient value, which can be above the initial value.'
      : 'The half-life is independent of starting concentration for first-order kinetics.',
    compute({ parameters: q }, t) {
      const f = base(),
        target = q.ambient ?? 0,
        a = target + (q.initial - target) * Math.exp(-q.k * t),
        b = thermal ? target : q.initial - a
      const max = thermal ? Math.max(q.initial, target) + 273.15 || 1 : q.initial
      for (const [i, v] of [a, b].entries()) {
        const x = i ? 1.4 : -1.4,
          h = ((v + (thermal ? 273.15 : 0)) / max) * 3.8,
          id = i ? 'B' : 'A'
        obj(
          f,
          id,
          id,
          'box',
          [x, h / 2 - 1.9, 0],
          [1.4, Math.max(0.001, h), 0.9],
          i ? blue : coral,
          thermal ? (i ? 'Ambient' : 'Sample') : id,
        )
      }
      metric(f, 'A', thermal ? 'Temperature' : 'Reactant', a, thermal ? '°C' : 'mol/m³')
      metric(f, 'B', thermal ? 'Ambient' : 'Product', b, thermal ? '°C' : 'mol/m³')
      metric(
        f,
        'rate',
        thermal ? 'Temperature rate' : 'Production rate',
        thermal ? -q.k * (a - target) : q.k * a,
        thermal ? 'K/s' : 'mol/(m³·s)',
      )
      metric(f, 'half', 'Half-life of difference', Math.LN2 / q.k, 's')
      equation(f, thermal ? 'T = Tₐ + (T₀ − Tₐ) exp(−kt)' : '[A] = [A]₀ exp(−kt)', 'A')
      f.description = thermal
        ? 'The rate is proportional to the signed difference from ambient. Bar heights use absolute temperature.'
        : 'Loss of A equals gain of B. Integrating the rate law gives exponential decay.'
      return f
    },
  }
}
const stack: Model = {
  id: 'stack',
  name: 'Stacked blocks with friction',
  domain: 'Mechanics',
  duration: 3,
  dynamic: true,
  summary: 'Pull the lower block and compare sticking with sliding at the upper contact.',
  parameters: [
    ...masses,
    p('force', 'Pull', 'N', 8, 0, 100),
    gravity,
    p('muS', 'Static friction', '', 0.4, 0, 2),
    p('muK', 'Kinetic friction', '', 0.25, 0, 2),
  ],
  entities: [
    ent('A', 'body', 'Upper block', 'massA'),
    ent('B', 'body', 'Lower block', 'massB', 'force', 'muS', 'muK', 'g'),
  ],
  relationships: [{ id: 'contact', kind: 'Coulomb friction', from: 'A', to: 'B' }],
  assumptions: [
    'Uniform horizontal pull on B. Frictionless floor and no tipping. The lower support is treated as arbitrarily long. Rectangles are schematic. Both blocks start at rest.',
  ],
  misconception: 'Static friction supplies only the force needed to prevent slip, up to its limit.',
  validate({ parameters: q }) {
    if (q.muK > q.muS) throw Error('Kinetic friction cannot exceed static friction.')
  },
  compute({ parameters: { massA: a, massB: b, force: F, muS, muK, g } }, t) {
    const f = base(),
      shared = F / (a + b),
      stick = shared <= muS * g,
      friction = stick ? a * shared : muK * a * g
    const accA = friction / a,
      accB = (F - friction) / b
    const x = (acc: number) => -2 + (4 * acc * t * t) / Math.max(9 * accB, 1)
    const A: V = [x(accA), 0.46, 0],
      B: V = [x(accB), -0.34, 0]
    obj(f, 'A', 'A', 'box', A, [1.2, 0.92, 1], coral, 'A')
    obj(f, 'B', 'B', 'box', B, [10, 0.68, 1.3], blue, 'B')
    vector(f, 'pull', 'B', B, [F, 0, 0], 'Pull', 'N', 'applied', 'External')
    vector(f, 'top', 'A', A, [friction, 0, 0], 'Friction', 'N', 'friction', 'B')
    vector(f, 'bottom', 'B', B, [-friction, 0, 0], 'Friction', 'N', 'friction', 'A')
    for (const [id, v, m, normal] of [
      ['A', A, a, a * g],
      ['B', B, b, (a + b) * g],
    ] as const) {
      vector(f, 'weight' + id, id, v, [0, -m * g, 0], 'Weight', 'N', 'weight', 'Earth')
      vector(f, 'normal' + id, id, v, [0, normal, 0], 'Support', 'N', 'normal', 'Below')
    }
    vector(f, 'compression', 'B', B, [0, -a * g, 0], 'Contact', 'N', 'normal', 'A')
    metric(f, 'slip', 'Relative displacement', 0.5 * (accB - accA) * t * t, 'm')
    metric(f, 'friction', 'Friction', friction, 'N')
    metric(f, 'a', 'Upper acceleration', accA, 'm/s²')
    metric(f, 'b', 'Lower acceleration', accB, 'm/s²')
    equation(f, 'mₐ aₐ = f,    mᵦ aᵦ = F − f', 'A', 'B')
    f.description = stick
      ? 'The blocks accelerate together.'
      : 'The upper block slips and kinetic friction acts.'
    return f
  },
}
export const engineering = [bridge, gears, pipe, decay(true), decay(false), stack]
