import { useState } from 'react'
import { TRANSFORM_LIMITS, type Scene, type SceneObject, type TransformKind, type Vec3 } from '../../core/scene'
import { createStarterScene } from '../../scenes/starter'

export const shapes = createStarterScene().objects.slice(1)

export function limitVector(kind: TransformKind, vector: Vec3): Vec3 {
  const { min, max } = TRANSFORM_LIMITS[kind]
  return vector.map(v => Math.min(max, Math.max(min, Number(v.toFixed(5))))) as Vec3
}

export function useSceneTools(scene: Scene, commit: (objects: SceneObject[], selectedId: string | null) => void) {
  const [mode, setMode] = useState<TransformKind | 'lift'>('position')
  const [preview, setPreview] = useState<{ base: Scene; objects: SceneObject[] } | null>(null)

  function update(object: SceneObject, live = false) {
    const objects = scene.objects.map(item => item.id === object.id ? object : item)
    if (live) setPreview({ base: scene, objects })
    else {
      setPreview(null)
      commit(objects, object.id)
    }
  }

  function paint(id: string, color: string) {
    const object = scene.objects.find(item => item.id === id)
    if (!object) return
    const objects = scene.objects.map(part =>
      part.id === id || (part.parentId === id && part.metadata?.assembly === id && !part.metadata?.accent)
        ? { ...part, material: { ...part.material, color } }
        : part)
    commit(objects, id)
  }

  function add(source: SceneObject, drop?: Vec3) {
    const { geometry, transform } = source
    let index = 1
    while (scene.objects.some(item => item.id === geometry + index)) index++
    const position: Vec3 = drop ?? [0, transform.scale[1] / 2, 2]
    // Fill free slots across the front row for click-to-add, regardless of shape type.
    for (let slot = 0; !drop; slot++) {
      position[0] = [0, -2, 2][slot % 3]
      position[2] = 2 + Math.floor(slot / 3) * 2
      if (!scene.objects.some(item => {
        const [x, , z] = item.transform.position
        return Math.abs(x - position[0]) < 1.8 && Math.abs(z - position[2]) < 1.8
      })) break
    }
    const object = {
      ...source, id: geometry + index, name: source.name + ' ' + index,
      transform: { ...transform, position: limitVector('position', position) },
    }
    const copies = [object]
    if (source.metadata?.generatedKind) {
      for (const child of scene.objects) {
        if (child.parentId !== source.id || child.metadata?.assembly !== source.id) continue
        let suffix = copies.length
        while (scene.objects.some(o => o.id === object.id + '-part-' + suffix) ||
               copies.some(o => o.id === object.id + '-part-' + suffix)) suffix++
        copies.push({
          ...child, id: object.id + '-part-' + suffix, parentId: object.id,
          metadata: { ...child.metadata, assembly: object.id },
        })
      }
    }
    commit([...scene.objects, ...copies], object.id)
  }

  function remove(id: string) {
    // Remove the whole branch so no child keeps a dangling parentId.
    const removed = new Set([id])
    for (const parent of removed) {
      for (const item of scene.objects) if (item.parentId === parent) removed.add(item.id)
    }
    commit(scene.objects.filter(item => !removed.has(item.id)), null)
  }

  return {
    mode, setMode, update, add, remove, paint, cancel: () => setPreview(null),
    objects: preview?.base === scene ? preview.objects : scene.objects,
  }
}

export type SceneTools = ReturnType<typeof useSceneTools>
