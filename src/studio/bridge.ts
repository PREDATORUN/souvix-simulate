// A Day 1 world is imported as a visual copy. Compose the original transforms
// in parent order before flattening so a grouped room keeps its layout.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { compileWorld } from '../core/compiler'
import { deserializeScene, type Scene, type SceneObject } from '../core/scene'
import { newProject, validateProject, type ManualObject } from './project'

export function visualCopy(scene: Scene) {
  const items = new Map(scene.objects.map((item) => [item.id, item]))
  const project = newProject(null)
  const matrices = new Map<string, Matrix4>()
  function world(item: SceneObject): Matrix4 | undefined {
    if (!item.visible) return
    if (matrices.has(item.id)) return matrices.get(item.id)
    const parent = item.parentId ? world(items.get(item.parentId)!) : new Matrix4()
    if (!parent) return
    const t = item.transform
    const m = new Matrix4().compose(
      new Vector3(...t.position),
      new Quaternion().setFromEuler(new Euler(...t.rotation)),
      new Vector3(...t.scale),
    )
    m.premultiply(parent)
    matrices.set(item.id, m)
    return m
  }
  for (const item of scene.objects) {
    const matrix = world(item)
    if (!matrix || item.metadata?.referenceSurface) continue
    const v = new Vector3(),
      q = new Quaternion(),
      s = new Vector3()
    matrix.decompose(v, q, s)
    const r = new Euler().setFromQuaternion(q),
      d = 180 / Math.PI
    const shape: ManualObject['shape'] =
      item.geometry === 'plane' || item.geometry === 'cube' ? 'box' : item.geometry
    project.objects.push({
      id: 'obj-' + item.id,
      shape,
      name: item.name.slice(0, 80),
      color: item.material.color,
      material: item.material.metalness > 0.5 ? 'metal' : 'matte',
      position: v.toArray(),
      rotation: [r.x * d, r.y * d, r.z * d],
      scale: [s.x, item.geometry === 'plane' ? 0.01 : s.y, s.z],
    })
  }
  if (project.objects.length > 50)
    throw Error('Studio supports 50 visual objects. Open larger scenes in the 3D editor.')
  project.show.labels = false
  project.title = scene.name
  project.camera.y = scene.camera.target[1]
  project.camera.x = scene.camera.target[0]
  project.camera.yaw = 0.5
  project.camera.pitch = 0.55
  const radius = Math.max(
    3,
    ...project.objects.map(
      (o) => Math.hypot(o.position[0] - project.camera.x, o.position[2]) + Math.max(...o.scale) / 2,
    ),
  )
  project.camera.zoom = Math.max(0.15, 3 / radius)
  return validateProject(project)
}
export function importWorld(text: string) {
  return visualCopy(deserializeScene(text))
}
export function compileVisual(text: string) {
  const result = compileWorld(text)
  if (!result.ok) throw Error(result.errors[0].message)
  return visualCopy(result.scene)
}
