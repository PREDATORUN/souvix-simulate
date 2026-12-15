import {
  Check, Download, Hand, Layers3, Maximize2, Minimize2, Mouse, PanelLeftClose,
  PanelLeftOpen, PanelRightClose, PanelRightOpen, Redo2, RotateCcw, ScanLine,
  SlidersHorizontal, TriangleAlert, Undo2, Upload,
} from 'lucide-react'
import { useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { Scene, TransformKind } from '../../core/scene'
import { Atmosphere } from '../atmosphere/Atmosphere'
import { ObjectInspector } from './ObjectInspector'
import { WorldExplorer } from './WorldExplorer'
import '../../styles/workspace.css'

interface WorkspaceProps {
  scene: Scene
  selectedId: string | null
  onSelect: (id: string | null) => void
  onTransform: (id: string, kind: TransformKind, axis: number, value: number) => void
  onResetCamera: () => void
  onResetScene: () => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
  onExport: () => void
  onImport: (file: File) => void
  saveStatus: string
  notice: { message: string; kind: 'success' | 'error' } | null
  children: ReactNode
}

const compactQuery = '(max-width: 899px)'
type PanelSide = 'left' | 'right'

function subscribeToLayout(onChange: () => void) {
  const query = window.matchMedia(compactQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function isCompactLayout() {
  return window.matchMedia(compactQuery).matches
}

interface WorkspacePanelProps {
  side: PanelSide
  id: string
  label: string
  expanded: boolean
  onToggle: () => void
  children: ReactNode
}

function WorkspacePanel({ side, id, label, expanded, onToggle, children }: WorkspacePanelProps) {
  const hideButton = useRef<HTMLButtonElement>(null)
  const showButton = useRef<HTMLButtonElement>(null)
  const isLeft = side === 'left'
  const ShowIcon = isLeft ? PanelLeftOpen : PanelRightOpen
  const HideIcon = isLeft ? PanelLeftClose : PanelRightClose
  const PanelIcon = isLeft ? Layers3 : SlidersHorizontal
  const showLabel = `Show ${label.toLowerCase()}`
  const hideLabel = `Hide ${label.toLowerCase()}`

  function toggle() {
    onToggle()
    requestAnimationFrame(() => (expanded ? showButton : hideButton).current?.focus())
  }

  return (
    <div className={`panel-anchor panel-${side}`} data-expanded={expanded}>
      <button
        ref={showButton}
        className="tool-button panel-restore"
        type="button"
        aria-label={showLabel}
        aria-controls={id}
        aria-expanded={false}
        title={showLabel}
        onClick={toggle}
      >
        <ShowIcon size={17} aria-hidden="true" />
      </button>
      <section
        id={id}
        data-testid={id}
        className="workspace-panel"
        aria-labelledby={`${id}-title`}
        inert={!expanded}
      >
        <div className="panel-heading">
          <PanelIcon className="panel-heading-icon" size={16} aria-hidden="true" />
          <h2 id={`${id}-title`}>{label}</h2>
          <button
            ref={hideButton}
            className="tool-button panel-close"
            type="button"
            aria-label={hideLabel}
            title={hideLabel}
            aria-controls={id}
            aria-expanded={true}
            onClick={toggle}
          >
            <HideIcon size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="panel-content">{children}</div>
      </section>
    </div>
  )
}

export function Workspace({
  scene, selectedId, onSelect, onTransform, onResetCamera, onResetScene, onUndo,
  onRedo, canUndo, canRedo, onExport, onImport, saveStatus, notice, children,
}: WorkspaceProps) {
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [compactPanel, setCompactPanel] = useState<PanelSide | null>(null)
  const [focusMode, setFocusMode] = useState(false)
  const isCompact = useSyncExternalStore(subscribeToLayout, isCompactLayout)
  const importInput = useRef<HTMLInputElement>(null)
  const currentObject = scene.objects.find((object) => object.id === selectedId)
  const focusLabel = focusMode ? 'Exit focus mode' : 'Enter focus mode'
  const FocusIcon = focusMode ? Minimize2 : Maximize2

  function togglePanel(side: PanelSide) {
    if (isCompact) {
      setCompactPanel((open) => open === side ? null : side)
    } else if (side === 'left') {
      setLeftOpen((open) => !open)
    } else {
      setRightOpen((open) => !open)
    }
  }

  return (
    <div className="souvix-app" data-focus-mode={focusMode}>
      <header className="workspace-header">
        <span className="wordmark" aria-label="Souvix Simulate">
          <strong>SOUVIX</strong><span>SIMULATE</span>
        </span>
        <div className="document-heading" title={scene.name}>
          <span>{scene.name}</span>
        </div>
        <div className="header-actions" role="group" aria-label="Workspace actions">
          <input
            ref={importInput}
            type="file"
            accept=".json,application/json"
            aria-label="Scene JSON file"
            data-testid="scene-import"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              if (file) onImport(file)
              event.currentTarget.value = ''
            }}
          />
          <button className="tool-button header-button" type="button" onClick={() => importInput.current?.click()} title="Import scene" aria-label="Import scene">
            <Upload size={15} aria-hidden="true" />
            <span>Import</span>
          </button>
          <button className="tool-button header-button" type="button" onClick={onExport} title="Export scene" aria-label="Export scene">
            <Download size={15} aria-hidden="true" />
            <span>Export</span>
          </button>
          <span className="toolbar-separator" aria-hidden="true" />
          <button className="tool-button header-button focus-button" type="button" onClick={() => setFocusMode((focused) => !focused)} aria-label={focusLabel} aria-pressed={focusMode} title={focusLabel}>
            <FocusIcon size={15} aria-hidden="true" />
            <span>Focus</span>
          </button>
        </div>
      </header>
      <main className="workspace-stage" aria-label="Simulation workspace">
        <Atmosphere />
        <div className="viewport" data-testid="viewport">{children}</div>
        <div className="panel-layer" inert={focusMode}>
          <WorkspacePanel side="left" id="world-explorer" label="World Explorer"
            expanded={isCompact ? compactPanel === 'left' : leftOpen}
            onToggle={() => togglePanel('left')}
          >
            <WorldExplorer objects={scene.objects} selectedId={selectedId} onSelect={onSelect} />
          </WorkspacePanel>
          <WorkspacePanel side="right" id="object-inspector" label="Object Inspector"
            expanded={isCompact ? compactPanel === 'right' : rightOpen}
            onToggle={() => togglePanel('right')}
          >
            <ObjectInspector key={selectedId} object={currentObject} onTransform={onTransform} />
          </WorkspacePanel>
        </div>
        <div className="stage-controls" data-testid="stage-controls">
          {notice && (
            <div className="workspace-notice" role={notice.kind === 'error' ? 'alert' : 'status'} data-kind={notice.kind}>
              {notice.kind === 'error' ? <TriangleAlert size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
              <span>{notice.message}</span>
            </div>
          )}
          <div className="stage-toolbar" role="group" aria-label="Scene and camera controls">
            <button className="tool-button" type="button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={onUndo}>
              <Undo2 size={17} aria-hidden="true" />
            </button>
            <button className="tool-button" type="button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={onRedo}>
              <Redo2 size={17} aria-hidden="true" />
            </button>
            <span className="toolbar-separator" aria-hidden="true" />
            <button className="tool-button" type="button" aria-label="Reset camera" title="Reset camera" onClick={onResetCamera}>
              <ScanLine size={17} aria-hidden="true" />
            </button>
            <button className="tool-button" type="button" aria-label="Reset scene" title="Reset scene" onClick={onResetScene}>
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
      <footer className="workspace-footer">
        <span className="projection-label">Perspective</span>
        <div className="viewport-help" aria-label="Camera controls">
          <span className="mouse-hints"><Mouse size={13} aria-hidden="true" /> Drag to orbit <b>·</b> Scroll to zoom <b>·</b> Right-drag to pan</span>
          <span className="touch-hints"><Hand size={13} aria-hidden="true" /> Drag to orbit <b>·</b> Pinch to zoom <b>·</b> Two fingers to pan</span>
        </div>
        <span className="save-status" title={saveStatus} role="status">
          <span className="save-indicator" aria-hidden="true" /> {saveStatus}
        </span>
      </footer>
    </div>
  )
}
