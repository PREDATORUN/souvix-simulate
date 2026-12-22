import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, BookOpen, Box, Check, Keyboard, Layers3, LayoutGrid,
  List, Moon, Sun, X,
} from 'lucide-react'
import { serializeScene, type Scene } from '../../core/scene'
import { createStarterScene } from '../../scenes/starter'
import { templates } from '../../scenes/templates'
import './home.css'
import { RealityBar } from '../workspace/RealityBar'

interface HomeProps {
  onCompile: (text: string, confirmNew: (scene: Scene) => void) => boolean
  scene: Scene
  saveStatus: string
  notice: { message: string; kind: 'success' | 'error' } | null
  onImport: (file: File, onReady: (scene: Scene) => void) => void
  onStart: (scene: Scene) => void
}

type Panel = 'Quick guide' | 'Keyboard shortcuts' | 'New scene'

const shortcuts = [
  ['Orbit', 'W A S D'], ['Pan', 'Arrow keys'], ['Zoom', '+ / −'],
  ['Undo', 'Ctrl / ⌘ Z'], ['Redo', 'Ctrl / ⌘ Shift Z'],
  ['Commit edit', 'Enter'], ['Cancel edit', 'Esc'],
]

function CreateScene({ onStart }: Pick<HomeProps, 'onStart'>) {
  const [name, setName] = useState('Untitled scene')
  const starter = createStarterScene()
  const [selected, setSelected] = useState(['cube'])
  return (
    <form onSubmit={event => {
      event.preventDefault()
      const objects = starter.objects.filter(obj => obj.id === 'ground' || selected.includes(obj.id))
      objects.slice(1).forEach((object, index) => {
        object.transform.position[0] = (index - selected.length / 2 + 0.5) * 2.4
        object.transform.position[2] = 0
      })
      onStart({ ...starter, id: 'custom', name: name.trim(), objects })
    }}>
      <label>Scene name
        <input value={name} onChange={event => setName(event.target.value)} maxLength={100}
          required autoFocus onFocus={event => event.target.select()} />
      </label>
      <fieldset>
        <legend>Starting objects</legend>
        {starter.objects.slice(1).map(({ id, name }) => (
          <label key={id}>
            <input type="checkbox" checked={selected.includes(id)} onChange={event =>
              setSelected(event.target.checked ? [...selected, id] : selected.filter(item => item !== id))
            } /> {name}
          </label>
        ))}
      </fieldset>
      <button className="open-button" disabled={!name.trim() || !selected.length}>Create scene <ArrowRight /></button>
    </form>
  )
}

function objectCount(scene: Scene) {
  return `${scene.objects.length} object${scene.objects.length === 1 ? '' : 's'}`
}

function usePreference(key: string) {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(key) === 'true' } catch { return false }
  })
  return [enabled, (value: boolean) => {
    setEnabled(value)
    try { localStorage.setItem(key, String(value)) } catch { /* Session only */ }
  }] as const
}

export function Home({ onCompile, scene, saveStatus, notice, onStart, onImport }: HomeProps) {
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const confirm = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState<Scene | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [dark, setDark] = usePreference('souvix.home.dark')
  const [list, setList] = usePreference('souvix.home.list')
  const themeLabel = dark ? 'Use light home theme' : 'Use dark home theme'

  useEffect(() => {
    if (panel) dialog.current?.showModal()
  }, [panel])

  function start(next: Scene) {
    if (serializeScene(scene) === serializeScene(createStarterScene()) && saveStatus !== 'Local restore unavailable') {
      onStart(next)
    } else {
      setPending(next)
      confirm.current?.showModal()
    }
  }

  return (
    <div className="home" data-dark={dark} onDragOver={event => {
      if (event.dataTransfer.types.includes('Files')) event.preventDefault()
    }} onDrop={event => {
      event.preventDefault()
      const dropped = event.dataTransfer.files[0]
      if (dropped) onImport(dropped, start)
    }}>
      <header className="home-bar">
        <div className="home-width">
          <a className="brand" href="./" aria-label="Back to Creator Studio" title="Back to Creator Studio">
            <svg width="35" height="36" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
              <path d="M2 10 18 1l16 9-16 9z" />
              <path d="M2 13l16 9 16-9v5l-16 9-16-9zM2 21l16 9 16-9v5l-16 9-16-9z" />
            </svg>
            <strong>Souvix</strong> Simulate
          </a>
          <button className="guide" onClick={() => setPanel('Quick guide')} aria-label="Quick guide">
            <BookOpen /><span>Quick guide</span>
          </button>
          <button className="theme" title={themeLabel} aria-label={themeLabel} onClick={() => setDark(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main className="home-width">
        <div className="section-heading">
          <h1>Workspace</h1>
          <RealityBar onCompile={text => onCompile(text, start)} />
          <button className="shortcuts" onClick={() => setPanel('Keyboard shortcuts')} aria-label="Keyboard shortcuts">
            <Keyboard /><span>Shortcuts</span>
          </button>
        </div>
        <div className="bento">
          <section className="current-scene">
            <div className="study-art" aria-hidden="true">
              <img src="/home/study.webp" alt="" />
            </div>
            <span className="scene-tag"><Box /> Current scene</span>
            <h2 title={scene.name}>{scene.name}</h2>
            <div className="scene-meta">
              <Layers3 /> {objectCount(scene)} <span>·</span>
              {saveStatus === 'Saved locally' && <Check />} {saveStatus}
            </div>
            <a className="open-button" href="#editor">Open scene <ArrowRight /></a>
          </section>
          <button className="action create" onClick={() => setPanel('New scene')}>
            <img src="/home/plus.webp" alt="" />
            <span>New scene <ArrowUpRight /></span>
            <small>Start from scratch</small>
          </button>
          <input ref={file} type="file" hidden accept=".json,application/json" onChange={event => {
            const selected = event.target.files?.[0]
            if (selected) onImport(selected, start)
            event.target.value = ''
          }} />
          <button className="action import" onClick={() => file.current?.click()}>
            <img src="/home/folder.webp" alt="" />
            <span>Import scene <ArrowUpRight /></span>
            <small>Open a JSON file</small>
          </button>
        </div>
        <div className="section-heading templates-heading">
          <h2>Scene templates</h2>
          <div className="switch-view" role="group" aria-label="Template layout">
            <button title="Grid view" aria-label="Grid view" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid /></button>
            <button title="List view" aria-label="List view" aria-pressed={list} onClick={() => setList(true)}><List /></button>
          </div>
        </div>
        <div className="templates" data-list={list}>
          {templates.map(template => (
            <button key={template.id} onClick={() => start(template)}>
              <span className={`preview ${template.id}`}>
                <img src={`/home/${template.id}.webp`} alt="" />
              </span>
              <span className="template-title">{template.name}<small>{objectCount(template)}</small></span>
              <ArrowUpRight />
            </button>
          ))}
        </div>
      </main>
      {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className="home-notice">{notice.message}</div>}
      <dialog ref={dialog} onClose={() => setPanel(null)} aria-labelledby="panel-title">
        <div className="section-heading">
          <h2 id="panel-title">{panel}</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}><X /></button>
        </div>
        {panel === 'New scene' && <CreateScene onStart={start} />}
        {panel === 'Quick guide' && <>
          <p><strong>Start a scene</strong>Try “A 5 × 4 metre bedroom with a bed and a wooden desk”, then “Make the desk blue”. Start with “Add” to keep your current objects.</p>
          <p><strong>Explore in 3D</strong>Drag to orbit, scroll or pinch to zoom, and right-drag or use two fingers to pan.</p>
          <p><strong>Edit an object</strong>Choose Move, Lift, Rotate or Scale and drag a shape. Drag X, Y or Z in the Inspector for precise changes. Drop a shape from the Explorer or a color from the Inspector onto the scene.</p>
          <p><strong>Keep your work</strong>This browser saves one scene locally. Export a JSON file before switching scenes to keep a copy. Use the Souvix logo to return home.</p>
        </>}
        {panel === 'Keyboard shortcuts' && <>
          <p>Focus the editor viewport to use camera controls.</p>
          {shortcuts.map(([label, keys]) => <div className="key-row" key={label}>{label}<kbd>{keys}</kbd></div>)}
        </>}
      </dialog>
      <dialog ref={confirm} aria-labelledby="replace-title" onClose={() => setPending(null)}>
        <h2 id="replace-title">Replace current scene?</h2>
        <p>This browser saves one scene at a time. Opening <b>{pending?.name}</b> will replace <b>{scene.name}</b>. You can undo this in the editor until you reload.</p>
        <div className="replace-actions">
          <button onClick={() => confirm.current?.close()}>Cancel</button>
          <button className="open-button" onClick={() => pending && onStart(pending)}>Replace scene</button>
        </div>
      </dialog>
    </div>
  )
}
