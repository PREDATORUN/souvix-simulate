import { assemblyDemo } from '../src/studio/assembly'
import { describe, expect, it } from 'vitest'
import { evaluate, makeScene, studioModels, validateScientific } from '../src/studio/science'
import { newProject, frameAt, sample, validateProject, upsertKey, styles } from '../src/studio/project'
import { Clarify, compilePrompt, compileScience, convert, createObject } from '../src/studio/compiler'
import { visualCopy, compileVisual } from '../src/studio/bridge'
import { createStarterScene } from '../src/scenes/starter'

function read(id: string, parameters: Record<string, number> = {}, time = 0) {
  const f = evaluate(makeScene(id, parameters), time)
  return Object.fromEntries(f.metrics.map((m) => [m.key, m.value])) as Record<string, number>
}

describe('Deterministic scientific registry', () => {
  for (const model of studioModels) {
    it(model.id + ' validates an explicit topology and samples the full interval', () => {
      const s = makeScene(model.id)
      expect(compilePrompt(model.name).scene?.model).toBe(model.id)
      const initial = JSON.stringify(s)
      expect(s.assumptions.length).toBeGreaterThan(0)
      expect(validateScientific(JSON.parse(initial))).toEqual(s)
      expect(model.entities.every((e) => e.parameters.every((k) => Object.hasOwn(s.parameters, k)))).toBe(
        true,
      )
      for (let i = 0; i <= 12; i++) {
        const t = (model.duration * i) / 12
        const f = evaluate(s, t)
        if (!model.dynamic) {
          expect(f.plot?.points.length).toBeGreaterThan(1)
          expect(
            f.plot?.points.every(([x, y]) => Number.isFinite(x) && (y === null || Number.isFinite(y))),
          ).toBe(true)
        }
        expect(f.equations.length).toBeGreaterThan(0)
        expect(f.objects.length + f.paths.length).toBeGreaterThan(0)
        expect(f.metrics.length).toBeGreaterThan(0)
        expect(f.metrics.every((v) => v.value === null || Number.isFinite(v.value))).toBe(true)
        expect(f.objects.every((o) => s.entities.some((e) => e.id === o.entity))).toBe(true)
      }
      expect(evaluate(s, model.duration + 1)).toEqual(evaluate(s, model.duration))
      expect(JSON.stringify(s)).toBe(initial)
      expect(() =>
        makeScene(model.id, {
          [model.parameters[0].key]: model.parameters[0].min - Math.max(1, Math.abs(model.parameters[0].min)),
        }),
      ).toThrow()
    })
  }
  it('rejects unknown fields, missing parameters, forged relationships and bad clocks', () => {
    const s = makeScene('pendulum')
    expect(() => validateScientific({ ...s, relationships: [] })).toThrow()
    expect(() => validateScientific({ ...s, parameters: {} })).toThrow()
    expect(() => validateScientific({ ...s, script: 'user code' })).toThrow()
    expect(() => makeScene('projectile', { angle: NaN })).toThrow()
    expect(() => makeScene('wave', { kind: 1.5 })).toThrow()
    expect(() => evaluate(s, -1)).toThrow()
    expect(() => evaluate(s, Infinity)).toThrow()
  })
})

describe('Closed-form checks and physical limits', () => {
  it('kinematics and gravity', () => {
    expect(read('motion', { x0: 1, v0: -1, a: 4, mass: 2 }, 2)).toMatchObject({ x: 7, v: 7, F: 8, K: 49 })
    const shot = read('projectile', { speed: 20, angle: 45, g: 10 }, 5)
    expect(shot.range).toBeCloseTo(40, 9)
    expect(shot.flight).toBeCloseTo(Math.sqrt(8), 10)
    expect(shot.peak).toBeCloseTo(10, 9)
    expect(shot.y).toBe(0)
    expect(read('projectile', { angle: 90 }, 1).range).toBe(0)
    expect(read('free-fall', { height: 20, g: 10 }, 1)).toMatchObject({ y: 15, vy: -10, flight: 2 })
    for (const t of [0, 0.2, 1, 2, 3, 5]) {
      const { K, U } = read('projectile', { mass: 2, g: 10, height: 2, speed: 20 }, t)
      expect(K + U).toBeCloseTo(440, 8)
    }
  })
  it('contact and rope constraints', () => {
    const s = makeScene('two-blocks', { massA: 2, massB: 3, force: 10 })
    const f = evaluate(s, 2)
    expect(read('two-blocks', s.parameters, 2)).toMatchObject({ a: 2, contact: 6, x: 4, K: 40 })
    expect(f.vectors.filter((v) => v.pair === 'contact').map((v) => v.vector[0])).toEqual([-6, 6])
    const lift = read('atwood', { massA: 2, massB: 3, g: 10 }, 2)
    expect(lift.a).toBe(2)
    expect(lift.tension).toBe(24)
    expect(lift.x).toBeCloseTo(1.5)
    expect(lift.K + lift.U).toBeCloseTo(0, 10)
    expect(read('atwood', { massA: 2, massB: 2, g: 10 }, 2)).toMatchObject({ a: 0, x: 0, tension: 20 })
  })
  it('static balance, kinetic slip and stopping', () => {
    const params = { incline: 0, g: 10, muS: 0.5, muK: 0.2 }
    expect(read('incline', { ...params, force: 4 })).toMatchObject({ a: 0, friction: -4 })
    expect(read('incline', { ...params, force: 6 })).toMatchObject({ a: 4, friction: -2 })
    expect(read('incline', { ...params, v0: 2 }, 3)).toMatchObject({ a: 0, v: 0, x: 1, heat: 2 })
    expect(read('incline', { ...params, incline: 30, muS: 0, muK: 0 }).a).toBeCloseTo(-5)
    expect(() => makeScene('incline', { muS: 0.1, muK: 0.2 })).toThrow()
  })
  it('impact momentum and energy, including separation', () => {
    const test = { massA: 1, massB: 1, vA: 2, vB: -1 }
    expect(read('collision', test, 2)).toMatchObject({ vA: -1, vB: 2, momentum: 1, K: 2.5, loss: 0 })
    expect(read('collision', { ...test, restitution: 0 }, 2)).toMatchObject({
      vA: 0.5,
      vB: 0.5,
      momentum: 1,
      loss: 2.25,
    })
    expect(read('collision', { ...test, vA: -3 }, 2).hit).toBeNull()
  })
  it('small-angle limit and finite-amplitude conservation', () => {
    expect(read('pendulum', { length: 1, g: 9.81, angle: 0.1 }).period).toBeCloseTo(2.006067, 5)
    const p = { length: 1, g: 10, angle: 60 }
    const period = read('pendulum', p).period
    expect(read('pendulum', p, period / 4).theta).toBeCloseTo(0, 6)
    for (let i = 0; i < 60; i++) {
      const { K, U } = read('pendulum', p, (8 * i) / 60)
      expect(K + U).toBeCloseTo(5, 6)
    }
  })
  it('harmonic and rotating systems', () => {
    const s = read('spring', { mass: 1, k: 4, amplitude: 1 }, Math.PI / 4)
    expect(s.x).toBeCloseTo(0)
    expect(s.K + s.U).toBeCloseTo(2)
    expect(s.period).toBeCloseTo(Math.PI)
    expect(read('circular', { mass: 2, radius: 2, speed: 4 })).toMatchObject({ a: 8, force: 16 })
    expect(read('rotation', { mass: 2, radius: 1, torque: 2, omega0: 0 }, 1)).toMatchObject({
      I: 1,
      alpha: 2,
      L: 2,
      K: 2,
    })
  })
  it('circular Kepler period, elliptic energy and planet period ratio', () => {
    const orbit = { M: 5.972e24, mass: 1000, axis: 7e6, eccentricity: 0 }
    expect(read('orbit', orbit).period).toBeCloseTo(5828.6, 1)
    expect(read('orbit', orbit).v).toBeCloseTo(7545.95, 1)
    const E = read('orbit', { ...orbit, eccentricity: 0.8 }).energy
    for (let t = 0; t < 6000; t += 100) {
      const sample = read('orbit', { ...orbit, eccentricity: 0.8 }, t)
      expect(sample.energy / E).toBeCloseTo(1, 10)
      expect(sample.r).toBeGreaterThanOrEqual(1399999)
    }
    const { outerPeriod, innerPeriod } = read('planets', { inner: 1, outer: 4 })
    expect(outerPeriod / innerPeriod).toBeCloseTo(8, 10)
  })
  it('wave superposition and standing-wave node', () => {
    expect(read('wave', { frequency: 2, speed: 4 }, 0).lambda).toBe(2)
    expect(read('wave', { kind: 1, amplitude: 1 }, 0.25).d).toBeCloseTo(-1)
    expect(read('wave', { kind: 2, phase: Math.PI }, 0.25).d).toBeCloseTo(0)
    expect(read('wave', { kind: 3 }, 0.17).d).toBeCloseTo(0)
  })
  it('optics including total reflection and an image at infinity', () => {
    expect(read('snell', { n1: 1, n2: 2, angle: 30 }).refraction).toBeCloseTo(14.477512, 5)
    expect(read('snell', { n1: 1.5, n2: 1, angle: 60 }).refraction).toBeNull()
    expect(read('lens', { focal: 0.2, objectDistance: 0.4 }).distance).toBeCloseTo(0.4)
    expect(read('lens', { focal: -0.2, objectDistance: 0.2 }).distance).toBeCloseTo(-0.1)
    expect(read('lens', { focal: 0.2, objectDistance: 0.2 }).distance).toBeNull()
    expect(read('interference', { wavelength: 500, aperture: 0.5, distance: 2 }).spacing).toBeCloseTo(
      0.002,
      9,
    )
  })
  it('Coulomb symmetry, DC and magnetic field', () => {
    expect(read('charges', { q1: 1, q2: 1, separation: 1 }).E).toBe(0)
    expect(read('charges', { q1: 1, q2: -1, separation: 1 }).F).toBeCloseTo(-0.00898755, 7)
    const config = { voltage: 12, r1: 4, r2: 12 }
    expect(read('circuit', config).current).toBe(3)
    expect(read('circuit', { ...config, kind: 1 })).toMatchObject({ current: 0.75, R: 16 })
    expect(read('circuit', { ...config, kind: 2 })).toMatchObject({
      current: 4,
      R: 3,
      i1: 3,
      i2: 1,
      power: 48,
    })
    expect(read('magnet', { radius: 0.2, current: 1 }).B).toBeCloseTo(0.000003141593, 10)
  })
  it('analytic derivatives, arc length, surface height, vectors and geometry', () => {
    expect(read('function', { form: 0 }, 4)).toMatchObject({ y: 0, slope: 1, area: 0 })
    expect(read('function', { form: 2 }, 8).area).toBeCloseTo(Math.PI ** 3 / 3)
    expect(read('helix', { height: 0, radius: 2, turns: 1 }, 6).length).toBeCloseTo(4 * Math.PI)
    expect(read('surface', { form: 0, x: 2, z: 1, amplitude: 0.5 }).y).toBe(1.5)
    expect(read('vectors', { ax: 3, ay: 0, az: 0, bx: 0, by: 4, bz: 0 })).toMatchObject({
      sum: 5,
      angle: 90,
      dot: 0,
    })
    expect(read('geometry', { sides: 4, radius: 1, depth: 3 }).volume).toBeCloseTo(6)
  })
})

describe('Reality Compiler and presentation isolation', () => {
  it.each([
    ["Newton's second law with 15 N applied to 3 kg", 'motion', { mass: 3, a: 5 }],
    ['Uniform motion at 72 km/h', 'motion', { v0: 20, a: 0 }],
    ['Two blocks of 3 kg and 2 kg on a pulley', 'atwood', { massA: 3, massB: 2 }],
    ['Two blocks with no friction pushed by 9 newtons', 'two-blocks', { force: 9 }],
    ['Launch a ball at 20 m/s and 45 degrees with g = 10', 'projectile', { speed: 20, angle: 45, g: 10 }],
    [
      'Two frictionless blocks of 2 kg and 3 kg with a 10 N force applied to the 2 kg block',
      'two-blocks',
      { massA: 2, massB: 3, force: 10 },
    ],
    ['Two blocks of 3 kg and 6 kg pushed by 18 N', 'two-blocks', { massA: 3, massB: 6, force: 18 }],
    ['Pendulum of length 75 cm under gravity 9.81 m/s²', 'pendulum', { length: 0.75, g: 9.81 }],
    ['Projectile at 72 km/h and 30 degrees, with a graph', 'projectile', { speed: 20, angle: 30 }],
    ['A 500 g ball in free fall from 3 m', 'free-fall', { mass: 0.5, height: 3 }],
    ['Simulate a 1 m pendulum with force vectors and equations', 'pendulum', { length: 1 }],
    ['Show two masses of 3 kg and 5 kg on a pulley', 'atwood', { massA: 3, massB: 5 }],
    ['A parallel circuit with 12 V, 4 ohms and 12 ohms', 'circuit', { kind: 2, voltage: 12, r1: 4, r2: 12 }],
    ['An inelastic collision between 1 kg and 4 kg', 'collision', { massA: 1, massB: 4, restitution: 0 }],
    ['A standing wave with frequency 2 Hz', 'wave', { frequency: 2, kind: 3 }],
    ['Diverging lens with focal length 25 cm', 'lens', { focal: -0.25 }],
    ['Plot x^2 with a tangent', 'function', { form: 2 }],
    ['A satellite orbit with eccentricity 0.4', 'orbit', { eccentricity: 0.4 }],
  ] as const)('%s', (prompt, id, expected) => {
    const p = compilePrompt(prompt)
    expect(p.scene?.model).toBe(id)
    expect(p.scene?.parameters).toMatchObject(expected)
  })
  it('retains the model on an edit and reports ambiguity', () => {
    const p = compilePrompt('Projectile at 20 m/s and 45° with force vectors, a graph and equations')
    expect(p.show).toMatchObject({ vectors: true, graph: true, equations: true })
    const next = compilePrompt('Set the angle to 30 degrees and hide labels', p)
    expect(next.scene?.parameters.angle).toBe(30)
    expect(next.show.labels).toBe(false)
    expect(p.scene?.parameters.angle).toBe(45)
    expect(() => compileScience('two blocks joined by a rope')).toThrow(Clarify)
    expect(compilePrompt('switch to 2D', p).camera.view).toBe('2D')
    expect(() => compileScience('circuit with 5 ohms and 12 ohms')).toThrow(Clarify)
    expect(() => compileScience('uniform motion with a force of 5 N')).toThrow(Clarify)
    expect(() => compileScience('Double pendulum')).toThrow(Clarify)
    expect(() => compileScience('Pendulum length -1 m')).toThrow()
    expect(() => convert(30, 'kg', 'm')).toThrow()
  })
  it('blocks physics position tracks and interpolates only visuals', () => {
    const p = newProject(makeScene('projectile'))
    p.objects = [createObject('box', 0)]
    p.keys = upsertKey(p, 0)
    p.objects = [{ ...p.objects[0], position: [2, 0, 1] }]
    p.annotation = { ...p.annotation, text: 'Apex' }
    p.camera = { ...p.camera, zoom: 3 }
    p.keys = upsertKey(p, 2)
    const mid = sample(p, 1)
    expect(mid.objects[0].position).toEqual([1, 0, 0.5])
    expect(mid.camera.zoom).toBe(2)
    expect(mid.annotation.text).toBe('')
    expect(sample(p, 2).annotation.text).toBe('Apex')
    for (const style of Object.keys(styles) as ProjectStyle[]) {
      expect(frameAt({ ...mid, style }, 1)).toEqual(frameAt(p, 1))
    }
    p.keys[0].poses.body = p.keys[0].poses[p.objects[0].id]
    expect(() => validateProject(p)).toThrow(/manual objects/i)
  })
  it('preserves the original scene and imports visual copies', () => {
    const source = createStarterScene()
    const before = JSON.stringify(source)
    expect(visualCopy(source).objects).toHaveLength(3)
    expect(JSON.stringify(source)).toBe(before)
    expect(compileVisual('a desk and a chair').objects.length).toBeGreaterThan(2)
  })
})
type ProjectStyle = keyof typeof styles

describe('Editable examples and revisions', () => {
  it('opens and closes a flywheel using only editable poses', () => {
    const p = validateProject(assemblyDemo())
    expect(p.scene).toBeNull()
    expect(p.keys.length).toBe(6)
    expect(sample(p, 3).objects[0].position[1]).toBeLessThan(sample(p, 0).objects[0].position[1])
    expect(sample(p, p.duration).objects).toEqual(sample(p, 0).objects)
    expect(frameAt(p, 3).metrics).toHaveLength(0)
  })

  it('revises the selected shape without changing physics or earlier poses', () => {
    const p = compilePrompt('add a red cube', newProject(makeScene('spring')))
    const painted = compilePrompt('Make the cube blue', p)
    expect(painted.objects[0].color).toBe('#3d79f1')
    const moved = compilePrompt('Move the box right by 25 cm', painted)
    const turned = compilePrompt('rotate it by 45 degrees', moved, moved.objects[0].id)
    expect(turned.objects[0].position[0]).toEqual(0.25)
    expect(turned.objects[0].rotation[2]).toEqual(45)
    expect(p.objects[0].position[0]).toBe(0)
    expect(turned.scene).toEqual(p.scene)
    const pair = compilePrompt('add a box', p)
    expect(() => compilePrompt('move the cube down 1 m', pair)).toThrow(Clarify)
  })

  it('interpolates body color from the default model paint without a position override', () => {
    const p = newProject(makeScene('projectile'))
    const initial = frameAt(p, 0).objects.find((o) => o.entity === 'body')!
    p.keys = upsertKey(p, 0)
    p.appearance = { body: { color: '#000000', material: 'metal' } }
    p.keys = upsertKey(p, 2)
    const intermediate = sample(p, 1)
    expect(intermediate.appearance.body.color).not.toBe(initial.color)
    expect(intermediate.appearance.body.color).not.toBe('#000000')
    expect(frameAt(intermediate, 1)).toEqual(frameAt(p, 1))
  })

  it('asks instead of combining unrelated models or evaluating arbitrary expressions', () => {
    for (const input of [
      'a spring and a pendulum',
      'an orbit and a circuit',
      'plot sin(x) + cos(x)',
      'plot y = x / 5',
      'a damped spring',
      'a projectile with drag',
    ]) {
      expect(() => compileScience(input)).toThrow(Clarify)
    }
    expect(compileScience('circular satellite orbit').scene.parameters.eccentricity).toBe(0)
    expect(compileScience('double slit interference').scene.model).toBe('interference')
    expect(
      compileScience('Small-angle pendulum of length 1 m with g = 9.81 m/s²').scene.parameters,
    ).toMatchObject({ length: 1, g: 9.81, angle: 2 })
  })
})
