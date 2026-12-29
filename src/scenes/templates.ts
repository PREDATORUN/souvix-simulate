import type { GeometryType, Scene, SceneObject, Vec3 } from '../core/scene'
import { createStarterScene } from './starter'

function shape(name: string, geometry: GeometryType, color: string, position: Vec3,
  scale: Vec3, rotation: Vec3 = [0, 0, 0]): SceneObject {
  return {
    id: name.toLowerCase().replaceAll(' ', '-'), name, geometry, visible: true,
    material: { color, roughness: 0.48, metalness: 0.1 },
    transform: { position, scale, rotation },
  }
}

function ball(name: string, color: string, position: Vec3, diameter: number) {
  return shape(name, 'sphere', color, position, [diameter, diameter, diameter])
}

function template(id: string, name: string, objects: SceneObject[], camera: Scene['camera']): Scene {
  const starter = createStarterScene()
  return { ...starter, id, name, objects: [starter.objects[0], ...objects], camera }
}

const blocks = Array.from({ length: 18 }, (_, i) => {
  const row = Math.floor(i / 3)
  const angle = 0.58 + row * Math.PI / 2
  const offset = (i % 3 - 1) * 0.655
  const colors = ['#ff6426', '#ff9036', '#ffc064', '#ffefe0']
  return shape(`Block ${i + 1}`, 'cube', colors[(row + i % 3) % 4],
    [Math.cos(angle) * offset || 0, 0.215 + row * 0.43, -Math.sin(angle) * offset || 0],
    [0.636, 0.43, 1.93], [0, angle, 0])
})

const dominoes = Array.from({ length: 10 }, (_, i) => {
  const bend = i * 0.46 - 0.42
  const tilt = Math.max(0, 0.99 - i * 0.265)
  const colors = ['#4283ff', '#6eb5ff', '#eaf9ff', '#2444bb', '#3054ef']
  return shape(`Domino ${i + 1}`, 'cube', colors[i % 5],
    [(i - 4.5) * 0.655 + 0.36 - 0.94 * Math.sin(tilt), 0.94 * Math.cos(tilt) + 0.12 * Math.sin(tilt), 0.95 * Math.cos(bend)],
    [0.24, 1.88, 1.07], [0, Math.atan(0.65 * Math.sin(bend)), tilt])
})

export const templates = [
  template('tower', 'Block Tower', blocks, { position: [0, 3.8, 6.5], target: [0, 1.3, 0], fov: 36 }),
  template('orbit', 'Solar System', [
    ball('Sun', '#ffa42a', [-0.2, 3, 0], 2.38),
    ball('Ember', '#ff645a', [-2.4, 3.85, -1], 0.72),
    ball('Violet', '#a280ff', [1.76, 4.3, 0.3], 1.14),
    ball('Azure', '#4577fc', [2.62, 2.42, 0.4], 1.38),
    ball('Indigo', '#5a63df', [-1.9, 1.84, 1], 1.08),
    ball('Coral', '#ff7350', [0.92, 1.73, 1], 0.48),
    ball('Gold', '#ffdca7', [3.41, 3.95, 0], 0.28),
    ball('Ice', '#9cddfc', [-3.46, 2.62, -1], 0.36),
  ], { position: [0, 3.3, 13], target: [0, 3, 0], fov: 38 }),
  template('domino', 'Domino Wave', dominoes, { position: [0, 5.6, 12], target: [0, 0.95, 0], fov: 36 }),
  template('balance', 'Balancing Act', [
    shape('Base', 'cylinder', '#ca3773', [0, 0.39, 0], [1.486, 0.78, 1.486]),
    ball('Pivot', '#ff9abc', [0, 1.21, 0], 0.86),
    shape('Beam', 'cube', '#fff5dd', [0, 1.80, 0], [4.08, 0.3, 1.02], [0, 0.32, -0.16]),
    ball('Weight', '#f44a73', [-1.34, 2.73, 0.45], 1.09),
    shape('Counterweight', 'cylinder', '#9147ae', [1.4, 2.12, -0.46], [1.06, 0.8, 1.06], [0, 0, -0.16]),
  ], { position: [0, 3.3, 9], target: [0, 1.55, 0], fov: 36 }),
]
