import { ZodError } from 'zod'
import { MAX_SCENE_OBJECTS, parseScene, SCENE_SCHEMA_VERSION, fitsSceneJsonLimit, type Scene, type SceneObject, type Vec3 } from '../scene'
import { build, dimensions, finish } from './geometry'
import { englishProvider } from './language'
import { buildRoom, structural } from './room'
import { envelope, fits, locate, matching, obstacles, relative, reshape } from './spatial'
import {
  CompilerError, fail, roomSchema, worldSpecSchema, type CompilationResult, type CompilerStage,
  type IntentProvider, type Issue, type Item, type Room, type WorldSpec,
} from './spec'

export * from './spec'
export { englishProvider }

function emptyScene(room?: Room): Scene {
  return {
    schemaVersion: SCENE_SCHEMA_VERSION, id: 'compiled-world', name: room?.name ?? 'Generated scene',
    environment: { background: '#f5eeff', ambientIntensity: 1.15, directionalIntensity: 2.4, directionalPosition: [5, 9, 6] },
    objects: [], camera: { position: [6, 5, 8], target: [0, 1, 0], fov: 40 },
    metadata: { compilerVersion: '0.1', ...(room && { room }) },
  }
}

function frame(scene: Scene, room?: Room) {
  const bodies = scene.objects.filter(o => !o.parentId).map(envelope)
  const bounds = [0, 1, 2].map(axis => {
    const min = Math.min(...bodies.map(b => b.center[axis] - b.size[axis] / 2))
    const max = Math.max(...bodies.map(b => b.center[axis] + b.size[axis] / 2))
    return { mid: (min + max) / 2, span: max - min }
  })
  const extent = Math.max(2, ...bounds.map(b => b.span))
  const [x, y, z] = bounds.map(b => b.mid)
  scene.camera.target = [x, y, z]
  scene.camera.position = [x + extent * 0.85, y + extent * (room ? 1.45 : 0.95), z + extent * 1.65]
}

function checkBudget(objects: SceneObject[]) {
  if (objects.length > MAX_SCENE_OBJECTS) fail('limit', 'Scene exceeds the 256 mesh limit. Request fewer objects.')
}

function generate(scene: Scene, requests: Item[], room: Room | undefined, creating: boolean, warnings: Issue[]) {
  if (requests.reduce((n, item) => n + item.count, 0) > 64) fail('limit', 'Request at most 64 objects per instruction.')
  const fixtures = requests.filter(i => structural.has(i.kind))
  if (room && fixtures.length && !creating) fail('structure', 'Specify room openings when creating the room.')
  if (room && creating) {
    if (fixtures.some(i => i.relation || i.layout)) fail('structure', 'Openings use automatic spacing along the back wall.')
    scene.objects.push(...buildRoom(room, fixtures))
    if (fixtures.some(i => i.kind === 'window' || i.material === 'glass')) {
      warnings.push({ code: 'glass', message: 'Glass uses a tinted solid finish.' })
    }
    warnings.push({ code: 'cutaway', message: 'Cutaway view with front and right walls shown as trim.' })
  }
  checkBudget(scene.objects)
  const pending = requests.filter(i => !room || !structural.has(i.kind))
  const ids = new Set(scene.objects.map(o => o.id))
  while (pending.length) {
    // Resolve references even when their target occurs later in the sentence.
    const next = pending.findIndex(item => !item.relation || !pending.some(other =>
      other !== item && other.kind === item.relation!.target.kind))
    if (next < 0) fail('cycle', 'Circular placement instructions. Give one object an independent position.')
    const [item] = pending.splice(next, 1)
    const size = dimensions(item.kind, item.size)
    if (item.layout && item.relation) fail('ambiguous', 'Choose either a layout or a relative position.')
    if (item.material === 'glass' || item.kind === 'window') {
      warnings.push({ code: 'glass', message: 'Glass uses a tinted solid finish.' })
    }
    for (const center of locate(item, size, scene.objects, room)) {
      let n = 1
      while (ids.has(item.kind + '-' + n)) n++
      const id = item.kind + '-' + n
      const parts = build({ id, kind: item.kind, center, size }, item)
      if (item.kind === 'chair' && ['desk', 'table'].includes(item.relation?.target.kind ?? '') &&
          item.relation?.direction === 'front') parts[0].transform.rotation[1] = Math.PI
      for (const part of parts) {
        if (ids.has(part.id)) fail('id', 'A generated component ID conflicts with an existing object.')
        ids.add(part.id)
        scene.objects.push(part)
      }
      checkBudget(scene.objects)
    }
  }
}

function remove(scene: Scene, roots: SceneObject[]) {
  const ids = new Set(roots.map(o => o.id))
  for (const id of ids) {
    for (const obj of scene.objects) if (obj.parentId === id) ids.add(obj.id)
  }
  scene.objects = scene.objects.filter(o => !ids.has(o.id))
}

type Change = Extract<WorldSpec, { action: 'change' }>
function change(scene: Scene, item: SceneObject, edit: Change, room?: Room) {
  const { color, material, size, relation, offset, position } = edit
  if ([relation, offset, position].filter(Boolean).length > 1) fail('contradiction', 'Specify one position.')
  if (relation && matching(scene.objects, relation.target)[0]?.id === item.id) fail('contradiction', 'An object cannot be placed relative to itself.')
  if (color || material) {
    for (const part of scene.objects) {
      if (part === item || (part.parentId === item.id && part.metadata?.assembly === item.id && !part.metadata?.accent)) {
        part.material = finish({ color, material }, part.material)
      }
    }
  }
  if (!size && !relation && !offset && !position) {
    if (!color && !material) fail('empty', 'Describe the change to make.')
    return
  }
  if (item.metadata?.structure) fail('structure', 'Recreate the room to change the structural dimensions or openings.')
  if (item.metadata?.generatedKind && item.transform.rotation.some((n, i) => i === 1 ? n % Math.PI !== 0 : n !== 0)) {
    fail('rotation', 'Reset the assembly rotation before changing its dimensions or placement by text.')
  }
  const body = envelope(item)
  const occupied = obstacles(scene.objects.filter(o => o !== item))
  if (size) {
    const newSize = dimensions(body.kind, size, body.size)
    body.center[1] += (newSize[1] - body.size[1]) / 2
    body.size = newSize
  }
  if (position) body.center = [...position]
  if (offset) body.center = body.center.map((v, i) => v + offset[i]) as Vec3
  if (relation) body.center = relative(relation, scene.objects, body.size, occupied, room)
  if (!fits(body.center, body.size, occupied, room)) fail('placement', 'The requested change would overlap another object or cross a room boundary.')
  reshape(item, body)
}

function apply(spec: WorldSpec, scene: Scene, warnings: Issue[]) {
  const room = scene.metadata?.room && scene.metadata.compilerVersion === '0.1'
    ? roomSchema.parse(scene.metadata.room) : undefined
  if (spec.action === 'create' || spec.action === 'add') {
    if (spec.action === 'create' && !room && !spec.items.length) fail('empty', 'Describe a room or at least one object.')
    generate(scene, spec.items, room, spec.action === 'create', warnings)
    if (spec.action === 'create') frame(scene, room)
    return
  }
  if (spec.action === 'count') {
    if (room && structural.has(spec.kind)) fail('structure', 'Specify opening counts when creating a room.')
    const existing = matching(scene.objects, spec, true)
    if (spec.count < existing.length) remove(scene, existing.slice(spec.count))
    else if (spec.count > existing.length) {
      const source = existing[0]
      const [width, height, depth] = source ? envelope(source).size : dimensions(spec.kind, undefined)
      const count = spec.count - existing.length
      const firstNew = scene.objects.length
      generate(scene, Array.from({ length: count }, () => ({
        kind: spec.kind, count: 1, size: { width, height, depth }, color: source?.material.color,
      })), room, false, warnings)
      if (source) {
        for (const part of scene.objects.slice(firstNew)) {
          if (!part.metadata?.accent) part.material = { ...source.material }
        }
      }
    }
    return
  }
  if (spec.all && spec.target.index) fail('ambiguous', 'Choose either a numbered object or all objects.')
  const roots = matching(scene.objects, spec.target, spec.all)
  if (!roots.length) fail('missing', 'No matching ' + spec.target.kind + ' in this scene.')
  if (spec.action === 'remove') {
    if (roots.some(root => root.metadata?.structure)) fail('structure', 'Recreate the room to remove structural components.')
    remove(scene, roots)
  } else {
    if (spec.all && spec.relation) fail('ambiguous', 'Use one object for relative placement.')
    for (const root of roots) change(scene, root, spec, room)
  }
}

export interface CompilerOptions {
  provider?: IntentProvider
  stages?: readonly CompilerStage[]
}

function failure(error: unknown, warnings: Issue[]): CompilationResult {
  if (error instanceof ZodError) {
    return {
      ok: false, warnings,
      errors: error.issues.slice(0, 8).map(issue => ({
        code: 'invalid', message: (issue.path.join('.') || 'Specification') + ' — ' + issue.message,
      })),
    }
  }
  const issue = error instanceof CompilerError ? { code: error.code, message: error.message }
    : { code: 'invalid', message: 'The provider or compilation stage returned invalid data.' }
  return { ok: false, errors: [issue], warnings }
}

/** Treat input as untrusted data. Work on a validated copy, never on the caller's graph. */
export function compileSpec(input: unknown, current?: Scene, stages: readonly CompilerStage[] = []): CompilationResult {
  const warnings: Issue[] = []
  try {
    const spec = worldSpecSchema.parse(input)
    if (spec.action !== 'create' && !current) fail('missing', 'Open a scene before editing it.')
    let scene = spec.action === 'create' ? emptyScene(spec.room) : parseScene(current)
    apply(spec, scene, warnings)
    for (const stage of stages) scene = parseScene(stage.apply(structuredClone(spec), scene))
    scene = parseScene(scene)
    if (!fitsSceneJsonLimit(scene)) fail('limit', 'Compiled scene exceeds 512 KiB.')
    const previous = new Map(current?.objects.map(o => [o.id, o]))
    const changedIds = scene.objects.filter(o => JSON.stringify(previous.get(o.id)) !== JSON.stringify(o)).map(o => o.id)
    for (const id of previous.keys()) if (!scene.objects.some(o => o.id === id)) changedIds.push(id)
    if (spec.action !== 'create' && !stages.length && current) {
      scene.camera = current.camera
      if (!changedIds.length) warnings.push({ code: 'unchanged', message: 'The scene already matches this instruction.' })
    }
    return { ok: true, scene, spec, warnings, changedIds }
  } catch (error) {
    return failure(error, warnings)
  }
}

export function compileWorld(text: string, current?: Scene, options: CompilerOptions = {}): CompilationResult {
  try {
    if (typeof text !== 'string' || !text.trim()) fail('empty', 'Enter a scene description.')
    if (text.length > 2000) fail('limit', 'Keep instructions under 2,000 characters.')
    return compileSpec((options.provider ?? englishProvider).interpret(text), current, options.stages)
  } catch (error) {
    return failure(error, [])
  }
}
