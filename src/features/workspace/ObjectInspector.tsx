import { Crosshair } from 'lucide-react'
import { useId, useState } from 'react'
import { TRANSFORM_LIMITS } from '../../core/scene'
import type { SceneObject, TransformKind } from '../../core/scene'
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
}

function AxisField({ label, axis, value, minimum, maximum, onCommit }: AxisFieldProps) {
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

  return (
    <label className="axis-field" data-invalid={invalid}>
      <span className="axis-label" data-axis={axis} aria-hidden="true">{axis}</span>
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
  object: SceneObject | undefined
  onTransform: (id: string, kind: TransformKind, axis: number, value: number) => void
}

export function ObjectInspector({ object, onTransform }: ObjectInspectorProps) {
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
    </>
  )
}
