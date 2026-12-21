import { base, ent, equation, metric, obj, p, path, vector, type Model, type V } from '../types'
import { ball, blue, coral, degrees, ink, options, origin, sample, tau, teal, violet } from './common'

const wave: Model = {
  id: 'wave',
  name: 'Wave motion',
  domain: 'Waves',
  summary: 'Switch between a traveling wave, compressions, superposition and a standing wave.',
  duration: 6,
  dynamic: true,
  parameters: [
    p('amplitude', 'Amplitude', 'm', 0.75, 0, 1.5),
    p('frequency', 'Frequency', 'Hz', 1, 0.05, 5),
    p('speed', 'Wave speed', 'm/s', 3, 1, 10),
    p('phase', 'Phase', 'rad', 0, -6.29, 6.29),
    options('kind', 'Mode', ['Transverse', 'Longitudinal', 'Superposition', 'Standing']),
  ],
  entities: [ent('medium', 'field', 'Medium', 'amplitude', 'frequency', 'speed', 'phase', 'kind')],
  assumptions: [
    'One-dimensional, nondispersive linear waves. The longitudinal view exaggerates particle spacing and compresses displacement to prevent crossings.',
  ],
  misconception: 'The wave travels through the medium. Individual particles oscillate near equilibrium.',
  compute({ parameters: { amplitude: A, frequency: hz, speed, phase, kind } }, t) {
    const f = base(),
      w = tau * hz,
      k = w / speed
    const d = (x: number) => A * Math.sin(k * x - w * t + phase)
    const second = (x: number) =>
      kind === 2 ? A * Math.sin(k * x - w * t) : kind === 3 ? A * Math.sin(k * x + w * t + phase) : 0
    const y = (x: number) => d(x) + second(x)
    if (kind === 1) {
      for (let i = -48; i <= 48; i++) {
        const x = i / 12,
          X = x + d(x) / Math.max(1, 1.1 * A * k)
        obj(
          f,
          'particle' + i,
          'medium',
          'box',
          [X, 0, 0],
          [0.035, i === 0 ? 1.55 : 1.2, 0.22],
          i === 0 ? coral : blue,
        )
      }
    } else {
      const trace = (fn: (x: number) => number) => sample<V>(481, (u) => [u * 8 - 4, fn(u * 8 - 4), 0])
      if (kind >= 2) {
        path(f, 'component-1', trace(d), teal, true)
        path(f, 'component-2', trace(second), violet, true)
      }
      path(f, 'medium', trace(y), blue)
      ball(f, 'probe', [0, y(0), 0], 0.11, coral, 'Probe', 'medium')
    }
    metric(f, 'd', 'Probe displacement', y(0), 'm')
    metric(f, 'lambda', 'Wavelength', speed / hz, 'm')
    metric(f, 'period', 'Period', 1 / hz, 's')
    equation(f, kind >= 2 ? 'y = y₁ + y₂,   λ = v/f' : 'y = A sin(kx − ωt + φ)', 'medium')
    f.description =
      kind === 3
        ? 'Equal waves traveling in opposite directions produce stationary nodes.'
        : kind === 2
          ? 'Add two equal right-moving waves, offset by the chosen phase.'
          : 'Read the displacement of the particle whose equilibrium position is zero.'
    return f
  },
}
const snell: Model = {
  id: 'snell',
  name: 'Reflection & refraction',
  domain: 'Optics',
  summary: 'Follow a ray across a boundary and find the threshold for total internal reflection.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('angle', 'Incidence angle', '°', 42, 0, 89.99),
    p('n1', 'Incident index', '', 1, 1, 5),
    p('n2', 'Transmitted index', '', 1.5, 1, 5),
  ],
  entities: [
    ent('ray', 'light', 'Incident ray', 'angle'),
    ent('boundary', 'surface', 'Boundary', 'n1', 'n2'),
  ],
  assumptions: [
    'Geometric optics at one flat interface between transparent isotropic media. Ray directions only. Brightness is illustrative.',
  ],
  misconception:
    'Angles are measured from the normal. Beyond the critical angle there is no propagating transmitted ray.',
  compute({ parameters: { angle, n1, n2 } }) {
    const f = base(),
      i = angle / degrees,
      q = (Math.sin(i) * n1) / n2
    const transmitted = q > 1 ? null : Math.asin(q) * degrees
    path(
      f,
      'boundary',
      [
        [-4, 0, 0],
        [4, 0, 0],
      ],
      teal,
    )
    path(
      f,
      'normal',
      [
        [0, -3, 0],
        [0, 3, 0],
      ],
      ink,
      true,
    )
    const source: V = [-3 * Math.sin(i), 3 * Math.cos(i), 0]
    path(f, 'ray', [source, origin], coral)
    ball(f, 'source', source, 0.1, coral, 'Incident', 'ray')
    if (n1 !== n2) {
      const reflection: V = [-source[0], source[1], 0]
      path(f, 'reflected', [origin, reflection], violet)
      ball(f, 'reflection', reflection, 0.09, violet, 'Reflected', 'ray')
    }
    if (transmitted === null) f.notes.push('Total internal reflection.')
    else {
      const end: V = [3 * q, -3 * Math.sqrt(1 - q * q), 0]
      path(f, 'transmitted', [origin, end], blue)
      ball(f, 'end', end, 0.09, blue, 'Transmitted', 'ray')
    }
    metric(f, 'reflection', 'Reflection angle', n1 === n2 ? null : angle, '°')
    metric(f, 'refraction', 'Refraction angle', transmitted, '°')
    metric(f, 'critical', 'Critical angle', n1 > n2 ? Math.asin(n2 / n1) * degrees : null, '°')
    equation(f, 'n₁ sin θ₁ = n₂ sin θ₂', 'ray', 'boundary')
    f.plot = {
      label: 'Refraction',
      xLabel: 'Incidence (°)',
      yLabel: 'Refraction (°)',
      points: sample(91, (u) => {
        const value = (n1 * Math.sin((Math.PI * u) / 2)) / n2
        return [90 * u, value > 1 ? null : Math.asin(value) * degrees]
      }),
    }
    f.description = 'The dashed line is normal to the surface. The incident ray comes from above.'
    return f
  },
}
const lens: Model = {
  id: 'lens',
  name: 'Thin lens',
  domain: 'Optics',
  summary: 'Construct real and virtual images with a converging or diverging lens.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('focal', 'Focal length', 'm', 0.2, -5, 5),
    p('objectDistance', 'Object distance', 'm', 0.5, 0.01, 10),
    p('height', 'Object height', 'm', 0.1, 0.001, 2),
  ],
  entities: [
    ent('lens', 'lens', 'Thin lens', 'focal'),
    ent('object', 'body', 'Object', 'objectDistance', 'height'),
    ent('image', 'image', 'Image'),
  ],
  assumptions: [
    'Thin lens and paraxial rays in air. Distances are positive for real objects and real images. Negative focal length means a diverging lens.',
  ],
  misconception: 'A virtual image occurs where the backward extensions of the outgoing rays meet.',
  validate(s) {
    if (Math.abs(s.parameters.focal) < 0.001) throw Error('Choose a focal length of magnitude at least 1 mm.')
  },
  compute({ parameters: { focal: L, objectDistance: d, height: h } }) {
    const f = base(),
      v = Math.abs(d - L) < 1e-10 ? null : (L * d) / (d - L),
      M = v === null ? null : -v / d
    const scale = Math.max(d, Math.abs(L), Math.abs(v ?? 0), h * 2, Math.abs((M ?? 0) * h) * 1.6) / 3
    const H = h / scale,
      D = d / scale,
      F = L / scale
    path(
      f,
      'axis',
      [
        [-4, 0, 0],
        [4, 0, 0],
      ],
      ink,
      true,
    )
    const r = Math.max(0.7, H + 0.3)
    for (const sign of [-1, 1]) {
      path(
        f,
        'rim' + sign,
        sample(55, (u) => [
          sign * (0.04 + 0.13 * (L > 0 ? Math.sin(Math.PI * u) : 1 - Math.sin(Math.PI * u))),
          r * (2 * u - 1),
          0,
        ]),
        blue,
      )
      ball(f, 'focus' + sign, [sign * F, 0, 0], 0.055, blue, sign === 1 ? 'F′' : 'F', 'lens')
    }
    const tip: V = [-D, H, 0]
    path(f, 'object', [[-D, 0, 0], tip], coral)
    ball(f, 'source', tip, 0.08, coral, 'Object', 'object')
    for (const y of [0, H]) {
      const slope = y === 0 ? -H / D : -H / F
      const end = Math.min(3.6, 2.8 / (Math.abs(slope) || 1e-8))
      path(f, 'ray' + y, [tip, [0, y, 0], [end, y + slope * end, 0]], coral)
      if (v !== null && v < 0)
        path(
          f,
          'virtual' + y,
          [
            [0, y, 0],
            [v / scale, y + (slope * v) / scale, 0],
          ],
          coral,
          true,
        )
    }
    if (v === null) f.notes.push('The outgoing rays are parallel. The image is at infinity.')
    else {
      const end: V = [v / scale, (-v * H) / d, 0]
      path(f, 'image', [[end[0], 0, 0], end], teal, v < 0)
      ball(f, 'result', end, 0.08, teal, v < 0 ? 'Virtual' : 'Real', 'image')
    }
    metric(f, 'distance', 'Image distance', v, 'm')
    metric(f, 'magnification', 'Magnification', M, '')
    metric(f, 'height', 'Image height', M === null ? null : M * h, 'm')
    f.plot = {
      label: 'Thin lens equation',
      xLabel: '1 / object distance (1/m)',
      yLabel: '1 / image distance (1/m)',
      points: sample(81, (u) => {
        const inverseDistance = (2 * u) / d
        return [inverseDistance, 1 / L - inverseDistance]
      }),
    }
    equation(f, '1/f = 1/dₒ + 1/dᵢ,   m = −dᵢ/dₒ', 'lens')
    f.description =
      'The central ray goes straight through. The ray that starts parallel to the axis bends toward or away from the focal point.'
    return f
  },
}
const interference: Model = {
  id: 'interference',
  name: 'Double-slit interference',
  domain: 'Optics',
  summary: 'Measure the spacing between bright fringes on a distant screen.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('wavelength', 'Wavelength', 'nm', 550, 380, 750),
    p('aperture', 'Slit separation', 'mm', 0.2, 0.05, 2),
    p('distance', 'Screen distance', 'm', 2, 0.5, 10),
  ],
  entities: [ent('screen', 'measurement', 'Screen', 'distance', 'aperture', 'wavelength')],
  assumptions: [
    'Coherent monochromatic point slits of equal intensity. Far-field, small-angle approximation without a diffraction envelope.',
  ],
  misconception: 'A wider separation between slits produces closer fringes.',
  compute({ parameters: { wavelength, aperture, distance } }) {
    const f = base(),
      spacing = (wavelength * 1e-6 * distance) / aperture
    const values = sample<[number, number]>(201, (u) => [
      (u - 0.5) * 10 * spacing,
      Math.cos((u - 0.5) * 10 * Math.PI) ** 2,
    ])
    path(
      f,
      'screen',
      values.map(([x, y]) => [(0.72 * x) / spacing, 2 * y, 0]),
      blue,
    )
    for (const [i, [x, y]] of values.entries()) {
      const c = Math.round(20 + y * 228)
        .toString(16)
        .padStart(2, '0')
      obj(
        f,
        'light' + i,
        'screen',
        'box',
        [(0.72 * x) / spacing, -0.85, 0],
        [0.036, 1.2, 0.01],
        '#16' + c + '85',
      )
    }
    f.plot = { label: 'Normalized brightness', xLabel: 'Position (m)', yLabel: 'I / Iₘₐₓ', points: values }
    metric(f, 'spacing', 'Fringe spacing', spacing, 'm')
    equation(f, 'Δx = λL/d,   I/Iₘₐₓ = cos²(πx/Δx)', 'screen')
    f.description =
      'Ten fringe intervals are shown in false color. The horizontal scale adapts to the spacing.'
    return f
  },
}
const charges: Model = {
  id: 'charges',
  name: 'Electric field',
  domain: 'Electricity',
  summary: 'See how two point charges combine to produce an electric field.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('q1', 'Charge A', 'µC', 1, -100, 100),
    p('q2', 'Charge B', 'µC', -1, -100, 100),
    p('separation', 'Separation', 'm', 2, 0.01, 100),
  ],
  entities: [
    ent('A', 'body', 'Charge A', 'q1'),
    ent('B', 'body', 'Charge B', 'q2'),
    ent('field', 'field', 'Field', 'separation'),
  ],
  assumptions: [
    'Electrostatic point charges in vacuum. Arrows indicate direction only. The electric field is sampled away from singularities.',
  ],
  misconception:
    'Field direction is defined for a positive test charge. Negative charges accelerate opposite to that direction.',
  compute({ parameters: { q1, q2, separation: d } }) {
    const f = base(),
      k = 8.9875517923e9,
      force = (k * q1 * q2 * 1e-12) / d ** 2
    for (const [id, side, q] of [
      ['A', -1, q1],
      ['B', 1, q2],
    ] as const) {
      const pos: V = [side * 1.5, 0, 0]
      ball(f, id, pos, 0.28, q < 0 ? blue : coral, id + ' ' + q + ' µC')
      vector(f, id + 'force', id, pos, [side * force, 0, 0], 'F', 'N', 'electric', 'Coulomb interaction')
    }
    for (let i = -5; i <= 5; i++)
      for (let j = -3; j <= 3; j++) {
        const x = i * 0.65,
          y = j * 0.65
        if (!j && Math.abs(Math.abs(x) - 1.5) < 0.5) continue
        let X = 0,
          Y = 0
        for (const [offset, q] of [
          [1.5, q1],
          [-1.5, q2],
        ]) {
          const dx = x + offset,
            c = q / Math.hypot(dx, y) ** 3
          X += c * dx
          Y += c * y
        }
        const length = Math.hypot(X, Y)
        if (length < 1e-14) continue
        const a = X / length,
          b = Y / length,
          tip: V = [x + 0.2 * a, y + 0.2 * b, 0]
        path(
          f,
          'arrow' + i + ',' + j,
          [
            [x - 0.2 * a, y - 0.2 * b, 0],
            tip,
            [x + 0.1 * a - 0.05 * b, y + 0.1 * b + 0.05 * a, 0],
            tip,
            [x + 0.1 * a + 0.05 * b, y + 0.1 * b - 0.05 * a, 0],
          ],
          teal,
        )
      }
    metric(f, 'E', 'Midpoint field X', (4 * k * (q1 - q2) * 1e-6) / d ** 2, 'N/C')
    metric(f, 'F', 'Force on B along X', force, 'N')
    f.plot = {
      label: 'Force vs separation',
      xLabel: 'Separation (m)',
      yLabel: 'Force on B along X (N)',
      points: sample(81, (u) => {
        const r = d * (0.5 + u)
        return [r, (k * q1 * q2 * 1e-12) / r ** 2]
      }),
    }
    equation(f, 'E = Σ kq r̂ / r²', 'field')
    f.description = 'Add the signed contributions of both charges at each sample position.'
    return f
  },
}
const circuit: Model = {
  id: 'circuit',
  name: 'DC circuits',
  domain: 'Electricity',
  summary: 'Compare current and power for a single resistor or a pair in series or parallel.',
  duration: 1,
  dynamic: false,
  parameters: [
    p('voltage', 'Voltage', 'V', 12, 0, 500),
    p('r1', 'Resistance A', 'Ω', 10, 0.01, 1e6),
    p('r2', 'Resistance B', 'Ω', 20, 0.01, 1e6),
    options('kind', 'Connection', ['Single', 'Series', 'Parallel']),
  ],
  entities: [
    ent('source', 'source', 'Source', 'voltage', 'kind'),
    ent('R1', 'resistor', 'Resistor A', 'r1'),
    ent('R2', 'resistor', 'Resistor B', 'r2'),
  ],
  assumptions: [
    'Ideal voltage source, ideal wires and positive ohmic resistances in steady state. B is disconnected in Single mode.',
  ],
  misconception: 'Parallel branches have equal voltage drops. They need not carry equal currents.',
  compute({ parameters: { voltage: U, r1, r2, kind } }) {
    const f = base(),
      R = kind === 0 ? r1 : kind === 1 ? r1 + r2 : (r1 * r2) / (r1 + r2),
      I = U / R
    path(
      f,
      'wire',
      [
        [-0.35, -1.4, 0],
        [-3, -1.4, 0],
        [-3, 1.4, 0],
        [3, 1.4, 0],
        [3, -1.4, 0],
        [0.35, -1.4, 0],
      ],
      ink,
    )
    if (kind === 2)
      path(
        f,
        'branch',
        [
          [-3, 0, 0],
          [3, 0, 0],
        ],
        ink,
      )
    obj(f, 'source', 'source', 'box', [0, -1.4, 0], [1, 0.65, 0.32], teal, '+ ' + U + ' V −')
    obj(f, 'R1', 'R1', 'box', [kind === 1 ? -1.25 : 0, 1.4, 0], [1.55, 0.48, 0.35], coral, 'A · ' + r1 + ' Ω')
    if (kind)
      obj(
        f,
        'R2',
        'R2',
        'box',
        [kind === 1 ? 1.25 : 0, kind === 2 ? 0 : 1.4, 0],
        [1.55, 0.48, 0.35],
        blue,
        'B · ' + r2 + ' Ω',
      )
    metric(f, 'current', 'Source current', I, 'A')
    metric(f, 'R', 'Equivalent resistance', R, 'Ω')
    metric(f, 'i1', 'Current A', kind === 2 ? U / r1 : I, 'A')
    metric(f, 'i2', 'Current B', kind === 0 ? 0 : kind === 2 ? U / r2 : I, 'A')
    metric(f, 'power', 'Power', I * U, 'W')
    equation(f, kind === 2 ? 'I = V(1/R₁ + 1/R₂)' : kind === 1 ? 'I = V/(R₁ + R₂)' : 'V = IR', 'source')
    f.plot = {
      label: 'Current vs voltage',
      xLabel: 'Voltage (V)',
      yLabel: 'Current (A)',
      points: sample(81, (u) => [u * (U || 1), (u * (U || 1)) / R]),
    }
    f.description = 'Reduce the network to one resistance before computing the supply current.'
    return f
  },
}
const magnet: Model = {
  id: 'magnet',
  name: 'Magnetic field of a loop',
  domain: 'Electricity',
  summary: 'Inspect the on-axis field of a circular current loop.',
  duration: 1,
  dynamic: false,
  parameters: [p('radius', 'Loop radius', 'm', 0.15, 0.001, 5), p('current', 'Current', 'A', 3, -100, 100)],
  entities: [ent('loop', 'conductor', 'Current loop', 'radius', 'current')],
  assumptions: [
    'Thin circular conductor in vacuum with steady current. Only the axial field is calculated. Positive current is counterclockwise as seen from +Z.',
  ],
  misconception: 'The field direction reverses when the current changes sign.',
  compute({ parameters: { radius: r, current: I } }) {
    const f = base(),
      field = (z: number) => (2e-7 * Math.PI * I * r * r) / (r * r + z * z) ** 1.5
    obj(f, 'loop', 'loop', 'ring', origin, [2, 2, 0.1], coral, 'Loop')
    vector(f, 'field', 'loop', origin, [0, 0, field(0)], 'B', 'T', 'magnetic', 'Biot–Savart law')
    metric(f, 'B', 'Central field', field(0), 'T')
    equation(f, 'B(0) = μ₀I/(2R)', 'loop')
    f.plot = {
      label: 'On-axis field',
      xLabel: 'Distance (m)',
      yLabel: 'B (T)',
      points: sample(81, (u) => [(u - 0.5) * 6 * r, field((u - 0.5) * 6 * r)]),
    }
    f.description = 'Inspect the graph for the field as a function of distance along the axis.'
    return f
  },
}
export const fields = [wave, snell, lens, interference, charges, circuit, magnet]
