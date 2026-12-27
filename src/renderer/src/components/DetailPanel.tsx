import { useCallback, useEffect, useRef, useState } from 'react'
import type { Collection, FileDetail, ModelFile } from '@shared/types'
import { VIEWABLE_FORMATS } from '@shared/types'
import { thumbUrl } from './FileBrowser'
import {
  formatBytes,
  formatDims,
  formatDuration,
  formatGrams,
  formatTris,
  fullDate
} from '../lib/format'
import { useFileActions } from '../lib/actions'
import { toast } from '../lib/toast'
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  CubeIcon,
  FolderOpenIcon,
  HeartIcon,
  OpenIcon,
  PlusIcon,
  PrinterIcon,
  RefreshIcon,
  TrashIcon
} from './icons'

const NO_PREVIEW: Partial<Record<ModelFile['format'], string>> = {
  step: 'Los STEP no tienen vista previa',
  gcode: 'Este G-code no trae miniatura'
}

/** Nota con guardado automático. Se monta una por archivo (key = id). */
function NoteField({ file }: { file: ModelFile }) {
  const [text, setText] = useState(file.note)
  const saved = useRef(file.note)
  const current = useRef(text)
  current.current = text

  const save = useCallback(() => {
    if (current.current === saved.current) return
    saved.current = current.current
    void window.api.setNote(file.id, current.current)
  }, [file.id])

  useEffect(() => {
    const t = setTimeout(save, 600)
    return () => clearTimeout(t)
  }, [text, save])
  // Al cambiar de archivo no se pierde lo último que se escribió.
  useEffect(() => save, [save])

  return (
    <textarea
      className="field note"
      rows={2}
      placeholder="Soportes, orientación, material que mejor va…"
      aria-label="Nota"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.blur()
      }}
    />
  )
}

export function DetailPanel({ fileId, onClose }: { fileId: number | null; onClose: () => void }) {
  const act = useFileActions()
  // Mantiene el contenido montado durante la animación de salida.
  const [shownId, setShownId] = useState<number | null>(fileId)
  const [detail, setDetail] = useState<FileDetail | null | undefined>(undefined)
  const [collections, setCollections] = useState<Collection[]>([])
  const [slicerOk, setSlicerOk] = useState(false)
  const [slicing, setSlicing] = useState<number | null>(null)

  useEffect(() => {
    void window.api.slicerAvailable().then(setSlicerOk)
  }, [])

  useEffect(() => {
    if (fileId != null) {
      setShownId(fileId)
      return
    }
    const t = setTimeout(() => setShownId(null), 320)
    return () => clearTimeout(t)
  }, [fileId])

  // Carga y sigue los cambios. El detalle anterior se queda hasta tener el
  // nuevo: al recorrer modelos con las flechas el panel no parpadea.
  useEffect(() => {
    if (shownId == null) {
      setDetail(undefined)
      return
    }
    let stale = false
    const load = async (): Promise<void> => {
      const [d, c] = await Promise.all([
        window.api.getFileDetail(shownId),
        window.api.listCollections()
      ])
      if (stale) return
      setDetail(d)
      setCollections(c)
    }
    void load()
    const off = window.api.onLibraryChanged(() => void load())
    return () => {
      stale = true
      off()
    }
  }, [shownId])

  const open = fileId != null
  return (
    <aside className={`detail${open ? ' open' : ''}`} aria-hidden={!open} aria-label="Detalle del modelo">
      {shownId != null &&
        (detail === undefined ? (
          <div className="detail-body">
            <div className="detail-preview shimmer" />
          </div>
        ) : detail === null ? (
          <div className="detail-body">
            <p className="faint">Este archivo ya no está en la biblioteca.</p>
            <button className="btn" onClick={onClose}>
              Cerrar
            </button>
          </div>
        ) : (
          <Detail
            detail={detail}
            collections={collections}
            slicerOk={slicerOk}
            slicing={slicing === detail.file.id}
            onSlicing={setSlicing}
            onClose={onClose}
            onTrash={async () => {
              if (await act.trash([detail.file])) onClose()
            }}
          />
        ))}
    </aside>
  )
}

function Detail({
  detail,
  collections,
  slicerOk,
  slicing,
  onSlicing,
  onClose,
  onTrash
}: {
  detail: FileDetail
  collections: Collection[]
  slicerOk: boolean
  slicing: boolean
  onSlicing: (id: number | null) => void
  onClose: () => void
  onTrash: () => void
}) {
  const act = useFileActions()
  const f = detail.file
  const url = thumbUrl(f)
  const viewable = VIEWABLE_FORMATS.includes(f.format)
  const mine = collections.filter((c) => detail.collectionIds.includes(c.id))

  const slice = async (): Promise<void> => {
    onSlicing(f.id)
    toast(`Laminando “${f.name}”. Puede tardar un par de minutos`)
    try {
      const r = await window.api.sliceForStats(f.id)
      if (r.ok) toast('Tiempo y gramos calculados', 'success')
      else toast(r.error ?? 'No se pudo laminar', 'danger')
    } finally {
      onSlicing(null)
    }
  }
  const copyPath = (): void => {
    void window.api.copyText(f.path)
    toast('Ruta copiada')
  }

  const hasPrint = f.printSeconds != null || f.filamentG != null

  return (
    <>
      <header className="detail-head">
        <h2 title={f.name}>{f.name}</h2>
        <button
          className={`icon-btn fav-lg${f.favorite ? ' on' : ''}`}
          aria-pressed={f.favorite}
          title={f.favorite ? 'Quitar de favoritos (F)' : 'Marcar como favorito (F)'}
          aria-label="Favorito"
          onClick={() => void act.favorite([f], !f.favorite)}
        >
          <HeartIcon size={17} filled={f.favorite} />
        </button>
        <button className="icon-btn" onClick={onClose} title="Cerrar (Esc)" aria-label="Cerrar">
          <CloseIcon size={16} />
        </button>
      </header>

      <div className="detail-body">
        <div className="detail-preview tile">
          {url ? (
            <img src={url} alt={f.name} draggable={false} />
          ) : (
            <span className="faint">
              {f.thumbStatus === 'pending'
                ? 'Generando miniatura…'
                : (NO_PREVIEW[f.format] ?? 'Sin miniatura')}
            </span>
          )}
          {viewable && (
            <button className="btn view3d" onClick={() => act.view3d(f)} title="Ver en 3D (Espacio)">
              <CubeIcon size={15} />
              Ver en 3D
            </button>
          )}
        </div>

        <div className="detail-actions">
          <button className="btn accent" onClick={() => act.open(f)}>
            <OpenIcon size={15} plain />
            Abrir
          </button>
          <button
            className={`btn${detail.inQueue ? ' on' : ''}`}
            aria-pressed={detail.inQueue}
            title={detail.inQueue ? 'Quitar de la cola' : 'Añadir a la cola (Q)'}
            onClick={() => void window.api.toggleQueue(f.id)}
          >
            {detail.inQueue ? <CheckIcon size={15} plain /> : <PrinterIcon size={15} plain />}
            {detail.inQueue ? 'En cola' : 'A la cola'}
          </button>
          <button
            className="btn square"
            title="Ver en carpeta"
            aria-label="Ver en carpeta"
            onClick={() => void window.api.revealInExplorer(f.path)}
          >
            <FolderOpenIcon size={16} plain />
          </button>
          <button className="btn square" title="Copiar ruta" aria-label="Copiar ruta" onClick={copyPath}>
            <CopyIcon size={15} plain />
          </button>
        </div>

        {hasPrint && (
          <div className="print-card">
            <div>
              <b>{formatDuration(f.printSeconds)}</b>
              <span>
                {f.plateCount && f.plateCount > 1 ? `en ${f.plateCount} platos` : 'de impresión'}
              </span>
            </div>
            <div>
              <b>{formatGrams(f.filamentG)}</b>
              <span>{f.filamentTypes.join(', ') || 'de filamento'}</span>
            </div>
            {f.filamentColors.length > 0 && (
              <div className="print-colors">
                {f.filamentColors.map((c) => (
                  <span key={c} style={{ background: c }} title={c} />
                ))}
              </div>
            )}
            {f.printSource === 'sliced' && (
              <p className="faint">Calculado con tu laminador, no viene en el archivo.</p>
            )}
          </div>
        )}
        {f.format === '3mf' && !hasPrint && slicerOk && (
          <button className={`btn slice${slicing ? ' busy' : ''}`} onClick={slice} disabled={slicing}>
            <RefreshIcon size={15} plain />
            {slicing ? 'Laminando…' : 'Calcular tiempo y peso'}
          </button>
        )}

        <section>
          <h3>Nota</h3>
          <NoteField key={f.id} file={f} />
        </section>

        <section>
          <h3>Colecciones</h3>
          <div className="tags">
            {mine.map((c) => (
              <span key={c.id} className="tag">
                <span className="ellipsis">{c.name}</span>
                <button
                  aria-label={`Quitar de ${c.name}`}
                  title={`Quitar de ${c.name}`}
                  onClick={() => void window.api.setFileCollection(f.id, c.id, false)}
                >
                  <CloseIcon size={11} />
                </button>
              </span>
            ))}
            <button className="chip" onClick={() => act.collect([f])}>
              <PlusIcon size={12} plain />
              Añadir
            </button>
          </div>
        </section>

        <section>
          <h3>Archivo</h3>
          <dl className="kv">
            <dt>Formato</dt>
            <dd>
              {f.format.toUpperCase()}, {formatBytes(f.size)}
            </dd>
            {f.dim && (
              <>
                <dt>Dimensiones</dt>
                <dd>{formatDims(f.dim)}</dd>
              </>
            )}
            {f.triCount != null && (
              <>
                <dt>Malla</dt>
                <dd>{formatTris(f.triCount)}</dd>
              </>
            )}
            <dt>Modificado</dt>
            <dd>{fullDate(f.mtimeMs)}</dd>
            <dt>Biblioteca</dt>
            <dd>{detail.rootLabel}</dd>
            <dt>Ruta</dt>
            <dd className="selectable">{f.relPath}</dd>
            <dt>Huella</dt>
            <dd className="mono" title={f.hash ?? undefined}>
              {f.hash ? `${f.hash.slice(0, 16)}…` : 'pendiente'}
            </dd>
          </dl>
        </section>

        {detail.duplicates.length > 0 && (
          <section>
            <h3>
              {detail.duplicates.length === 1
                ? 'Hay otra copia idéntica'
                : `Hay otras ${detail.duplicates.length} copias idénticas`}
            </h3>
            {detail.duplicates.map((d) => (
              <button
                key={d.id}
                className="dup-row"
                title={`Ver en carpeta: ${d.path}`}
                onClick={() => void window.api.revealInExplorer(d.path)}
              >
                <span className="ellipsis">{d.relPath}</span>
                <span className="faint">{d.rootLabel}</span>
              </button>
            ))}
          </section>
        )}

        <button className="btn ghost danger" onClick={onTrash}>
          <TrashIcon size={15} plain />
          Mover a la papelera
        </button>
      </div>
    </>
  )
}
