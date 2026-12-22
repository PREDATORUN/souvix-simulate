import { models } from './models'
import { ScientificSchema, type ScienceScene, type Frame } from './types'

export const studioModels = models
const registry = new Map(models.map((m) => [m.id, m]))
export function modelFor(id: string) {
  const m = registry.get(id)
  if (!m) throw Error('Unsupported simulation. Choose a model from Explore.')
  return m
}

// The solver owns its topology and assumptions. A portable file can supply
// parameter values, but cannot relabel a calculation or replace its constraints.
export function validateScientific(input: unknown): ScienceScene {
  const s = ScientificSchema.parse(input)
  const m = modelFor(s.model)
  if (
    s.entities.length !== m.entities.length ||
    s.entities.some((e, i) => {
      const expected = m.entities[i]
      return (
        e.id !== expected.id ||
        e.label !== expected.label ||
        e.kind !== expected.kind ||
        e.parameters.join() !== expected.parameters.join()
      )
    }) ||
    s.relationships.length !== (m.relationships?.length ?? 0) ||
    s.relationships.some((r, i) => {
      const target = m.relationships?.[i]
      return (
        !target ||
        target.id !== r.id ||
        target.kind !== r.kind ||
        target.from !== r.from ||
        target.to !== r.to
      )
    })
  )
    throw Error('The objects and constraints do not match ' + m.name + '.')
  if (Object.keys(s.parameters).length !== m.parameters.length)
    throw Error('Unexpected set of model parameters.')
  for (const parameter of m.parameters) {
    const { key, label, unit, min, max, options } = parameter
    const v = s.parameters[key]
    if (!Number.isFinite(v) || v < min || v > max || (options && !options.some((o) => o.value === v)))
      throw Error(label + ' must be between ' + min + ' and ' + max + ' ' + unit + '.')
  }
  s.assumptions = [...m.assumptions]
  m.validate?.(s)
  return s
}
export function makeScene(id: string, overrides: Record<string, number> = {}): ScienceScene {
  const m = modelFor(id)
  return validateScientific({
    version: 1,
    kind: 'scientific',
    id: crypto.randomUUID(),
    title: m.name,
    model: id,
    parameters: { ...Object.fromEntries(m.parameters.map((p) => [p.key, p.value])), ...overrides },
    entities: m.entities,
    relationships: m.relationships ?? [],
    assumptions: m.assumptions,
  })
}
export function evaluate(s: ScienceScene, time: number, periodicOrbit = false): Frame {
  if (!Number.isFinite(time) || time < 0) throw Error('Time must be finite and nonnegative.')
  const m = modelFor(s.model)
  const f = m.compute(s, periodicOrbit && s.model === 'orbit' ? time : Math.min(time, m.duration))
  if (
    f.metrics.some((n) => n.value !== null && !Number.isFinite(n.value)) ||
    f.objects.some((o) => ![...o.position, ...o.size].every(Number.isFinite)) ||
    f.vectors.some((v) => !v.vector.every(Number.isFinite)) ||
    f.paths.some((path) => path.points.some((pt) => !pt.every(Number.isFinite)))
  )
    throw Error('Outside the solver’s numerical range. Check the parameters.')
  return f
}
