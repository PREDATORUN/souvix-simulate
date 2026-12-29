import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronDown,
  Circle,
  Copy,
  Cylinder,
  Download,
  Expand,
  Eye,
  EyeOff,
  FileJson,
  Focus,
  Fullscreen,
  ImagePlus,
  Layers3,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Move3D,
  Orbit,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  Rotate3D,
  RotateCcw,
  Scaling,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { createObject } from './compiler'
import {
  defaultCamera,
  duplicateProject,
  frameAt,
  newProject,
  sample,
  upsertKey,
  validateProject,
  type ManualObject,
  type Project,
} from './project'
import { makeScene, modelFor } from './science'
import { downloadProject } from './storage'
import Stage, { type Tool } from './Stage'
import Inspector from './Inspector'
import Composer from './Composer'
import Timeline, { usePlayback } from './Timeline'
import './studio.css'

const Export = lazy(() => import('./Export'))
type Props = {
  project: Project
  persist: (p: Project) => void
  open: (p: Project) => void
  notify: (text: string) => void
  status: string
  quality: string
  website: string
}
const shapes = [
  ['box', 'Box', Box],
  ['sphere', 'Sphere', Circle],
  ['cylinder', 'Cylinder', Cylinder],
  ['ring', 'Ring', Orbit],
] as const
const tools = [
  ['Move', Move3D],
  ['Rotate', Rotate3D],
  ['Scale', Scaling],
  ['Pan', Move],
] as const
type Panel = 'left' | 'right'

function loadReference(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 1_490_000)
      return reject(Error('Use a PNG, JPEG or WebP reference under 1.49 MB.'))
    const reader = new FileReader()
    reader.onerror = () => reject(Error('Could not read this image.'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(Error('Invalid reference image.'))
      image.onload = () => resolve(image.src)
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export default function Studio({ project: p, persist, open, status, quality, website, notify }: Props) {
  const [selected, select] = useState(p.scene?.entities[0]?.id ?? p.composition?.experiments[0]?.id ?? p.objects[0]?.id ?? '')
  const [tool, setTool] = useState<Tool>('Move')
  const [focus, focusMode] = useState(false),
    [menu, showMenu] = useState(false),
    [exporting, showExport] = useState(false)
  const [full, setFull] = useState(false),
    [compact, setCompact] = useState(innerWidth < 1030)
  const [widths, setWidths] = useState({ left: 231, right: 288 }),
    [side, swap] = useState(false)
  const [panels, setPanels] = useState({ left: true, right: true }),
    [sheet, setSheet] = useState<Panel>()
  const [image, showImage] = useState(true)
  const history = useRef<{ past: Project[]; future: Project[] }>({ past: [], future: [] }).current
  const inspector = useRef<HTMLElement>(null),
    reference = useRef<HTMLInputElement>(null)
  const clock = usePlayback(p.duration, p.export.fps),
    time = clock.time
  const current = useMemo(() => sample(p, time), [p, time])
  const item = current.objects.find((o) => o.id === selected)
  const frame = useMemo(() => frameAt(p, time), [p, time])
  const entity = p.scene?.entities.find((e) => e.id === selected) ?? p.composition?.experiments.flatMap(e=>e.scene.entities.map(v=>({...v,id:e.id+'-'+v.id}))).find(e=>e.id===selected)
  const canIsolate = frame.vectors.some((v) => v.entity === selected && v.unit === 'N')
  const assembly = useRef<HTMLDivElement>(null)
  const drawerRef = useRef<number>(0)

  useEffect(() => {
    const query = matchMedia('(max-width:1029px)')
    function resize() {
      setCompact(query.matches)
      setSheet(undefined)
    }
    function fullscreen() {
      setFull(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', fullscreen)
    query.addEventListener('change', resize)
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen)
      query.removeEventListener('change', resize)
    }
  }, [])
  function panelOpen(panel: Panel) {
    return !focus && (compact ? sheet === panel : panels[panel])
  }
  function toggle(panel: Panel) {
    if (compact) setSheet(sheet === panel ? undefined : panel)
    else setPanels({ ...panels, [panel]: !panels[panel] })
  }
  function resize(e: PointerEvent, which: Panel) {
    const handle = e.currentTarget
    if (e.type === 'pointerdown') {
      handle.setPointerCapture(e.pointerId)
      return
    }
    if (!handle.hasPointerCapture(e.pointerId)) return
    const left = (which === 'left') !== side
    const value = left ? e.clientX : innerWidth - e.clientX
    setWidths({
      ...widths,
      [which]: Math.min(innerWidth * 0.31, Math.max(which === 'left' ? 186 : 256, value)),
    })
  }
  function commit(next: Project) {
    try {
      const valid = validateProject({ ...next, updated: Date.now() })
      if (next.scene === p.scene) valid.scene = p.scene
      frameAt(valid, time)
      history.past = [...history.past.slice(-39), p]
      history.future = []
      persist(valid)
    } catch (e) {
      notify((e as Error).message)
    }
  }
  function change(patch: Partial<Project>) {
    clock.stop()
    const next = { ...p, ...patch }
    if (patch.duration !== undefined && p.keys.some((k) => k.time > patch.duration!)) {
      notify('Move or remove later keyframes before shortening the timeline.')
      return
    }
    // After the first key, presentation edits write a new key at the playhead.
    // Reconstruct all other tracked values from the sampled pose at this time.
    const tracked =
      patch.camera ||
      patch.annotation ||
      patch.appearance ||
      patch.objects ||
      patch.background ||
      patch.light !== undefined ||
      (patch.show && patch.show.labels !== current.show.labels)
    if (p.keys.length && tracked && !patch.keys) {
      const updated = { ...current, ...patch }
      if (patch.objects) {
        const ids = new Set(patch.objects.map((o) => o.id))
        updated.keys = p.keys.map((k) => ({
          ...k,
          poses: Object.fromEntries(Object.entries(k.poses).filter(([id]) => ids.has(id))),
        }))
      }
      next.keys = upsertKey(updated, time)
    }
    if (patch.keys && !patch.keys.length) {
      Object.assign(next, current, { keys: [] })
    }
    commit(next)
  }
  function undo(redo = false) {
    clock.stop()
    const take = redo ? history.future : history.past
    const target = take.pop()
    if (!target) return
    ;(redo ? history.past : history.future).push(p)
    persist({ ...target, updated: Date.now() })
  }
  function pick(id: string, inspect = false) {
    select(id)
    if (inspect) {
      if (compact) setSheet('right')
      else setPanels({ ...panels, right: true })
      inspector.current?.scrollTo(0, 0)
    }
  }
  function add(object: ManualObject) {
    if (current.objects.length >= (p.version === 2 ? 160 : 50)) {
      notify('The scene has reached its visual object limit.')
      return
    }
    change({ objects: [...current.objects, object], fbd: '' })
    pick(object.id)
    if (compact) setSheet(undefined)
  }
  function descendants(id: string) {
    const ids = new Set([id])
    for (let i=0;i<8;i++) for (const o of current.objects) if (o.parentId && ids.has(o.parentId)) ids.add(o.id)
    return ids
  }
  function duplicate() {
    if (!item) return
    const ids = descendants(item.id)
    const replacements = new Map([...ids].map(id => [id, 'obj-' + crypto.randomUUID()]))
    const copies = current.objects.filter(o=>ids.has(o.id)).map(o=>({
      ...o,
      id: replacements.get(o.id)!,
      ...(o.parentId ? {parentId: replacements.get(o.parentId) ?? o.parentId} : {}),
      ...(o.id === item.id ? {name:o.name.slice(0,73)+' (copy)', position:[Math.min(100,o.position[0]+.8),o.position[1],o.position[2]] as ManualObject['position']} : {}),
    }))
    change({objects:[...current.objects,...copies],fbd:''})
    pick(replacements.get(item.id)!)
  }
  function remove() {
    if (!item) return
    const ids = descendants(item.id)
    change({ objects: current.objects.filter((o) => !ids.has(o.id)) })
    select('')
  }
  function apply(result: Project) {
    clock.stop()
    if (result.id !== p.id) {
      if (!p.scene && !p.objects.length && !p.keys.length && !p.composition?.experiments.length) {
        commit({
          ...result,
          id: p.id,
          reference: p.reference,
          mode: p.mode,
          title: p.title === 'Untitled scene' ? result.title : p.title,
        })
        select(result.scene?.entities[0]?.id ?? result.composition?.experiments[0]?.id ?? result.objects[0]?.id ?? '')
      } else {
        open(result)
        notify('New project created. Your previous scene is in My Projects.')
      }
      return
    }
    if (result.version === 2 || p.version === 2) {
      commit(result)
      const added = result.objects.find((o) => !p.objects.some((old) => old.id === o.id))
      const experiment = result.composition?.experiments.find(e => !p.composition?.experiments.some(old => old.id === e.id))
      if (added || experiment) select(added?.id ?? experiment!.id)
      return
    }
    if (result.objects.length !== p.objects.length) add(result.objects[result.objects.length - 1])
    else if (result.objects !== current.objects) change({ objects: result.objects })
    else
      change({
        scene: result.scene,
        show: result.show,
        fbd: result.fbd,
        ...(result.camera !== current.camera ? { camera: result.camera } : {}),
      })
  }
  function reset() {
    if (
      !confirm(
        'Reset this scene to its starting model and remove visual objects and keyframes? You can undo this change.',
      )
    )
      return
    const next = newProject(p.scene ? makeScene(p.scene.model) : null)
    clock.seek(0)
    select(next.scene?.entities[0]?.id ?? '')
    commit({ ...next, id: p.id, title: p.title, mode: p.mode, export: p.export })
  }
  function camera(patch: Partial<Project['camera']>) {
    change({ camera: { ...current.camera, ...patch } })
  }
  function zoom(factor: number) {
    camera({ zoom: Math.min(8, Math.max(0.15, current.camera.zoom * factor)) })
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await assembly.current?.requestFullscreen()
    } catch {
      focusMode(true)
      notify('Fullscreen unavailable. Focus mode is open.')
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (exporting || (e.target as Element)?.closest?.('dialog') || e.defaultPrevented || e.altKey) return
      if (e.key === 'Escape') {
        if (menu) showMenu(false)
        else if (sheet) setSheet(undefined)
        else focusMode(false)
        return
      }
      if ((e.target as HTMLElement).matches('input,textarea,select,[contenteditable]')) return
      const key = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey) {
        if (key === 'z') undo(e.shiftKey)
        else if (key === 'y') undo(true)
        else if (key === 'd' && item) duplicate()
        else return
      } else if (key === ' ' && !(e.target as HTMLElement).closest('button,a,summary')) clock.toggle()
      else if (key === 'arrowright' || key === 'arrowleft') clock.step(key === 'arrowright' ? 1 : -1)
      else if (key === 'f') focusMode(!focus)
      else if ((key === 'delete' || key === 'backspace') && item) remove()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const sheetEvents = {
    onPointerDown: (e: PointerEvent) => {
      if (!compact || (e.target as Element).closest('button')) return
      e.currentTarget.setPointerCapture(e.pointerId)
      drawerRef.current = e.clientY
    },
    onPointerUp: (e: PointerEvent) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId) && e.clientY - drawerRef.current > 45)
        setSheet(undefined)
    },
  }
  return (
    <div
      className={'studio' + (focus ? ' focused' : '') + (side ? ' swapped' : '')}
      ref={assembly}
      style={{ '--left-width': widths.left + 'px', '--right-width': widths.right + 'px' } as CSSProperties}
    >
      {!focus && (
        <header className="editor-top">
          <a className="icon" aria-label="Back to Home" title="Home" href="#home">
            <ArrowLeft />
          </a>
          <div className="project-name">
            <input
              aria-label="Project title"
              key={p.title}
              defaultValue={p.title}
              maxLength={120}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') e.currentTarget.value = p.title
              }}
              onBlur={(e) => {
                const title = e.target.value.trim()
                if (title && title !== p.title) change({ title })
                else e.target.value = p.title
              }}
            />
            <small>{status}</small>
          </div>
          <button
            className="icon"
            aria-label="Project menu"
            title="Project menu"
            aria-expanded={menu}
            onClick={() => showMenu(!menu)}
          >
            <ChevronDown />
          </button>
          {menu && (
            <>
              <button className="scrim" aria-label="Dismiss menu" onClick={() => showMenu(false)} />
              <div className="editor-menu" onClick={() => showMenu(false)}>
                <a href="#projects">My Projects</a>
                <a href="#explore">Explore</a>
                <a href="#settings">Settings & shortcuts</a>
                <button onClick={() => open(duplicateProject(p))}>
                  <Copy /> Duplicate project
                </button>
                <button onClick={() => downloadProject(p)}>
                  <FileJson /> Download project JSON
                </button>
                <button onClick={reset}>
                  <RotateCcw /> Reset scene
                </button>
                {!compact && (
                  <button onClick={() => swap(!side)}>
                    <PanelLeft /> Swap panel docks
                  </button>
                )}
                <button onClick={fullscreen}>
                  <Fullscreen /> {full ? 'Leave fullscreen' : 'Fullscreen'}
                </button>
              </div>
            </>
          )}
          <div className="mid-tools">
            <button
              className="icon"
              aria-label="Undo"
              title="Undo"
              disabled={!history.past.length}
              onClick={() => undo()}
            >
              <Undo2 />
            </button>
            <button
              className="icon"
              aria-label="Redo"
              title="Redo"
              disabled={!history.future.length}
              onClick={() => undo(true)}
            >
              <Redo2 />
            </button>
            <select
              aria-label="Workspace mode"
              value={p.mode}
              onChange={(e) => change({ mode: e.target.value as Project['mode'] })}
            >
              <option>Educator</option>
              <option>Creator</option>
              <option>Research</option>
            </select>
          </div>
          <div className="top-actions">
            <button
              className="icon"
              aria-label="Focus mode"
              title="Focus mode (F)"
              onClick={() => focusMode(true)}
            >
              <Focus />
            </button>
            <button
              className="icon wide-only"
              aria-label={full ? 'Leave fullscreen' : 'Fullscreen'}
              title="Fullscreen"
              onClick={fullscreen}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button
              className="export-button"
              onClick={() => {
                clock.stop()
                showExport(true)
              }}
            >
              <Download /> Export
            </button>
          </div>
        </header>
      )}
      <div className="editor-main">
        {sheet && compact && !focus && (
          <button className="scrim" aria-label="Dismiss panel" onClick={() => setSheet(undefined)} />
        )}
        <aside className="dock hierarchy" hidden={!panelOpen('left')} aria-label="Scene hierarchy">
          <header {...sheetEvents}>
            <Layers3 />
            Scene
            <button aria-label="Close scene panel" className="icon" onClick={() => toggle('left')}>
              <X />
            </button>
          </header>
          <div className="dock-body">
            {p.scene && (
              <>
                <h3>{modelFor(p.scene.model).name}</h3>
                {p.scene.entities.map((e) => (
                  <button
                    key={e.id}
                    className="layer"
                    aria-pressed={selected === e.id}
                    onClick={() => pick(e.id, true)}
                  >
                    <Orbit />
                    {e.label}
                  </button>
                ))}
                {p.scene.relationships.map((r) => (
                  <p className="relation" key={r.id}>
                    {r.from} → {r.to} · {r.kind}
                  </p>
                ))}
              </>
            )}
            {p.composition?.experiments.map(e => (
              <div key={e.id}>
                <h3>{e.label} · {modelFor(e.scene.model).name}</h3>
                <button className="layer" aria-pressed={selected === e.id} onClick={() => pick(e.id,true)}><Orbit /> Parameters & results</button>
                {e.scene.entities.map(entity => (
                  <button key={entity.id} className="layer" aria-pressed={selected === e.id+'-'+entity.id} onClick={() => pick(e.id+'-'+entity.id,true)}>
                    <Orbit /> {e.names?.[entity.id] ?? entity.label}
                  </button>
                ))}
              </div>
            ))}
            <h3>Visual objects</h3>
            {p.objects.map((o) => (
              <button
                key={o.id}
                className="layer"
                style={{paddingLeft: o.parentId ? 22 : undefined}}
                aria-pressed={selected === o.id}
                onClick={() => pick(o.id, true)}
              >
                <span style={{ background: o.color }} />
                {o.name}
              </button>
            ))}
            <div className="shape-list">
              {shapes.map(([shape, name, Icon]) => (
                <button
                  key={shape}
                  aria-label={'Add ' + name}
                  onClick={() => add(createObject(shape, p.objects.length))}
                >
                  <Icon />
                  {name}
                  <Plus size={13} />
                </button>
              ))}
            </div>
            {item && (
              <div className="object-actions">
                <button onClick={duplicate}>
                  <Copy />
                  Duplicate
                </button>
                <button onClick={remove}>
                  <Trash2 />
                  Delete
                </button>
              </div>
            )}
            <h3>Composition</h3>
            <button
              className="layer"
              aria-pressed={selected === '$camera'}
              onClick={() => pick('$camera', true)}
            >
              <Camera /> Camera
            </button>
            <button
              className="layer"
              aria-pressed={selected === '$annotation'}
              onClick={() => pick('$annotation', true)}
            >
              <Type /> Annotation
            </button>
            <button className="layer" onClick={() => reference.current?.click()}>
              <ImagePlus /> {p.reference ? 'Replace' : 'Add'} reference
            </button>
            <input
              ref={reference}
              hidden
              type="file"
              aria-label="Reference image"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file)
                  loadReference(file)
                    .then((reference) => {
                      change({ reference })
                      showImage(true)
                      setSheet(undefined)
                    })
                    .catch((e) => notify(e.message))
              }}
            />
            {p.reference && (
              <div className="object-actions">
                <button onClick={() => showImage(!image)}>
                  {image ? <EyeOff /> : <Eye />} {image ? 'Hide' : 'Show'}
                </button>
                <button onClick={() => change({ reference: '' })}>
                  <Trash2 /> Remove
                </button>
              </div>
            )}
            <p className="relation">
              {p.scene || p.composition?.experiments.length
                ? 'Computed experiments · visual objects are illustrative.'
                : 'Conceptual scene · editable visual geometry.'}{' '}
              References are guides only.
            </p>
          </div>
          <div
            className="resize"
            onPointerDown={(e) => resize(e, 'left')}
            onPointerMove={(e) => resize(e, 'left')}
          />
        </aside>
        <main className="stage">
          {!focus && (
            <div className="viewport-tools">
              <button
                className="icon"
                title="Scene hierarchy"
                aria-label="Scene hierarchy"
                aria-pressed={panelOpen('left')}
                onClick={() => toggle('left')}
              >
                <PanelLeft />
              </button>
              <div className="tool-scroll">
                {tools
                  .filter(([name]) => name === 'Pan' || item || !p.scene || !compact)
                  .map(([name, Icon]) => (
                    <button
                      key={name}
                      className="icon"
                      title={name + (name === 'Pan' ? ' camera' : ' visual object')}
                      aria-label={name}
                      aria-pressed={tool === name}
                      onClick={() => setTool(name)}
                    >
                      <Icon />
                    </button>
                  ))}
                <span className="separator" />
                <button className="icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(0.8)}>
                  <Minus />
                </button>
                <button
                  className="icon"
                  aria-label="Reset camera"
                  title="Reset camera"
                  onClick={() => camera(defaultCamera)}
                >
                  <Expand />
                </button>
                <button className="icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.25)}>
                  <Plus />
                </button>
                <button
                  className="icon"
                  aria-label={'Switch to ' + (current.camera.view === '3D' ? '2D' : '3D')}
                  onClick={() => camera({ view: current.camera.view === '3D' ? '2D' : '3D' })}
                >
                  {current.camera.view}
                </button>
                {(canIsolate || p.fbd) && (
                  <button
                    className="icon fbd"
                    title="Free-body diagram"
                    disabled={!entity && !p.fbd}
                    aria-pressed={!!p.fbd}
                    onClick={() => change({ fbd: p.fbd ? '' : selected })}
                  >
                    {p.fbd ? 'Scene' : 'FBD'}
                  </button>
                )}
              </div>
              <button
                className="icon"
                title="Inspector"
                aria-label="Inspector"
                aria-pressed={panelOpen('right')}
                onClick={() => toggle('right')}
              >
                <PanelRight />
              </button>
            </div>
          )}
          <div className="surface">
            <Stage
              project={p}
              current={current}
              selected={focus ? '' : selected}
              time={time}
              tool={tool}
              quality={quality}
              stop={clock.stop}
              select={pick}
              change={change}
            />
            {!focus && p.reference && image && (
              <button className="reference" onClick={() => showImage(false)} title="Hide image reference">
                <img alt="Image reference" src={p.reference} />
                <span>
                  Reference <X size={14} />
                </span>
              </button>
            )}
            {!focus && !p.scene && !p.objects.length && !p.composition?.experiments.length && (
              <div className="empty-scene">
                <Box size={40} />
                <strong>Add a shape to begin</strong>
                <button className="pill primary" onClick={() => add(createObject('box', 0))}>
                  Add a box
                </button>
              </div>
            )}
            {focus && (
              <button
                className="circle exit-focus"
                aria-label="Exit focus mode"
                onClick={() => focusMode(false)}
              >
                <Minimize2 />
              </button>
            )}
          </div>
          {!focus && <Composer time={time} project={p.version === 2 ? p : current} selected={selected} apply={apply} />}
          <Timeline clock={clock} current={current} change={change} focus={focus} />
        </main>
        <aside className="dock properties" hidden={!panelOpen('right')} aria-label="Inspector panel">
          <header {...sheetEvents}>
            <Move3D /> Inspector{' '}
            <button aria-label="Close inspector" className="icon" onClick={() => toggle('right')}>
              <X />
            </button>
          </header>
          <section ref={inspector} className="dock-body">
            <Inspector project={current} time={time} selected={selected} change={change} notify={notify} />
          </section>
          <div
            className="resize"
            onPointerDown={(e) => resize(e, 'right')}
            onPointerMove={(e) => resize(e, 'right')}
          />
        </aside>
      </div>
      {exporting && (
        <Suspense
          fallback={
            <div className="toast" role="status">
              Loading encoders…
            </div>
          }
        >
          <Export
            project={p}
            website={website}
            time={time}
            onSettings={(settings) => change({ export: settings })}
            onClose={() => showExport(false)}
          />
        </Suspense>
      )}
    </div>
  )
}
