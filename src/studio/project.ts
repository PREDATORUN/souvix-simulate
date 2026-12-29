import { z } from 'zod'
import { base, ScientificSchema, type ScienceScene, type V } from './types'
import { evaluate, modelFor, validateScientific } from './science'
import { comparisonFrame, compositionSchema, geometrySchema, validateComposition } from './composition'

export const styles = {
  Pastel: '#edf1ff',
  Laboratory: '#e4ecef',
  Cinematic: '#121827',
  Blueprint: '#163664',
  Monochrome: '#f7f7f7',
}
const bounded = (lo: number, hi: number) => z.number().min(lo).max(hi)
const vector = (lo: number, hi: number) => z.tuple([bounded(lo, hi), bounded(lo, hi), bounded(lo, hi)])
const hex = z.string().regex(/^#[a-f0-9]{6}$/i)
const id = z
  .string()
  .regex(/^[\w-]{1,100}$/)
  .refine((s) => !(s in Object.prototype))
const look = z.strictObject({ color: hex, material: z.enum(['matte', 'metal', 'glass']) })
const pose = look.extend({
  position: vector(-100, 100),
  rotation: vector(-3600, 3600),
  scale: vector(0.01, 100),
})
const manual = pose.extend({
  id,
  name: z.string().trim().min(1).max(80),
  shape: z.enum(['sphere', 'box', 'cylinder', 'ring']),
  parentId: id.optional(),
  geometry: geometrySchema.optional(),
  opacity: bounded(0.05, 1).optional(),
  texture: z.enum(['checker','stripes','marble']).optional(),
  label: z.boolean().optional(),
})
const presentation = z.strictObject({
  camera: z.strictObject({
    view: z.enum(['2D', '3D']),
    yaw: bounded(-100, 100),
    pitch: bounded(-1.5, 1.5),
    x: bounded(-100, 100),
    y: bounded(-100, 100),
    zoom: bounded(0.15, 8),
  }),
  appearance: z.record(id, look),
  annotation: z.strictObject({ text: z.string().max(160), color: hex, x: bounded(0, 1), y: bounded(0, 1) }),
  light: bounded(0, 2),
  background: hex,
})
// Solver coordinates have no representation in keyframes. Only user-authored
// geometry may acquire a transform track; model entities have paint tracks only.
const keyframe = presentation.extend({
  time: bounded(0, 120),
  poses: z.record(id, pose),
  labels: z.boolean(),
})
const schema = presentation.extend({
  version: z.union([z.literal(1), z.literal(2)]),
  composition: compositionSchema.optional(),
  kind: z.literal('simulate'),
  id,
  title: z.string().trim().min(1).max(120),
  updated: z.number().int().nonnegative().max(8640000000000000),
  mode: z.enum(['Educator', 'Creator', 'Research']),
  scene: ScientificSchema.nullable(),
  objects: z.array(manual).max(160),
  style: z.enum(['Pastel', 'Laboratory', 'Cinematic', 'Blueprint', 'Monochrome']),
  duration: bounded(0.1, 120),
  keys: z.array(keyframe).max(120),
  show: z.strictObject({
    grid: z.boolean(),
    axes: z.boolean(),
    labels: z.boolean(),
    vectors: z.boolean(),
    trails: z.boolean(),
    graph: z.boolean(),
    equations: z.boolean(),
  }),
  fbd: z.string().max(100),
  reference: z
    .string()
    .max(2_000_000)
    .refine((s) => !s || /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(s)),
  export: z.strictObject({
    format: z.enum(['mp4', 'webm', 'png']),
    aspect: z.enum(['16:9', '9:16', '1:1']),
    resolution: z.union([z.literal(720), z.literal(1080), z.literal(2160)]),
    fps: z.union([z.literal(30), z.literal(60)]),
  }),
})
export type Project = z.infer<typeof schema>
export type ManualObject = z.infer<typeof manual>
type Key = z.infer<typeof keyframe>
export const defaultCamera: Project['camera'] = { view: '3D', yaw: 0.22, pitch: 0.18, x: 0, y: 0, zoom: 1 }

export function validateProject(input: unknown): Project {
  const result = schema.safeParse(input)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw Error('Invalid project ' + issue.path.join('.') + ' · ' + issue.message.slice(0, 150))
  }
  const p = result.data
  if (p.scene) {
    const s = validateScientific(p.scene)
    // Imported text must never replace the solver's scientific assumptions.
    s.assumptions = [...modelFor(s.model).assumptions]
    p.scene = s
  }
  if (p.version === 1 && (p.composition || p.objects.some((o) => o.parentId || o.geometry || o.opacity !== undefined || o.texture || o.label !== undefined)))
    throw Error('Compositional objects require project version 2.')
  if (p.version === 1 && p.objects.length > 50) throw Error('Version 1 supports 50 objects.')
  if (p.composition) validateComposition(p.composition)
  const entities = new Set(p.scene?.entities.map((e) => e.id))
  for (const e of p.composition?.experiments ?? [])
    for (const entity of e.scene.entities) {
      const key = e.id + '-' + entity.id
      if (entities.has(key)) throw Error('Duplicate scientific entity identity.')
      entities.add(key)
    }
  if (
    p.fbd &&
    (!entities.has(p.fbd) || !frameAt(p, 0).vectors.some((v) => v.entity === p.fbd && v.unit === 'N'))
  )
    throw Error('Unknown free-body selection.')
  const manualIds = new Set(p.objects.map((o) => o.id))
  if (p.composition?.experiments.some(e=>manualIds.has(e.id)||entities.has(e.id))) throw Error('Experiment identity conflicts with another entity.')
  if (manualIds.size !== p.objects.length || p.objects.some((o) => entities.has(o.id)))
    throw Error('Each object needs a unique identity.')
  const byId = new Map(p.objects.map((o) => [o.id, o]))
  let geometryBudget = 0
  for (const object of p.objects) {
    const seen = new Set([object.id])
    let ancestor = object.parentId
    let scale = Math.max(...object.scale)
    while (ancestor) {
      const parent = byId.get(ancestor)
      if (!parent || seen.has(ancestor) || seen.size >= 8) throw Error('Invalid object hierarchy (missing parent, cycle or excessive depth).')
      seen.add(ancestor)
      scale *= Math.max(...parent.scale)
      if(scale>1000)throw Error('Nested object scale exceeds the scene limit.')
      ancestor = parent.parentId
    }
    const g = object.geometry
    if (g?.kind === 'surface' && g.rows * g.columns !== g.points.length) throw Error('Surface grid dimensions must match its vertices.')
    if (g?.kind === 'tube' && g.points.every((point) => point.every((n, i) => n === g.points[0][i]))) throw Error('A tube needs distinct points.')
    geometryBudget += g?.kind === 'group' || g?.kind === 'text' ? 0 : g?.kind === 'surface' ? g.points.length * 2 : g?.kind === 'tube' ? g.points.length * 16 : g?.kind === 'lathe' ? g.profile.length * 48 : 1200
  }
  if (geometryBudget > 100000 || p.keys.reduce((n, key) => n + Object.keys(key.poses).length, 0) > 12000)
    throw Error('Scene geometry or animation complexity exceeds the rendering budget.')
  for (const snapshot of [p, ...p.keys])
    if (Object.keys(snapshot.appearance).some((k) => !entities.has(k)))
      throw Error('Unknown appearance target.')
  for (const [index, key] of p.keys.entries()) {
    if (key.time > p.duration || (index > 0 && key.time <= p.keys[index - 1].time))
      throw Error('Keyframes must be ordered and inside the timeline.')
    for (const object of p.objects) {
      let scale = Math.max(...(key.poses[object.id]?.scale ?? object.scale))
      let parent = object.parentId
      while(parent){
        const ancestor=byId.get(parent)!
        scale*=Math.max(...(key.poses[parent]?.scale ?? ancestor.scale))
        if(scale>1000)throw Error('Animated hierarchy scale exceeds the scene limit.')
        parent=ancestor.parentId
      }
    }
    if (Object.keys(key.poses).some((k) => !manualIds.has(k)))
      throw Error('Only manual objects can have transform tracks.')
  }
  return p
}
export function newProject(scene: ScienceScene | null): Project {
  const def = scene && modelFor(scene.model)
  return {
    kind: 'simulate',
    version: 1,
    title: scene?.title ?? 'Untitled scene',
    id: crypto.randomUUID(),
    updated: Date.now(),
    scene,
    objects: [],
    appearance: {},
    keys: [],
    fbd: '',
    reference: '',
    mode: scene ? 'Educator' : 'Creator',
    camera: { ...defaultCamera },
    style: 'Pastel',
    background: styles.Pastel,
    light: 1,
    duration: def?.dynamic ? Math.max(0.1, Math.min(120, def.duration / (def.rate ?? 1))) : 6,
    show: {
      grid: true,
      axes: false,
      labels: true,
      vectors: true,
      trails: true,
      graph: false,
      equations: false,
    },
    annotation: { text: '', x: 0.5, y: 0.12, color: '#20203e' },
    export: { format: 'mp4', resolution: 720, fps: 30, aspect: '16:9' },
  }
}
export function duplicateProject(project: Project): Project {
  return {
    ...structuredClone(project),
    title: project.title.slice(0, 113) + ' (copy)',
    id: crypto.randomUUID(),
    updated: Date.now(),
  }
}
export function modelTime(p: Project, t: number) {
  if (!p.scene) return 0
  const def = modelFor(p.scene.model)
  return Math.min(def.duration, Math.max(0, t) * (def.rate ?? 1))
}
export function frameAt(p: Project, time: number) {
  const primary = p.scene ? evaluate(p.scene, modelTime(p, time)) : base()
  if (!p.composition?.experiments.length) return primary
  const other = comparisonFrame(p.composition, time)
  return {
    ...primary,
    objects: [...primary.objects, ...other.objects],
    paths: [...primary.paths, ...other.paths],
    vectors: [...primary.vectors, ...other.vectors],
    metrics: [...primary.metrics, ...other.metrics],
    equations: [...primary.equations, ...other.equations],
    plot: primary.plot ?? other.plot,
  }
}
export function snapshot(p: Project, time: number): Key {
  const { camera, appearance, annotation, light, background } = p
  return {
    time,
    camera,
    appearance,
    annotation,
    light,
    background,
    labels: p.show.labels,
    poses: Object.fromEntries(
      p.objects.map(({ id, position, rotation, scale, color, material }) => [
        id,
        { position, rotation, scale, color, material },
      ]),
    ),
  }
}
export function upsertKey(p: Project, time: number) {
  return [...p.keys.filter((k) => Math.abs(k.time - time) > 0.0001), snapshot(p, time)].sort(
    (a, b) => a.time - b.time,
  )
}
export function sample(p: Project, t: number): Project {
  if (!p.keys.length) return p
  const a = [...p.keys].reverse().find((k) => k.time <= t) ?? p.keys[0],
    b = p.keys.find((k) => k.time >= t) ?? a
  const mix = (x: number, y: number) => (a === b ? x : x + ((y - x) * (t - a.time)) / (b.time - a.time))
  const rgb = (x: string, y: string) =>
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(mix(parseInt(x.slice(i, i + 2), 16), parseInt(y.slice(i, i + 2), 16)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  const vec = (x: V, y: V) => x.map((n, i) => mix(n, y[i])) as V
  const camera = { ...a.camera }
  for (const k of ['x', 'y', 'yaw', 'pitch', 'zoom'] as const) camera[k] = mix(a.camera[k], b.camera[k])
  const appearance = { ...a.appearance }
  if (a !== b) {
    // A first paint edit may have no earlier override. Blend against the
    // actual model color at the unpainted end of that interval.
    for (const id of new Set([...Object.keys(a.appearance), ...Object.keys(b.appearance)])) {
      const initial =
        a.appearance[id]?.color ?? frameAt(p, a.time).objects.find((o) => o.entity === id)?.color
      const final = b.appearance[id]?.color ?? frameAt(p, b.time).objects.find((o) => o.entity === id)?.color
      if (initial && final)
        appearance[id] = { material: a.appearance[id]?.material ?? 'matte', color: rgb(initial, final) }
    }
  }
  return {
    ...p,
    camera,
    appearance,
    background: rgb(a.background, b.background),
    light: mix(a.light, b.light),
    show: { ...p.show, labels: a.labels },
    annotation: {
      ...a.annotation,
      x: mix(a.annotation.x, b.annotation.x),
      y: mix(a.annotation.y, b.annotation.y),
      color: rgb(a.annotation.color, b.annotation.color),
    },
    objects: p.objects.map((o) => {
      const first = a.poses[o.id],
        last = b.poses[o.id] ?? first
      if (!first) return o
      return {
        ...o,
        ...first,
        color: rgb(first.color, last.color),
        position: vec(first.position, last.position),
        rotation: vec(first.rotation, last.rotation),
        scale: vec(first.scale, last.scale),
      }
    }),
  }
}
