import { EyeOff, GripVertical, Plus } from 'lucide-react'
import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { SceneObject } from '../../core/scene'
import { shapes, type SceneTools } from './useSceneTools'
import { objectKinds } from './object-kinds'

interface WorldExplorerProps {
  tools: SceneTools
  objects: SceneObject[]
  selectedId: string | null
  onSelect: (id: string) => void
}

function hierarchyRows(objects: SceneObject[]) {
  const children = new Map<string | undefined, SceneObject[]>()
  const rows: { object: SceneObject; depth: number }[] = []

  for (const object of objects) {
    const siblings = children.get(object.parentId) ?? []
    siblings.push(object)
    children.set(object.parentId, siblings)
  }

  function append(parentId: string | undefined, depth: number) {
    for (const object of children.get(parentId) ?? []) {
      rows.push({ object, depth })
      append(object.id, depth + 1)
    }
  }

  append(undefined, 0)
  return rows
}

export function WorldExplorer({ tools, objects, selectedId, onSelect }: WorldExplorerProps) {
  const rows = useMemo(() => hierarchyRows(objects), [objects])

  return (
    <>
      <div className="shape-palette">
        <strong><Plus size={16} /> Add object</strong>
        <div>
          {shapes.map(shape => {
            const { Icon } = objectKinds[shape.geometry]
            return (
              <button key={shape.id} className="shape-tile" type="button" data-shape={shape.geometry}
                title={`Drag ${shape.name} into the scene or click to add`}
                onClick={() => tools.add(shape)}>
                <Icon size={23} strokeWidth={1.7} />{shape.name}
              </button>
            )
          })}
        </div>
        <small>Drag into the scene or click to add</small>
      </div>
      <div className="explorer-summary">
        <span>Scene objects</span>
        <span>{objects.length}</span>
      </div>
      {rows.length ? (
        <ul className="object-list" aria-label="Scene objects">
          {rows.map(({ object, depth }) => {
            const { Icon } = objectKinds[object.geometry]

            return (
              <li key={object.id}>
                <button
                  type="button"
                  className="object-row"
                  aria-label={object.name}
                  aria-pressed={selectedId === object.id}
                  title={object.name}
                  style={{ '--object-depth': depth } as CSSProperties}
                  onClick={() => onSelect(object.id)}
                >
                  {object.visible && object.metadata?.referenceSurface !== true &&
                    <span className="place-grip" data-place={object.id} title="Drag onto the scene to move">
                      <GripVertical size={15} />
                    </span>}
                  <Icon className="object-glyph" aria-hidden="true" size={15} />
                  <span className="object-name">{object.name}</span>
                  {object.visible
                    ? <span className="object-color" style={{ background: object.material.color }} />
                    : <EyeOff aria-label="Hidden" size={13} />}
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="panel-empty">This scene is empty.</p>
      )}
    </>
  )
}
