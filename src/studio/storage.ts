import { newProject, validateProject, type Project } from './project'

const dbName = 'souvix-simulate'
const storeName = 'projects'
type RevisionPair = { id: string; current: Project; previous?: Project }

// Independent records avoid rewriting the entire library on each autosave.
// A project and its most recent good revision commit in the same transaction.
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, done: (value: T) => void) => void,
) {
  if (!globalThis.indexedDB)
    throw Error('Local storage is disabled. Download project JSON to keep your work.')
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(storeName, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onabort = () =>
        reject(
          tx.error?.name === 'QuotaExceededError'
            ? Error('Device storage is full. Download JSON to keep your edits.')
            : (tx.error ?? Error('Local storage failed. Download a JSON copy of your work.')),
        )
      action(tx.objectStore(storeName), (value) => {
        result = value
      })
    })
  } finally {
    db.close()
  }
}

function recover(record?: RevisionPair) {
  if (!record) return
  for (const [index, revision] of [record.current, record.previous].entries()) {
    if (revision?.id !== record.id) continue
    try {
      return { project: validateProject(revision), restored: index === 1 }
    } catch {
      // Malformed or newer projects never prevent opening the rest of the library.
    }
  }
}

export async function saveProject(input: Project) {
  const current = validateProject(input)
  const id = current.id
  const stored = await transaction<boolean>('readwrite', (store, done) => {
    const read = store.get(id)
    read.onsuccess = () => {
      const previous = recover(read.result)?.project
      if (previous && previous.updated > current.updated) return done(false)
      store.put({ id, current, previous })
      done(true)
    }
  })
  if (!stored) throw Error('A newer version was saved. Download your changes as JSON before reloading.')
}

export async function removeProject(id: string) {
  await transaction<void>('readwrite', (store) => {
    store.delete(id)
  })
}

export async function listProjects(report?: (message: string) => void): Promise<Project[]> {
  const records = await transaction<RevisionPair[]>('readonly', (store, done) => {
    const read = store.getAll()
    read.onsuccess = () => done(read.result)
  })
  const projects: Project[] = []
  let restored = 0,
    skipped = 0
  for (const record of records) {
    const valid = recover(record)
    if (valid) {
      projects.push(valid.project)
      if (valid.restored) restored++
    } else skipped++
  }
  if (restored || skipped)
    report?.(
      'Damaged or unsupported projects: ' +
        restored +
        ' restored from backups, ' +
        skipped +
        ' left untouched.',
    )
  return projects.sort((a, b) => b.updated - a.updated)
}

function parseJson(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    throw Error('This file is incomplete or invalid JSON. Try another copy. Local projects are unchanged.')
  }
}

// A portable file or link never chooses a local key, even when it originated here.
function importProject(value: unknown) {
  try {
    const p = validateProject(value)
    return { ...p, id: newProject(null).id, updated: Date.now() }
  } catch {
    throw Error(
      'This Studio project is damaged or uses an unsupported model or version. Try an earlier JSON export. Local projects are unchanged.',
    )
  }
}

export async function readFile(file: File): Promise<Project> {
  if (file.size > 8 * 1024 * 1024) throw Error('Choose a project JSON file of 8 MB or less.')
  return importProject(parseJson(await file.text()))
}

export function filename(title: string) {
  return title.replace(/[^\p{L}\p{N}._-]+/gu, '-').slice(0, 80) || 'simulation'
}

export function downloadText(content: string, name: string, type = 'application/json') {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([content], { type }))
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function downloadProject(project: Project) {
  downloadText(JSON.stringify(validateProject(project)), filename(project.title) + '.json')
}

const sharePrefix = '#share='
const linkLimit = 12000

export async function shareProject(project: Project, compress = false): Promise<string> {
  // The URL fragment stays out of HTTP requests. It is readable by recipients.
  const safe = validateProject({ ...project, id: 'shared', updated: 0, reference: '' })
  let bytes = new TextEncoder().encode(JSON.stringify(safe))
  let marker = ''
  if (compress && bytes.length > 9000 && typeof CompressionStream !== 'undefined' && bytes.length <= 512000) {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    marker = 'z.'
  }
  if (bytes.length > (linkLimit * 3) / 4)
    throw Error('This project is too large for a share link. Download JSON instead.')
  const payload = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  return location.origin + location.pathname + sharePrefix + marker + payload
}

export async function readShare(hash: string): Promise<Project> {
  try {
    const compressed = hash.startsWith(sharePrefix + 'z.')
    const payload = hash.slice(sharePrefix.length + (compressed ? 2 : 0))
    if (!hash.startsWith(sharePrefix) || payload.length > linkLimit || !/^[\w-]+$/.test(payload))
      throw Error()
    const raw = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
    let bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
    if (compressed) {
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
      const output = new Uint8Array(512000)
      let n = 0
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          if (n + value.length > output.length) throw Error()
          output.set(value, n)
          n += value.length
        }
      } finally {
        await reader.cancel()
      }
      bytes = output.slice(0, n)
    }
    const project = importProject(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    if (project.reference) throw Error()
    return project
  } catch {
    throw Error(
      'This share link is damaged, incomplete or unsupported. Request a fresh link or a JSON export.',
    )
  }
}
