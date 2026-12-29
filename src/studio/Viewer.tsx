import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Play, Pause, RotateCcw } from 'lucide-react'
import { createRenderer } from './renderer'
import { frameAt, newProject, validateProject, type Project } from './project'
import { makeScene, modelFor, studioModels } from './science'
import { fmt } from './types'
import { readShare, shareProject } from './storage'
import { usePlayback } from './Timeline'
import '@fontsource-variable/urbanist'
import './simulate.css'
import './viewer.css'

function Player({ initial }: { initial: Project }) {
  const [p, update] = useState(initial)
  const [message, report] = useState('')
  const clock = usePlayback(p.duration, p.export.fps)
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof createRenderer> | null>(null)
  const scene = p.scene ?? p.composition?.experiments[0]?.scene
  const def = scene && modelFor(scene.model)
  const param = def?.parameters.find((n) => !n.options)
  const frame = frameAt(p, clock.time)
  useEffect(() => {
    const target = canvas.current!
    try {
      renderer.current = createRenderer(target, true)
    } catch {
      report('The drawing surface is unavailable.')
    }
    return () => renderer.current?.dispose()
  }, [])
  useEffect(() => {
    try {
      renderer.current?.draw(p, clock.time)
    } catch {
      clock.stop()
      report('This device could not draw the scene.')
    }
  }, [p, clock.time])
  async function remix() {
    try {
      const url = new URL(await shareProject(p, true))
      url.pathname = '/'
      url.search = ''
      // A full navigation is needed when remixing an embedded view.
      location.assign(url.href)
    } catch (e) {
      report((e as Error).message)
    }
  }
  return (
    <main className="viewer">
      <header>
        <a href="/" target="_blank" rel="noopener">
          <img src="/mark.svg" alt="" />
          Souvix Simulate
        </a>
        <button className="pill primary" onClick={() => void remix()}>
          Remix <ArrowUpRight size={16} />
        </button>
      </header>
      <h1>{p.title}</h1>
      <canvas width="1280" height="720" aria-label="Interactive simulation" ref={canvas} />
      <section className="controls">
        <button className="circle" aria-label={clock.playing ? 'Pause' : 'Play'} onClick={clock.toggle}>
          {clock.playing ? <Pause /> : <Play />}
        </button>
        <input
          aria-label="Simulation time"
          type="range"
          min={0}
          step={0.001}
          max={p.duration}
          value={clock.time}
          onChange={(e) => clock.seek(e.target.valueAsNumber)}
        />
        <output>{clock.time.toFixed(2)} s</output>
        <button
          className="circle"
          aria-label="Reset viewer"
          onClick={() => {
            clock.seek(0)
            update(initial)
            report('')
          }}
        >
          <RotateCcw />
        </button>
      </section>
      {message && <p role="alert">{message}</p>}
      {param && scene && (
        <label>
          {param.label} {param.unit && '(' + param.unit + ')'}
          <input
            type="number"
            step="any"
            min={param.min}
            max={param.max}
            key={scene.parameters[param.key]}
            defaultValue={scene.parameters[param.key]}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              try {
                const changed = {
                  ...scene,
                  parameters: { ...scene.parameters, [param.key]: e.target.valueAsNumber },
                }
                const project = p.scene
                  ? { ...p, scene: changed }
                  : {
                      ...p,
                      composition: {
                        ...p.composition!,
                        experiments: p.composition!.experiments.map((v, i) =>
                          i === 0 ? { ...v, scene: changed } : v,
                        ),
                      },
                    }
                update(validateProject(project))
                report('')
              } catch (error) {
                report((error as Error).message)
                e.target.value = String(scene.parameters[param.key])
              }
            }}
          />
        </label>
      )}
      <div className="readings">
        {frame.metrics.slice(0, 6).map((m) => (
          <span key={m.key}>
            {m.label}{' '}
            <b>
              {fmt(m.value)} {m.unit}
            </b>
          </span>
        ))}
      </div>
      {def && (
        <>
          <h2>{def.domain}</h2>
          <p>{def.summary}</p>
        </>
      )}
      {frame.equations.map((e, i) => (
        <p className="equation" key={i}>
          {e.text}
        </p>
      ))}
      {[
        ...(p.scene?.assumptions ?? []),
        ...(p.composition?.experiments.flatMap((e) => e.scene.assumptions) ?? []),
        ...(p.composition?.notes ?? []),
      ].map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      {!p.scene && !p.composition?.experiments.length && <p>Visual illustration without a physics solver.</p>}
      <a className="pill" href="/simulations/">
        All simulations <ArrowUpRight size={16} />
      </a>
    </main>
  )
}
export default function Viewer() {
  const [p, set] = useState<Project>()
  const [error, report] = useState('')
  const [query, search] = useState('')
  const id = location.pathname.split('/')[2]
  const embedded = new URLSearchParams(location.search).has('viewer')
  useEffect(() => {
    if (embedded) {
      let active = true
      const load = () =>
        readShare(location.hash)
          .then((value) => {
            if (active) set(value)
          })
          .catch((e) => {
            if (active) report(e.message)
          })
      void load()
      window.addEventListener('hashchange', load)
      return () => {
        active = false
        window.removeEventListener('hashchange', load)
      }
    } else if (id) {
      try {
        set(newProject(makeScene(id)))
      } catch {
        report('This experiment is unavailable.')
      }
    }
  }, [id, embedded])
  if (error)
    return (
      <main className="page">
        <p role="alert">{error}</p>
        <a href="/">Open Studio</a>
      </main>
    )
  if (!embedded && !id)
    return (
      <main className="page catalog">
        <a className="pill" href="/">
          Souvix Simulate
        </a>
        <h1>Interactive simulations</h1>
        <input
          type="search"
          aria-label="Search library"
          placeholder="Search by topic or model"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {studioModels
          .filter((m) =>
            [m.name, m.summary, m.domain].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
          )
          .map((m) => (
            <a href={'/simulations/' + m.id + '/'} key={m.id}>
              <b>{m.name}</b>
              <p>{m.summary}</p>
            </a>
          ))}
      </main>
    )
  return p ? <Player initial={p} key={p.id} /> : <p role="status">Preparing simulation…</p>
}
