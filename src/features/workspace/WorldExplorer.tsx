import { EyeOff } from 'lucide-react'
import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { SceneObject } from '../../core/scene'
import { objectKinds } from './object-kinds'

interface WorldExplorerProps {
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

export function WorldExplorer({ objects, selectedId, onSelect }: WorldExplorerProps) {
  const rows = useMemo(() => hierarchyRows(objects), [objects])

  return (
    <>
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
                  <Icon className="object-glyph" aria-hidden="true" size={15} />
                  <span className="object-name">{object.name}</span>
                  {!object.visible && <EyeOff aria-label="Hidden" size={13} />}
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
