import { describe, expect, it } from 'vitest'
import {
  deserializeScene,
  fitsSceneJsonLimit,
  MAX_HIERARCHY_DEPTH,
  MAX_SCENE_JSON_BYTES,
  MAX_SCENE_OBJECTS,
  parseScene,
  serializeScene,
  TRANSFORM_LIMITS,
  updateObjectTransform,
  type Scene,
} from '../src/core/scene'
import { createStarterScene } from '../src/scenes/starter'
import { templates } from '../src/scenes/templates'

function withParent(scene: Scene, objectId: string, parentId: string): Scene {
  return {
    ...scene,
    objects: scene.objects.map((object) => object.id === objectId ? { ...object, parentId } : object),
  }
}

describe('starter scene', () => {
  it('creates independent graphs with stable IDs and the four supported primitives', () => {
    const first = createStarterScene()
    const second = createStarterScene()

    expect(parseScene(first)).toEqual(second)
    expect(first.objects).not.toBe(second.objects)
    expect(first.objects.map(({ id, geometry }) => [id, geometry])).toEqual([
      ['ground', 'plane'],
      ['cube', 'cube'],
      ['sphere', 'sphere'],
      ['cylinder', 'cylinder'],
    ])
    expect(first.objects.every((object) => object.visible)).toBe(true)
  })

  it('recreates default transforms after editing a scene', () => {
    const baseline = createStarterScene()
    const edited = updateObjectTransform(baseline, 'cube', 'position', 0, 2.5)

    expect(edited).not.toEqual(baseline)
    expect(createStarterScene()).toEqual(baseline)
  })
})

describe('scene serialization', () => {
  it('round-trips transforms, hierarchical objects, and optional data', () => {
    const original = createStarterScene()
    const moved = updateObjectTransform(original, 'sphere', 'position', 1, 2.25)
    const nested = withParent(moved, 'sphere', 'cube')
    const scene: Scene = {
      ...nested,
      metadata: { experiment: { number: 3, labels: ['motion', 'test'], approved: false } },
      simulation: { gravity: [0, -9.81, 0], fixedTimeStep: 1 / 60 },
      objects: nested.objects.map((object) => object.id === 'sphere' ? {
        ...object,
        physics: { rigidBody: 'dynamic', mass: 2.1, friction: 0.6, restitution: 0.2 },
      } : object),
    }

    const json = serializeScene(scene)
    expect(deserializeScene(json)).toEqual(scene)
    expect(serializeScene(deserializeScene(json))).toBe(json)
  })

  it('rejects malformed JSON and large payloads sized by UTF-8 bytes', () => {
    expect(() => deserializeScene('{')).toThrow(SyntaxError)
    expect(() => deserializeScene(' '.repeat(MAX_SCENE_JSON_BYTES + 1))).toThrow(RangeError)
    const multibyte = JSON.stringify('β'.repeat(MAX_SCENE_JSON_BYTES / 2))
    expect(multibyte.length).toBeLessThan(MAX_SCENE_JSON_BYTES)
    expect(() => deserializeScene(multibyte)).toThrow(RangeError)
  })

  it('accounts for the compact JSON size of imported and edited scene data', () => {
    const scene = updateObjectTransform(createStarterScene(), 'cube', 'position', 0, 0.1)
    const blocks = Array.from({ length: 5 }, () => Array<string>(32).fill('日'.repeat(1024)))
    const padding = Array<string>(32).fill('')
    scene.metadata = { blocks, padding }

    let availableBytes = MAX_SCENE_JSON_BYTES - new TextEncoder().encode(JSON.stringify(scene)).byteLength
    for (let index = 0; index < padding.length && availableBytes > 0; index += 1) {
      const length = Math.min(1024, availableBytes)
      padding[index] = 'a'.repeat(length)
      availableBytes -= length
    }

    const compact = serializeScene(scene)
    expect(new TextEncoder().encode(compact).byteLength).toBe(MAX_SCENE_JSON_BYTES)
    expect(deserializeScene(compact)).toEqual(scene)
    const edited = updateObjectTransform(scene, 'cube', 'position', 0, 1000)
    expect(fitsSceneJsonLimit(edited)).toBe(false)
    expect(() => serializeScene(edited)).toThrow(RangeError)
    const shortenedNumber = JSON.stringify(edited).replace('"position":[1000,', '"position":[1e3,')
    expect(new TextEncoder().encode(shortenedNumber).byteLength).toBe(MAX_SCENE_JSON_BYTES)
    expect(() => deserializeScene(shortenedNumber)).toThrow('Normalized scene JSON exceeds 512 KiB.')
  })
})

describe('scene validation', () => {
  it('accepts an empty world and a forward parent reference', () => {
    const scene = createStarterScene()
    expect(parseScene({ ...scene, objects: [] }).objects).toEqual([])
    expect(parseScene(withParent(scene, 'cube', 'cylinder')).objects.find(({ id }) => id === 'cube')?.parentId).toBe('cylinder')
  })

  it('rejects unsupported schema versions and geometry', () => {
    const scene = createStarterScene()
    expect(() => parseScene({ ...scene, schemaVersion: 2 })).toThrow()
    expect(() => parseScene({ ...scene, objects: [{ ...scene.objects[0], geometry: 'mesh' }] })).toThrow()
  })

  it('rejects invalid numbers, invalid scales, and a degenerate camera', () => {
    const scene = createStarterScene()
    const object = scene.objects[0]!
    expect(() => parseScene({ ...scene, objects: [{ ...object, transform: { ...object.transform, position: [0, NaN, 0] } }] })).toThrow()
    expect(() => parseScene({ ...scene, environment: { ...scene.environment, ambientIntensity: Infinity } })).toThrow()
    expect(() => parseScene({ ...scene, objects: [{ ...object, transform: { ...object.transform, scale: [1, 0, 1] } }] })).toThrow()
    expect(() => parseScene({ ...scene, camera: { ...scene.camera, target: scene.camera.position } })).toThrow('Camera position')
  })

  it('rejects duplicate IDs, invalid references, and hierarchy cycles', () => {
    const scene = createStarterScene()
    expect(() => parseScene({ ...scene, objects: [...scene.objects, scene.objects[0]] })).toThrow('Duplicate object ID')
    expect(() => parseScene(withParent(scene, 'cube', 'unknown'))).toThrow('Unknown parent object')
    expect(() => parseScene(withParent(scene, 'cube', 'cube'))).toThrow('acyclic')
    expect(() => parseScene(withParent(withParent(scene, 'cube', 'sphere'), 'sphere', 'cube'))).toThrow('acyclic')
  })

  it('rejects scenes that exceed object and hierarchy limits', () => {
    const scene = createStarterScene()
    const object = scene.objects[0]!
    const objects = Array.from({ length: MAX_SCENE_OBJECTS + 1 }, (_, index) => ({
      ...object,
      id: `object-${index}`,
    }))
    expect(() => parseScene({ ...scene, objects })).toThrow()

    const chain = objects.slice(0, MAX_HIERARCHY_DEPTH + 1).map((object, index) => ({
      ...object,
      parentId: index === 0 ? undefined : `object-${index - 1}`,
    }))
    expect(() => parseScene({ ...scene, objects: chain })).toThrow('hierarchy exceeds')
  })

  it('rejects resource and executable payload fields, unsafe keys, and deep metadata', () => {
    const scene = createStarterScene()
    const object = scene.objects[0]!
    expect(() => parseScene({ ...scene, script: 'window.alert(1)' })).toThrow('script')
    expect(() => parseScene({ ...scene, objects: [{ ...object, material: { ...object.material, textureUrl: 'https://example.org/texture.png' } }] })).toThrow('textureUrl')
    expect(() => parseScene({ ...scene, metadata: { action: () => true } })).toThrow()
    expect(() => parseScene({ ...scene, metadata: { date: new Date(0) } })).toThrow()
    expect(() => parseScene({ ...scene, metadata: { constructor: { prototype: true } } })).toThrow()
    const unsafeMetadata: unknown = JSON.parse('{"__proto__":{"inherited":true}}')
    expect(() => parseScene({ ...scene, metadata: unsafeMetadata })).toThrow()
    expect(() => parseScene({ ...scene, metadata: { a: { b: { c: { d: { e: 1 } } } } } })).toThrow()
  })
})

describe('object transforms', () => {
  it('immutably updates position, rotation, and scale while preserving IDs', () => {
    const baseline = createStarterScene()
    const moved = updateObjectTransform(baseline, 'cube', 'position', 1, 3)
    const rotated = updateObjectTransform(moved, 'cube', 'rotation', 2, Math.PI / 2)
    const scaled = updateObjectTransform(rotated, 'cube', 'scale', 0, 1.25)

    expect(baseline.objects[1]?.transform.position[1]).toBe(0.8)
    expect(scaled.objects[0]).toBe(baseline.objects[0])
    expect(scaled.objects[1]?.id).toBe('cube')
    expect(scaled.objects[1]?.transform).toEqual({
      position: [-2.45, 3, 0.35],
      rotation: [0, 0.24, Math.PI / 2],
      scale: [1.25, 1.6, 1.6],
    })
    expect(parseScene(scaled)).toEqual(scaled)
  })

  it('preserves object identity on no-op edits and rejects invalid edits', () => {
    const scene = createStarterScene()
    expect(updateObjectTransform(scene, 'sphere', 'position', 1, 0.8)).toBe(scene)
    expect(updateObjectTransform(scene, 'missing', 'position', 1, 0.8)).toBe(scene)
    expect(() => updateObjectTransform(scene, 'cube', 'position', 3, 0)).toThrow(RangeError)
    expect(() => updateObjectTransform(scene, 'cube', 'position', 0, Infinity)).toThrow(RangeError)
    expect(() => updateObjectTransform(scene, 'cube', 'scale', 0, 0)).toThrow(RangeError)
    expect(() => updateObjectTransform(scene, 'cube', 'rotation', 0, TRANSFORM_LIMITS.rotation.max + 1)).toThrow(RangeError)
  })
})

describe('home templates', () => {
  it.each(templates)('round trips $name through scene JSON', scene => {
    expect(deserializeScene(serializeScene(scene))).toEqual(scene)
  })
})
