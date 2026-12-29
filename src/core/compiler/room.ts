import type { SceneObject } from '../scene'
import { block, build, dimensions, finish } from './geometry'
import { fail, type Item, type Room } from './spec'

export const structural = new Set(['floor', 'wall', 'window', 'door'])

// Cut away the front and right walls to expose the interior to the initial camera.
export function buildRoom(room: Room, items: Item[]): SceneObject[] {
  const { width: w, depth: d, height: h } = room
  const parts: SceneObject[] = []
  function surface(kind: 'wall' | 'floor') {
    const requests = items.filter(item => item.kind === kind)
    if (requests.length > 1 || requests.some(i => i.size || i.count !== 1)) {
      fail('contradiction', 'Room dimensions determine the floor and walls. Specify one finish for each.')
    }
    return requests[0]
  }
  const wall = surface('wall')
  const floor = surface('floor')
  function panel(name: string, x: number, y: number, z: number, width: number, height: number, depth: number) {
    const isFloor = name === 'floor'
    const style = isFloor ? floor : wall
    const obj = block('room-' + name, name.replaceAll('-', ' '), [x, y, z], [width, height, depth],
      isFloor ? '#d7b798' : '#f2eadf')
    obj.metadata = { structure: true, generatedKind: isFloor ? 'floor' : 'wall' }
    if (style) obj.material = finish(style, obj.material)
    parts.push(obj)
  }
  panel('floor', 0, -0.05, 0, w, 0.1, d)
  panel('left-wall', -w / 2 - 0.06, h / 2, 0, 0.12, h, d)
  panel('front-trim', 0, 0.05, d / 2 + 0.06, w, 0.1, 0.12)
  panel('right-trim', w / 2 + 0.06, 0.05, 0, 0.12, 0.1, d)
  const openings = items.filter(item => item.kind === 'window' || item.kind === 'door')
    .flatMap(item => Array.from({ length: item.count }, () => item))
  const gap = (w - openings.reduce((total, item) => total + dimensions(item.kind, item.size)[0], 0)) / (openings.length + 1)
  if (gap < 0.12) fail('bounds', 'Too many openings for the back wall. Widen the room or reduce their size.')
  const counts = { window: 0, door: 0 }
  let left = -w / 2
  const z = -d / 2 - 0.06
  for (const [n, item] of openings.entries()) {
    const kind = item.kind === 'window' ? 'window' : 'door'
    const size = dimensions(kind, item.size)
    const [width, height, depth] = size
    const bottom = kind === 'window' ? 0.9 : 0
    if (bottom + height > h - 0.05 || depth > 0.12) fail('bounds', 'Opening does not fit the wall.')
    panel('pier-' + n, left + gap / 2, h / 2, z, gap, h, 0.12)
    const x = left + gap + width / 2
    if (bottom) panel('below-' + n, x, bottom / 2, z, width, bottom, 0.12)
    const top = h - bottom - height
    panel('above-' + n, x, h - top / 2, z, width, top, 0.12)
    const id = kind + '-' + ++counts[kind]
    const group = build({ id, kind, center: [x, bottom + height / 2, z], size },
      { ...item, color: item.color ?? (kind === 'window' && !item.material ? '#fffaf0' : undefined) })
    group[0].metadata!.structure = true
    parts.push(...group)
    left += gap + width
  }
  panel('back-wall', left + gap / 2, h / 2, z, gap, h, 0.12)
  return parts
}
