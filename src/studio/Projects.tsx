import { useEffect, useRef, useState } from 'react'
import {
  Copy,
  Download,
  Ellipsis,
  FileCode2,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { duplicateProject, type Project } from './project'
import { modelFor } from './science'
import { downloadProject, downloadText, filename, removeProject, saveProject, shareProject } from './storage'
import './projects.css'

type Props = {
  projects: Project[]
  open: (project: Project) => void
  refresh: () => void
  blank: () => void
  importFile: () => void
  notify: (message: string) => void
}

function category(p: Project) {
  return p.scene ? modelFor(p.scene.model).domain : p.composition?.experiments.length ? 'Scientific composition' : 'Manual scene'
}

function Preview({ project }: { project: Project }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const canvas = ref.current!
    let disposed = false
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      import('./renderer')
        .then(({ createRenderer }) => {
          if (disposed) return
          const renderer = createRenderer(canvas)
          try {
            renderer.draw(project, 0)
          } finally {
            renderer.dispose()
          }
        })
        .catch(() => {
          if (!disposed) setError(true)
        })
    })
    observer.observe(canvas)
    return () => {
      disposed = true
      observer.disconnect()
    }
  }, [project])
  return (
    <>
      <canvas aria-hidden="true" ref={ref} width={560} height={315} hidden={error} />
      {error && <span>Preview unavailable</span>}
    </>
  )
}

type DialogProps = Pick<Props, 'notify' | 'refresh'> & { project: Project; close: () => void }
type Action = 'rename' | 'delete' | 'options' | 'share' | 'html'

function Options({ project, close, notify, refresh }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [action, setAction] = useState<Action>('options')
  const [title, setTitle] = useState(project.title)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const viewerLink=link.replace('#share=', '?viewer#share=')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      controller.current?.abort()
      el.close()
    }
  }, [])

  async function run(task: () => Promise<void>, message?: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await task()
      if (message) {
        refresh()
        close()
        notify(message)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not complete this action. Please retry.')
    } finally {
      setBusy(false)
    }
  }

  async function present() {
    const job = new AbortController()
    controller.current = job
    setAction('html')
    const { standalone } = await import('./standalone')
    const html = await standalone(project, job.signal, setProgress)
    job.signal.throwIfAborted()
    downloadText(html, filename(project.title) + '.html', 'text/html')
    close()
  }

  return (
    <dialog className="sp-modal" aria-labelledby="project-title" ref={dialog} onCancel={close}>
      <header>
        <h2 id="project-title">{project.title}</h2>
        <button aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {action === 'options' && (
        <div className="sp-options">
          <button onClick={() => setAction('rename')}>
            <Pencil /> Rename
          </button>
          <button
            disabled={busy}
            onClick={() => run(() => saveProject(duplicateProject(project)), 'Project duplicated.')}
          >
            <Copy /> Duplicate
          </button>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                setLink(await shareProject(project,true))
                setAction('share')
              })
            }
          >
            <Link2 /> Share link
          </button>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                downloadProject(project)
                close()
              })
            }
          >
            <Download /> Download project JSON
          </button>
          <button disabled={busy} onClick={() => run(present)}>
            <FileCode2 /> Download interactive HTML
          </button>
          <button className="sp-remove" onClick={() => setAction('delete')}>
            <Trash2 /> Delete
          </button>
        </div>
      )}
      {action === 'rename' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(
              () => saveProject({ ...project, title: title.trim(), updated: Date.now() }),
              'Project renamed.',
            )
          }}
        >
          <label>
            Project name
            <input
              required
              autoFocus
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <button className="sp-primary" disabled={busy || !title.trim()}>
            Save name
          </button>
        </form>
      )}
      {action === 'delete' && (
        <>
          <p>Delete this project and its local backup from this browser? This cannot be undone.</p>
          <footer>
            <button onClick={close}>Cancel</button>
            <button
              className="sp-danger"
              disabled={busy}
              onClick={() => run(() => removeProject(project.id), 'Project deleted.')}
            >
              Delete project
            </button>
          </footer>
        </>
      )}
      {action === 'share' && (
        <>
          <p>
            Anyone with the link can open a copy, including your labels and notes. Reference images are
            excluded. The link contains the project data and does not publish it.
          </p>
          <input aria-label="Project link" value={link} readOnly onFocus={(e) => e.currentTarget.select()} />
          <button
            className="sp-primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                try {
                  await navigator.clipboard.writeText(link)
                } catch {
                  throw Error('Select and copy the link above. Clipboard access is unavailable.')
                }
                close()
                notify('Project link copied.')
              })
            }
          >
            Copy link
          </button>
          <p><a href={viewerLink} target="_blank" rel="noopener">Open interactive viewer ↗</a></p>
          <label>Embed player<input aria-label="Embed player" value={'<iframe title="Souvix Simulate" width="100%" height="620" loading="lazy" src="'+viewerLink+'"></iframe>'} readOnly onFocus={e=>e.target.select()}/></label>
        </>
      )}
      {action === 'html' && (
        <>
          <p>
            Preparing an offline presentation with up to 120 snapshots, playback controls and editable JSON.
            Reference images are excluded.
          </p>
          <progress aria-label="Presentation progress" max={1} value={progress} />
          <button onClick={close}>{busy ? 'Cancel' : 'Close'}</button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  )
}

const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function Projects({ projects, open, refresh, blank, importFile, notify }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<Project>()
  const [limit, setLimit] = useState(12)
  const categories = [...new Set(projects.map(category))].sort()
  const results = projects.filter(
    (p) =>
      (!filter || filter === category(p)) &&
      [p.title, category(p), p.scene?.title, p.mode]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  )
  return (
    <section className="sp-library" aria-labelledby="sp-heading">
      <header>
        <div>
          <h1 id="sp-heading">My Projects</h1>
          <p>Saved in this browser. Download JSON to keep a backup.</p>
        </div>
        <div className="sp-create">
          <button onClick={importFile}>
            <Upload size={18} /> Import
          </button>
          <button className="sp-primary" onClick={blank}>
            <Plus size={20} /> New project
          </button>
        </div>
      </header>
      {!!projects.length && (
        <div className="sp-filters">
          <label>
            <Search size={19} />
            <input
              type="search"
              placeholder="Search projects"
              aria-label="Search projects"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setLimit(12)
              }}
            />
          </label>
          <select
            aria-label="Filter by category"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setLimit(12)
            }}
          >
            <option value="">All categories</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
      )}
      <div className="sp-grid">
        {results.slice(0, limit).map((p) => (
          <article key={p.id}>
            <button className="sp-open" aria-label={'Open ' + p.title} onClick={() => open(p)}>
              <Preview project={p} />
              <span className="sp-detail">
                <small>
                  {category(p)} · {p.duration.toLocaleString(undefined, { maximumFractionDigits: 2 })} s
                </small>
                <strong>{p.title}</strong>
                <time dateTime={new Date(p.updated).toISOString()}>{date.format(p.updated)}</time>
              </span>
            </button>
            <button
              className="sp-more"
              title="Project options"
              aria-label={'Options for ' + p.title}
              onClick={() => setSelected(p)}
            >
              <Ellipsis size={24} />
            </button>
          </article>
        ))}
      </div>
      {results.length > limit && (
        <button className="sp-next" onClick={() => setLimit(limit + 12)}>
          Show more projects
        </button>
      )}
      {!results.length && (
        <div className="sp-empty">
          <FolderOpen size={54} strokeWidth={1.5} />
          {projects.length ? (
            <>
              <h2>No projects match</h2>
              <button
                onClick={() => {
                  setQuery('')
                  setFilter('')
                }}
              >
                Clear filters
              </button>
            </>
          ) : (
            <>
              <h2>Your first scene starts here</h2>
              <p>Open a blank canvas or import a saved project above.</p>
            </>
          )}
        </div>
      )}
      {selected && (
        <Options project={selected} close={() => setSelected(undefined)} notify={notify} refresh={refresh} />
      )}
    </section>
  )
}
