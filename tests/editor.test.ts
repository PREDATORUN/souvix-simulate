import { describe, expect, it } from 'vitest'
import { createEditorState, editorReducer } from '../src/core/state/editor'
import { loadWorkingScene, saveWorkingScene } from '../src/core/state/persistence'
import { createStarterScene } from '../src/scenes/starter'

const moveCube = (value: number) => ({
  type: 'transform' as const,
  id: 'cube',
  kind: 'position' as const,
  axis: 0,
  value,
})

describe('editor state', () => {
  it('keeps selection and manual camera reset out of the saved scene and undo history', () => {
    const initial = createEditorState()
    const selected = editorReducer(initial, { type: 'select', id: 'sphere' })
    const cameraReset = editorReducer(selected, { type: 'reset-camera' })

    expect(cameraReset.scene).toBe(initial.scene)
    expect(cameraReset.selectedId).toBe('sphere')
    expect(cameraReset.cameraResetKey).toBe(1)
    expect(cameraReset.past).toEqual([])
    expect(editorReducer(cameraReset, { type: 'select', id: 'missing' }).selectedId).toBeNull()
  })

  it('undoes and redoes committed transforms without resetting the camera', () => {
    const initial = createEditorState()
    const edited = editorReducer(initial, moveCube(7))
    const undone = editorReducer(edited, { type: 'undo' })
    const redone = editorReducer(undone, { type: 'redo' })

    expect(edited.scene.objects.find((object) => object.id === 'cube')?.transform.position[0]).toBe(7)
    expect(undone.scene).toBe(initial.scene)
    expect(redone.scene).toBe(edited.scene)
    expect(redone.cameraResetKey).toBe(0)
    expect(editorReducer(edited, moveCube(7))).toBe(edited)
    expect(editorReducer(undone, moveCube(8)).future).toEqual([])
  })

  it('resets the edited scene and keeps the previous scene available to undo', () => {
    const edited = editorReducer(createEditorState(), moveCube(7))
    const reset = editorReducer(edited, { type: 'reset-scene' })

    expect(reset.scene).toEqual(createStarterScene())
    expect(reset.selectedId).toBe('cube')
    expect(reset.cameraResetKey).toBe(1)
    expect(editorReducer(reset, { type: 'undo' }).scene).toBe(edited.scene)
  })

  it('clears selection on scene replacement, including when IDs match', () => {
    const initial = createEditorState()
    const scene = { ...createStarterScene(), name: 'Imported scene' }
    const imported = editorReducer(initial, { type: 'replace-scene', scene })

    expect(imported.scene).toBe(scene)
    expect(imported.selectedId).toBeNull()
    expect(imported.cameraResetKey).toBe(1)
  })

  it('bounds history during long editing sessions', () => {
    let state = createEditorState()
    for (let value = 0; value < 55; value += 1) {
      state = editorReducer(state, moveCube(value))
    }
    expect(state.past).toHaveLength(40)
  })
})

describe('local scene persistence', () => {
  it('restores scene data without creating session history or selection', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    }
    const edited = editorReducer(createEditorState(), moveCube(7))

    expect(loadWorkingScene(storage)).toBeUndefined()
    saveWorkingScene(storage, edited.scene)

    const restored = createEditorState(loadWorkingScene(storage))
    expect(restored.scene).toEqual(edited.scene)
    expect(restored.selectedId).toBeNull()
    expect(restored.past).toEqual([])
  })

  it('rejects an invalid stored document', () => {
    const storage = { getItem: () => JSON.stringify({ schemaVersion: 0 }) }
    expect(() => loadWorkingScene(storage)).toThrow()
  })
})
