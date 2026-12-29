import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CopyPlus, Link2, Pause, Play, Search, X } from 'lucide-react'
import { makeScene, modelFor, studioModels, validateScientific } from './science'
import { newProject, type Project } from './project'
import { createRenderer } from './renderer'
import { assemblyDemo } from './assembly'
import { shareProject } from './storage'

type Open = { open: (p: Project) => void }
const paints = ['#dad6ff', '#c6e4ff', '#ffdfae', '#c8f3eb', '#fcd9ec']
function example(id: string) {
  if (id === 'assembly') return assemblyDemo()
  const p = newProject(makeScene(id))
  p.background = paints[studioModels.findIndex((m) => m.id === id) % paints.length]
  p.camera.zoom = 1.08
  p.show.labels = false
  p.show.grid = false
  p.show.vectors = false
  p.show.trails = true
  return p
}

function Preview({ project, live = false }: { project: Project; live?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const viewer=useRef<ReturnType<typeof createRenderer>|null>(null)
  const [play, setPlay] = useState(false)
  const [t, seek] = useState(0)
  useEffect(() => {
    const canvas = ref.current!
    const renderer = createRenderer(canvas)
    viewer.current=renderer
    let frame = 0,
      start = 0
    function tick(now: number) {
      if (!start) start = now
      if (live) {
        seek((old) => (old + (now - start) / 1000) % project.duration)
        start = now
      } else renderer.draw(project, ((now - start) / 1000) % project.duration)
      frame = requestAnimationFrame(tick)
    }
    function draw() {
      cancelAnimationFrame(frame)
      if (!live) renderer.draw(project, 0.15 * project.duration)
      if (play) frame = requestAnimationFrame(tick)
    }
    if (live) draw()
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) draw()
      else cancelAnimationFrame(frame)
    })
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      renderer.dispose()
      viewer.current=null
    }
  }, [project, play, live])
  useEffect(() => {
    if (live) {
      viewer.current?.draw(project,t)
    }
  }, [project, t, live,play])
  return (
    <>
      <canvas
        ref={ref}
        aria-label={project.title + ' preview'}
        width={live ? 900 : 520}
        height={live ? 510 : 300}
        onPointerEnter={() => {
          if (!live && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPlay(true)
        }}
        onPointerLeave={() => {
          if (!live) setPlay(false)
        }}
      />
      {live && (
        <div className="preview-control">
          <button
            className="circle"
            aria-label={play ? 'Pause preview' : 'Play preview'}
            onClick={() => setPlay(!play)}
          >
            {play ? <Pause /> : <Play />}
          </button>
          <input
            type="range"
            min={0}
            max={project.duration}
            step=".001"
            value={t}
            aria-label="Preview time"
            onChange={(e) => {
              seek(e.target.valueAsNumber)
              setPlay(false)
            }}
          />
          <span>{t.toFixed(2)} s</span>
        </div>
      )}
    </>
  )
}

function Demo({ id, open, close }: Open & { id: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const model = id === 'assembly' ? null : modelFor(id)
  const original = () => (model ? newProject(makeScene(id)) : assemblyDemo())
  const [p, set] = useState(original)
  const [link, setLink] = useState(''),
    [error, report] = useState('')
  const param = model?.parameters.find((a) => !a.options)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} className="demo" aria-label={p.title} onCancel={close}>
      <header>
        <h2>{p.title}</h2>
        <button className="circle" onClick={close} aria-label="Close preview">
          <X />
        </button>
      </header>
      <Preview project={p} live={model?.dynamic ?? true} />
      {param && (
        <label>
          {param.label} ({param.unit || 'value'})
          <input
            type="number"
            key={p.scene!.parameters[param.key]}
            step="any"
            min={param.min}
            max={param.max}
            defaultValue={p.scene!.parameters[param.key]}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              try {
                const scene = validateScientific({
                  ...p.scene!,
                  parameters: { ...p.scene!.parameters, [param.key]: e.target.valueAsNumber },
                })
                set({ ...p, scene })
                setLink('')
                report('')
              } catch (err) {
                report((err as Error).message)
                e.target.value = String(p.scene!.parameters[param.key])
              }
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {model ? (
        <>
          <p>{model.summary}</p>
          <a className="pill" href={'/simulations/'+model.id+'/'}>Open interactive page <ArrowUpRight size={16}/></a>
          <strong>Assumptions</strong>
          {model.assumptions.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </>
      ) : (
        <p>
          Play an exploded view of a flywheel, then watch the pieces fit back together. This manual animation
          uses six editable keyframes and no physics solver.
        </p>
      )}
      <footer>
        <button className="pill primary" onClick={() => open(original())}>
          Open in Studio <ArrowUpRight size={17} />
        </button>
        <button className="pill" onClick={() => open({ ...p, title: 'Remix · ' + p.title })}>
          <CopyPlus size={17} />
          Remix edits
        </button>
        <button
          className="pill"
          onClick={() =>
            shareProject(p)
              .then(setLink)
              .catch((e) => report(e.message))
          }
        >
          <Link2 size={17} />
          Share
        </button>
      </footer>
      {link && (
        <label>
          Copy this link
          <input
            aria-label="Example link"
            readOnly
            autoFocus
            onFocus={(e) => e.target.select()}
            value={link}
          />
        </label>
      )}
    </dialog>
  )
}
function Example({ id, show }: { id: string; show: () => void }) {
  const project = useMemo(() => example(id), [id])
  return (
    <button onClick={show} className="example">
      <Preview project={project} />
      <div>
        <small>{id === 'assembly' ? 'Animation' : modelFor(id).domain}</small>
        <strong>{project.title}</strong>
        <ArrowUpRight size={20} />
      </div>
    </button>
  )
}
export default function Explore({ open }: Open) {
  const [filter, setFilter] = useState('All'),
    [query, setQuery] = useState(''),
    [demo, setDemo] = useState('')
  const includeDemo =
    (filter === 'All' || filter === 'Animation') &&
    'flywheel assembly animation disassembly'.includes(query.trim().toLowerCase())
  const results = studioModels.filter(
    (m) =>
      (filter === 'All' || m.domain === filter) &&
      [m.name, m.id, m.summary].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <main className="page explore">
      <div className="explore-title">
        <h1>Explore</h1><a href="/simulations/" className="pill">Simulation library <ArrowUpRight size={16}/></a>
        <label>
          <Search size={18} />
          <input
            type="search"
            aria-label="Search experiments"
            placeholder="Search experiments"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="filters">
        {['All', ...new Set(studioModels.map((m) => m.domain)), 'Animation'].map((domain) => (
          <button
            key={domain}
            aria-pressed={filter === domain}
            onClick={() => setFilter(domain)}
            className="pill"
          >
            {domain}
          </button>
        ))}
      </div>
      <div className="examples">
        {includeDemo && <Example id="assembly" show={() => setDemo('assembly')} />}
        {results.map((m) => (
          <Example key={m.id} id={m.id} show={() => setDemo(m.id)} />
        ))}
      </div>
      {!includeDemo && !results.length && <p>No experiments match. Try another topic.</p>}
      {demo && <Demo id={demo} open={open} close={() => setDemo('')} />}
    </main>
  )
}
