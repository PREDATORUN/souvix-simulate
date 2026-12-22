import { z } from 'zod'
import { evaluate, modelFor, validateScientific } from './science'
import { base, ScientificSchema, type Frame, type V } from './types'

const finite = z.number().min(-100).max(100)
export const positionSchema = z.tuple([finite, finite, finite])
export const identifier = z.string().regex(/^[\w-]{1,80}$/).refine((s) => !(s in Object.prototype))
const point2 = z.tuple([z.number().min(0).max(20), finite])
export const geometrySchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('group') }),
  z.strictObject({ kind: z.literal('primitive'), shape: z.enum(['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'torus', 'dodecahedron', 'octahedron']) }),
  z.strictObject({ kind: z.literal('lathe'), profile: z.array(point2).min(2).max(48), sweep: z.number().min(10).max(360).optional() }),
  z.strictObject({ kind: z.literal('tube'), points: z.array(positionSchema).min(2).max(128), radius: z.number().min(0.01).max(3) }),
  z.strictObject({ kind: z.literal('surface'), rows: z.number().int().min(2).max(40), columns: z.number().int().min(2).max(40), points: z.array(positionSchema).min(4).max(1600) }),
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1).max(160) }),
])
export type Geometry = z.infer<typeof geometrySchema>
export const experimentSchema = z.strictObject({
  id: identifier,
  label: z.string().min(1).max(80),
  scene: ScientificSchema,
  offset: positionSchema,
  scale: z.number().min(0.05).max(10),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  rate: z.number().min(0.001).max(1e8).optional(),
  names: z.record(identifier, z.string().min(1).max(80)).optional(),
})
export type Experiment = z.infer<typeof experimentSchema>
export const compositionSchema = z.strictObject({
  version: z.literal(2),
  source: z.enum(['local', 'model', 'manual']),
  experiments: z.array(experimentSchema).max(8),
  coupling: z.enum(['independent', 'wave-superposition']),
  notes: z.array(z.string().max(300)).max(12),
})
export type Composition = z.infer<typeof compositionSchema>

export function validateComposition(composition: Composition) {
  const ids = new Set<string>()
  for (const e of composition.experiments) {
    if (ids.has(e.id)) throw Error('Experiment IDs must be unique.')
    ids.add(e.id)
    e.scene = validateScientific(e.scene)
    if (Object.keys(e.names ?? {}).some((id) => !e.scene.entities.some((entity) => entity.id === id)))
      throw Error('Unknown experiment label target.')
    if (e.rate && e.scene.model !== 'orbit') throw Error('Custom model clocks are supported only for orbital motion.')
  }
  if (composition.coupling === 'wave-superposition' &&
      (composition.experiments.length !== 2 || composition.experiments.some((e) => e.scene.model !== 'wave' || e.scene.parameters.kind !== 0 || e.rate) ||
       composition.experiments[0].scene.parameters.speed !== composition.experiments[1].scene.parameters.speed))
    throw Error('Superposition requires two transverse waves in the same nondispersive medium.')
}

export function experimentTime(e: Experiment, t: number) {
  const model = modelFor(e.scene.model)
  // The orbital solver is periodic. Its mathematical solution can be sampled
  // modulo the period even when the presentation clock is accelerated.
  if (e.rate && e.scene.model === 'orbit') {
    return Math.max(0, t) * e.rate
  }
  return Math.min(model.duration, Math.max(0, t) * (model.rate ?? 1))
}
export function experimentFrame(e: Experiment, t: number): Frame {
  if (e.rate && e.scene.model === 'orbit')
    return evaluate(e.scene, experimentTime(e,t), true)
  return evaluate(e.scene, experimentTime(e, t))
}

export function comparisonFrame(c: Composition, time: number): Frame {
  const result = base()
  const pendulums = c.experiments.filter((e) => e.scene.model === 'pendulum')
  const longest = Math.max(1, ...pendulums.map((e) => e.scene.parameters.length))
  const projectiles = c.experiments.filter(e=>e.scene.model==='projectile')
  const trajectory = (e: Experiment) => {
    const f=experimentFrame(e,0)
    const range=f.metrics.find(m=>m.key==='range')!.value!
    const peak=f.metrics.find(m=>m.key==='peak')!.value!
    return {range,peak,scale:Math.max(.2,range/6,peak/3.8)}
  }
  const projectileScale=Math.max(.2,...projectiles.map(e=>trajectory(e).scale))
  for (const e of c.experiments) {
    const f = experimentFrame(e, time)
    const prefix = (id: string) => e.id + '-' + id
    const trajectoryInfo = projectiles.length>1 && e.scene.model==='projectile' ? trajectory(e) : undefined
    const xform = (v: V): V => {
      const ratio = e.scene.model === 'pendulum' && pendulums.length > 1 ? e.scene.parameters.length / longest : 1
      let point: V = ratio === 1 ? v : [v[0] * ratio, 1.6 + (v[1] - 1.6) * ratio, v[2]]
      if(trajectoryInfo){
        const {range,peak,scale}=trajectoryInfo
        point=[(v[0]*scale+range/2)/projectileScale-3,(v[1]*scale+peak/2)/projectileScale,v[2]*scale/projectileScale]
      }
      return point.map((n, i) => n * e.scale + e.offset[i]) as V
    }
    result.objects.push(...f.objects.map((o) => ({
      ...o, id: prefix(o.id), entity: prefix(o.entity), position: xform(o.position),
      size: o.size.map((n) => n * e.scale * (trajectoryInfo ? trajectoryInfo.scale/projectileScale : 1)) as V,
      color: e.scene.model === 'orbit' ? o.color : e.color,
      label: o.label ? (e.names?.[o.entity] ?? (c.experiments.length > 1 ? e.label + ' · ' + o.label : o.label)) : undefined,
    })))
    result.paths.push(...f.paths.map((p) => ({ ...p, id: prefix(p.id), points: p.points.map(xform), color: e.scene.model === 'orbit' ? p.color : e.color })))
    result.vectors.push(...f.vectors.map((v) => ({ ...v, id: prefix(v.id), entity: prefix(v.entity), origin: xform(v.origin), pair: v.pair && prefix(v.pair), other: v.other && prefix(v.other) })))
    result.metrics.push(...f.metrics.map((m) => ({ ...m, key: prefix(m.key), label: e.label + ' · ' + m.label })))
    result.equations.push(...f.equations.map((eq) => ({ ...eq, entities: eq.entities.map(prefix) })))
    if (c.experiments.length === 1) result.plot = f.plot
  }
  if (c.coupling === 'wave-superposition') {
    const waves = c.experiments.map((e) => e.scene.parameters)
    const displacement = (x: number) => waves.reduce((total, p) =>
      total + p.amplitude * Math.sin(2 * Math.PI * p.frequency * (x / p.speed - Math.min(time, 6)) + p.phase), 0)
    result.paths.push({ id: 'sum-wave', color: '#aa60d7', label: 'Resultant wave', points: Array.from({ length: 481 }, (_, i) => {
      const x = i / 60 - 4
      return [x, displacement(x) - 2.5, 0]
    }) })
    result.metrics.push({ key: 'sum', label: 'Sum at x = 0', unit: 'm', value: displacement(0) })
    result.equations.unshift({ text: 'y = y₁ + y₂', entities: [] })
  }
  return result
}
