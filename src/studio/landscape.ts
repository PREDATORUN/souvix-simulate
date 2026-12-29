import { plannedNode, type ScenePlan } from './planning'
import type { V } from './types'

// Fixed topology and analytic heights keep transforms, imports and exports identical.
export function landscape(plan: ScenePlan, text: string) {
  const terrain = /\b(terrain|hills?|mountains?|landscape)\b/.test(text)
  const structure = /\b(pavilion|colonnade|courtyard|atrium)\b/.test(text)
  if (!terrain && !structure) return false
  const id = () => 'site-' + crypto.randomUUID()
  const root = plannedNode(id(), 'Site', { kind: 'group' }, [0, 0, 0], [1, 1, 1], '#ffffff')
  plan.nodes.push(root)
  if (terrain) {
    const points: V[] = []
    for (let j = 0; j < 37; j++)
      for (let i = 0; i < 37; i++) {
        const x = (i - 18) / 2,
          z = (j - 18) / 2
        const scale = structure ? Math.max(0, Math.min(1, (Math.hypot(x, z) - 4.5) / 3)) : 1
        const y =
          (/mountain/.test(text) ? 2 : 1) *
          scale *
          (0.6 * Math.cos(0.8 * x) * Math.sin(0.6 * z) +
            0.23 * Math.cos(x + z) +
            0.4 * Math.sin(z * 0.7 + x * 0.4))
        points.push([x, y - 0.01, z])
      }
    plan.nodes.push({
      ...plannedNode(
        id(),
        'Terrain',
        { kind: 'surface', columns: 37, rows: 37, points },
        [0, 0, 0],
        [1, 1, 1],
        '#87bd8a',
        root.id,
      ),
      label: false,
    })
  }
  if (structure) {
    const count = Number(text.match(/(\d+)\s+(?:columns|pillars)/)?.[1] ?? 10)
    if (count < 4 || count > 24 || count % 2) throw Error('Choose an even number of columns from 4 to 24.')
    const building = plannedNode(
      id(),
      'Pavilion',
      { kind: 'group' },
      [0, 0, 0],
      [1, 1, 1],
      '#eeeaf0',
      root.id,
    )
    plan.nodes.push(building)
    function part(name: string, shape: 'box' | 'cylinder', pos: V, size: V, color: string) {
      const node = plannedNode(id(), name, { kind: 'primitive', shape }, pos, size, color, building.id)
      node.label = false
      plan.nodes.push(node)
      return node
    }
    part('Foundation', 'box', [0, 0.09, 0], [7.6, 0.18, 4.8], '#8487a0')
    const floor = part('Floor', 'box', [0, 0.24, 0], [7.2, 0.12, 4.4], '#e6e3da')
    floor.texture = /marble/.test(text) ? 'marble' : 'checker'
    for (let n = 0; n < count; n++) {
      const x = 6 * ((n % (count / 2)) / (count / 2 - 1) - 0.5),
        z = n < count / 2 ? -1.7 : 1.7
      part('Column ' + (n + 1), 'cylinder', [x, 1.8, z], [0.3, 2.8, 0.3], '#e6e2cf')
      for (const y of [0.35, 3.25])
        part((y < 1 ? 'Foot ' : 'Capital ') + (n + 1), 'box', [x, y, z], [0.48, 0.1, 0.48], '#b5b6c4')
    }
    part('Roof', 'box', [0, 3.42, 0], [7.2, 0.24, 4.4], '#456287')
    for (let j = 0; j < 9; j++)
      part('Roof rib ' + (j + 1), 'box', [(j - 4) * 0.8, 3.59, 0], [0.1, 0.1, 4.4], '#7390ac')
  }
  plan.title = structure ? 'Garden pavilion' : 'Rolling terrain'
  plan.camera = { yaw: -0.53, pitch: 0.37, zoom: 1.1 }
  plan.overlays.push({ key: 'grid', visible: false })
  plan.notes.push('Procedural illustration. No structural calculations or terrain contact forces.')
  return true
}
