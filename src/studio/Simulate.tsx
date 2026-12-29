import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { CircleHelp, Compass, FolderClosed, House, MonitorPlay, Moon, Settings2, Sun, X } from 'lucide-react'
import Home from './Home'
import ModelSettings from './ModelSettings'
import {readConfig} from './inference'
import { newProject, validateProject, type Project } from './project'
import { listProjects, saveProject, readFile, readShare } from './storage'
import '@fontsource-variable/urbanist'
import './simulate.css'

const Studio = lazy(() => import('./Studio'))
const Explore = lazy(() => import('./Explore'))
const Projects = lazy(() => import('./Projects'))

const nav = [
  ['home', 'Home', House],
  ['studio', 'Studio', MonitorPlay],
  ['explore', 'Explore', Compass],
  ['projects', 'My Projects', FolderClosed],
  ['settings', 'Settings', Settings2],
] as const
export function Navigation({ page }: { page: string }) {
  const current = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = current.current!
    const active = nav.querySelector<HTMLElement>('[aria-current=page]')!
    function position() {
      nav.style.setProperty('--nav-offset', active.offsetLeft + 'px')
      nav.style.setProperty('--nav-width', active.offsetWidth + 'px')
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(nav)
    observer.observe(active)
    return () => observer.disconnect()
  }, [page])
  return (
    <nav ref={current} className="navigation" aria-label="Main navigation">
      {nav.map(([key, title, Icon]) => (
        <a key={key} href={'#' + key} aria-label={title} aria-current={key === page ? 'page' : undefined}>
          <Icon size={18} />
          <span>{title}</span>
        </a>
      ))}
    </nav>
  )
}
export function Logo() {
  return (
    <a href="#home" className="logo" aria-label="Souvix Simulate home">
      <svg width="29" height="29" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true">
        <path d="M2 10 18 1l16 9-16 9z" />
        <path d="M2 13l16 9 16-9v5l-16 9-16-9zM2 21l16 9 16-9v5l-16 9-16-9z" />
      </svg>
      <b>Souvix</b> Simulate
    </a>
  )
}

type Preferences = { dark: boolean; website: string; quality: 'Auto' | 'High' | 'Economy' }
function websiteURL(value: string) {
  if (!value.trim()) return ''
  try {
    const u = new URL(value.trim())
    if (u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && u.href.length <= 56)
      return u.href.replace(/\/$/, '')
  } catch {
    /* Report invalid input below. */
  }
  throw Error('Use a short HTTPS website address without credentials, queries or fragments.')
}
const settingsKey = 'souvix-simulate.preferences.v1'
function preferences(): Preferences {
  const defaults: Preferences = { dark: false, website: '', quality: 'Auto' }
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}')
    return {
      dark: saved.dark === true,
      website: websiteURL(saved.website ?? import.meta.env.VITE_SOUVIX_WEBSITE ?? ''),
      quality: ['High', 'Economy'].includes(saved.quality) ? saved.quality : 'Auto',
    }
  } catch {
    return defaults
  }
}
function Settings({ prefs, update }: { prefs: Preferences; update: (patch: Partial<Preferences>) => void }) {
  const [modelSettings,showModelSettings]=useState(false)
  const [address, setAddress] = useState(prefs.website),
    [message, setMessage] = useState('')
  return (
    <main className="page settings">
      <h1>Settings</h1>
      <section>
        <h2>Workspace</h2>
        <label>
          Appearance{' '}
          <select
            aria-label="Appearance"
            value={prefs.dark ? 'Dark' : 'Light'}
            onChange={(e) => update({ dark: e.target.value === 'Dark' })}
          >
            <option>Light</option>
            <option>Dark</option>
          </select>
        </label>
        <label>
          Viewport quality{' '}
          <select
            aria-label="Viewport quality"
            value={prefs.quality}
            onChange={(e) => update({ quality: e.target.value as Preferences['quality'] })}
          >
            <option>Auto</option>
            <option>High</option>
            <option>Economy</option>
          </select>
        </label>
        <p>
          Auto adjusts rendering resolution to the device. Exports use the selected output size. Animations
          follow your device’s reduced motion setting.
        </p>
      </section>
      <section>
        <h2>Reality Compiler</h2>
        <p>Use the local compiler offline or connect an on-device model, Ollama or llama.cpp. You can also switch providers beside the prompt.</p>
        <button className="pill primary" onClick={()=>showModelSettings(true)}>AI settings</button>
        {modelSettings&&<ModelSettings config={readConfig()} close={()=>showModelSettings(false)}/>}
      </section>
      <section>
        <h2>Export watermark</h2>
        <p>
          Every exported image and video includes SOUVIX SIMULATE. Add the verified official website before public
          release. This setting stays in this browser.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            try {
              const website = websiteURL(address)
              update({ website })
              setAddress(website)
              setMessage('Watermark updated.')
            } catch (e) {
              setMessage((e as Error).message)
            }
          }}
        >
          <input
            type="url"
            aria-label="Official website"
            placeholder="Official website URL"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value)
              setMessage('')
            }}
          />
          <button className="pill primary">Save</button>
        </form>
        {message && <p role="status">{message}</p>}
      </section>
      <section>
        <h2>Your files</h2>
        <p>
          Projects autosave on this device. Export JSON from My Projects before clearing browser data. A share
          link contains a copy of your scene and labels. Only share non-sensitive work.
        </p>
        <a className="pill" href="?classic">
          Open original 3D editor
        </a>
      </section>
      <section id="help">
        <h2>Studio shortcuts</h2>
        <p>
          Drag empty space to orbit. Right-drag or use two fingers to pan. Scroll or pinch to zoom. Drag a
          visual object to move it. Shift-drag changes its depth.
        </p>
        <p>
          Space plays or pauses. The arrow keys step through frames. F toggles focus. Use Ctrl or ⌘ with Z to
          undo, Shift+Z to redo and D to duplicate a visual object. Delete removes it.
        </p>
        <p>
          Add a key at the start, then move the playhead. Camera, caption, label visibility, color, lighting
          and visual object edits now create keys automatically. Playback speed affects the preview only.
          After a model’s time interval, the solver holds its final state.
        </p>
      </section>
    </main>
  )
}

class Recovery extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <main className="page">
        <h1>This view could not be loaded</h1>
        <p>Check your connection and reopen the project.</p>
        <a href="#home" className="pill">
          Back home
        </a>{' '}
        <button className="pill primary" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}
export default function Simulate() {
  const [hash, setHash] = useState(location.hash)
  const [route, id] = hash.slice(1).split('/')
  const page = nav.some((n) => n[0] === route) ? route : 'home'
  const [prefs, setPrefs] = useState(preferences)
  const [projects, setProjects] = useState<Project[]>([])
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [status, setStatus] = useState('Saved locally')
  const [saving, setSaving] = useState(0)
  const [help, setHelp] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const toast = useRef(0)
  const sequence = useRef(0)
  const notify = useCallback((text: string) => {
    window.clearTimeout(toast.current)
    setNotice(text)
    toast.current = window.setTimeout(() => setNotice(''), 6500)
  }, [])
  function update(patch: Partial<Preferences>) {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    try {
      localStorage.setItem(settingsKey, JSON.stringify(next))
    } catch {
      notify('Preferences are temporary because local storage is unavailable.')
    }
  }
  const refresh = useCallback(async () => {
    const n = ++sequence.current
    try {
      const list = await listProjects(notify)
      if (n === sequence.current) setProjects(list)
    } catch (e) {
      notify((e as Error).message)
    } finally {
      setReady(true)
    }
  }, [notify])
  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => {
    if (page === 'studio') void document.fonts.load('18px "STIX Two Math"').catch(() => {})
  }, [page])
  useEffect(() => {
    function go() {
      setHash(location.hash)
      setHelp(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', go)
    return () => {
      window.removeEventListener('hashchange', go)
      clearTimeout(toast.current)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.dark ? 'dark' : 'light'
  }, [prefs.dark])
  const persist = useCallback(
    (p: Project) => {
      const n = ++sequence.current
      setProjects((list) => [p, ...list.filter((item) => item.id !== p.id)])
      setSaving((a) => a + 1)
      saveProject(p)
        .then(() => {
          if (n === sequence.current) setStatus('Saved locally')
        })
        .catch((e) => {
          if (n === sequence.current) {
            setStatus('Save failed')
            notify(e.message)
          }
        })
        .finally(() => setSaving((a) => a - 1))
    },
    [notify],
  )
  const open = useCallback(
    (project: Project, replace = false) => {
      const p = validateProject({ ...project, updated: Date.now() })
      persist(p)
      const destination = '#studio/' + p.id
      if (replace) {
        history.replaceState(null, '', destination)
        setHash(destination)
      } else location.hash = destination
    },
    [persist],
  )
  const active = id ? projects.find((p) => p.id === id) : projects[0]
  useEffect(() => {
    if (!ready) return
    let ignore = false
    if (hash.startsWith('#share=')) {
      readShare(hash)
        .then((p) => {
          if (ignore) return
          open(p, true)
          notify('Shared copy opened. Edits stay in this browser.')
        })
        .catch((e) => {
          if (!ignore) {
            notify(e.message)
            location.hash = 'home'
          }
        })
    } else if (page === 'studio' && !id) {
      if (active) {
        const next = '#studio/' + active.id
        history.replaceState(null, '', next)
        setHash(next)
      } else open(newProject(null), true)
    }
    return () => {
      ignore = true
    }
  }, [ready, page, hash, id, active, open, notify])
  async function load(file: File) {
    try {
      if (file.size > 8 * 1024 * 1024) throw Error('Choose a JSON file of 8 MB or less.')
      if (file.size <= 512 * 1024 && /"schemaVersion"\s*:\s*1\b/.test(await file.text())) {
        const { importWorld } = await import('./bridge')
        open(importWorld(await file.text()))
        notify('Opened a visual copy with the original hierarchy flattened.')
      } else open(await readFile(file))
    } catch (e) {
      notify((e as Error).message)
    }
  }
  function blank() {
    open(newProject(null))
  }
  const common = { projects, open, blank, importFile: () => input.current?.click() }
  const pending = (
    <div className="pending" role="status">
      <span />
      Loading workspace…
    </div>
  )
  return (
    <div
      className="simulate"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        e.preventDefault()
        if (e.dataTransfer.files[0]) void load(e.dataTransfer.files[0])
      }}
    >
      {page !== 'studio' && (
        <header className="topbar">
          <Logo />
          <Navigation page={page} />
          <div className="tools">
            <button
              className="circle"
              aria-label={prefs.dark ? 'Light mode' : 'Dark mode'}
              title="Switch theme"
              onClick={() => update({ dark: !prefs.dark })}
            >
              {prefs.dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="circle"
              title="Quick guide"
              aria-expanded={help}
              aria-label="Quick guide"
              onClick={() => setHelp(!help)}
            >
              <CircleHelp />
            </button>
            {help && (
              <aside className="help">
                <button aria-label="Close guide" onClick={() => setHelp(false)}>
                  <X size={17} />
                </button>
                <h3>Quick guide</h3>
                <p>Describe a model with values and units or open an example from Explore.</p>
                <p>
                  In Studio, select an object to edit its properties. Study shows graphs and equations. Use
                  Creator mode for camera and color controls.
                </p>
                <a className="pill" href="#settings" onClick={() => setHelp(false)}>
                  Settings & shortcuts
                </a>
              </aside>
            )}
          </div>
        </header>
      )}
      <input
        hidden
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Project JSON file"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void load(file)
          e.target.value = ''
        }}
      />
      <Recovery key={hash}>
        <Suspense fallback={pending}>
          {!ready || hash.startsWith('#share=') ? (
            pending
          ) : page === 'studio' ? (
            active ? (
              <Studio
                key={active.id}
                project={active}
                persist={persist}
                open={open}
                status={saving ? 'Saving…' : status}
                quality={prefs.quality}
                website={prefs.website}
                notify={notify}
              />
            ) : id ? (
              <main className="page">
                <h1>Project unavailable</h1>
                <a className="pill" href="#projects">
                  My Projects
                </a>
              </main>
            ) : (
              pending
            )
          ) : page === 'explore' ? (
            <Explore open={open} />
          ) : page === 'projects' ? (
            <Projects {...common} notify={notify} refresh={refresh} />
          ) : page === 'settings' ? (
            <Settings prefs={prefs} update={update} />
          ) : (
            <Home {...common} />
          )}
        </Suspense>
      </Recovery>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss">
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  )
}
