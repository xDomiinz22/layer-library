import { useCallback, useEffect, useRef, useState } from 'react'
import type { Collection, CollectionKind, ModelFile } from '@shared/types'
import { FileBrowser } from './FileBrowser'
import { BrowseTools, type ViewMode } from './BrowseTools'
import { formatCount } from '../lib/format'
import { confirmDialog, promptDialog } from '../lib/dialog'
import { toast } from '../lib/toast'
import { CollectionsIcon, PencilIcon, PlusIcon, TrashIcon } from './icons'

export function CollectionsView({
  mode,
  onMode,
  size,
  onSize,
  selectedId,
  onSelect
}: {
  mode: ViewMode
  onMode: (m: ViewMode) => void
  size: number
  onSize: (s: number) => void
  selectedId: number | null
  onSelect: (id: number | null) => void
}) {
  const [collections, setCollections] = useState<Collection[] | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const [files, setFiles] = useState<ModelFile[]>([])
  const request = useRef(0)

  const refresh = useCallback(async () => {
    const c = await window.api.listCollections()
    setCollections(c)
    setActiveId((cur) => (c.some((x) => x.id === cur) ? cur : (c[0]?.id ?? null)))
  }, [])

  useEffect(() => {
    void refresh()
    return window.api.onLibraryChanged(() => void refresh())
  }, [refresh])

  useEffect(() => {
    const id = ++request.current
    if (activeId == null) {
      setFiles([])
      return
    }
    void window.api.listCollectionFiles(activeId).then((f) => {
      if (id === request.current) setFiles(f)
    })
  }, [activeId, collections])

  const create = async (kind: CollectionKind): Promise<void> => {
    const name = await promptDialog({
      title: kind === 'creator' ? 'Nuevo creador' : 'Nueva colección',
      placeholder: kind === 'creator' ? 'p. ej. Fotis Mint' : 'p. ej. Para regalar',
      confirmLabel: 'Crear'
    })
    if (!name) return
    const c = await window.api.createCollection(name, kind)
    await refresh()
    setActiveId(c.id)
  }
  const rename = async (c: Collection): Promise<void> => {
    const name = await promptDialog({
      title: 'Renombrar',
      defaultValue: c.name,
      confirmLabel: 'Guardar'
    })
    if (!name || name === c.name) return
    await window.api.renameCollection(c.id, name)
    await refresh()
  }
  const remove = async (c: Collection): Promise<void> => {
    const ok = await confirmDialog({
      title: `¿Eliminar “${c.name}”?`,
      message: 'Se borra la colección, no los archivos.',
      confirmLabel: 'Eliminar',
      danger: true
    })
    if (!ok) return
    await window.api.deleteCollection(c.id)
    await refresh()
    toast(`“${c.name}” eliminada`)
  }

  if (collections == null) return <div className="page" />
  const active = collections.find((c) => c.id === activeId) ?? null

  const section = (kind: CollectionKind, label: string, add: string) => {
    const mine = collections.filter((c) => c.kind === kind)
    return (
      <section>
        <header className="side-title">
          <span>{label}</span>
          <button className="icon-btn" title={add} aria-label={add} onClick={() => void create(kind)}>
            <PlusIcon size={14} />
          </button>
        </header>
        {mine.map((c) => (
          <button
            key={c.id}
            className={`side-item${c.id === activeId ? ' on' : ''}`}
            onClick={() => {
              setActiveId(c.id)
              onSelect(null)
            }}
          >
            <span className="ellipsis">{c.name}</span>
            <span className="count">{formatCount(c.fileCount)}</span>
          </button>
        ))}
        {mine.length === 0 && <p className="faint side-none">Ninguno todavía</p>}
      </section>
    )
  }

  return (
    <div className="collections">
      <nav className="coll-side" aria-label="Colecciones">
        {section('collection', 'Colecciones', 'Nueva colección')}
        {section('creator', 'Creadores', 'Nuevo creador')}
      </nav>

      <div className="page">
        {active == null ? (
          <div className="blank">
            <CollectionsIcon size={30} plain />
            <h2>Agrupa tus modelos</h2>
            <p>Por proyecto, por ocasión o por creador. Un modelo puede estar en varias a la vez.</p>
            <button className="btn accent" onClick={() => void create('collection')}>
              <PlusIcon size={15} plain />
              Crear colección
            </button>
          </div>
        ) : (
          <>
            <header className="page-head">
              <div>
                <h1 className="ellipsis">{active.name}</h1>
                <p>
                  {formatCount(active.fileCount)} {active.fileCount === 1 ? 'modelo' : 'modelos'}
                </p>
              </div>
              <button
                className="icon-btn"
                title="Renombrar"
                aria-label="Renombrar"
                onClick={() => void rename(active)}
              >
                <PencilIcon size={15} />
              </button>
              <button
                className="icon-btn"
                title="Eliminar colección"
                aria-label="Eliminar colección"
                onClick={() => void remove(active)}
              >
                <TrashIcon size={15} plain />
              </button>
              <BrowseTools mode={mode} onMode={onMode} size={size} onSize={onSize} />
            </header>
            {active.fileCount === 0 ? (
              <div className="blank">
                <CollectionsIcon size={30} plain />
                <h2>Aún no hay modelos aquí</h2>
                <p>
                  Selecciona modelos en la biblioteca y pulsa <kbd>C</kbd> para añadirlos.
                </p>
              </div>
            ) : (
              <FileBrowser
                key={active.id}
                files={files}
                mode={mode}
                size={size}
                selectedId={selectedId}
                onSelect={onSelect}
                onRemove={(fs) =>
                  void window.api.setFilesCollection(
                    fs.map((f) => f.id),
                    active.id,
                    false
                  )
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}
