import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { LayerApi, ScanProgress, UpdateState } from '../shared/types'

const api: LayerApi = {
  listRoots: () => ipcRenderer.invoke('roots:list'),
  addRoot: () => ipcRenderer.invoke('roots:add'),
  addRootPath: (path) => ipcRenderer.invoke('roots:addPath', path),
  removeRoot: (id) => ipcRenderer.invoke('roots:remove', id),
  renameRoot: (id, label) => ipcRenderer.invoke('roots:rename', id, label),
  rescanAll: () => ipcRenderer.invoke('scan:all'),
  rescanRoot: (id) => ipcRenderer.invoke('scan:root', id),
  getStats: (rootId) => ipcRenderer.invoke('stats:get', rootId),
  listFiles: (opts) => ipcRenderer.invoke('files:list', opts),
  getFileDetail: (id) => ipcRenderer.invoke('files:detail', id),
  revealInExplorer: (path) => ipcRenderer.invoke('shell:reveal', path),
  openFile: (path) => ipcRenderer.invoke('shell:open', path),
  copyText: (text) => ipcRenderer.invoke('clipboard:write', text),
  trashFiles: (ids) => ipcRenderer.invoke('files:trash', ids),
  setFavorite: (ids, on) => ipcRenderer.invoke('files:favorite', ids, on),
  setNote: (id, note) => ipcRenderer.invoke('files:note', id, note),
  readModel: (id) => ipcRenderer.invoke('files:read', id),
  pathForFile: (file) => webUtils.getPathForFile(file),
  setTheme: (mode) => ipcRenderer.invoke('app:theme', mode),
  slicerAvailable: () => ipcRenderer.invoke('slicer:available'),
  sliceForStats: (id) => ipcRenderer.invoke('files:slice', id),

  getUpdateState: () => ipcRenderer.invoke('updater:get'),
  checkForUpdate: () => ipcRenderer.invoke('updater:check'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdateState: (cb: (s: UpdateState) => void) => {
    const h = (_e: unknown, s: UpdateState): void => cb(s)
    ipcRenderer.on('updater:state', h)
    return () => ipcRenderer.removeListener('updater:state', h)
  },

  listDuplicateGroups: () => ipcRenderer.invoke('dupes:list'),

  listCollections: () => ipcRenderer.invoke('collections:list'),
  createCollection: (name, kind) => ipcRenderer.invoke('collections:create', name, kind),
  renameCollection: (id, name) => ipcRenderer.invoke('collections:rename', id, name),
  deleteCollection: (id) => ipcRenderer.invoke('collections:delete', id),
  setFileCollection: (fileId, cid, member) =>
    ipcRenderer.invoke('collections:setFile', fileId, cid, member),
  setFilesCollection: (ids, cid, member) =>
    ipcRenderer.invoke('collections:setFiles', ids, cid, member),
  listCollectionFiles: (cid) => ipcRenderer.invoke('collections:files', cid),

  listPrinters: () => ipcRenderer.invoke('printers:list'),
  createPrinter: (name) => ipcRenderer.invoke('printers:create', name),
  renamePrinter: (id, name) => ipcRenderer.invoke('printers:rename', id, name),
  deletePrinter: (id) => ipcRenderer.invoke('printers:delete', id),
  listQueue: () => ipcRenderer.invoke('queue:list'),
  addToQueue: (fileId, printerId) => ipcRenderer.invoke('queue:add', fileId, printerId),
  queueFiles: (ids) => ipcRenderer.invoke('queue:addMany', ids),
  toggleQueue: (fileId) => ipcRenderer.invoke('queue:toggle', fileId),
  removeFromQueue: (itemId) => ipcRenderer.invoke('queue:remove', itemId),
  updateQueueItem: (itemId, patch) => ipcRenderer.invoke('queue:update', itemId, patch),
  moveQueueItem: (itemId, direction) => ipcRenderer.invoke('queue:move', itemId, direction),
  placeQueueItem: (itemId, printerId, beforeId) =>
    ipcRenderer.invoke('queue:place', itemId, printerId, beforeId),

  appVersion: () => ipcRenderer.invoke('app:version'),
  onScanProgress: (cb: (p: ScanProgress) => void) => {
    const h = (_e: unknown, p: ScanProgress): void => cb(p)
    ipcRenderer.on('scan:progress', h)
    return () => ipcRenderer.removeListener('scan:progress', h)
  },
  onLibraryChanged: (cb: () => void) => {
    const h = (): void => cb()
    ipcRenderer.on('library:changed', h)
    return () => ipcRenderer.removeListener('library:changed', h)
  }
}

contextBridge.exposeInMainWorld('api', api)
