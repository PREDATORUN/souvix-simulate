import { z } from 'zod'
import { geometrySchema, identifier, positionSchema, type Composition, type Geometry } from './composition'
import { makeScene, modelFor, studioModels } from './science'
import { newProject, snapshot, styles, validateProject, type ManualObject, type Project } from './project'
import type { V } from './types'

const color = z.string().regex(/^#[a-f0-9]{6}$/i)
const rotationSchema = z.tuple([z.number().min(-3600).max(3600),z.number().min(-3600).max(3600),z.number().min(-3600).max(3600)])
const material = z.enum(['matte', 'metal', 'glass'])
const node = z.strictObject({
  id: identifier,
  name: z.string().min(1).max(80),
  parentId: identifier.optional(),
  geometry: geometrySchema,
  position: positionSchema,
  rotation: rotationSchema.optional(),
  scale: z.tuple([z.number().min(0.01).max(30), z.number().min(0.01).max(30), z.number().min(0.01).max(30)]),
  color,
  material,
  opacity: z.number().min(0.05).max(1).optional(),
  texture: z.enum(['checker','stripes']).optional(),
  label: z.boolean().optional(),
})
const experiment = z.strictObject({
  id: identifier, model: z.enum(studioModels.map((m) => m.id) as [string, ...string[]]),
  label: z.string().min(1).max(80),
  parameters: z.record(identifier, z.number().finite()),
  offset: positionSchema,
  scale: z.number().min(0.05).max(10),
  color,
  rate: z.number().min(0.001).max(1e8).optional(),
  names: z.record(identifier, z.string().min(1).max(80)).optional(),
})
const overlay = z.enum(['grid', 'axes', 'labels', 'vectors', 'trails', 'graph', 'equations'])
export const scenePlanSchema = z.strictObject({
  title: z.string().min(1).max(120).optional(),
  nodes: z.array(node).max(160),
  experiments: z.array(experiment).max(8),
  edits: z.array(z.strictObject({
    id: identifier, position: positionSchema.optional(), rotation: rotationSchema.optional(),
    color: color.optional(), material: material.optional(), opacity: z.number().min(0.05).max(1).optional(),
    parameters: z.record(identifier, z.number().finite()).optional(),
  })).max(160),
  coupling: z.enum(['independent', 'wave-superposition']).optional(),
  promotePrimary: z.boolean().optional(),
  duration: z.number().min(0.1).max(120).optional(),
  view: z.enum(['2D', '3D']).optional(),
  style: z.enum(['Pastel', 'Laboratory', 'Cinematic', 'Blueprint', 'Monochrome']).optional(),
  overlays: z.array(z.strictObject({ key: overlay, visible: z.boolean() })).max(7),
  animation: z.enum(['orbit', 'rotate', 'explode', 'assemble', 'explode-reassemble']).optional(),
  targets: z.array(identifier).max(160).optional(),
  caption: z.string().max(160).optional(),
  notes: z.array(z.string().max(300)).max(12),
})
export type ScenePlan = z.infer<typeof scenePlanSchema>
export type PlannedNode = z.infer<typeof node>
export type PlannedExperiment = z.infer<typeof experiment>
export const emptyPlan = (): ScenePlan => ({ nodes: [], experiments: [], edits: [], overlays: [], notes: [] })

function visibleObject(n: PlannedNode): ManualObject {
  return { ...n, shape: 'box', rotation: n.rotation ?? [0, 0, 0] }
}

export function applyPlan(input: unknown, current?: Project, source: Composition['source'] = 'local'): Project {
  const plan = scenePlanSchema.parse(input)
  if (!plan.nodes.length && !plan.experiments.length && !plan.edits.length && !plan.overlays.length && !plan.animation && !plan.style && !plan.duration && !plan.view && plan.caption === undefined)
    throw Error('The planner did not produce an editable scene or revision.')
  const p = current ? structuredClone(current) : newProject(null)
  p.version = 2
  p.composition ??= { version: 2, source, experiments: [], coupling: 'independent', notes: [] }
  const c = p.composition
  c.source = source
  c.notes = [...new Set([...c.notes, ...plan.notes])].slice(-12)
  if (plan.title && (!current || (!p.scene && !p.objects.length && !c.experiments.length))) p.title = plan.title
  if (plan.duration !== undefined) {
    const ratio = plan.duration / p.duration
    p.keys = p.keys.map((k) => ({ ...k, time: k.time * ratio }))
    p.duration = plan.duration
  }
  if (plan.style) {
    p.style = plan.style
    p.background = styles[plan.style]
    p.keys = p.keys.map((k) => ({ ...k, background: p.background }))
  }
  if (plan.view) {
    p.camera.view = plan.view
    p.keys = p.keys.map((k) => ({ ...k, camera: { ...k.camera, view: plan.view! } }))
  }
  for (const o of plan.overlays) {
    p.show[o.key] = o.visible
    if (o.key === 'labels') p.keys = p.keys.map((k) => ({ ...k, labels: o.visible }))
  }
  if (plan.caption !== undefined) {
    p.annotation.text = plan.caption
    p.keys = p.keys.map((k) => ({ ...k, annotation: { ...k.annotation, text: plan.caption! } }))
  }
  if (plan.promotePrimary) {
    if (!p.scene) throw Error('There is no primary experiment to compare.')
    const id = 'experiment-' + crypto.randomUUID()
    const model = p.scene.model
    const label = model === 'pendulum' ? p.scene.parameters.length + ' m' : model === 'projectile' ? p.scene.parameters.angle + '°' : p.scene.title
    c.experiments.push({id,label,scene:p.scene,offset:[0,0,0],scale:1,color:'#547bde'})
    const renumber = (appearance: Project['appearance']) => Object.fromEntries(Object.entries(appearance).map(([key,look])=>[id+'-'+key,look]))
    p.appearance=renumber(p.appearance)
    p.keys=p.keys.map(k=>({...k,appearance:renumber(k.appearance)}))
    if(p.fbd)p.fbd=id+'-'+p.fbd
    p.scene=null
  }
  p.objects.push(...plan.nodes.map(visibleObject))
  c.experiments.push(...plan.experiments.map(({ model, parameters, ...e }) => ({ ...e, scene: makeScene(model, parameters) })))
  if (plan.coupling) c.coupling = plan.coupling
  for (const edit of plan.edits) {
    const object = p.objects.find((o) => o.id === edit.id)
    const e = c.experiments.find((e) => e.id === edit.id)
    if (edit.parameters) {
      if (!e) throw Error('Unknown experiment edit target.')
      e.scene = makeScene(e.scene.model, { ...e.scene.parameters, ...edit.parameters })
    } else {
      if (!object) throw Error('Unknown visual edit target.')
      const { id: _, parameters: __, ...changes } = edit
      Object.assign(object, changes)
      p.keys = p.keys.map((k) => {
        if (!k.poses[object.id]) return k
        const { opacity: _, ...pose } = changes
        return { ...k, poses: { ...k.poses, [object.id]: { ...k.poses[object.id], ...pose } } }
      })
    }
  }
  if (!current && plan.nodes.length && !plan.experiments.length) {
    p.camera={...p.camera,pitch:.28,yaw:-.38,zoom:1.25}
  }
  if (plan.animation) animate(p, plan.animation, plan.targets)
  return validateProject(p)
}

function animate(p: Project, kind: NonNullable<ScenePlan['animation']>, requested?: string[]) {
  const duration = p.duration
  const targets = new Set(requested ?? p.objects.filter((o) => kind === 'rotate' ? !o.parentId : o.parentId ? p.objects.find(parent=>parent.id===o.parentId)?.parentId === undefined : o.geometry?.kind!=='group').map((o) => o.id))
  if (requested?.some((id) => !p.objects.some((o) => o.id === id))) throw Error('Unknown animation target.')
  if (kind !== 'orbit' && !targets.size) throw Error('Add visual objects before animating an assembly.')
  // Merge into the existing timeline. Each operation owns only the tracks it
  // changes. Explicit snapshots at inserted times preserve unrelated tracks.
  const base = structuredClone(p)
  const times = [...new Set([...p.keys.map((k) => k.time), 0, duration * 0.22, duration * 0.55, duration])].sort((a, b) => a - b)
  const parts = p.objects.filter((o) => targets.has(o.id))
  p.keys = times.map((time) => {
    const existing = snapshot(sampleProject(base, time), time)
    const t = time / duration
    if (kind === 'orbit') {
      existing.camera = { ...existing.camera, view: '3D', yaw: p.camera.yaw + Math.PI * 2 * t }
    } else if (kind === 'rotate') {
      for (const id of targets) {
        const pose = existing.poses[id]
        if (pose) pose.rotation = [pose.rotation[0], pose.rotation[1] + 360 * t, pose.rotation[2]]
      }
    } else {
      const spread = kind === 'assemble' ? 1 - t : kind === 'explode' ? t : t < 0.22 ? t / 0.22 : t < 0.55 ? 1 : (1 - t) / 0.45
      if (!base.keys.length) existing.camera.zoom = p.camera.zoom * (1.36 - .48 * spread)
      parts.forEach((o, i) => {
        const pose = existing.poses[o.id]
        const direction = o.position[0] || o.position[1] || o.position[2] ? o.position : [0, 1, 0]
        const norm = Math.hypot(...direction)
        // Separate axial machine components along their existing assembly axis.
        const amount = (kind === 'assemble' ? Math.max(0, 1 - t * 1.5 + i / Math.max(1,parts.length) * .5) : spread) * (1.4 + 3.4 * (i + 1) / Math.max(1, parts.length))
        pose.position = pose.position.map((n, axis) => Math.max(-100, Math.min(100, n + direction[axis] / norm * amount))) as V
      })
    }
    return existing
  })
}
import { sample as sampleProject } from './project'

export function planContext(project?: Project) {
  return project ? {
    title: project.title, duration: project.duration, camera: project.camera, style: project.style,
    nodes: project.objects.map(({ id, name, position, rotation, scale, parentId, shape, geometry, color, material }) =>
      ({ id, name, position, rotation, scale, parentId, shape, geometry: geometry?.kind, color, material })),
    experiments: project.composition?.experiments.map((e) => ({ id: e.id, label: e.label, model: e.scene.model, parameters: e.scene.parameters })) ?? [],
    primary: project.scene && { model: project.scene.model, parameters: project.scene.parameters },
    models: studioModels.map((m) => ({ id: m.id, parameters: m.parameters.map(({ key, min, max, unit, value }) => ({ key, min, max, unit, value })) })),
  } : { models: studioModels.map((m) => ({ id: m.id, parameters: m.parameters.map(({ key, min, max, unit, value }) => ({ key, min, max, unit, value })) })) }
}

export function experimentPlan(id: string, model: string, label: string, parameters: Record<string, number>, offset: V, paint: string, scale = 1): PlannedExperiment {
  modelFor(model)
  return { id, model, label, parameters, offset, color: paint, scale }
}

export function plannedNode(id: string, name: string, geometry: Geometry, position: V, scale: V, paint: string, parentId?: string): PlannedNode {
  return { id, name, geometry, position, scale, color: paint, material: 'matte', parentId }
}
