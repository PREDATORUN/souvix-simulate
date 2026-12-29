import { afterEach, describe, expect, it, vi } from 'vitest'
import { compilePrompt } from '../src/studio/compiler'
import { evaluate, makeScene, modelFor } from '../src/studio/science'
import { frameAt, validateProject } from '../src/studio/project'
import { applyPlan, emptyPlan, planContext } from '../src/studio/planning'
import { interpret } from '../src/studio/planner-provider'
import {
  planningRequest,
  groundedInputs,
  decodeReply,
  listModels,
  serverPlanner,
  type Config,
} from '../src/studio/inference'
import { readShare, shareProject } from '../src/studio/storage'

const values = (id: string, params: Record<string, number> = {}, t = 0) =>
  Object.fromEntries(evaluate(makeScene(id, params), t).metrics.map((m) => [m.key, m.value!]))
describe('Numerical and analytic references', () => {
  it('conserves total energy and angular momentum with all three bodies accelerated', () => {
    const s = makeScene('gravity-system', { massB: 1e27 })
    const metrics = (t: number) => Object.fromEntries(evaluate(s, t).metrics.map((m) => [m.key, m.value!]))
    const start = metrics(0),
      end = modelFor(s.model).duration
    for (let i = 1; i <= 50; i++) {
      const result = metrics((end * i) / 50)
      expect(Math.abs(result.energy / start.energy - 1)).toBeLessThan(1e-6)
      expect(Math.abs(result.angular / start.angular - 1)).toBeLessThan(1e-11)
    }
    expect(evaluate(s, 1e6).objects[0].position).not.toEqual([0, 0, 0])
    expect(evaluate(s, 45123.7)).toEqual(evaluate(structuredClone(s), 45123.7))
    expect(() => makeScene(s.model, { outer: 1.1 })).toThrow(/radius/)
  })
  it('matches an elastic equal-mass impulse and dissipates energy for frictional sliding', () => {
    const q = { massA: 1, massB: 1, vA: 2, vB: -2, spin: 0, g: 0, mu: 0, restitution: 1 }
    expect(values('disks', q, 1)).toMatchObject({ Ax: -2, Bx: 2, energy: 4 })
    const loss = values('disks', { ...q, restitution: 0 }, 1)
    expect(loss.energy).toBeCloseTo(0)
    const rolling = values('disks', { ...q, height: 0.34, g: 9.81, mu: 0.4, vB: 0 }, 0.5)
    expect(rolling.Ax).toBeCloseTo(4 / 3)
    expect(rolling.Ax + rolling.ASpin * 0.34).toBeCloseTo(0)
  })
  it('balances bridge loads and returns peak support tension', () => {
    const result = values('bridge', { span: 100, sag: 10, load: 80 })
    expect(result).toMatchObject({ horizontal: 10000, reaction: 4000 })
    expect(result.peak).toBeCloseTo(Math.hypot(10000, 4000))
  })
  it('solves alternating gear constraints for five shafts and rejects fractional teeth', () => {
    const v = values('gears', { count: 5, speed: 20, teeth1: 12, teeth2: 24, teeth5: 30 }, 1)
    expect(v.gear2Speed).toBe(-10)
    expect(v.gear5Speed).toBe(8)
    expect(v.gear5Angle).toBeCloseTo((8 * Math.PI) / 30)
    expect(() => makeScene('gears', { teeth1: 10.5 })).toThrow(/whole/)
  })
  it('checks the fourth power law and Reynolds guard', () => {
    const a = values('pipe', { radius: 0.002 }),
      b = values('pipe', { radius: 0.004 })
    expect(b.flow / a.flow).toBeCloseTo(16)
    expect(a.peak).toBeCloseTo(2 * a.mean)
    expect(() => makeScene('pipe', { pressure: 5000 })).toThrow(/Reynolds/)
  })
  it('checks half-life, conservation and heat transfer in either direction', () => {
    const half = Math.log(2) / 0.1
    const v = values('reaction', { k: 0.1, initial: 14 }, half)
    expect(v.A).toBeCloseTo(7)
    expect(v.A + v.B).toBeCloseTo(14)
    expect(values('cooling', { k: 0.1, initial: 10, ambient: 40 }, half).A).toBeCloseTo(25)
    expect(values('cooling', { k: 0.1, initial: 40, ambient: 10 }, half).A).toBeCloseTo(25)
  })
  it('distinguishes static and kinetic contact forces', () => {
    const q = { massA: 2, massB: 3, g: 10, muS: 0.4, muK: 0.2 }
    expect(values('stack', { ...q, force: 20 }, 1)).toMatchObject({ a: 4, b: 4, friction: 8, slip: 0 })
    expect(values('stack', { ...q, force: 22 }, 1)).toMatchObject({ a: 2, b: 6, friction: 4, slip: 2 })
  })
})

describe('Composed revisions', () => {
  it('edits gravity, camera and overlays atomically', () => {
    const p = compilePrompt('Build a planetary system with realistic gravitational interactions')
    const next = compilePrompt(
      'Make the second planet twice as massive, then set camera yaw to 60 degrees; show equations',
      p,
    )
    expect(next.id).toBe(p.id)
    expect(next.scene!.parameters.massB).toBe(2 * p.scene!.parameters.massB)
    expect(next.scene!.id).toBe(p.scene!.id)
    expect(next.camera.yaw).toBeCloseTo(Math.PI / 3)
    expect(next.show.equations).toBe(true)
    expect(() =>
      compilePrompt('Double the inner planet mass then set camera pitch to 127 degrees', p),
    ).toThrow()
    expect(p.camera.yaw).toBe(0.22)
  })
  it('connects a fourth gear, preserving initial velocities and identity', () => {
    const p = compilePrompt('Create three meshing gears')
    const next = compilePrompt('Add another gear with 36 teeth', p)
    expect(next.scene!.parameters).toMatchObject({ count: 4, teeth4: 36 })
    expect(frameAt(next, 1).metrics.find((m) => m.key === 'gear4Speed')!.value).toBe(-6)
  })
  it('revises a floor in place within a procedural site', () => {
    const p = compilePrompt('A hill landscape with a pavilion and 12 columns')
    expect(p.objects.filter((o) => o.name.startsWith('Column '))).toHaveLength(12)
    const next = compilePrompt('Replace the floor with marble', p)
    expect(next.objects.find((o) => o.name === 'Floor')?.texture).toBe('marble')
    expect(next.objects.map((o) => o.id)).toEqual(p.objects.map((o) => o.id))
    expect(validateProject(JSON.parse(JSON.stringify(next)))).toEqual(next)
  })
  it('compares pendulums in different gravitational conditions', () => {
    const p = compilePrompt('Compare a 2 m pendulum on Earth and the Moon')
    expect(p.composition?.experiments.map((e) => e.scene.parameters.g)).toEqual([9.81, 1.62])
    expect(p.composition?.experiments.map((e) => e.scene.parameters.length)).toEqual([2, 2])
  })
  it('recovers large compressible projects after a share round trip', async () => {
    vi.stubGlobal('location', new URL('https://example.org/'))
    try {
      const p = compilePrompt('Construct a pavilion with 20 columns')
      const link = new URL(await shareProject(p, true))
      expect(link.hash.startsWith('#share=z.')).toBe(true)
      expect((await readShare(link.hash)).objects).toEqual(p.objects)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('Untrusted inference boundary', () => {
  afterEach(() => vi.unstubAllGlobals())
  const config: Config = { kind: 'ollama', model: 'local', address: 'http://localhost:11434' }
  it('retries once after malformed output, then applies a contextual plan', async () => {
    const p = compilePrompt('Create a projectile with speed 25 m/s')
    p.reference = 'data:image/png;base64,YWJj'
    let attempts = 0
    const result = await interpret('Make it travel more slowly and let me see its trajectory from the side', {
      project: p,
      selected: 'body',
      time: 1,
      provider: {
        async plan(_, context, _signal, feedback) {
          expect(JSON.stringify(context)).not.toContain('base64')
          expect(context.selected).toEqual('body')
          expect(context.results?.metrics.length).toBeGreaterThan(2)
          if (!attempts++) return { edits: [{ id: 'primary', parameters: { speed: -10 } }] }
          expect(feedback).toMatch(/speed/i)
          return {
            edits: [{ id: 'primary', parameters: { speed: 15 } }],
            view: '2D',
            overlays: [{ key: 'trails', visible: true }],
          }
        },
      },
    })
    expect(attempts).toBe(2)
    expect(result.source).toBe('AI')
    expect(result.project?.scene?.parameters.speed).toBe(15)
    expect(result.project?.scene?.id).toEqual(p.scene?.id)
    expect(result.project?.camera.view).toBe('2D')
    expect(p.scene?.parameters.speed).toBe(25)
  })
  it('reports local fallback and rejects invalid IDs, injection and unsupported URLs', async () => {
    const provider = { plan: async () => ({ code: 'untrusted' }) }
    const result = await interpret('Simple pendulum', { provider })
    expect(result.source).toEqual('Local fallback')
    expect(result.reason).toBeTruthy()
    expect(() => decodeReply('not JSON')).toThrow()
    expect(() => applyPlan({ ...emptyPlan(), edits: [{ id: 'constructor', color: '#123456' }] })).toThrow()
    for (const address of [
      'http://outside.example',
      'https://user:pw@example.org',
      'file:///etc/',
      'http://localhost/?key=x',
    ])
      await expect(listModels({ ...config, address }, new AbortController().signal)).rejects.toThrow()
  })
  it('resolves spatial order and surface contact even with reversed AI part order', () => {
    const req = planningRequest('Put a blue box under a green sphere', planContext())
    const raw = {
      parts: [
        { placement: 'origin', color: 'blue', shape: 'box', size: [2, 1, 2] },
        { placement: 'below', color: 'green', shape: 'sphere', size: [3, 3, 3] },
      ],
    }
    const p = applyPlan({ ...emptyPlan(), ...(req.resolve(raw) as object) })
    const box = p.objects.find((o) => o.name === 'blue box')!,
      sphere = p.objects.find((o) => o.name === 'green sphere')!
    expect(box.position[1]).toBe(sphere.position[1] - 2)
    expect(sphere.parentId).toBe(box.parentId)
    expect(() => req.resolve({ parts: [{ ...raw.parts[0], size: [2, -1, 2] }] })).toThrow()
  })
  it('accepts only a measured quantity for analysis and grounds text in solver facts', () => {
    const p = compilePrompt('Pendulum')
    const req = planningRequest('Explain the restoring force and show the vectors', planContext(p, 'bob', 1))
    expect(req.resolve({ metric: 'period' })).toMatchObject({
      answer: expect.stringContaining('component of gravity'),
      overlays: [{ key: 'vectors', visible: true }],
    })
    expect(() => req.resolve({ metric: 'invented' })).toThrow()
    expect(() => req.resolve({ metric: 'period', answer: 'incorrect physics' })).toThrow()
  })
  it('drops invented focused-mode inputs and checks converted units', () => {
    expect(
      groundedInputs(
        'pendulum',
        { length: 2.4, angle: 0, mass: 70 },
        'A playground swing on ropes 240 cm long',
      ),
    ).toEqual({ length: 2.4 })
    expect(() => groundedInputs('pendulum', { length: 3 }, 'A swing with 3 kg')).toThrow(/unmatched/)
    expect(
      groundedInputs('free-fall', { height: 12, mass: 0.05 }, 'I release a tennis ball from a 12 m balcony'),
    ).toEqual({ height: 12 })
  })
  it('sends Ollama non-streaming structured requests and accepts a fenced JSON reply', async () => {
    const send = vi.fn(async (url: string, init: RequestInit) => {
      expect(init.credentials).toEqual('omit')
      if (url.endsWith('/api/tags')) return Response.json({ models: [{ name: 'local' }] })
      expect(url).toMatch(/api\/chat$/)
      expect(JSON.parse(String(init.body))).toMatchObject({
        model: 'local',
        stream: false,
        format: { type: 'object' },
      })
      return Response.json({ message: { content: '```json\n{"model":"rotation","parameters":{}}\n```' } })
    })
    vi.stubGlobal('fetch', send)
    const signal = new AbortController().signal
    expect(await listModels(config, signal)).toEqual(['local'])
    expect(
      await serverPlanner(config).plan('simulate angular dynamics', planContext(), signal),
    ).toMatchObject({ model: 'rotation' })
  })
  it('keeps explanations read-only, asks for clarification, honors cancellation', async () => {
    const project = compilePrompt('Spring oscillator')
    const answer = await interpret('Why does it reverse?', {
      project,
      provider: { plan: async () => ({ answer: 'The force points toward equilibrium.' }) },
    })
    expect(answer.project).toBeUndefined()
    await expect(
      interpret('Adjust it', { project, provider: { plan: async () => ({ clarify: 'Which parameter?' }) } }),
    ).rejects.toThrow(/Which/)
    const controller = new AbortController()
    const promise = interpret('Pendulum', {
      provider: {
        plan: async () => {
          controller.abort()
          return { model: 'spring' }
        },
      },
      signal: controller.signal,
    })
    await expect(promise).rejects.toThrow()
  })
})
