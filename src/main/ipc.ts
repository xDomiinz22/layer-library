import { readFile, stat } from 'node:fs/promises'
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, shell } from 'electron'
import type { CollectionKind, ListFilesOptions, ModelData, ThemeMode } from '../shared/types'
import { computeStats, getFileDetail, getFileRowById, listFiles, setFavorite, setNote } from './db'
import { emitLibraryChanged } from './emit'
import { addRootPath, listRoots, removeRoot, renameRoot } from './roots'
import { scanAll, scanRoot } from './scanner'
import { listDuplicateGroups } from './dupes'
import { trashFiles } from './trash'
import {
  createCollection,
  deleteCollection,
  listCollectionFiles,
  listCollections,
  renameCollection,
  setFileCollection,
  setFilesCollection
} from './collections'
import { sliceForStats, slicerAvailable } from './slicer'
import {
  addToQueue,
  createPrinter,
  deletePrinter,
  listPrinters,
  listQueue,
  moveQueueItem,
  placeQueueItem,
  queueFiles,
  removeFromQueue,
  renamePrinter,
  toggleQueue,
  updateQueueItem
} from './queue'

/** Mismo tope que el render de miniaturas: por encima, el visor bloquearía la ventana. */
const MAX_VIEW_BYTES = 220 * 1024 * 1024

async function readModel(id: number): Promise<ModelData> {
  const row = getFileRowById(id)
  if (!row) return { ok: false, error: 'Este archivo ya no está en la biblioteca.' }
  try {
    if ((await stat(row.path)).size > MAX_VIEW_BYTES)
      return { ok: false, error: 'El archivo pesa más de 220 MB. Ábrelo en tu laminador.' }
    return { ok: true, data: await readFile(row.path) }
  } catch {
    return { ok: false, error: 'No se puede leer el archivo. ¿Está conectada la unidad?' }
  }
}

export function registerIpc(): void {
  ipcMain.handle('app:version', () => app.getVersion())

  ipcMain.handle('app:theme', (_e, mode: ThemeMode) => {
    nativeTheme.themeSource = mode === 'light' || mode === 'dark' ? mode : 'system'
  })

  ipcMain.handle('roots:list', () => listRoots())
  ipcMain.handle('roots:add', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const res = await dialog.showOpenDialog(win, {
      title: 'Elige una carpeta para la biblioteca',
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return addRootPath(res.filePaths[0])
  })
  ipcMain.handle('roots:addPath', (_e, path: string) => addRootPath(path))
  ipcMain.handle('roots:remove', (_e, id: number) => removeRoot(id))
  ipcMain.handle('roots:rename', (_e, id: number, label: string) => renameRoot(id, label))

  ipcMain.handle('scan:all', () => {
    void scanAll()
  })
  ipcMain.handle('scan:root', (_e, id: number) => {
    void scanRoot(id)
  })

  ipcMain.handle('stats:get', (_e, rootId?: number | null) => computeStats(rootId))
  ipcMain.handle('files:list', (_e, opts: ListFilesOptions) => listFiles(opts ?? {}))
  ipcMain.handle('files:detail', (_e, id: number) => getFileDetail(id))
  ipcMain.handle('files:trash', (_e, ids: number[]) => trashFiles(ids))
  ipcMain.handle('slicer:available', () => slicerAvailable())
  ipcMain.handle('files:slice', (_e, id: number) => sliceForStats(id))

  ipcMain.handle('dupes:list', () => listDuplicateGroups())

  /** Ejecuta una mutación y notifica a la UI para que refresque. */
  const mut = <T>(fn: () => T): T => {
    const r = fn()
    emitLibraryChanged()
    return r
  }

  ipcMain.handle('files:read', (_e, id: number) => readModel(id))
  ipcMain.handle('files:favorite', (_e, ids: number[], on: boolean) =>
    mut(() => setFavorite(ids, on))
  )
  // Sin avisar: la nota solo se ve en el panel que la está editando.
  ipcMain.handle('files:note', (_e, id: number, note: string) => setNote(id, note))

  ipcMain.handle('collections:list', () => listCollections())
  ipcMain.handle('collections:create', (_e, name: string, kind: CollectionKind) =>
    mut(() => createCollection(name, kind))
  )
  ipcMain.handle('collections:rename', (_e, id: number, name: string) =>
    mut(() => renameCollection(id, name))
  )
  ipcMain.handle('collections:delete', (_e, id: number) => mut(() => deleteCollection(id)))
  ipcMain.handle('collections:setFile', (_e, fileId: number, cid: number, member: boolean) =>
    mut(() => setFileCollection(fileId, cid, member))
  )
  ipcMain.handle('collections:setFiles', (_e, ids: number[], cid: number, member: boolean) =>
    mut(() => setFilesCollection(ids, cid, member))
  )
  ipcMain.handle('collections:files', (_e, cid: number) => listCollectionFiles(cid))

  ipcMain.handle('printers:list', () => listPrinters())
  ipcMain.handle('printers:create', (_e, name: string) => mut(() => createPrinter(name)))
  ipcMain.handle('printers:rename', (_e, id: number, name: string) =>
    mut(() => renamePrinter(id, name))
  )
  ipcMain.handle('printers:delete', (_e, id: number) => mut(() => deletePrinter(id)))

  ipcMain.handle('queue:list', () => listQueue())
  ipcMain.handle('queue:add', (_e, fileId: number, printerId: number | null) =>
    mut(() => addToQueue(fileId, printerId))
  )
  ipcMain.handle('queue:addMany', (_e, ids: number[]) => mut(() => queueFiles(ids)))
  ipcMain.handle('queue:toggle', (_e, fileId: number) => mut(() => toggleQueue(fileId)))
  ipcMain.handle('queue:remove', (_e, itemId: number) => mut(() => removeFromQueue(itemId)))
  ipcMain.handle(
    'queue:update',
    (_e, itemId: number, patch: { printerId?: number | null; printed?: boolean }) =>
      mut(() => updateQueueItem(itemId, patch))
  )
  ipcMain.handle('queue:move', (_e, itemId: number, direction: 'up' | 'down') =>
    mut(() => moveQueueItem(itemId, direction))
  )
  ipcMain.handle(
    'queue:place',
    (_e, itemId: number, printerId: number | null, beforeId: number | null) =>
      mut(() => placeQueueItem(itemId, printerId, beforeId))
  )

  ipcMain.handle('shell:reveal', (_e, path: string) => {
    shell.showItemInFolder(path)
  })
  ipcMain.handle('shell:open', async (_e, path: string) => {
    await shell.openPath(path)
  })
  ipcMain.handle('clipboard:write', (_e, text: string) => {
    clipboard.writeText(text)
  })
}
