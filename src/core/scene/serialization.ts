import { parseScene, type Scene } from './schema'

export const MAX_SCENE_JSON_BYTES = 512 * 1024

function withinLimit(json: string): boolean {
  return json.length <= MAX_SCENE_JSON_BYTES && new TextEncoder().encode(json).byteLength <= MAX_SCENE_JSON_BYTES
}

export function fitsSceneJsonLimit(scene: Scene): boolean {
  return withinLimit(JSON.stringify(scene))
}

export function serializeScene(scene: Scene): string {
  const validated = parseScene(scene)
  const formatted = JSON.stringify(validated, null, 2)
  if (withinLimit(formatted)) return formatted

  const compact = JSON.stringify(validated)
  if (withinLimit(compact)) return compact

  throw new RangeError('Scene JSON exceeds 512 KiB.')
}

export function deserializeScene(json: string): Scene {
  if (!withinLimit(json)) throw new RangeError('Scene JSON exceeds 512 KiB.')
  const input: unknown = JSON.parse(json)
  const scene = parseScene(input)
  if (!fitsSceneJsonLimit(scene)) throw new RangeError('Normalized scene JSON exceeds 512 KiB.')
  return scene
}
