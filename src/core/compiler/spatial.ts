import type { SceneObject, Vec3 } from '../scene'
import { type Body } from './geometry'
import { fail, kinds, type Item, type Relation, type Room, type Target } from './spec'

function vector(value: unknown, fallback: Vec3): Vec3 {
  if (value === undefined) return fallback
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) fail('metadata', 'Invalid assembly dimensions.')
  return value as Vec3
}

export function envelope(object: SceneObject): Body {
  const { position, scale } = object.transform
  const fraction = vector(object.metadata?.generatedKind ? object.metadata.fraction : undefined, [1, 1, 1])
  if (fraction.some(n => n <= 0 || n > 1)) fail('metadata', 'Invalid assembly proportions.')
  const offset = vector(object.metadata?.generatedKind ? object.metadata.offset : undefined, [0, 0, 0])
  const size = scale.map((v, i) => v / fraction[i]) as Vec3
  const center = position.map((v, i) => v - offset[i] * size[i]) as Vec3
  const kind = kinds.find(k => k === object.metadata?.generatedKind) ??
    (object.geometry === 'plane' ? 'floor' : object.geometry)
  return { id: object.id, kind, size, center }
}

export function reshape(object: SceneObject, body: Body) {
  const fraction = vector(object.metadata?.generatedKind ? object.metadata.fraction : undefined, [1, 1, 1])
  const offset = vector(object.metadata?.generatedKind ? object.metadata.offset : undefined, [0, 0, 0])
  object.transform.scale = body.size.map((v, i) => v * fraction[i]) as Vec3
  object.transform.position = body.center.map((v, i) => v + offset[i] * body.size[i]) as Vec3
}

export function matching(objects: SceneObject[], target: Target, all = false) {
  const matches = objects.filter(o => !o.parentId && !o.metadata?.referenceSurface && envelope(o).kind === target.kind)
  if (target.index !== undefined) return matches.slice(target.index - 1, target.index)
  if (!all && matches.length > 1) fail('ambiguous', 'Identify which ' + target.kind + ', for example “the first ' + target.kind + '”.')
  return matches
}

export function relative(relation: Relation, objects: SceneObject[], size: Vec3, occupied: Body[], room?: Room): Vec3 {
  const anchor = matching(objects, relation.target)[0]
  if (!anchor) fail('missing', 'No matching ' + relation.target.kind + ' for placement.')
  const body = envelope(anchor)
  const [x, y, z] = body.center
  const dx = (size[0] + body.size[0]) / 2 + 0.12
  const dz = (size[2] + body.size[2]) / 2 + 0.12
  const base = size[1] / 2
  switch (relation.direction) {
    case 'left': return [x - dx, base, z]
    case 'right': return [x + dx, base, z]
    case 'front': return [x, base, z + dz]
    case 'behind': return [x, base, z - dz]
    case 'on':
      if (size[0] > body.size[0] || size[2] > body.size[2]) fail('bounds', 'The object is too large for its support.')
      return [x, y + body.size[1] / 2 + base, z]
    case 'beside':
      return fits([x + dx, base, z], size, occupied, room) ? [x + dx, base, z] : [x - dx, base, z]
  }
}

export function obstacles(objects: SceneObject[]): Body[] {
  const result: Body[] = []
  for (const object of objects) {
    if (!object.visible || object.parentId || object.metadata?.referenceSurface) continue
    const body = envelope(object)
    if (object.metadata?.structure) {
      if (body.kind === 'door') result.push({ ...body, center: [body.center[0], 1, body.center[2] + 0.51], size: [body.size[0], 2, 0.9] })
    } else result.push(body)
  }
  return result
}

export function fits(center: Vec3, size: Vec3, occupied: Body[], room?: Room) {
  if (room) {
    const limits = [room.width, room.height, room.depth]
    if (center.some((v, i) => Math.abs(v - (i === 1 ? room.height / 2 : 0)) + size[i] / 2 > limits[i] / 2 + 1e-6)) return false
  }
  return occupied.every(other => center.some((v, i) =>
    Math.abs(v - other.center[i]) >= (size[i] + other.size[i]) / 2 - 1e-6))
}

function pattern(layout: Item['layout'], count: number, [w, h, d]: Vec3): Vec3[] {
  const columns = layout === 'grid' ? Math.ceil(Math.sqrt(count)) : count
  const radius = (Math.hypot(w, d) + 0.2) / (2 * Math.sin(Math.PI / Math.max(2, count)))
  return Array.from({ length: count }, (_, n) => {
    if (layout === 'stack') return [0, n * h, 0]
    if (layout === 'circle' && count > 1) {
      const a = n * Math.PI * 2 / count
      return [radius * Math.cos(a), 0, radius * Math.sin(a)]
    }
    return [(n % columns - (columns - 1) / 2) * (w + 0.25), 0,
      (Math.floor(n / columns) - (Math.ceil(count / columns) - 1) / 2) * (d + 0.25)]
  })
}

// Search a bounded lattice, reserving door clearance. Explicit relationships never
// fall back to arbitrary free space. Unconstrained items may use multiple rows.
export function locate(item: Item, size: Vec3, objects: SceneObject[], room?: Room): Vec3[] {
  const occupied = obstacles(objects)
  const offsets = pattern(item.layout, item.count, size)
  const half = size[1] / 2
  let attempts = 0
  function tryAt(origin: Vec3) {
    if (++attempts > 5000) fail('limit', 'Placement search exhausted. Reduce the count or simplify the layout.')
    const centers = offsets.map(offset => offset.map((v, i) => v + origin[i]) as Vec3)
    if (centers.every(center => fits(center, size, occupied, room))) return centers
  }
  if (item.relation) {
    if (item.count !== 1) fail('ambiguous', 'Place one object at a time relative to a target.')
    const result = tryAt(relative(item.relation, objects, size, occupied, room))
    if (result) return result
  } else {
    const spanX = Math.max(...offsets.map(v => Math.abs(v[0]))) + size[0] / 2
    const spanZ = Math.max(...offsets.map(v => Math.abs(v[2]))) + size[2] / 2
    const xMax = room ? room.width / 2 - spanX : 50
    const zMax = room ? room.depth / 2 - spanZ : 50
    const step = room ? 0.2 : 0.5
    if (!room || item.layout || item.kind === 'table') {
      const centered = tryAt([0, half, 0])
      if (centered) return centered
    }
    if (room) {
      // Prefer opposite sides for sleeping and work areas, leaving a central aisle.
      const inset = Math.min(0.16, xMax)
      const x = item.kind === 'desk' ? xMax - inset : -xMax + inset
      const preferred = tryAt([x, half, -zMax + Math.min(0.06, zMax)])
      if (preferred) return preferred
    }
    for (let row = 0; row * step <= zMax * 2 + 1e-6; row++) {
      const z = room ? -zMax + row * step : (row % 2 ? 1 : -1) * Math.ceil(row / 2) * step
      for (let col = 0; col * step <= xMax * 2 + 1e-6; col++) {
        const x = room ? -xMax + col * step : (col % 2 ? 1 : -1) * Math.ceil(col / 2) * step
        const result = tryAt([x, half, z])
        if (result) return result
      }
    }
  }
  fail('placement', 'No free space for ' + item.kind + ' with those constraints. Try smaller dimensions or a different position.')
}
