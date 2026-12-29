import { updateObjectTransform, type Scene, type TransformKind } from '../scene'
import { createStarterScene } from '../../scenes/starter'

const HISTORY_LIMIT = 40

export interface EditorState {
  scene: Scene
  selectedId: string | null
  past: Scene[]
  future: Scene[]
  cameraResetKey: number
}

export type EditorAction =
  | { type: 'select'; id: string | null }
  | { type: 'transform'; id: string; kind: TransformKind; axis: number; value: number }
  | { type: 'edit-objects'; objects: Scene['objects']; selectedId: string | null }
  | { type: 'replace-scene'; scene: Scene }
  | { type: 'reset-scene' }
  | { type: 'reset-camera' }
  | { type: 'undo' }
  | { type: 'redo' }

export function createEditorState(savedScene?: Scene): EditorState {
  return {
    scene: savedScene ?? createStarterScene(),
    selectedId: savedScene ? null : 'cube',
    past: [],
    future: [],
    cameraResetKey: 0,
  }
}

function availableSelection(scene: Scene, id: string | null): string | null {
  return scene.objects.some((object) => object.id === id) ? id : null
}

function withScene(state: EditorState, scene: Scene): EditorState {
  return {
    ...state,
    scene,
    selectedId: availableSelection(scene, state.selectedId),
    cameraResetKey: state.cameraResetKey + Number(scene.camera !== state.scene.camera),
  }
}

function recordScene(state: EditorState, scene: Scene): EditorState {
  if (scene === state.scene) return state

  return {
    ...withScene(state, scene),
    past: [...state.past, state.scene].slice(-HISTORY_LIMIT),
    future: [],
  }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'select': {
      const selectedId = availableSelection(state.scene, action.id)
      return selectedId === state.selectedId ? state : { ...state, selectedId }
    }
    case 'transform':
      return recordScene(
        state,
        updateObjectTransform(state.scene, action.id, action.kind, action.axis, action.value),
      )
    case 'edit-objects':
      return recordScene({ ...state, selectedId: action.selectedId }, { ...state.scene, objects: action.objects })
    case 'replace-scene':
      return { ...recordScene(state, action.scene), selectedId: null }
    case 'reset-scene':
      return { ...recordScene(state, createStarterScene()), selectedId: 'cube' }
    case 'reset-camera':
      return { ...state, cameraResetKey: state.cameraResetKey + 1 }
    case 'undo': {
      const scene = state.past.at(-1)
      if (!scene) return state
      return { ...withScene(state, scene), past: state.past.slice(0, -1), future: [state.scene, ...state.future] }
    }
    case 'redo': {
      const [scene, ...future] = state.future
      if (!scene) return state
      return { ...withScene(state, scene), past: [...state.past, state.scene], future }
    }
  }
}
