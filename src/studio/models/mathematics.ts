import { base, ent, equation, metric, p, path, vector, type Model, type V } from '../types'
import { axes, ball, blue, coral, options, origin, sample, tau, teal, violet } from './common'

const functions = [
  { name: 'sin(x)', at: Math.sin, slope: Math.cos, area: (x: number) => 1 - Math.cos(x) },
  { name: 'cos(x)', at: Math.cos, slope: (x: number) => -Math.sin(x), area: Math.sin },
  { name: 'x²', at: (x: number) => x * x, slope: (x: number) => 2 * x, area: (x: number) => x ** 3 / 3 },
  { name: 'x³', at: (x: number) => x ** 3, slope: (x: number) => 3 * x * x, area: (x: number) => x ** 4 / 4 },
  { name: 'x', at: (x: number) => x, slope: () => 1, area: (x: number) => (x * x) / 2 },
]
const graph: Model = {
  id: 'function',
  name: 'Function & tangent',
  domain: 'Mathematics',
  summary: 'Trace a point along a curve, measure its slope and inspect a signed integral.',
  duration: 8,
  dynamic: true,
  parameters: [
    options(
      'form',
      'Function',
      functions.map((fn) => fn.name),
    ),
    p('amplitude', 'Amplitude', '', 1, -5, 5),
    p('offset', 'Offset', '', 0, -5, 5),
  ],
  entities: [
    ent('curve', 'function', 'Function', 'form', 'amplitude', 'offset'),
    ent('point', 'point', 'Moving point'),
  ],
  assumptions: [
    'Real functions on [−π, π]. The probe sweeps uniformly in x. The two axes use independent display scales.',
  ],
  misconception: 'A signed integral may be zero even when the enclosed regions have nonzero area.',
  compute({ parameters: { form, amplitude: A, offset: b } }, t) {
    const f = base(),
      fn = functions[form],
      x = (t / 8 - 0.5) * tau,
      at = (x: number) => A * fn.at(x) + b
    const slope = A * fn.slope(x),
      y = at(x),
      points = sample<[number, number]>(181, (u) => [(u - 0.5) * tau, at((u - 0.5) * tau)])
    const scale = Math.max(0.5, ...points.map(([, v]) => Math.abs(v) / 2))
    axes(f)
    path(
      f,
      'curve',
      points.map(([x, y]) => [x, y / scale, 0]),
      blue,
    )
    for (let i = 1; i <= 30; i++)
      path(
        f,
        'area' + i,
        [
          [(x * i) / 30, 0, 0],
          [(x * i) / 30, at((x * i) / 30) / scale, 0],
        ],
        '#9bdccc',
      )
    path(
      f,
      'tangent',
      [-0.6, 0.6].map((h) => [x + h, (y + h * slope) / scale, 0]),
      coral,
    )
    ball(f, 'point', [x, y / scale, 0], 0.09, coral, 'Tangent point')
    f.plot = { label: 'Function', xLabel: 'x', yLabel: 'y', points }
    metric(f, 'x', 'Probe x', x, '')
    metric(f, 'y', 'Function value', y, '')
    metric(f, 'slope', 'Derivative', slope, '')
    metric(f, 'area', 'Integral from zero', A * fn.area(x) + b * x, '')
    equation(f, 'y = ' + A + ' · ' + fn.name + ' + (' + b + ')', 'curve')
    f.description =
      'The orange line is tangent to the function. The shaded samples mark the integration interval.'
    return f
  },
}
const helix: Model = {
  id: 'helix',
  name: 'Parametric helix',
  domain: 'Mathematics',
  summary: 'Wind a curve around a vertical axis and measure its arc length.',
  duration: 6,
  dynamic: true,
  parameters: [
    p('radius', 'Radius', 'm', 1, 0.1, 5),
    p('turns', 'Turns', '', 3, 0.25, 8),
    p('height', 'Height', 'm', 3, 0, 6),
  ],
  entities: [
    ent('curve', 'path', 'Helix', 'radius', 'turns', 'height'),
    ent('point', 'point', 'Tracing point'),
  ],
  assumptions: ['Constant pitch and constant parameter speed. The vertical axis is Y.'],
  misconception: 'The length along a curve usually exceeds the distance between its endpoints.',
  compute({ parameters: { radius: r, turns: n, height: h } }, t) {
    const f = base(),
      a = tau * n
    const at = (u: number): V => [r * Math.cos(u * a), h * (u - 0.5), r * Math.sin(u * a)]
    path(f, 'curve', sample(321, at), blue)
    ball(f, 'point', at(t / 6), 0.14, coral, 'P')
    metric(f, 'length', 'Arc traversed', (t / 6) * Math.hypot(r * a, h), 'm')
    metric(f, 'pitch', 'Pitch', h / n, 'm')
    equation(f, 'P(u) = (r cos(2πnu), h(u − ½), r sin(2πnu))', 'curve')
    f.description =
      'Unwrap the cylinder to obtain a straight line with horizontal span 2πrn and vertical span h.'
    return f
  },
}
const surface: Model = {
  id: 'surface',
  name: 'Mathematical surfaces',
  domain: 'Mathematics',
  summary: 'Inspect a saddle, a paraboloid or radial ripples in three dimensions.',
  duration: 1,
  dynamic: false,
  parameters: [
    options('form', 'Surface', ['Saddle', 'Paraboloid', 'Ripple']),
    p('amplitude', 'Amplitude', '', 0.4, -1, 1),
    p('x', 'Probe X', '', 1, -2, 2),
    p('z', 'Probe Z', '', 0.5, -2, 2),
  ],
  entities: [
    ent('surface', 'function', 'Surface', 'form', 'amplitude'),
    ent('point', 'point', 'Probe', 'x', 'z'),
  ],
  assumptions: [
    'Y is a function of X and Z. Grid lines sample a square of side four. Probe height uses the analytic expression.',
  ],
  misconception: 'At a saddle point the slopes vanish without giving a local minimum or maximum.',
  compute({ parameters: { form, amplitude: A, x, z } }) {
    const f = base(),
      at = (x: number, z: number) =>
        A * (form === 0 ? x * x - z * z : form === 1 ? x * x + z * z : Math.cos(4 * Math.hypot(x, z)))
    for (let i = -10; i <= 10; i++) {
      const a = i / 5
      path(
        f,
        'row' + i,
        sample(65, (u) => [a, at(a, 4 * u - 2), 4 * u - 2]),
        blue,
      )
      path(
        f,
        'column' + i,
        sample(65, (u) => [4 * u - 2, at(4 * u - 2, a), a]),
        teal,
      )
    }
    f.plot = {
      label: 'Section',
      xLabel: 'X',
      yLabel: 'Height',
      points: sample(81, (u) => [4 * u - 2, at(4 * u - 2, z)]),
    }
    ball(f, 'point', [x, at(x, z), z], 0.1, coral, 'Probe')
    metric(f, 'y', 'Probe height', at(x, z), '')
    equation(f, ['y = A(x² − z²)', 'y = A(x² + z²)', 'y = A cos(4√(x² + z²))'][form], 'surface')
    f.description =
      'Rotate the grid to inspect its curvature. The graph is a cross-section at the probe’s Z coordinate.'
    return f
  },
}
const vectors: Model = {
  id: 'vectors',
  name: 'Vector addition',
  domain: 'Mathematics',
  summary: 'Resolve two vectors in Cartesian coordinates and add them tip to tail.',
  duration: 1,
  dynamic: false,
  parameters: ['ax', 'ay', 'az', 'bx', 'by', 'bz'].map((key, i) =>
    p(key, key.toUpperCase(), '', [2, 1, 0, -1, 1, 1][i], -5, 5),
  ),
  entities: [
    ent('A', 'vector', 'Vector A', 'ax', 'ay', 'az'),
    ent('B', 'vector', 'Vector B', 'bx', 'by', 'bz'),
    ent('result', 'vector', 'Sum'),
  ],
  assumptions: [
    'Cartesian components in a right-handed orthonormal basis. Arrows and dashed segments preserve the component scale.',
  ],
  misconception: 'A zero vector has no defined direction, so its angle with another vector is undefined.',
  compute({ parameters: { ax, ay, az, bx, by, bz } }) {
    const f = base(),
      A: V = [ax, ay, az],
      B: V = [bx, by, bz],
      sum: V = [ax + bx, ay + by, az + bz],
      dot = ax * bx + ay * by + az * bz
    axes(f, true)
    path(f, 'A', [origin, A], blue, true)
    path(f, 'B', [A, sum], coral, true)
    path(f, 'result', [origin, sum], teal, true)
    ball(f, 'A', A, 0.08, blue, 'A')
    ball(f, 'result', sum, 0.09, teal, 'A + B')
    vector(f, 'a', 'A', origin, A, 'A', '', 'velocity', 'Vector A')
    vector(f, 'b', 'B', A, B, 'B', '', 'applied', 'Vector B')
    const length = Math.hypot(...A) * Math.hypot(...B)
    metric(f, 'sum', 'Magnitude of sum', Math.hypot(...sum), '')
    metric(f, 'dot', 'Dot product', dot, '')
    metric(
      f,
      'angle',
      'Angle',
      length ? (Math.acos(Math.min(1, Math.max(-1, dot / length))) * 360) / tau : null,
      '°',
    )
    f.plot = {
      label: 'Scaled vector addition',
      xLabel: 'Multiplier t',
      yLabel: '|A + tB|',
      points: sample(81, (t) => [t, Math.hypot(ax + t * bx, ay + t * by, az + t * bz)]),
    }
    equation(f, 'A · B = |A| |B| cos θ', 'A', 'B')
    f.description = 'The tip of the second vector is the endpoint of the resultant.'
    return f
  },
}
const geometry: Model = {
  id: 'geometry',
  name: 'Polygon & prism',
  domain: 'Mathematics',
  summary: 'Change the side count, then extrude a regular polygon into a prism.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('sides', 'Sides', '', 6, 3, 40),
    p('radius', 'Circumradius', 'm', 2, 0.05, 10),
    p('depth', 'Depth', 'm', 1.5, 0, 8),
  ],
  entities: [ent('polygon', 'geometry', 'Polygon', 'sides', 'radius', 'depth')],
  assumptions: ['Regular convex base and perpendicular extrusion. Zero depth gives a planar polygon.'],
  misconception: 'The circumradius reaches a vertex. The apothem reaches the middle of an edge.',
  validate(s) {
    if (!Number.isInteger(s.parameters.sides)) throw Error('The number of sides must be an integer.')
  },
  compute({ parameters: { sides: n, radius: r, depth: h } }) {
    const f = base(),
      area = 0.5 * n * r * r * Math.sin(tau / n)
    const at = (i: number, z: number): V => [r * Math.cos((tau * i) / n), r * Math.sin((tau * i) / n), z]
    for (const z of h ? [-h / 2, h / 2] : [0])
      path(
        f,
        'edge' + z,
        Array.from({ length: n + 1 }, (_, i) => at(i, z)),
        blue,
      )
    if (h) for (let i = 0; i < n; i++) path(f, 'rib' + i, [at(i, h / 2), at(i, -h / 2)], violet)
    ball(f, 'marker', at(0, h / 2), 0.07, coral, 'Vertex', 'polygon')
    metric(f, 'area', 'Base area', area, 'm²')
    metric(f, 'perimeter', 'Perimeter', 2 * n * r * Math.sin(Math.PI / n), 'm')
    metric(f, 'volume', 'Volume', area * h, 'm³')
    f.plot = {
      label: 'Area vs radius',
      xLabel: 'Circumradius (m)',
      yLabel: 'Area (m²)',
      points: sample(81, (u) => [u * r, u * u * area]),
    }
    equation(f, 'A = ½nr² sin(2π/n),   V = Ah', 'polygon')
    f.description = 'Divide the base into n isosceles triangles. Each subtends a central angle of 2π/n.'
    return f
  },
}
export const mathematics = [graph, helix, surface, vectors, geometry]
