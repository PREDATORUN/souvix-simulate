import { createObject } from './compiler'
import { newProject, snapshot, type ManualObject } from './project'

// All dimensions and poses here describe an illustration. The animation uses
// the same editable object tracks as any hand-authored Studio project.
export function assemblyDemo() {
  const p = newProject(null)
  p.title = 'Flywheel assembly'
  p.background = '#d3edff'
  p.camera = { ...p.camera, pitch: 0.42, yaw: -0.5, zoom: 1.25 }
  p.show.grid = p.show.labels = false
  const parts: [string, number, number, number, string, ManualObject['material']][] = [
    ['Lower flange', -0.56, 1.8, 0.24, '#6a7fe9', 'metal'],
    ['Axle', -0.12, 0.66, 0.64, '#9cace0', 'metal'],
    ['Flywheel', 0.2, 2.7, 0.42, '#7a60da', 'matte'],
    ['Hub', 0.5, 1.45, 0.18, '#46baae', 'metal'],
    ['Cap', 0.71, 0.72, 0.24, '#f18347', 'matte'],
  ]
  p.objects = parts.map(([name, y, width, height, color, material], i) => ({
    ...createObject('cylinder', i),
    name,
    position: [0, y, 0],
    scale: [width, height, width],
    color,
    material,
  }))
  p.objects.push({
    ...createObject('box', 5),
    name: 'Index mark',
    scale: [0.32, 0.035, 0.12],
    position: [1.05, 0.425, 0],
    color: '#ffd07d',
  })
  p.keys = [
    [0, 0],
    [0.75, 0],
    [2.5, 1],
    [3.5, 1],
    [5.25, 0],
    [6, 0],
  ].map(([time, spread]) => {
    const objects = p.objects.map((o, i): ManualObject => {
      const [x, y, z] = o.position
      return { ...o, position: [x, y + (i === 5 ? 0 : i - 2) * 0.75 * spread, z] }
    })
    return snapshot(
      { ...p, objects, camera: { ...p.camera, yaw: -0.5 + time * 0.25, zoom: 1.25 - 0.28 * spread } },
      time,
    )
  })
  return p
}
