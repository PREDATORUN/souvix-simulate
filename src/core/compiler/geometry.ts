import type { SceneObject, Vec3 } from '../scene'
import type { Item, Kind } from './spec'

export const defaults: Record<Kind, Vec3> = {
  bed: [1.55, 1.05, 2.05], chair: [0.48, 0.94, 0.52], table: [1.45, 0.76, 0.86],
  desk: [1.3, 0.76, 0.62], shelf: [0.92, 1.85, 0.35], window: [1.1, 1.25, 0.09],
  door: [0.9, 2.1, 0.1], wall: [4, 2.8, 0.12], floor: [5, 0.1, 4],
  cube: [0.8, 0.8, 0.8], sphere: [0.8, 0.8, 0.8], cylinder: [0.8, 1.1, 0.8],
}

export function dimensions(kind: Kind, size: Item['size'], base = defaults[kind]): Vec3 {
  return [size?.width ?? base[0], size?.height ?? base[1], size?.depth ?? base[2]]
}

const finishes = {
  wood: ['#b67b50', 0.67, 0], metal: ['#a2b0c1', 0.26, 0.78],
  glass: ['#92d5fa', 0.1, 0.16], fabric: ['#93a7dc', 0.95, 0],
  stone: ['#bab6ad', 0.89, 0], plastic: ['#9473eb', 0.35, 0.04],
} as const

export function finish(item: Pick<Item, 'color' | 'material'>, fallback?: SceneObject['material']) {
  if (!item.material && fallback) return { ...fallback, color: item.color ?? fallback.color }
  const [color, roughness, metalness] = finishes[item.material ?? 'wood']
  return { color: item.color ?? color, roughness, metalness }
}

export function block(id: string, name: string, position: Vec3, scale: Vec3, color: string): SceneObject {
  return {
    id, name, visible: true, geometry: 'cube',
    transform: { position, scale, rotation: [0, 0, 0] },
    material: { color, roughness: 0.74, metalness: 0 },
  }
}

export interface Body {
  id: string
  kind: Kind
  center: Vec3
  size: Vec3
}

// Each recipe uses a unit envelope, centered in X and Z, with Y measured from the floor.
// The first part is an ordinary, visible scene mesh and the parent for every other part.
export function build(body: Body, request: Partial<Item>): SceneObject[] {
  const { kind, id, center, size } = body
  const parts: SceneObject[] = []
  const wood = ['bed', 'desk', 'chair', 'table', 'shelf', 'door'].includes(kind)
  const base = finish({ material: wood ? 'wood' : 'plastic', ...request })
  const title = kind[0].toUpperCase() + kind.slice(1) + ' ' + id.split('-').at(-1)

  function part(name: string, width: number, height: number, depth: number,
    x: number, y: number, z: number, accent?: string) {
    const root = parts[0]
    const scale: Vec3 = [width, height, depth]
    const offset: Vec3 = [x, y - 0.5, z]
    const obj = block(root ? id + '-' + name : id, root ? name.replaceAll('-', ' ') : title,
      offset.map((n, i) => center[i] + n * size[i]) as Vec3, scale.map((n, i) => n * size[i]) as Vec3,
      accent ?? base.color)
    if (!accent) obj.material = { ...base }
    if (root) {
      obj.parentId = id
      obj.metadata = { assembly: id, accent: !!accent }
      obj.transform.position = obj.transform.position.map((n, i) =>
        (n - root.transform.position[i]) / root.transform.scale[i]) as Vec3
      obj.transform.scale = obj.transform.scale.map((n, i) => n / root.transform.scale[i]) as Vec3
    } else {
      obj.metadata = { generatedKind: kind, fraction: scale, offset }
    }
    parts.push(obj)
    return obj
  }

  function legs(height: number, thickness: number) {
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      part('leg-' + (side + 1) + (end + 1), thickness, height, thickness,
        side * 0.41, height / 2, end * 0.41)
    }
  }

  switch (kind) {
    case 'desk':
    case 'table':
      part('top', 1, 0.09, 1, 0, 0.955, 0)
      legs(0.91, 0.07)
      if (kind === 'desk') {
        part('drawer', 0.33, 0.18, 0.72, 0.21, 0.82, 0.04)
        part('pull', 0.12, 0.035, 0.04, 0.21, 0.82, 0.42, '#454255')
      }
      break
    case 'chair':
      part('seat', 1, 0.11, 1, 0, 0.455, 0)
      legs(0.4, 0.095)
      for (const side of [-1, 1]) part('support-' + (side + 1), 0.09, 0.49, 0.09, side * 0.41, 0.755, -0.41)
      part('backrest', 0.73, 0.29, 0.08, 0, 0.855, -0.41)
      break
    case 'bed':
      part('frame', 1, 0.2, 1, 0, 0.24, 0)
      legs(0.14, 0.09)
      part('headboard', 1, 0.66, 0.055, 0, 0.67, -0.4725)
      part('mattress', 0.97, 0.22, 0.92, 0, 0.45, 0.02, '#fffaf3')
      part('duvet', 0.99, 0.09, 0.63, 0, 0.605, 0.17, '#96b8e6')
      for (const side of [-1, 1]) part('pillow-' + (side + 1), 0.39, 0.12, 0.18, side * 0.23, 0.62, -0.3, '#fff1da')
      break
    case 'shelf':
      part('base', 1, 0.04, 1, 0, 0.02, 0)
      for (const side of [-1, 1]) part('side-' + (side + 1), 0.06, 0.96, 1, side * 0.47, 0.52, 0)
      for (let n = 1; n <= 4; n++) part('board-' + n, 0.88, 0.04, 1, 0, n * 0.24 + 0.02, 0)
      break
    case 'window':
      part('sill', 1, 0.06, 1, 0, 0.03, 0)
      part('lintel', 1, 0.06, 1, 0, 0.97, 0)
      for (const side of [-1, 0, 1]) part('post-' + (side + 1), 0.05, 0.88, 1, side * 0.475, 0.5, 0)
      for (const side of [-1, 1]) part('pane-' + (side + 1), 0.425, 0.88, 0.25, side * 0.2375, 0.5, 0, '#abe4ff')
      break
    case 'door':
      part('slab', 1, 1, 0.6, 0, 0.5, -0.2)
      for (const n of [0, 1]) part('panel-' + n, 0.8, 0.38, 0.09, 0, 0.26 + 0.48 * n, 0.145)
      part('handle', 0.12, 0.03, 0.31, 0.31, 0.5, 0.345, '#e9b35e')
      break
    default: {
      const shape = part('body', 1, 1, 1, 0, 0.5, 0)
      if (kind === 'sphere' || kind === 'cylinder') shape.geometry = kind
    }
  }
  return parts
}
