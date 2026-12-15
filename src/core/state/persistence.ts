import { deserializeScene, serializeScene, type Scene } from '../scene'

const STORAGE_KEY = 'souvix-simulate.scene.v1'

export function loadWorkingScene(storage: Pick<Storage, 'getItem'>): Scene | undefined {
  const json = storage.getItem(STORAGE_KEY)
  return json === null ? undefined : deserializeScene(json)
}

export function saveWorkingScene(storage: Pick<Storage, 'setItem'>, scene: Scene): void {
  storage.setItem(STORAGE_KEY, serializeScene(scene))
}
