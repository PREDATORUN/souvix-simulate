import { Crosshair, Trash2, Copy, Pipette } from 'lucide-react'
import { useId, useState } from 'react'
import { TRANSFORM_LIMITS } from '../../core/scene'
import type { SceneObject, TransformKind } from '../../core/scene'
import type { SceneTools } from './useSceneTools'
import { objectKinds } from './object-kinds'

const axes = ['X', 'Y', 'Z'] as const
const fields: { key: TransformKind; label: string; unit?: string }[] = [
  { key: 'position', label: 'Position', unit: 'm' },
  { key: 'rotation', label: 'Rotation', unit: '°' },
  { key: 'scale', label: 'Scale' },
]
const degreesPerRadian = 180 / Math.PI
const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

interface AxisFieldProps {
  label: string
  axis: (typeof axes)[number]
  value: number
  minimum: number
  maximum: number
  onCommit: (value: number) => void
  onPreview: (value: number) => void
  onCancel: () => void
  step: number
}

function AxisField({ label, axis, value, minimum, maximum, onCommit, onPreview, onCancel, step }: AxisFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const errorId = useId()
  function commit() {
    if (draft === null) return

    const input = draft.trim()
    const number = decimal.test(input) ? Number(input) : NaN
    if (!Number.isFinite(number) || number < minimum || number > maximum) {
      setInvalid(true)
      return
    }

    onCommit(number)
    setDraft(null)
    setInvalid(false)
  }

  function scrub(event: React.PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    const handle = event.currentTarget
    handle.setPointerCapture(event.pointerId)
    let next = value
    handle.onpointermove = move => {
      next = Math.max(minimum, Math.min(maximum, Number((value + (move.clientX - event.clientX) * step).toFixed(4))))
      setDraft(null)
      setInvalid(false)
      onPreview(next)
    }
    handle.onlostpointercapture = () => {
      handle.onpointermove = null
      handle.onpointerup = null
      handle.onlostpointercapture = null
      onCancel()
    }
    handle.onpointerup = () => {
      if (next !== value) onCommit(next)
    }
  }

  return (
    <label className="axis-field" data-invalid={invalid}>
      <span className="axis-label" title="Drag horizontally to adjust" onPointerDown={scrub} data-axis={axis} aria-hidden="true">{axis}</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        title={`Range ${minimum} to ${maximum}`}
        value={draft ?? String(Number(value.toFixed(4)))}
        onChange={(event) => {
          setDraft(event.currentTarget.value)
          setInvalid(false)
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            setDraft(null)
            setInvalid(false)
          }
        }}
      />
      {invalid && (
        <span className="screen-reader-text" id={errorId} role="alert">
          Enter a number from {minimum} to {maximum}.
        </span>
      )}
    </label>
  )
}

interface ObjectInspectorProps {
  tools: SceneTools
  object: SceneObject | undefined
  onTransform: (id: string, kind: TransformKind, axis: number, value: number) => void
}

export function ObjectInspector({ tools, object, onTransform }: ObjectInspectorProps) {
  if (!object) {
    return (
      <div className="inspector-empty">
        <Crosshair aria-hidden="true" size={19} />
        <p>Select an object to edit its transform.</p>
      </div>
    )
  }

  const { Icon, label } = objectKinds[object.geometry]

  return (
    <>
      <div className="inspector-object">
        <div className="inspector-object-glyph"><Icon aria-hidden="true" size={19} /></div>
        <div className="inspector-object-text">
          <strong title={object.name}>{object.name}</strong>
          <span>{label}</span>
        </div>
        {object.metadata?.referenceSurface !== true && <>
          <button className="tool-button" title="Duplicate object" aria-label="Duplicate object"
            onClick={() => {
              const [x, y, z] = object.transform.position
              tools.add({ ...object, name: object.metadata?.generatedKind ? object.name.replace(/ [0-9]+$/, '') : label }, [x + object.transform.scale[0] + 0.3, y, z])
            }}><Copy size={16} /></button>
          <button className="tool-button" title="Delete object and children" aria-label="Delete object and children"
            onClick={() => tools.remove(object.id)}><Trash2 size={16} /></button>
        </>}
      </div>
      <div className="transform-fields">
        {fields.map(({ key, label, unit }) => {
          const multiplier = key === 'rotation' ? degreesPerRadian : 1
          const { min, max } = TRANSFORM_LIMITS[key]

          return (
            <fieldset className="transform-group" key={key}>
              <legend>{label}{unit && <span className="transform-unit">{unit}</span>}</legend>
              <div className="transform-axes">
                {axes.map((axis, index) => (
                  <AxisField
                    key={`${object.id}-${key}-${axis}`}
                    label={`${label} ${axis}`}
                    axis={axis}
                    minimum={Number((min * multiplier).toFixed(6))}
                    maximum={Number((max * multiplier).toFixed(6))}
                    value={object.transform[key][index] * multiplier}
                    step={key === 'rotation' ? 1 : 0.02}
                    onCancel={tools.cancel}
                    onPreview={value => {
                      const vector = [...object.transform[key]]
                      vector[index] = value / multiplier
                      tools.update({ ...object, transform: { ...object.transform, [key]: vector } }, true)
                    }}
                    onCommit={(value) => onTransform(object.id, key, index, value / multiplier)}
                  />
                ))}
              </div>
            </fieldset>
          )
        })}
        <p className="transform-error">Check the highlighted value and its range.</p>
      </div>
      <div className="inspector-material" aria-label={`Material color ${object.material.color}`}>
        <span>Material</span>
        <span className="material-color">
          <span className="material-swatch" aria-hidden="true" style={{ background: object.material.color }} />
          {object.material.color.toUpperCase()}
        </span>
      </div>
      <div className="colors">
        {['#8a71ee', '#528ef2', '#34bd90', '#ffca45', '#ff8949', '#e94e87'].map(color => (
          <button key={color} className="paint" data-paint={color} style={{ background: color }}
            title={`Apply ${color} or drag to an object`} aria-label={`Apply ${color}`}
            onClick={() => tools.paint(object.id, color)} />
        ))}
        <label className="custom-color" title="Custom color">
          <Pipette size={16} />
          <input type="color" aria-label="Custom color" value={object.material.color}
            onChange={event => tools.paint(object.id, event.target.value)} />
        </label>
      </div>
    </>
  )
}
