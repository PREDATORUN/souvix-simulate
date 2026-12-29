import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowRightLeft,
  BookOpen,
  Camera,
  ChartSpline,
  ChevronDown,
  DraftingCompass,
  Palette,
  SlidersHorizontal,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { evaluate, modelFor } from './science'
import { experimentFrame, experimentTime, type Experiment } from './composition'
import { fmt, type Frame, type Metric, type ScienceScene } from './types'
import { frameAt, modelTime, styles, type Project } from './project'
import './inspector.css'

type Props = {
  project: Project
  time: number
  selected: string
  change: (patch: Partial<Project>) => void
  notify: (message: string) => void
}
type Manual = Project['objects'][number]
type Finish = Pick<Manual, 'color' | 'material'>

function Section({
  title,
  icon: Icon,
  children,
  expanded = true,
}: {
  title: string
  icon?: LucideIcon
  children: ReactNode
  expanded?: boolean
}) {
  return (
    <details className="si-section" open={expanded}>
      <summary>
        {Icon && <Icon size={16} />} {title} <ChevronDown size={14} />
      </summary>
      <div className="si-content">{children}</div>
    </details>
  )
}

// Keep incomplete decimal/exponent edits local. Commit exactly once, so Undo
// takes the user back to the previous physical value in a single action.
function NumberField({
  label,
  value,
  unit,
  min,
  max,
  set,
  notify,
  axis,
}: {
  label: string
  value: number | null
  unit?: string
  min?: number
  max?: number
  set: (value: number) => void
  notify: Props['notify']
  axis?: string
}) {
  const [draft, setDraft] = useState<string>()
  useEffect(() => setDraft(undefined), [value])
  return (
    <label className={axis ? 'si-axis' : 'si-field'}>
      <span>{axis || label}</span>
      <span className="si-number">
        <input
          type="number"
          step="any"
          min={min}
          max={max}
          aria-label={label}
          value={draft ?? (value === null ? '' : Number(value.toPrecision(10)))}
          placeholder="Unknown"
          onChange={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.stopPropagation()
              setDraft(undefined)
            }
          }}
          onBlur={(e) => {
            if (draft === undefined) return
            setDraft(undefined)
            const n = e.currentTarget.valueAsNumber
            if (!Number.isFinite(n)) return notify('Enter a number for ' + label + '.')
            if (min !== undefined && n < min)
              return notify(label + ' must be at least ' + min + ' ' + (unit ?? ''))
            if (max !== undefined && n > max)
              return notify(label + ' must be at most ' + max + ' ' + (unit ?? ''))
            if (n !== value) set(n)
          }}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  )
}

function TextField({
  label,
  value,
  max,
  set,
  multiline,
}: {
  label: string
  value: string
  max: number
  set: (value: string) => void
  multiline?: boolean
}) {
  const [draft, setDraft] = useState<string>()
  useEffect(() => setDraft(undefined), [value])
  const props = {
    'aria-label': label,
    maxLength: max,
    value: draft ?? value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(e.currentTarget.value),
    onBlur() {
      const text = draft?.trim()
      setDraft(undefined)
      if (text !== undefined && text !== value && (multiline || text)) set(text)
    },
    onKeyDown(e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
      if (e.key === 'Enter') e.currentTarget.blur()
      if (e.key === 'Escape') {
        e.stopPropagation()
        setDraft(undefined)
      }
    },
  }
  return (
    <label className="si-stack">
      {label}
      {multiline ? <textarea {...props} rows={2} placeholder="Add a caption…" /> : <input {...props} />}
    </label>
  )
}

function Color({ label, color, set }: { label: string; color: string; set: (color: string) => void }) {
  return (
    <label className="si-field">
      {label}
      <span className="si-swatch">
        <input type="color" aria-label={label} value={color} onChange={(e) => set(e.target.value)} />
        {color.toUpperCase()}
      </span>
    </label>
  )
}

function Surface({ value, set }: { value: Finish; set: (value: Finish) => void }) {
  return (
    <>
      <Color label="Color" color={value.color} set={(color) => set({ ...value, color })} />
      <label className="si-field">
        Material
        <select
          value={value.material}
          onChange={(e) => set({ ...value, material: e.target.value as Finish['material'] })}
        >
          <option value="matte">Matte</option>
          <option value="metal">Metal</option>
          <option value="glass">Glass</option>
        </select>
      </label>
    </>
  )
}

function ManualProperties({ item, project, change, notify }: Props & { item: Manual }) {
  function update(patch: Partial<Manual>) {
    change({ objects: project.objects.map((o) => (o.id === item.id ? { ...o, ...patch } : o)) })
  }
  return (
    <>
      <Section title="Visual object" icon={DraftingCompass}>
        <TextField label="Object name" max={80} value={item.name} set={(name) => update({ name })} />
        <Surface value={{ color: item.color, material: item.material }} set={update} />
        {item.geometry && <p>{item.geometry.kind === 'primitive' ? item.geometry.shape : item.geometry.kind}{item.parentId ? ' · Local transform within parent' : ''}</p>}
        {project.version===2 && item.geometry?.kind!=='group' && <>
          <label className="si-field">Texture<select aria-label="Texture" value={item.texture??''} onChange={e=>update({texture:(e.target.value||undefined) as Manual['texture']})}>
            <option value="">Solid</option><option value="checker">Checker</option><option value="stripes">Stripes</option><option value="marble">Marble</option>
          </select></label>
          <NumberField label="Opacity" value={item.opacity??1} min={.05} max={1} notify={notify} set={opacity=>update({opacity})}/>
          {item.geometry?.kind==='text' && <TextField label="Text content" max={160} value={item.geometry.text} set={text=>update({geometry:{kind:'text',text}})}/>}
        </>}
      </Section>
      <Section title="Transform">
        {(['position', 'rotation', 'scale'] as const).map((key) => {
          const name = { position: 'Position', rotation: 'Rotation', scale: 'Scale' }[key]
          return (
            <fieldset key={key} className="si-triple">
              <legend>
                {name}
                {key === 'rotation' && ' (°)'}
              </legend>
              {['X', 'Y', 'Z'].map((axis, i) => (
                <NumberField
                  key={axis}
                  label={name + ' ' + axis}
                  axis={axis}
                  value={item[key][i]}
                  notify={notify}
                  set={(value) => {
                    const vector = [...item[key]]
                    vector[i] = value
                    update({ [key]: vector })
                  }}
                />
              ))}
            </fieldset>
          )
        })}
        <p>Visual objects use scene coordinates and have no effect on the solver.</p>
      </Section>
    </>
  )
}

function Parameters({ scene, selected, change, notify }: Props & { scene: ScienceScene }) {
  const def = modelFor(scene.model)
  const entity = scene.entities.find((e) => e.id === selected)
  const ordered = def.parameters.filter(({ key }) =>
    scene.model !== 'gears' || !key.startsWith('teeth') || Number(key.slice(5)) <= scene.parameters.count,
  ).sort(
    (a, b) => Number(!!entity?.parameters.includes(b.key)) - Number(!!entity?.parameters.includes(a.key)),
  )
  const update = (patch: Partial<ScienceScene>) => change({ scene: { ...scene, ...patch } })
  return (
    <Section title="Parameters" icon={SlidersHorizontal}>
      {ordered.map((param) => {
        const value = scene.parameters[param.key]
        const set = (n: number) => update({ parameters: { ...scene.parameters, [param.key]: n } })
        return param.options ? (
          <label key={param.key} className="si-stack">
            {param.label}
            <select value={value ?? ''} onChange={(e) => set(Number(e.target.value))}>
              {value === null && (
                <option disabled value="">
                  Unknown
                </option>
              )}
              {param.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <NumberField
            key={param.key}
            label={param.label}
            value={value}
            unit={param.unit}
            min={param.min}
            max={param.max}
            notify={notify}
            set={set}
          />
        )
      })}
      {!ordered.length && <p>{def.summary}</p>}
    </Section>
  )
}

const layerNames = {
  grid: 'Grid',
  axes: 'Axes',
  labels: 'Labels',
  vectors: 'Vectors',
  trails: 'Trails',
  graph: 'Graph',
  equations: 'Equations',
}

function Composition({ project, change, notify, selected, frame }: Props & { frame: Frame }) {
  const { camera, annotation, style, show, scene } = project
  const glyph = frame.objects.find((object) => object.entity === selected)
  const paint = scene?.entities.find((e) => e.id === selected && glyph)
  const modify = (patch: Partial<Project['camera']>) => change({ camera: { ...camera, ...patch } })
  const caption = (patch: Partial<Project['annotation']>) =>
    change({ annotation: { ...annotation, ...patch } })
  const degrees = (angle: number) => Number(((angle * 180) / Math.PI).toFixed(4))
  const cameraControls = (
    <Section title="Camera" icon={Camera} key="camera">
      <label className="si-field">
        Projection
        <select value={camera.view} onChange={(e) => modify({ view: e.target.value as typeof camera.view })}>
          <option value="3D">Perspective</option>
          <option value="2D">Orthographic</option>
        </select>
      </label>
      <NumberField
        label="Zoom"
        unit="×"
        value={camera.zoom}
        min={0.15}
        max={8}
        set={(zoom) => modify({ zoom })}
        notify={notify}
      />
      {camera.view === '3D' && (
        <>
          <NumberField
            label="Yaw"
            unit="°"
            value={degrees(camera.yaw)}
            set={(n) => modify({ yaw: (n * Math.PI) / 180 })}
            notify={notify}
          />
          <NumberField
            label="Pitch"
            unit="°"
            value={degrees(camera.pitch)}
            min={-85.9437}
            max={85.9437}
            set={(n) => modify({ pitch: (n * Math.PI) / 180 })}
            notify={notify}
          />
        </>
      )}
      <NumberField
        label="Pan X"
        value={camera.x}
        min={-100}
        max={100}
        set={(x) => modify({ x })}
        notify={notify}
      />
      <NumberField
        label="Pan Y"
        value={camera.y}
        min={-100}
        max={100}
        set={(y) => modify({ y })}
        notify={notify}
      />
    </Section>
  )
  const noteControls = (
    <Section title="Annotation" icon={Type} key="annotation">
      <TextField
        label="Caption"
        value={annotation.text}
        max={160}
        set={(text) => caption({ text })}
        multiline
      />
      <Color label="Text color" color={annotation.color} set={(color) => caption({ color })} />
      <NumberField
        label="From left"
        value={Number((annotation.x * 100).toFixed(3))}
        unit="%"
        min={0}
        max={100}
        notify={notify}
        set={(n) => caption({ x: n / 100 })}
      />
      <NumberField
        label="From top"
        value={Number((annotation.y * 100).toFixed(3))}
        unit="%"
        min={0}
        max={100}
        notify={notify}
        set={(n) => caption({ y: n / 100 })}
      />
    </Section>
  )
  return (
    <>
      {selected === '$annotation' && noteControls}
      {selected === '$camera' && cameraControls}
      {paint && glyph && (
        <Section title={paint.label} icon={Palette}>
          <Surface
            value={project.appearance[selected] ?? { color: glyph.color, material: 'matte' }}
            set={(value) => change({ appearance: { ...project.appearance, [selected]: value } })}
          />
          {project.appearance[selected] && (
            <button
              className="si-action"
              onClick={() => {
                const appearance = { ...project.appearance }
                delete appearance[selected]
                change({ appearance })
              }}
            >
              Restore model colors
            </button>
          )}
        </Section>
      )}
      <Section title="Scene style" icon={Palette}>
        <label className="si-field">
          Preset
          <select
            value={style}
            onChange={(e) => {
              const next = e.target.value as Project['style']
              change({ style: next, background: styles[next] })
            }}
          >
            {Object.keys(styles).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <Color label="Background" color={project.background} set={(background) => change({ background })} />
        <NumberField
          label="Light intensity"
          value={Number((100 * project.light).toFixed(2))}
          unit="%"
          min={0}
          max={200}
          notify={notify}
          set={(n) => change({ light: n / 100 })}
        />
      </Section>
      <Section title="Layers">
        <div className="si-layers">
          {(Object.keys(show) as (keyof Project['show'])[]).map((k) => {
            if (!scene && !['grid', 'axes', 'labels'].includes(k)) return null
            if (k === 'vectors' && !frame.vectors.length) return null
            if (k === 'trails' && scene && !modelFor(scene.model).dynamic) return null
            return (
              <label className="si-toggle" key={k}>
                <input
                  type="checkbox"
                  checked={show[k]}
                  onChange={() => change({ show: { ...show, [k]: !show[k] } })}
                />
                {layerNames[k]}
              </label>
            )
          })}
        </div>
      </Section>
      {selected !== '$camera' && cameraControls}
      {selected !== '$annotation' && noteControls}
    </>
  )
}

type Plot = NonNullable<Frame['plot']>

// Axes here come from the registered model. Values are original samples, not
// rounded strings from the on-screen readouts.
function saveSamples(plot: Plot) {
  const quote = (text: string) => '"' + text.replace(/"/g, '""') + '"'
  const csv = [
    [quote(plot.xLabel), quote(plot.yLabel)].join(','),
    ...plot.points.map(([x, y]) => [x, y].join(',')),
  ].join('\r\n')
  const link = document.createElement('a')
  link.download = 'souvix-measurements.csv'
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Curve({ plot, cursor }: { plot: Plot; cursor?: number }) {
  const [pinned, pin] = useState<number>()
  const { points, xLabel, yLabel } = plot
  const values = points.flatMap(([, y]) => (y == null ? [] : [y]))
  if (!values.length) return <p>No numerical samples in this interval.</p>
  const xs = points.map((p) => p[0])
  const lo = Math.min(...xs),
    hi = Math.max(...xs)
  const low = Math.min(...values),
    high = Math.max(...values)
  const nearest = (x: number) =>
    xs.reduce((best, value, i) => (Math.abs(x - value) < Math.abs(x - xs[best]) ? i : best), 0)
  const sx = (x: number) => (hi === lo ? 120 : 8 + (224 * (x - lo)) / (hi - lo))
  const sy = (y: number) => (high === low ? 54 : 99 - (90 * (y - low)) / (high - low))
  const selected = Math.min(points.length - 1, pinned ?? nearest(cursor ?? lo))
  const [x, y] = points[selected]
  const path = points
    .map(([px, py], i) =>
      py == null
        ? ''
        : (points[i - 1]?.[1] == null ? 'M' : 'L') + sx(px).toFixed(2) + ' ' + sy(py).toFixed(2),
    )
    .join(' ')
  return (
    <figure className="si-graph">
      <figcaption>
        {yLabel} · {fmt(low)} – {fmt(high)}
      </figcaption>
      <svg
        role="img"
        viewBox="0 0 240 108"
        aria-label={plot.label}
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          pin(nearest(lo + ((hi - lo) * (((e.clientX - rect.left) * 240) / rect.width - 8)) / 224))
        }}
      >
        <path d="M8 9H232 M8 54H232 M8 99H232" stroke="var(--line)" />
        <path d={path} fill="none" stroke="var(--purple)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={'M' + sx(x) + ' 4v100'} stroke="currentColor" strokeDasharray="3 3" opacity=".6" />
        {y !== null && (
          <circle cx={sx(x)} cy={sy(y)} r="4.5" fill="var(--purple)" stroke="var(--paper)" strokeWidth="2" />
        )}
      </svg>
      <div className="si-bounds">
        <span>{fmt(lo)}</span>
        <span>{xLabel}</span>
        <span>{fmt(hi)}</span>
      </div>
      <input
        type="range"
        aria-label="Inspect graph sample"
        min={0}
        max={points.length - 1}
        value={selected}
        onChange={(e) => pin(e.target.valueAsNumber)}
      />
      <output>
        {xLabel} = {fmt(x)}
        <br />
        {yLabel} = {fmt(y)}
      </output>
      <div className="si-actions">
        {cursor !== undefined && pinned !== undefined && (
          <button className="si-action" onClick={() => pin(undefined)}>
            Follow time
          </button>
        )}
        <button className="si-action" onClick={() => saveSamples(plot)}>
          Export CSV
        </button>
      </div>
    </figure>
  )
}

function Graph({ scene, frame, t, end, experiment }: { scene: ScienceScene; frame: Frame; t: number; end: number; experiment?:Experiment }) {
  const [chosen, choose] = useState('')
  const dynamic = modelFor(scene.model).dynamic
  const metric = frame.metrics.find((m) => m.key === chosen) ?? (frame.plot ? undefined : frame.metrics[0])
  const key = dynamic ? metric?.key : undefined
  // Memoize the full interval; changing the playhead moves only the cursor.
  const points = useMemo(
    () =>
      key === undefined
        ? undefined
        : Array.from({ length: 101 }, (_, i): [number, number | null] => {
            const seconds = (end * i) / 100
            const sample = (experiment ? experimentFrame(experiment,seconds) : evaluate(scene, seconds)).metrics.find((m) => m.key === key)
            return [seconds, sample?.value ?? null]
          }),
    [scene, end, key, experiment],
  )
  const plot =
    points && metric
      ? {
          label: metric.label + ' over time',
          xLabel: 'Time (s)',
          yLabel: metric.label + (metric.unit ? ' (' + metric.unit + ')' : ''),
          points,
        }
      : frame.plot
  if (!plot) return null
  return (
    <Section title="Graph" icon={ChartSpline}>
      {dynamic && frame.metrics.length > 0 && (
        <select aria-label="Graph quantity" value={key ?? ''} onChange={(e) => choose(e.target.value)}>
          {frame.plot && <option value="">{frame.plot.label}</option>}
          {frame.metrics.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label} {m.unit}
            </option>
          ))}
        </select>
      )}
      <Curve key={key ?? 'plot'} plot={plot} cursor={key ? t : undefined} />
    </Section>
  )
}

function Measurements({
  scene,
  frame,
  t,
  baseline,
  pin,
}: {
  scene: ScienceScene
  frame: Frame
  t: number
  baseline?: ScienceScene
  pin?: (scene?: ScienceScene) => void
}) {
  const previous = useMemo(() => baseline && evaluate(baseline, t), [baseline, t])
  const byKey = new Map(previous?.metrics.map((m) => [m.key, m]))
  const read = (metric?: Metric) => fmt(metric?.value)
  if (!frame.metrics.length) return null
  return (
    <Section title="Measurements" icon={pin ? ArrowRightLeft : ChartSpline}>
      {modelFor(scene.model).dynamic && <p>Model time · {fmt(t)} s</p>}
      {pin && (
        <button className="si-action" onClick={() => pin(baseline ? undefined : scene)}>
          {baseline ? 'Clear baseline' : 'Pin as baseline'}
        </button>
      )}
      {baseline && <p>Both runs use the same model time. Edit a parameter to compare their values.</p>}
      <table className="si-metrics">
        {baseline && (
          <thead>
            <tr>
              <th>Quantity</th>
              <th>Baseline</th>
              <th>Now</th>
            </tr>
          </thead>
        )}
        <tbody>
          {frame.metrics.map((m) => (
            <tr key={m.key}>
              <th scope="row">
                {m.label} {m.unit && <small>({m.unit})</small>}
              </th>
              {baseline && <td>{read(byKey.get(m.key))}</td>}
              <td>{read(m)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

function Guide({ scene, frame, experiment }: { scene: ScienceScene; frame: Frame; experiment?:Experiment }) {
  const def = modelFor(scene.model)
  return (
    <Section title="How it works" icon={BookOpen}>
      <ol className="si-guide">
        <li>
          <strong>Set up the model</strong>
          <p>{def.summary}</p>
          {scene.assumptions.map((text, i) => (
            <p key={i}>{experiment?.rate ? text.replace('One playback second represents 300 seconds.','One playback second represents '+fmt(experiment.rate)+' model seconds.') : text}</p>
          ))}
        </li>
        <li>
          <strong>Apply the equations</strong>
          {frame.equations.map((eq, i) => (
            <div key={i} className="si-equation">
              {eq.text}
            </div>
          ))}
          <p>{frame.description}</p>
        </li>
        <li>
          <strong>Check your prediction</strong>
          <p>{def.misconception}</p>
          {def.parameters.length > 0 && frame.metrics.length > 0 && (
            <p>
              Change {def.parameters[0].label.toLowerCase()} in Edit. What happens to{' '}
              {frame.metrics[0].label.toLowerCase()}?
            </p>
          )}
        </li>
      </ol>
    </Section>
  )
}

type Tab = 'Edit' | 'Look' | 'Study'
export default function Inspector(props: Props) {
  const { project, selected, time, change } = props
  const { scene, mode } = project
  const experiments = project.composition?.experiments ?? []
  const experiment = experiments.find(e=>e.id===selected || selected.startsWith(e.id+'-')) ?? (!scene && !project.objects.some(o=>o.id===selected) ? experiments[0] : undefined)
  const experimentResult = experiment && experimentFrame(experiment,time)
  const item = project.objects.find((o) => o.id === selected)
  const frame = useMemo(() => frameAt(project, time), [project, time])
  const [baseline, pin] = useState<ScienceScene>()
  const [tab, setTab] = useState<Tab>('Edit')
  const look =
    selected === '$camera' || selected === '$annotation' || (!item && !experiment && (mode === 'Creator' || !scene))
  useEffect(() => setTab(look ? 'Look' : 'Edit'), [selected, mode, project.id, scene?.model, look])
  useEffect(() => pin(undefined), [project.id, scene?.model])
  const tabs: Tab[] = scene || experiment ? ['Edit', 'Look', 'Study'] : item ? ['Edit', 'Look'] : ['Look']
  const active = tabs.includes(tab) ? tab : tabs[0]
  const t = modelTime(project, time)
  const solver = scene && modelFor(scene.model)
  const horizon = solver && solver.duration / (solver.rate ?? 1)
  const compare = mode === 'Research'
  const metrics = scene && (
    <Measurements
      scene={scene}
      frame={frame}
      t={t}
      baseline={compare && baseline?.model === scene.model ? baseline : undefined}
      pin={compare ? pin : undefined}
    />
  )
  return (
    <div className="sim-inspector">
      {tabs.length > 1 && (
        <div role="group" aria-label="Inspector sections" className="si-tabs">
          {tabs.map((label) => (
            <button key={label} aria-pressed={active === label} onClick={() => setTab(label)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div key={selected + active + scene?.model} className="si-body">
        {solver?.dynamic && horizon && project.duration > horizon && (
          <p className="si-note">
            After {horizon} s of playback, the model holds its final state. Visual keys still play.
          </p>
        )}
        {project.composition?.notes.map((note,i)=><p className="si-note" key={'composition-'+i}>{note}</p>)}
        {frame.notes.map((note, i) => (
          <p className="si-note" key={i}>
            {note}
          </p>
        ))}
        {experiments.length > 1 && (
          <Section title="Experiment comparison" icon={ArrowRightLeft}>
            <table className="si-metrics"><tbody>
              {experiments.map(e=>{
                const f=experimentFrame(e,time)
                const m=f.metrics.find(m=>m.key===(e.scene.model==='pendulum'?'period':e.scene.model==='projectile'?'range':e.scene.model==='wave'?'lambda':f.metrics[0]?.key))
                return m && <tr key={e.id}><th>{e.label} · {m.label} ({m.unit})</th><td>{fmt(m.value)}</td></tr>
              })}
            </tbody></table>
          </Section>
        )}
        {active === 'Look' && <Composition {...props} frame={frame} />}
        {active === 'Edit' &&
          (item ? (
            <ManualProperties {...props} item={item} />
          ) : (
            experiment && experimentResult ? (
              <>
                <Section title={experiment.label} icon={SlidersHorizontal}><p>{modelFor(experiment.scene.model).name} · computed experiment</p></Section>
                <Parameters {...props} selected={selected.slice(experiment.id.length+1)} scene={experiment.scene} change={(patch) => {
                  if (!patch.scene || !project.composition) return
                  const edited = patch.scene
                  const waveCoupling = project.composition.coupling === 'wave-superposition'
                  change({composition:{...project.composition,experiments:experiments.map(e=>e.id===experiment.id ? {...e, scene:edited} : waveCoupling ? {...e,scene:{...e.scene,parameters:{...e.scene.parameters,speed:edited.parameters.speed}}} : e)}})
                }} />
                <Measurements scene={experiment.scene} frame={experimentResult} t={experimentTime(experiment,time)} />
              </>
            ) : scene && (
              <>
                <Parameters {...props} scene={scene} />
                {metrics}
              </>
            )
          ))}
        {active === 'Study' && experiment && experimentResult && (
          <>
            <Graph scene={experiment.scene} frame={experimentResult} t={time} end={project.duration} experiment={experiment} />
            <Guide scene={experiment.scene} frame={experimentResult} experiment={experiment} />
          </>
        )}
        {active === 'Study' && !experiment && scene && (
          <>
            <Graph scene={scene} frame={frame} t={t} end={modelTime(project, project.duration)} />
            <Guide scene={scene} frame={frame} />
            {metrics}
          </>
        )}
      </div>
    </div>
  )
}
