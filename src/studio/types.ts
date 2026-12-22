import { z } from 'zod'
import type { Vec3 } from '../core/scene'

export type V = Vec3
export type Parameter = {
  key: string
  label: string
  unit: string
  value: number
  min: number
  max: number
  step?: number
  options?: { label: string; value: number }[]
}
const token = z
  .string()
  .regex(/^[\w-]{1,100}$/)
  .refine((k) => !(k in Object.prototype))
const label = z.string().trim().min(1).max(120)
const entity = z.strictObject({ id: token, kind: label, label, parameters: z.array(token).max(20) })
export type Entity = z.infer<typeof entity>
export const ScientificSchema = z.strictObject({
  version: z.literal(1),
  kind: z.literal('scientific'),
  id: token,
  title: label,
  model: token,
  parameters: z.record(token, z.number().finite()),
  entities: z.array(entity).min(1).max(50),
  relationships: z.array(z.strictObject({ id: token, kind: label, from: token, to: token })).max(50),
  assumptions: z.array(z.string().max(600)).max(20),
})
export type ScienceScene = z.infer<typeof ScientificSchema>
export interface Model {
  id: string
  name: string
  domain: string
  summary: string
  duration: number
  rate?: number
  dynamic: boolean
  parameters: Parameter[]
  entities: Entity[]
  relationships?: ScienceScene['relationships']
  assumptions: string[]
  misconception: string
  validate?: (scene: ScienceScene) => void
  compute: (scene: ScienceScene, time: number) => Frame
}
export interface Glyph {
  id: string
  entity: string
  shape: 'sphere' | 'cylinder' | 'box' | 'ring'
  position: V
  size: V
  color: string
  label?: string
  rotation?: number
  rotation3?: V
  opacity?: number
  wire?: boolean
}
export interface VectorGlyph {
  id: string
  entity: string
  origin: V
  vector: V
  label: string
  unit: string
  family: string
  source: string
  value?: number
  magnitudeKnown?: boolean
  component?: boolean
  pair?: string
  other?: string
}
export interface Metric {
  key: string
  label: string
  value: number | null
  unit: string
}
export interface Path {
  id: string
  points: V[]
  color: string
  dashed?: boolean
  label?: string
}
export interface Frame {
  objects: Glyph[]
  paths: Path[]
  vectors: VectorGlyph[]
  metrics: Metric[]
  notes: string[]
  equations: { text: string; entities: string[] }[]
  description: string
  bounds?: number
  particles?: { points: V[]; color: string; radius: number; entity: string }
  plot?: { label: string; xLabel: string; yLabel: string; points: [number, number | null][]; series?: {label: string; color: string; points: [number, number | null][]}[] }
}

export function base(): Frame {
  return { objects: [], paths: [], vectors: [], metrics: [], notes: [], equations: [], description: '' }
}
export function get(s: ScienceScene, key: string) {
  const value = s.parameters[key]
  if (!Number.isFinite(value)) throw Error('Missing or invalid ' + key)
  return value
}
export const p = (
  key: string,
  label: string,
  unit: string,
  value: number,
  min = -1e12,
  max = 1e12,
): Parameter => ({ key, label, unit, value, min, max })
export const ent = (id: string, kind: string, label: string, ...parameters: string[]): Entity => ({
  id,
  kind,
  label,
  parameters,
})
export function metric(f: Frame, key: string, label: string, value: number | null, unit: string) {
  f.metrics.push({ key, label, value, unit })
  return value
}
export function equation(f: Frame, text: string, ...entities: string[]) {
  f.equations.push({ text, entities })
}
export function obj(
  f: Frame,
  id: string,
  entity: string,
  shape: Glyph['shape'],
  position: V,
  size: V,
  color: string,
  label?: string,
  rotation = 0,
) {
  f.objects.push({ id, entity, shape, position, size, color, label, rotation })
}
export function vector(
  f: Frame,
  id: string,
  entity: string,
  origin: V,
  vector: V,
  label: string,
  unit: string,
  family: string,
  source: string,
) {
  f.vectors.push({ id, entity, origin, vector, label, unit, family, source })
}
export function path(f: Frame, id: string, points: V[], color = '#7286ac', dashed = false) {
  f.paths.push({ id, points, color, dashed })
}
export function fmt(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? '—' : Number(value.toPrecision(5)).toString()
}
