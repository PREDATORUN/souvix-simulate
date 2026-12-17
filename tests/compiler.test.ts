import { describe, expect, it } from 'vitest'
import { compileSpec, compileWorld, type CompilerStage } from '../src/core/compiler'
import { envelope, fits, obstacles } from '../src/core/compiler/spatial'
import { deserializeScene, parseScene, serializeScene, type Scene } from '../src/core/scene'
import { createEditorState, editorReducer } from '../src/core/state/editor'
import { createStarterScene } from '../src/scenes/starter'

const bedroom = 'Create a 5 × 4 metre bedroom with a wooden bed, two windows, a white desk and a chair beside the desk.'

function run(text: string, scene?: Scene) {
  const result = compileWorld(text, scene)
  if (!result.ok) throw Error(text + ': ' + JSON.stringify(result.errors))
  return result.scene
}

function root(scene: Scene, id: string) {
  const item = scene.objects.find(o => o.id === id)
  if (!item) throw Error('Missing ' + id)
  return item
}

describe('Reality Compiler v0.1', () => {
  it('builds an editable bedroom with actual window openings and non-overlapping furniture', () => {
    const scene = run(bedroom)
    expect(scene.objects.length).toBeGreaterThan(35)
    expect(root(scene, 'room-floor').transform.scale).toEqual([5, 0.1, 4])
    expect(root(scene, 'desk-1').material.color).toBe('#ffffff')
    expect(root(scene, 'bed-1').material.color).toBe('#b67b50')
    expect(root(scene, 'bed-1-mattress').parentId).toBe('bed-1')
    expect(scene.objects.filter(o => o.metadata?.generatedKind === 'window')).toHaveLength(2)
    const bodies = obstacles(scene.objects)
    expect(bodies).toHaveLength(3)
    for (const b of bodies) expect(fits(b.center, b.size, bodies.filter(other => other !== b),
      { name: 'Bedroom', width: 5, depth: 4, height: 2.8 })).toBe(true)
    const chair = envelope(root(scene, 'chair-1'))
    const desk = envelope(root(scene, 'desk-1'))
    expect(chair.center[2]).toBeCloseTo(desk.center[2])
    expect(Math.abs(chair.center[0] - desk.center[0])).toBeCloseTo((desk.size[0] + chair.size[0]) / 2 + 0.12)
    expect(run(bedroom)).toEqual(scene)
    expect(deserializeScene(serializeScene(scene))).toEqual(scene)
  })

  it('uses metric dimensions and builds reusable furniture and openings', () => {
    const sc = run('Build a 600 x 500 x 300 cm office with white walls, a wooden floor, a door, a window, a metal table and two shelves')
    expect(root(sc, 'room-floor').transform.scale).toEqual([6, 0.1, 5])
    expect(root(sc, 'door-1-handle').parentId).toBe('door-1')
    expect(root(sc, 'table-1').material.metalness).toBeGreaterThan(0.5)
    expect(root(sc, 'shelf-2-board-4').parentId).toBe('shelf-2')
    expect(root(sc, 'room-left-wall').material.color).toBe('#ffffff')
  })

  it.each(['row', 'stack', 'circle', 'grid'])('supports a %s of primitives', layout => {
    const scene = run('a ' + layout + ' of 6 red cubes')
    const bodies = obstacles(scene.objects)
    expect(bodies).toHaveLength(6)
    for (const b of bodies) expect(fits(b.center, b.size, bodies.filter(o => o !== b))).toBe(true)
  })

  it('orders dependencies, converts units, and supports placing objects on surfaces', () => {
    const scene = run('a 30 cm sphere on the table and a table')
    const sphere = root(scene, 'sphere-1')
    expect(sphere.transform.scale).toEqual([0.3, 0.3, 0.3])
    expect(sphere.transform.position[1]).toBeCloseTo(0.91)
  })

  it('edits assemblies after a JSON round trip and preserves the other data', () => {
    const initial = deserializeScene(serializeScene(run(bedroom)))
    initial.simulation = { gravity: [0, -9.81, 0] }
    const before = serializeScene(initial)
    const blue = run('Change the desk color to blue', initial)
    expect(root(blue, 'desk-1-leg-00').material.color).toBe('#3973e8')
    const small = run('make the desk 90 cm wide', blue)
    expect(envelope(root(small, 'desk-1')).size[0]).toBeCloseTo(0.9)
    const moved = run('move the chair forward 50 cm', small)
    expect(root(moved, 'chair-1').transform.position[2] - root(initial, 'chair-1').transform.position[2]).toBeCloseTo(0.5)
    expect(moved.objects.filter(o => !o.id.startsWith('desk') && !o.id.startsWith('chair')))
      .toEqual(initial.objects.filter(o => !o.id.startsWith('desk') && !o.id.startsWith('chair')))
    expect(moved.simulation).toEqual(initial.simulation)
    expect(serializeScene(initial)).toBe(before)
    const edited = editorReducer(createEditorState(initial), { type: 'replace-scene', scene: moved })
    expect(edited.cameraResetKey).toBe(0)
    const undone = editorReducer(edited, { type: 'undo' })
    expect(undone.scene).toEqual(initial)
    expect(editorReducer(undone, { type: 'redo' }).scene).toEqual(moved)
  })

  it('adds, numbers, moves, counts and removes entire assemblies', () => {
    const initial = run('a chair')
    const more = run('set the number of chairs to 3', initial)
    expect(root(more, 'chair-1')).toEqual(root(initial, 'chair-1'))
    expect(compileWorld('paint the chair green', more)).toMatchObject({ ok: false, errors: [{ code: 'ambiguous' }] })
    const painted = run('paint the second chair green', more)
    expect(root(painted, 'chair-2').material.color).toBe('#37ac70')
    const numbered = run('paint chair 3 red', painted)
    expect(root(numbered, 'chair-3').material.color).toBe('#e44747')
    expect(root(numbered, 'chair-3').transform).toEqual(root(painted, 'chair-3').transform)
    expect(run('delete chair 2', numbered).objects.some(o => o.id.startsWith('chair-2'))).toBe(false)
    const fewer = run('change chairs to 1', painted)
    expect(fewer.objects).toEqual(initial.objects)
    const scene = run('add a sphere right of the chair', fewer)
    const moved = run('move the sphere to (3, 2, 1)', scene)
    expect(root(moved, 'sphere-1').transform.position).toEqual([3, 2, 1])
    expect(run('remove the chair', moved).objects).toHaveLength(1)
  })

  it('keeps pre-compiler scene data compatible', () => {
    const before = createStarterScene()
    const after = run('paint the cube red', before)
    expect(root(after, 'cube').material.color).toBe('#e44747')
    expect(root(after, 'sphere')).toEqual(root(before, 'sphere'))
    expect(parseScene(after)).toEqual(after)
  })

  it.each(['', 'a castle', 'a red blue cube', 'a chair beside a lamp', 'a chair left of a table and a table right of a chair',
    '0 chairs', '1000 cubes', '40 beds', 'a 1 x 2 m room', 'a room with 20 doors', 'a 2 x 2 m room with 3 beds',
    'a blue cube and delete everything', 'add a bed on the chair', 'move the desk to (99, 2, 99)',
    'move the bed beside itself', 'resize the bed to 0 m', 'move the bed right 80 m', 'add a unicorn',
    'a'.repeat(2001), 'alert(1)', 'add a window',
  ])('rejects invalid input without mutating the existing scene (%#)', text => {
    const before = run(bedroom)
    const copy = structuredClone(before)
    expect(compileWorld(text, before).ok).toBe(false)
    expect(before).toEqual(copy)
  })

  it('validates provider results and untrusted extension output', () => {
    const result = compileWorld('custom prompt', undefined, { provider: {
      interpret: () => ({ action: 'create', items: [{ kind: 'cylinder', count: 3 }] }),
    } })
    expect(result.ok && result.scene.objects.length).toBe(3)
    expect(compileSpec({ action: 'create', items: [{ kind: 'chair', count: -1 }] }).ok).toBe(false)
    expect(compileSpec({ action: 'create', items: [], code: 'some code' }).ok).toBe(false)
    const stage: CompilerStage = { domain: 'engineering', apply: (_, scene) => {
      scene.objects.push(scene.objects[0])
      return scene
    } }
    const initial = run('a cube')
    expect(compileWorld('paint the cube blue', initial, { stages: [stage] }).ok).toBe(false)
    expect(initial.objects).toHaveLength(1)
  })
})

describe('compiler constraints and extensions', () => {
  it('interprets alternate room wording, mixed metric units, finishes and chair orientation', () => {
    const result = compileWorld('a room measuring 5m by 400cm with a 120 x 60 x 75 cm desk made of wood and a chair in front of the desk')
    if (!result.ok) throw Error(result.errors[0].message)
    expect(result.warnings.map(w => w.code)).toContain('cutaway')
    expect(root(result.scene, 'room-floor').transform.scale).toEqual([5, 0.1, 4])
    const body = envelope(root(result.scene, 'desk-1'))
    expect(body.size).toEqual([1.2, expect.closeTo(0.75), 0.6])
    expect(root(result.scene, 'chair-1').transform.rotation[1]).toBe(Math.PI)
  })

  it('keeps a common finish when increasing quantity and updates all selected objects', () => {
    const before = run('a metal chair')
    const chairs = run('set chair count to 4', before)
    expect(root(chairs, 'chair-4').material).toEqual(root(before, 'chair-1').material)
    const recolored = run('color all chairs #77aabb', chairs)
    expect(recolored.objects.every(o => o.material.color === '#77aabb')).toBe(true)
    expect(run('remove all chairs', recolored).objects).toHaveLength(0)
  })

  it('supports translating along each axis and explicit relative edits', () => {
    const start = run('a cube and a cylinder')
    const moved = run('move the cube up by 25 cm', start)
    expect(root(moved, 'cube-1').transform.position[1]).toBeCloseTo(0.65)
    const right = run('move the cube 2 metres to the right', moved)
    expect(root(right, 'cube-1').transform.position[0]).toBeCloseTo(2)
    const behind = run('move the cylinder behind the cube', right)
    expect(root(behind, 'cylinder-1').transform.position[2]).toBeLessThan(0)
    expect(compileWorld('move the cylinder to (2, 0.65, 0)', behind).ok).toBe(false)
  })

  it('preserves extra object and scene metadata, stable IDs and custom physics', () => {
    const original = run('a cube and a desk')
    const cube = root(original, 'cube-1')
    cube.physics = { rigidBody: 'dynamic', mass: 4 }
    cube.metadata = { ...cube.metadata, notes: ['test'] }
    const after = run('change the desk width to 110 cm', original)
    expect(root(after, 'cube-1')).toEqual(cube)
    expect(after.objects.map(o => o.id)).toEqual(original.objects.map(o => o.id))
    const added = run('add a chair', after)
    expect(added.objects.slice(0, after.objects.length)).toEqual(after.objects)
  })

  it('supports trusted postprocessing with graph validation and fails closed on exceptions', () => {
    const before = run('a cube')
    const stage: CompilerStage = {
      domain: 'physics',
      apply: (_, scene) => ({ ...scene, simulation: { gravity: [0, -9.81, 0] } }),
    }
    const ok = compileWorld('add a chair', before, { stages: [stage] })
    expect(ok.ok && ok.scene.simulation?.gravity).toEqual([0, -9.81, 0])
    const bad = compileWorld('add a chair', before, { provider: { interpret() { throw Error('offline') } } })
    expect(bad.ok).toBe(false)
    expect(before.objects).toHaveLength(1)
  })

  it('enforces limits on quantity, byte size and graph size', () => {
    expect(compileWorld('64 beds')).toMatchObject({ ok: false, errors: [{ code: 'limit' }] })
    const huge = createStarterScene()
    const payload = Object.fromEntries(Array.from({ length: 28 }, (_, i) => ['field' + i, 'a'.repeat(1024)]))
    huge.metadata = Object.fromEntries(Array.from({ length: 22 }, (_, i) => ['list' + i, payload]))
    expect(compileWorld('add a chair', huge)).toMatchObject({ ok: false, errors: [{ code: 'limit' }] })
    expect(compileSpec({ action: 'create', items: [{ kind: 'cube', count: 65 }] }).ok).toBe(false)
  })

  it.each(['chairs', '2 3 chairs', 'a room with two floors', 'a cube left of the bed',
    'a desk and a chair in front of the desk and a chair in front of the desk',
    'a 3 x 3 m room with a 4 m wide bed', 'a 4 m cube on a desk', 'add a chair beside a chair',
    'a stacked tower of blocks', 'make the room larger', 'set the chair color to red and blue',
  ])('returns a structured error for %s', text => {
    const outcome = compileWorld(text)
    expect(outcome).toMatchObject({ ok: false, errors: [{ code: expect.any(String), message: expect.any(String) }] })
  })
})
