import { SCENE_SCHEMA_VERSION, type Scene } from '../core/scene'

export function createStarterScene(): Scene {
  return {
    id: 'primitive-study',
    schemaVersion: SCENE_SCHEMA_VERSION,
    name: 'Primitive Study',
    environment: {
      background: '#100d1f',
      ambientIntensity: 0.95,
      directionalIntensity: 2.3,
      directionalPosition: [4.5, 8, 5.5],
    },
    camera: { position: [7.4, 5.2, 12.4], target: [0, 0.65, 0], fov: 38 },
    objects: [
      {
        id: 'ground',
        name: 'Ground plane',
        geometry: 'plane',
        transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [400, 1, 400] },
        material: { color: '#292341', roughness: 0.95, metalness: 0 },
        visible: true,
        metadata: { referenceSurface: true },
      },
      {
        id: 'cube',
        name: 'Cube',
        geometry: 'cube',
        transform: { position: [-2.45, 0.8, 0.35], rotation: [0, 0.24, 0], scale: [1.6, 1.6, 1.6] },
        material: { color: '#8a71ee', roughness: 0.47, metalness: 0.14 },
        visible: true,
      },
      {
        id: 'sphere',
        name: 'Sphere',
        geometry: 'sphere',
        transform: { position: [0, 0.8, 0], rotation: [0, 0, 0], scale: [1.6, 1.6, 1.6] },
        material: { color: '#d94b89', roughness: 0.46, metalness: 0.1 },
        visible: true,
      },
      {
        id: 'cylinder',
        name: 'Cylinder',
        geometry: 'cylinder',
        transform: { position: [2.45, 0.925, -0.35], rotation: [0, 0, 0], scale: [1.42, 1.85, 1.42] },
        material: { color: '#ed8c64', roughness: 0.48, metalness: 0.1 },
        visible: true,
      },
    ],
  }
}
