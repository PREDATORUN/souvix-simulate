import { afterEach, describe, expect, it, vi } from 'vitest'
import { frameAt, newProject, sample, upsertKey } from '../src/studio/project'
import { makeScene } from '../src/studio/science'
import { listProjects, readFile, readShare, saveProject, shareProject } from '../src/studio/storage'

const file = (input: unknown) => new File([JSON.stringify(input)], 'demo.json')

afterEach(() => vi.unstubAllGlobals())

describe('Studio project portability', () => {
  it('reopens a computed experiment with identical playback and tracks, under a fresh key', async () => {
    const project = newProject(makeScene('projectile'))
    project.keys = upsertKey(project, 0)
    project.camera = { ...project.camera, zoom: 2 }
    project.keys = upsertKey(project, 1)
    const loaded = await readFile(file(project))
    expect(loaded.id).not.toBe(project.id)
    expect(sample(loaded, 0.5).camera.zoom).toBe(1.5)
    expect(frameAt(loaded, 0.5)).toEqual(frameAt(project, 0.5))
  })

  it('rejects malformed, too large, unsupported and out-of-range files', async () => {
    const project = newProject(null)
    await expect(readFile(new File(['{'], 'broken.json'))).rejects.toThrow(/invalid JSON/)
    await expect(readFile(file({ ...project, version: 42 }))).rejects.toThrow(/unsupported/)
    await expect(readFile(file({ ...project, duration: -1 }))).rejects.toThrow(/damaged/)
    await expect(readFile(file({ ...project, reference: 'https://example.org' }))).rejects.toThrow(/damaged/)
    await expect(readFile({ size: 9 * 1024 * 1024 } as File)).rejects.toThrow(/8 MB/)
  })

  it('keeps private references and local keys out of share links', async () => {
    vi.stubGlobal('location', new URL('https://example.org/simulate/?private=1#projects'))
    const project = newProject(null)
    project.title = 'Δx · Pendule 🪐'
    project.reference = 'data:image/png;base64,YWJj'
    const url = new URL(await shareProject(project))
    expect(url.pathname).toBe('/simulate/')
    expect(url.search).toBe('')
    expect(url.hash).toMatch(/^#share=[a-zA-Z0-9_-]+$/)
    const data = JSON.parse(atob(url.hash.slice(7).replaceAll('-', '+').replaceAll('_', '/')))
    expect(data.id).not.toBe(project.id)
    expect(data.reference).toBe('')
    const clone = await readShare(url.hash)
    expect(clone.id).not.toBe(project.id)
    expect(clone.title).toEqual(project.title)
    expect(clone.reference).toBe('')
    expect(project.reference).toBeTruthy()
  })

  it('bounds link length in both directions and rejects unsafe payloads', async () => {
    const project = newProject(null)
    for (let i = 0; i < 60; ++i) project.keys = upsertKey(project, i / 10)
    await expect(shareProject(project)).rejects.toThrow(/too large/)
    for (const hash of ['#other', '#share=AA', '#share=X?Y', '#share=' + 'a'.repeat(12001)])
      await expect(readShare(hash)).rejects.toThrow(/link/)
  })

  it('reports unavailable local storage instead of claiming to save', async () => {
    vi.stubGlobal('indexedDB', undefined)
    await expect(listProjects()).rejects.toThrow(/disabled/)
    await expect(saveProject(newProject(null))).rejects.toThrow(/disabled/)
  })
})
