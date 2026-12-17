import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ZodError } from 'zod'
import {
  deserializeScene, fitsSceneJsonLimit, MAX_SCENE_OBJECTS, MAX_SCENE_JSON_BYTES, serializeScene,
  updateObjectTransform, type Scene, type TransformKind,
} from './core/scene'
import { createEditorState, editorReducer } from './core/state/editor'
import { loadWorkingScene, saveWorkingScene } from './core/state/persistence'
import { Home } from './features/home/Home'
import { useSceneTools } from './features/workspace/useSceneTools'
import { compileWorld } from './core/compiler'
import { Workspace } from './features/workspace/Workspace'

const Viewport = lazy(async () => {
  const { Viewport } = await import('./features/viewport/Viewport')
  return { default: Viewport }
})

interface Notice {
  message: string
  kind: 'success' | 'error'
}

function firstShape(scene: Scene) {
  return scene.objects.find(item => item.visible && !item.parentId && !item.metadata?.structure && !item.metadata?.referenceSurface)?.id ?? null
}

function initialEditorState() {
  try {
    const editor = createEditorState(loadWorkingScene(window.localStorage))
    editor.selectedId = firstShape(editor.scene)
    return {
      editor,
      notice: null,
    }
  } catch {
    return {
      editor: createEditorState(),
      notice: { message: 'The saved scene could not be restored. The starter scene is open.', kind: 'error' } as const,
    }
  }
}

function importError(error: unknown): string {
  if (error instanceof SyntaxError) return 'The file contains invalid JSON.'
  if (error instanceof ZodError) {
    const issue = error.issues[0]
    const path = issue?.path.join('.')
    return path ? `Invalid scene data at ${path}. ${issue.message}` : 'The file does not match the scene schema.'
  }
  if (error instanceof RangeError) return error.message
  return 'The scene file could not be read.'
}

export default function App() {
  const [editing, setEditing] = useState(() => location.hash === '#editor')
  const [initial] = useState(initialEditorState)
  const [state, dispatch] = useReducer(editorReducer, initial.editor)
  const [notice, setNotice] = useState<Notice | null>(initial.notice)
  const [saveStatus, setSaveStatus] = useState(initial.notice ? 'Local restore unavailable' : 'Saving locally')
  const preserveUnreadableSave = useRef(Boolean(initial.notice))
  const importRequest = useRef(0)
  const tools = useSceneTools(state.scene, (objects, selectedId) => {
    if (objects.length > MAX_SCENE_OBJECTS || !fitsSceneJsonLimit({ ...state.scene, objects })) {
      setNotice({ message: 'Scene limit reached (256 objects or 512 KiB).', kind: 'error' })
      return
    }
    dispatch({ type: 'edit-objects', objects, selectedId })
  })
  const scene = { ...state.scene, objects: tools.objects }
  const canUndo = state.past.length > 0
  const canRedo = state.future.length > 0

  useEffect(() => {
    if (preserveUnreadableSave.current && state.scene === initial.editor.scene) return
    preserveUnreadableSave.current = false

    try {
      saveWorkingScene(window.localStorage, state.scene)
      setSaveStatus('Saved locally')
    } catch {
      setSaveStatus('Local save unavailable')
    }
  }, [initial.editor.scene, state.scene])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), notice.kind === 'error' ? 10_000 : 4_000)
    return () => window.clearTimeout(timeout)
  }, [notice])

  useEffect(() => {
    function navigate() {
      importRequest.current += 1
      setEditing(location.hash === '#editor')
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    if (!editing) return
    function handleHistoryShortcut(event: KeyboardEvent) {
      const target = event.target
      if (
        event.defaultPrevented ||
        event.altKey ||
        (!event.ctrlKey && !event.metaKey) ||
        (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select')))
      ) return

      const key = event.key.toLowerCase()
      if ((key === 'y' || (key === 'z' && event.shiftKey)) && canRedo) {
        event.preventDefault()
        dispatch({ type: 'redo' })
      } else if (key === 'z' && !event.shiftKey && canUndo) {
        event.preventDefault()
        dispatch({ type: 'undo' })
      }
    }

    window.addEventListener('keydown', handleHistoryShortcut)
    return () => window.removeEventListener('keydown', handleHistoryShortcut)
  }, [editing, canUndo, canRedo])

  const select = useCallback((id: string | null) => dispatch({ type: 'select', id }), [])

  function transformObject(id: string, kind: TransformKind, axis: number, value: number) {
    const updatedScene = updateObjectTransform(state.scene, id, kind, axis, value)
    if (updatedScene === state.scene) return

    if (!fitsSceneJsonLimit(updatedScene)) {
      setNotice({ message: 'This edit would exceed the 512 KiB scene limit.', kind: 'error' })
      return
    }

    dispatch({ type: 'transform', id, kind, axis, value })
  }

  function compile(text: string, confirmNew?: (scene: Scene) => void) {
    const result = compileWorld(text, state.scene)
    if (!result.ok) {
      setNotice({ kind: 'error', message: result.errors[0].message })
      return false
    }
    importRequest.current += 1
    if (confirmNew && result.spec.action === 'create') {
      confirmNew(result.scene)
      return true
    }
    startScene(result.scene)
    const selected = result.scene.objects.find(o => !o.parentId && !o.metadata?.structure && result.changedIds.includes(o.id))
    if (selected) select(selected.id)
    setNotice({ kind: 'success', message: result.warnings[0]?.message ?? 'Scene updated.' })
    return true
  }

  function startScene(scene: Scene) {
    dispatch({ type: 'replace-scene', scene })
    select(firstShape(scene))
    setNotice(null)
    location.hash = 'editor'
  }

  async function importScene(file: File, onReady?: (scene: Scene) => void) {
    const request = ++importRequest.current

    try {
      if (file.size > MAX_SCENE_JSON_BYTES) throw new RangeError('Scene JSON exceeds 512 KiB.')
      const scene = deserializeScene(await file.text())
      if (request !== importRequest.current) return

      if (onReady) {
        onReady(scene)
        return
      }
      dispatch({ type: 'replace-scene', scene })
      setNotice({ message: 'Scene imported.', kind: 'success' })
    } catch (error) {
      if (request === importRequest.current) setNotice({ message: importError(error), kind: 'error' })
    }
  }

  function exportScene() {
    try {
      const json = serializeScene(state.scene)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const filename = state.scene.name.normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '')
      link.download = `${filename || 'scene'}.json`
      link.href = url
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
      setNotice({ message: 'Scene exported.', kind: 'success' })
    } catch {
      setNotice({ message: 'The scene could not be exported.', kind: 'error' })
    }
  }

  if (!editing) {
    return <Home onCompile={compile} scene={state.scene} onStart={startScene} onImport={importScene} saveStatus={saveStatus} notice={notice} />
  }

  return (
    <Workspace
      onCompile={compile}
      tools={tools}
      scene={scene}
      selectedId={state.selectedId}
      onSelect={select}
      onTransform={transformObject}
      onResetCamera={() => dispatch({ type: 'reset-camera' })}
      onResetScene={() => {
        importRequest.current += 1
        dispatch({ type: 'reset-scene' })
      }}
      onUndo={() => dispatch({ type: 'undo' })}
      onRedo={() => dispatch({ type: 'redo' })}
      canUndo={canUndo}
      canRedo={canRedo}
      onExport={exportScene}
      onImport={importScene}
      saveStatus={saveStatus}
      notice={notice}
    >
      <Suspense fallback={<div className="viewport-loading" role="status">Loading 3D viewport…</div>}>
        <Viewport
          tools={tools}
          scene={scene}
          selectedId={state.selectedId}
          onSelect={select}
          cameraResetKey={state.cameraResetKey}
        />
      </Suspense>
    </Workspace>
  )
}
