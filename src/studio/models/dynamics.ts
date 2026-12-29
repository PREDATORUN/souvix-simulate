import { base, ent, equation, metric, obj, p, path, vector, type Model, type V } from '../types'
import { ball, blue, coral, degrees, gravity, ink, mass, origin, sample, tau, teal, violet } from './common'

// Scale time by sqrt(g/L). The AGM gives the complete elliptic integral
// K(sin²(a/2)). Integrate at most one cycle for repeatable random access.
function pendulumState(a: number, frequency: number, t: number) {
  let x = 1,
    y = Math.cos(a / 2)
  for (let i = 0; i < 8; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)]
  const period = tau / (x * frequency)
  const phase = (t % period) * frequency
  const n = Math.max(1, Math.ceil(phase / 0.015)),
    h = phase / n
  let u = a,
    v = 0
  for (let i = 0; i < n; i++) {
    const k1 = -Math.sin(u),
      v2 = v + (h * k1) / 2,
      k2 = -Math.sin(u + (h * v) / 2)
    const v3 = v + (h * k2) / 2,
      k3 = -Math.sin(u + (h * v2) / 2),
      v4 = v + h * k3,
      k4 = -Math.sin(u + h * v3)
    u += (h * (v + 2 * v2 + 2 * v3 + v4)) / 6
    v += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6
  }
  return { period, theta: u, omega: v * frequency }
}
const pendulum: Model = {
  id: 'pendulum',
  name: 'Simple pendulum',
  domain: 'Mechanics',
  summary: 'Explore how length, release angle and gravity affect the swing.',
  duration: 8,
  dynamic: true,
  parameters: [
    p('length', 'Length', 'm', 1, 0.05, 30),
    gravity,
    p('angle', 'Release angle', '°', 35, 0, 90),
    mass,
  ],
  entities: [
    ent('bob', 'body', 'Pendulum bob', 'mass', 'angle'),
    ent('pivot', 'anchor', 'Pivot', 'g'),
    ent('string', 'constraint', 'String', 'length'),
  ],
  relationships: [{ id: 'string', kind: 'fixed distance', from: 'pivot', to: 'bob' }],
  assumptions: [
    'Point mass released from rest on a massless string. No friction or air drag. The exact nonlinear equation is integrated with fourth-order Runge–Kutta.',
  ],
  misconception:
    'The small-angle period is a limit. Larger swings take longer even when the length is fixed.',
  compute({ parameters: { length: L, g, angle, mass: m } }, t) {
    const f = base(),
      w = Math.sqrt(g / L),
      a = angle / degrees
    const { theta, omega, period } = pendulumState(a, w, t)
    const point = (q: number): V => [3 * Math.sin(q), 1.6 - 3 * Math.cos(q), 0]
    const pos = point(theta),
      tension = m * (g * Math.cos(theta) + L * omega ** 2)
    path(
      f,
      'trace',
      sample(81, (u) => point(a * (2 * u - 1))),
      blue,
      true,
    )
    path(f, 'string', [[0, 1.6, 0], pos], ink)
    obj(f, 'pivot', 'pivot', 'box', [0, 1.72, 0], [1.8, 0.2, 0.5], violet, 'Pivot')
    ball(f, 'bob', pos, 0.34, coral, 'Bob')
    vector(f, 'gravity', 'bob', pos, [0, -m * g, 0], 'mg', 'N', 'weight', 'Uniform gravity')
    vector(
      f,
      'tension',
      'bob',
      pos,
      [-tension * Math.sin(theta), tension * Math.cos(theta), 0],
      'T',
      'N',
      'tension',
      'String',
    )
    metric(f, 'theta', 'Angle', theta * degrees, '°')
    metric(f, 'period', 'Period', period, 's')
    metric(f, 'smallPeriod', 'Small-angle period', tau / w, 's')
    metric(f, 'omega', 'Angular velocity', omega, 'rad/s')
    metric(f, 'tension', 'Tension', tension, 'N')
    metric(f, 'K', 'Kinetic energy', (m * (omega * L) ** 2) / 2, 'J')
    metric(f, 'U', 'Potential energy', m * g * L * (1 - Math.cos(theta)), 'J')
    equation(f, 'θ″ = −(g/L) sin θ', 'bob')
    equation(f, 'T₀ = 2π√(L/g)    for small angles', 'bob')
    f.description =
      'The component of gravity along the arc points toward the lowest point. Tension acts along the string. The angle is measured from the downward vertical and potential energy is zero at the lowest point.'
    return f
  },
}
const spring: Model = {
  id: 'spring',
  name: 'Spring oscillator',
  domain: 'Mechanics',
  summary: 'Follow a mass exchanging energy with an ideal spring.',
  duration: 8,
  dynamic: true,
  parameters: [
    p('k', 'Spring constant', 'N/m', 10, 0.01, 500),
    mass,
    p('amplitude', 'Amplitude', 'm', 0.5, 0, 3),
  ],
  entities: [ent('mass', 'body', 'Slider', 'mass', 'amplitude'), ent('spring', 'constraint', 'Spring', 'k')],
  relationships: [{ id: 'spring', kind: 'elastic', from: 'spring', to: 'mass' }],
  assumptions: [
    'One horizontal degree of freedom. The support balances gravity. Ideal Hooke spring, release from rest, no damping.',
  ],
  misconception: 'The speed peaks at equilibrium where the restoring force vanishes.',
  compute({ parameters: { k, mass: m, amplitude: A } }, t) {
    const f = base(),
      w = Math.sqrt(k / m),
      x = A * Math.cos(w * t),
      v = -A * w * Math.sin(w * t),
      X = (x / Math.max(A, 0.5)) * 2
    const pos: V = [X, 0, 0]
    obj(f, 'wall', 'spring', 'box', [-3.4, 0, 0], [0.2, 1.8, 1], teal)
    path(
      f,
      'spring',
      sample(181, (u) => [
        -3.3 + (X + 2.9) * u,
        0.24 * Math.sin(u * tau * 10),
        0.24 * Math.cos(u * tau * 10),
      ]),
      ink,
    )
    obj(f, 'mass', 'mass', 'box', pos, [0.8, 0.8, 0.8], coral, 'Slider')
    vector(f, 'force', 'mass', pos, [-k * x, 0, 0], 'F', 'N', 'spring', 'Spring')
    metric(f, 'x', 'Displacement', x, 'm')
    metric(f, 'v', 'Velocity', v, 'm/s')
    metric(f, 'a', 'Acceleration', (-k * x) / m, 'm/s²')
    metric(f, 'period', 'Period', tau / w, 's')
    metric(f, 'K', 'Kinetic energy', (m * v * v) / 2, 'J')
    metric(f, 'U', 'Spring energy', (k * x * x) / 2, 'J')
    equation(f, 'F = −kx,   x = A cos(√(k/m) t)', 'mass')
    f.description = 'Only the horizontal force is drawn. The spring length is illustrative.'
    return f
  },
}
function spinning(disk: boolean): Model {
  return {
    id: disk ? 'rotation' : 'circular',
    name: disk ? 'Rotating disk' : 'Circular motion',
    domain: 'Mechanics',
    summary: disk
      ? 'Drive a uniform disk with constant torque.'
      : 'Track an inward force through a circular path.',
    duration: 6,
    dynamic: true,
    parameters: [
      p('radius', 'Radius', 'm', 1, 0.1, 100),
      mass,
      ...(disk
        ? [
            p('torque', 'Torque', 'N·m', 0.4, -50, 50),
            p('omega0', 'Initial angular speed', 'rad/s', 0.3, -20, 20),
          ]
        : [p('speed', 'Speed', 'm/s', 2, 0, 50)]),
    ],
    entities: [
      ent(
        'body',
        'body',
        disk ? 'Disk' : 'Particle',
        'radius',
        'mass',
        ...(disk ? ['torque', 'omega0'] : ['speed']),
      ),
    ],
    assumptions: [
      disk
        ? 'Rigid solid disk on a fixed frictionless axle. Torque is about its central axis.'
        : 'Constant speed in a circle, showing only the net force. Radius is normalized for display.',
    ],
    misconception: disk
      ? 'Torque changes angular momentum, not necessarily the direction of rotation.'
      : 'Centripetal force is the radial resultant, not an extra interaction.',
    compute({ parameters: { radius: r, mass: m, speed = 0, torque = 0, omega0 = 0 } }, t) {
      const f = base(),
        I = (m * r * r) / 2,
        alpha = torque / I,
        w = disk ? omega0 + alpha * t : speed / r
      const theta = w * t - (alpha * t * t) / 2,
        X = Math.cos(theta),
        Y = Math.sin(theta)
      const pos: V = [2 * X, 2 * Y, disk ? 0.2 : 0]
      if (disk) {
        obj(f, 'disk', 'body', 'cylinder', origin, [2, 0.24, 2], blue)
        metric(f, 'omega', 'Angular velocity', w, 'rad/s')
        metric(f, 'alpha', 'Angular acceleration', alpha, 'rad/s²')
        metric(f, 'I', 'Moment of inertia', I, 'kg·m²')
        metric(f, 'L', 'Angular momentum', I * w, 'kg·m²/s')
        equation(f, 'τ = Iα,   I = ½mR²', 'body')
      } else {
        const force = m * w * w * r
        path(
          f,
          'orbit',
          sample(101, (u) => [2 * Math.cos(tau * u), 2 * Math.sin(tau * u), 0]),
          blue,
          true,
        )
        vector(f, 'net', 'body', pos, [-force * X, -force * Y, 0], 'F', 'N', 'applied', 'Radial resultant')
        vector(f, 'v', 'body', pos, [-speed * Y, speed * X, 0], 'v', 'm/s', 'velocity', 'Tangent')
        metric(f, 'x', 'Position X', r * X, 'm')
        metric(f, 'a', 'Radial acceleration', speed ** 2 / r, 'm/s²')
        metric(f, 'force', 'Radial force', force, 'N')
        metric(f, 'period', 'Period', speed ? (tau * r) / speed : null, 's')
        equation(f, 'Fᵣ = mv²/r,   ω = v/r', 'body')
      }
      ball(f, 'marker', pos, 0.21, coral, disk ? 'Rim' : 'Particle', 'body')
      metric(f, 'theta', 'Angle', theta, 'rad')
      metric(f, 'K', 'Kinetic energy', disk ? (I * w * w) / 2 : (m * speed * speed) / 2, 'J')
      f.description = 'Positive angles run counterclockwise in the XY plane.'
      return f
    },
  }
}

const G = 6.6743e-11,
  au = 149597870700,
  year = 31557600
const orbit: Model = {
  id: 'orbit',
  name: 'Satellite orbit',
  domain: 'Gravitation',
  duration: 6000,
  rate: 300,
  dynamic: true,
  summary: 'Trace two bodies around their common centre of mass.',
  parameters: [
    p('M', 'Primary mass', 'kg', 5.972e24, 1e10, 1e32),
    p('mass', 'Secondary mass', 'kg', 1000, 0.1, 1e32),
    p('axis', 'Semi-major axis', 'm', 8e6, 1e4, 1e14),
    p('eccentricity', 'Eccentricity', '', 0.18, 0, 0.85),
  ],
  entities: [
    ent('satellite', 'body', 'Satellite', 'mass', 'axis', 'eccentricity'),
    ent('primary', 'body', 'Primary', 'M'),
  ],
  relationships: [{ id: 'attraction', kind: 'mutual gravity', from: 'primary', to: 'satellite' }],
  assumptions: [
    'Isolated Newtonian point masses on an ellipse, starting at periapsis. Sizes are schematic. One playback second represents 300 seconds.',
  ],
  misconception: 'Both bodies orbit the barycentre. A much heavier primary moves only slightly.',
  validate({ parameters: { M, mass, axis, eccentricity: e } }) {
    if ((G * (M + mass) * (1 + e)) / (axis * (1 - e)) > 1.5e7 ** 2)
      throw Error('Periapsis speed is too high for a Newtonian approximation.')
  },
  compute({ parameters: { M, mass: m, axis: a, eccentricity: e } }, t) {
    const f = base(),
      mu = G * (M + m),
      n = Math.sqrt(mu / a ** 3),
      mean = (n * t) % tau
    let E = e < 0.8 ? mean : Math.PI
    for (let i = 0; i < 14; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E))
    const x = Math.cos(E) - e,
      b = Math.sqrt(1 - e ** 2),
      y = b * Math.sin(E),
      r = Math.hypot(x, y) * a
    const force = (G * m * M) / r ** 2,
      v = Math.sqrt(mu * (2 / r - 1 / a))
    for (const [id, fraction, color] of [
      ['primary', -m / (M + m), blue],
      ['satellite', M / (M + m), coral],
    ] as const) {
      const pos: V = [3 * fraction * x, 3 * fraction * y, 0]
      path(
        f,
        id + '-orbit',
        sample(101, (u) => [3 * fraction * (Math.cos(tau * u) - e), 3 * fraction * b * Math.sin(tau * u), 0]),
        color,
        true,
      )
      ball(f, id, pos, id === 'primary' ? 0.36 : 0.14, color, id === 'primary' ? 'Primary' : 'Satellite')
      const F = (-Math.sign(fraction) * force * a) / r
      vector(f, id + '-gravity', id, pos, [F * x, F * y, 0], 'F', 'N', 'weight', 'Mutual gravitation')
    }
    metric(f, 'r', 'Separation', r, 'm')
    metric(f, 'v', 'Relative speed', v, 'm/s')
    metric(f, 'period', 'Period', tau / n, 's')
    metric(f, 'field', 'Primary field at satellite', (G * M) / r ** 2, 'm/s²')
    metric(f, 'energy', 'Total energy', (m * M * v * v) / (2 * (M + m)) - (G * m * M) / r, 'J')
    equation(f, 'F = GMm/r²,   T² = 4π²a³ / G(M+m)', 'satellite', 'primary')
    f.description =
      'Solve Kepler’s equation for the eccentric anomaly, then divide the separation in inverse proportion to the masses.'
    return f
  },
}
const planets: Model = {
  id: 'planets',
  name: 'Planetary system',
  domain: 'Gravitation',
  duration: 2 * year,
  rate: year / 8,
  dynamic: true,
  summary: 'Compare the orbital periods of two planets around a star.',
  parameters: [
    p('M', 'Star mass', 'kg', 1.98847e30, 1e28, 1e31),
    p('inner', 'Inner radius', 'AU', 1, 0.1, 10),
    p('outer', 'Outer radius', 'AU', 1.52, 0.1, 20),
  ],
  entities: [
    ent('star', 'body', 'Star', 'M'),
    ent('inner', 'body', 'Inner planet', 'inner'),
    ent('outer', 'body', 'Outer planet', 'outer'),
  ],
  assumptions: [
    'Circular test-particle orbits about a stationary star. Planet interactions are neglected. Eight playback seconds represent one Julian year.',
  ],
  misconception: 'A more distant planet takes longer to orbit even though the star is the same.',
  validate(s) {
    if (s.parameters.inner >= s.parameters.outer)
      throw Error('The outer orbit must be larger than the inner orbit.')
  },
  compute({ parameters: { M, inner, outer } }, t) {
    const f = base()
    ball(f, 'star', origin, 0.28, '#ffb53e', 'Star')
    for (const [id, r, color] of [
      ['inner', inner, blue],
      ['outer', outer, coral],
    ] as const) {
      const w = Math.sqrt((G * M) / (r * au) ** 3),
        R = (3 * r) / outer
      const position = (q: number): V => [R * Math.cos(q), R * Math.sin(q), 0]
      path(
        f,
        id + '-orbit',
        sample(101, (u) => position(u * tau)),
        ink,
        true,
      )
      ball(f, id, position(w * t), 0.14, color, id === 'inner' ? 'Inner' : 'Outer')
      metric(f, id + 'X', id + ' position X', r * Math.cos(w * t), 'AU')
      metric(f, id + 'Period', id + ' period', tau / w / 86400, 'days')
    }
    equation(f, 'T = 2π√(r³/GM)', 'star')
    f.description = 'The orbital radii share a distance scale. Body sizes are exaggerated.'
    return f
  },
}
export const dynamics = [pendulum, spring, spinning(false), spinning(true), orbit, planets]
