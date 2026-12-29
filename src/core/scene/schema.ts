import { z } from 'zod'

export const SCENE_SCHEMA_VERSION = 1
export const MAX_SCENE_OBJECTS = 256
export const MAX_HIERARCHY_DEPTH = 32

export const TRANSFORM_LIMITS = {
  position: { min: -1000, max: 1000 },
  rotation: { min: -20 * Math.PI, max: 20 * Math.PI },
  scale: { min: 0.001, max: 1000 },
} as const

const identifier = z.string().max(64).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
const name = z.string().max(100).refine((value) => value.trim().length > 0, 'Name cannot be blank.')
const color = z.string().regex(/^#[\da-fA-F]{6}$/, 'Use a six-digit hexadecimal color.')

function vector(min: number, max: number) {
  const component = z.number().finite().min(min).max(max)
  return z.tuple([component, component, component])
}

const position = vector(TRANSFORM_LIMITS.position.min, TRANSFORM_LIMITS.position.max)

const transform = z.strictObject({
  position,
  rotation: vector(TRANSFORM_LIMITS.rotation.min, TRANSFORM_LIMITS.rotation.max),
  scale: vector(TRANSFORM_LIMITS.scale.min, TRANSFORM_LIMITS.scale.max),
})

const geometry = z.enum(['plane', 'cube', 'sphere', 'cylinder'])

const material = z.strictObject({
  color,
  roughness: z.number().finite().min(0).max(1),
  metalness: z.number().finite().min(0).max(1),
})

const physics = z.strictObject({
  rigidBody: z.enum(['fixed', 'dynamic', 'kinematic']).optional(),
  mass: z.number().finite().positive().max(1e9).optional(),
  friction: z.number().finite().min(0).max(10).optional(),
  restitution: z.number().finite().min(0).max(1).optional(),
})

type MetadataValue = string | number | boolean | null | MetadataValue[] | { [key: string]: MetadataValue }

const metadataKey = z.string()
  .regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/)
  .refine((key) => key !== 'constructor' && key !== 'prototype', 'Reserved metadata key.')
const metadataScalar = z.union([z.string().max(1024), z.number().finite(), z.boolean(), z.null()])
const metadataInputRecord = z.custom<Record<string, unknown>>((value) => {
  if (typeof value !== 'object' || value === null) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}, 'Metadata must be a JSON object.')

function metadataRecord(value: z.ZodType<MetadataValue>) {
  return metadataInputRecord
    .refine((record) => !Object.hasOwn(record, '__proto__'), 'Reserved metadata key.')
    .refine((record) => Object.keys(record).length <= 32, 'Too many metadata entries.')
    .pipe(z.record(metadataKey, value))
}

function metadataValue(depth: number): z.ZodType<MetadataValue> {
  if (depth === 0) return metadataScalar

  const child = metadataValue(depth - 1)
  return z.union([metadataScalar, z.array(child).max(32), metadataRecord(child)])
}

const metadata = metadataRecord(metadataValue(3))

const sceneObject = z.strictObject({
  id: identifier,
  name,
  geometry,
  transform,
  material,
  visible: z.boolean(),
  parentId: identifier.optional(),
  metadata: metadata.optional(),
  physics: physics.optional(),
})

export const sceneSchema = z.strictObject({
  id: identifier,
  schemaVersion: z.literal(SCENE_SCHEMA_VERSION),
  name,
  objects: z.array(sceneObject).max(MAX_SCENE_OBJECTS),
  environment: z.strictObject({
    background: color,
    ambientIntensity: z.number().finite().min(0).max(10),
    directionalIntensity: z.number().finite().min(0).max(20),
    directionalPosition: position,
  }),
  camera: z.strictObject({
    position,
    target: position,
    fov: z.number().finite().min(15).max(100),
  }),
  simulation: z.strictObject({
    gravity: vector(-10_000, 10_000).optional(),
    fixedTimeStep: z.number().finite().min(0.000001).max(1).optional(),
  }).optional(),
  metadata: metadata.optional(),
}).superRefine((scene, context) => {
  const ids = new Map<string, SceneObject>()
  scene.objects.forEach((object, index) => {
    if (ids.has(object.id)) {
      context.addIssue({ code: 'custom', path: ['objects', index, 'id'], message: `Duplicate object ID “${object.id}”.` })
    }
    ids.set(object.id, object)
  })

  scene.objects.forEach((object, index) => {
    const path = ['objects', index, 'parentId']
    const visited = new Set([object.id])
    let parentId = object.parentId

    while (parentId !== undefined) {
      if (visited.has(parentId)) {
        context.addIssue({ code: 'custom', path, message: 'Parent relationships must be acyclic.' })
        break
      }
      if (visited.size >= MAX_HIERARCHY_DEPTH) {
        context.addIssue({ code: 'custom', path, message: `Object hierarchy exceeds ${MAX_HIERARCHY_DEPTH} levels.` })
        break
      }
      const parent = ids.get(parentId)
      if (parent === undefined) {
        context.addIssue({ code: 'custom', path, message: `Unknown parent object “${parentId}”.` })
        break
      }
      visited.add(parentId)
      parentId = parent.parentId
    }
  })

  const { position: eye, target } = scene.camera
  if (Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]) < 0.1) {
    context.addIssue({ code: 'custom', path: ['camera', 'position'], message: 'Camera position must be at least 0.1 m from its target.' })
  }
})

export type Scene = z.infer<typeof sceneSchema>
export type SceneObject = z.infer<typeof sceneObject>
export type Vec3 = z.infer<typeof position>
export type Transform = z.infer<typeof transform>
export type TransformKind = keyof Transform
export type GeometryType = z.infer<typeof geometry>

export function parseScene(input: unknown): Scene {
  return sceneSchema.parse(input)
}
