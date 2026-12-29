import { TRANSFORM_LIMITS, type Scene, type TransformKind, type Vec3 } from './schema'

export * from './schema'
export * from './serialization'

export function updateObjectTransform(
  scene: Scene,
  objectId: string,
  kind: TransformKind,
  axis: number,
  value: number,
): Scene {
  const { min, max } = TRANSFORM_LIMITS[kind]
  if (!Number.isInteger(axis) || axis < 0 || axis > 2) {
    throw new RangeError('Transform axis must be 0, 1, or 2.')
  }
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`Transform ${kind} must be finite and between ${min} and ${max}.`)
  }

  const index = scene.objects.findIndex((object) => object.id === objectId)
  const object = scene.objects[index]
  if (object === undefined || object.transform[kind][axis] === value) return scene

  const components: Vec3 = [...object.transform[kind]]
  components[axis] = value
  const objects = [...scene.objects]
  objects[index] = { ...object, transform: { ...object.transform, [kind]: components } }
  return { ...scene, objects }
}
