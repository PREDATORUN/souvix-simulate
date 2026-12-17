import { z } from 'zod'
import type { Scene } from '../scene'

export const kinds = ['cube', 'sphere', 'cylinder', 'bed', 'desk', 'table', 'chair', 'shelf',
  'floor', 'wall', 'window', 'door'] as const
const kind = z.enum(kinds)
export type Kind = z.infer<typeof kind>
const length = z.number().min(0.1).max(30)
const count = z.number().int().min(1).max(64)
const size = z.strictObject({ width: length.optional(), height: length.optional(), depth: length.optional() })
  .refine(value => Object.values(value).some(n => n !== undefined), 'Specify at least one dimension.')
export const roomSchema = z.strictObject({
  name: z.string().trim().min(1).max(64),
  width: z.number().min(2).max(30), depth: z.number().min(2).max(30), height: z.number().min(2.3).max(10),
})
const target = z.strictObject({ kind, index: count.optional() })
const relation = z.strictObject({
  direction: z.enum(['beside', 'left', 'right', 'behind', 'front', 'on']),
  target,
})
const style = {
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  material: z.enum(['wood', 'metal', 'glass', 'plastic', 'fabric', 'stone']).optional(),
  size: size.optional(),
}
const itemSchema = z.strictObject({
  kind, count, ...style,
  relation: relation.optional(),
  layout: z.enum(['row', 'grid', 'circle', 'stack']).optional(),
})
const offset = z.tuple([z.number(), z.number(), z.number()])
const items = z.array(itemSchema).max(64)

export const worldSpecSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), room: roomSchema.optional(), items }),
  z.strictObject({ action: z.literal('add'), items: items.min(1) }),
  z.strictObject({ action: z.literal('change'), target, all: z.boolean(), ...style,
    relation: relation.optional(), offset: offset.optional(), position: offset.optional() }),
  z.strictObject({ action: z.literal('count'), kind, count: z.number().int().min(0).max(64) }),
  z.strictObject({ action: z.literal('remove'), target, all: z.boolean() }),
])

export type WorldSpec = z.infer<typeof worldSpecSchema>
export type Item = z.infer<typeof itemSchema>
export type Room = z.infer<typeof roomSchema>
export type Target = z.infer<typeof target>
export type Relation = z.infer<typeof relation>
export type Issue = { code: string; message: string }
export type CompilationResult =
  | { ok: true; spec: WorldSpec; scene: Scene; warnings: Issue[]; changedIds: string[] }
  | { ok: false; errors: Issue[]; warnings: Issue[] }

export interface IntentProvider {
  interpret(text: string): unknown
}

// Extensions receive data only. Every stage runs before final graph validation.
export interface CompilerStage {
  readonly domain: 'physics' | 'engineering' | 'science' | 'ai'
  apply(spec: WorldSpec, scene: Scene): Scene
}

export class CompilerError extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}

export function fail(code: string, message: string): never {
  throw new CompilerError(code, message)
}
