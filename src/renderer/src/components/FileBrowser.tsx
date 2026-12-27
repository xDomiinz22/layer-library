import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { FileSort, ModelFile } from '@shared/types'
import { VIEWABLE_FORMATS } from '@shared/types'
import {
  formatBytes,
  formatDims,
  formatDuration,
  formatGrams,
  plural,
  relativeTime
} from '../lib/format'
import { useFileActions } from '../lib/actions'
import { isTyping, overlayOpen } from '../lib/keys'
import type { ViewMode } from './BrowseTools'
import {
  CheckIcon,
  CloseIcon,
  CollectionsIcon,
  FormatGlyph,
  HeartIcon,
  PrinterIcon,
  TrashIcon
} from './icons'

export function thumbUrl(f: Pick<ModelFile, 'thumbStatus' | 'thumbFile'>): string | null {
  if (f.thumbStatus !== 'ready' || !f.thumbFile) return null
  if (f.thumbFile.startsWith('data:')) return f.thumbFile
  return `thumb://img/${f.thumbFile}`
}

export function Thumb({ f, glyph = 38 }: { f: ModelFile; glyph?: number }) {
  const url = thumbUrl(f)
  if (url) return <img src={url} alt="" loading="lazy" draggable={false} />
  if (f.thumbStatus === 'pending') return <span className="shimmer" />
  return (
    <span className="ph-glyph">
      <FormatGlyph format={f.format} size={glyph} />
    </span>
  )
}

export function FilamentDots({ colors }: { colors: string[] }) {
  if (colors.length === 0) return null
  return (
    <span className="dots" title={`${colors.length} colores de filamento`}>
      {colors.slice(0, 4).map((c) => (
        <span key={c} style={{ background: c }} />
      ))}
      {colors.length > 4 && <small>+{colors.length - 4}</small>}
    </span>
  )
}

const GAP = 16
const META_H = 53 // .card: hueco + nombre + línea de datos + separación entre filas
const PAD = 20 // .browser-scroll: padding horizontal
const LIST_ROW = 54

/** Ancho interior del contenedor con scroll. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = (): void => setW(el.clientWidth)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

const COLUMNS: { key: string; label: string; sort?: [FileSort, FileSort] }[] = [
  { key: 'name', label: 'Nombre', sort: ['name', 'name-desc'] },
  { key: 'format', label: 'Formato' },
  { key: 'dims', label: 'Dimensiones' },
  { key: 'time', label: 'Tiempo', sort: ['time', 'time-asc'] },
  { key: 'grams', label: 'Filamento', sort: ['grams', 'grams-asc'] },
  { key: 'size', label: 'Tamaño', sort: ['size', 'size-asc'] },
  { key: 'date', label: 'Modificado', sort: ['recent', 'oldest'] }
]
const ASCENDING: FileSort[] = ['name', 'time-asc', 'grams-asc', 'size-asc', 'oldest']

/**
 * Colección de archivos navegable: rejilla o lista virtualizadas, selección
 * múltiple, teclado y barra de acciones en lote.
 */
export function FileBrowser({
  files,
  mode,
  size,
  selectedId,
  onSelect,
  sort,
  onSort,
  onRemove
}: {
  files: ModelFile[]
  mode: ViewMode
  size: number
  selectedId: number | null
  onSelect: (id: number | null) => void
  sort?: FileSort
  onSort?: (s: FileSort) => void
  /** Si se pasa, la barra de lote ofrece quitar los archivos de la colección. */
  onRemove?: (files: ModelFile[]) => void
}) {
  const act = useFileActions()
  const scrollRef = useRef<HTMLDivElement>(null)
  const anchor = useRef<number | null>(null)
  const [checked, setChecked] = useState<ReadonlySet<number>>(new Set())

  const list = mode === 'list'
  const avail = Math.max(useWidth(scrollRef) - PAD * 2, size)
  const cols = list ? 1 : Math.max(1, Math.floor((avail + GAP) / (size + GAP)))
  const rowH = list ? LIST_ROW : Math.round((avail - (cols - 1) * GAP) / cols) + META_H

  const virt = useVirtualizer({
    count: Math.ceil(files.length / cols),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    overscan: list ? 10 : 3,
    paddingEnd: 72
  })

  const indexOf = useMemo(() => new Map(files.map((f, i) => [f.id, i])), [files])
  const latest = useRef({ indexOf, selectedId, cols })
  latest.current = { indexOf, selectedId, cols }

  // Al cambiar columnas o tamaño, vuelve a medir y no pierde de vista lo seleccionado.
  useEffect(() => {
    virt.measure()
    const { indexOf: idx, selectedId: sel } = latest.current
    const i = sel != null ? idx.get(sel) : undefined
    if (i != null) virt.scrollToIndex(Math.floor(i / cols), { align: 'auto' })
  }, [cols, rowH, virt])

  // Lo que deja de verse (filtro, borrado) deja de estar seleccionado: una
  // acción en lote nunca debe tocar archivos que no están en pantalla.
  useEffect(() => {
    setChecked((cur) => {
      const next = [...cur].filter((id) => indexOf.has(id))
      return next.length === cur.size ? cur : new Set(next)
    })
  }, [indexOf])

  const chosen = useMemo(
    () => (checked.size === 0 ? [] : files.filter((f) => checked.has(f.id))),
    [files, checked]
  )
  const clear = useCallback(() => setChecked(new Set()), [])

  const toggle = (id: number): void => {
    anchor.current = id
    setChecked((cur) => {
      const next = new Set(cur)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  const range = (id: number): void => {
    const a = indexOf.get(anchor.current ?? selectedId ?? id) ?? indexOf.get(id)!
    const b = indexOf.get(id)!
    setChecked((cur) => {
      const next = new Set(cur)
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) next.add(files[i].id)
      return next
    })
  }
  const click = (e: React.MouseEvent, f: ModelFile): void => {
    if (e.shiftKey) return range(f.id)
    if (e.ctrlKey || e.metaKey || checked.size > 0) return toggle(f.id)
    anchor.current = f.id
    onSelect(f.id)
  }

  // En captura: va antes que el Esc de la app, que cierra el panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (overlayOpen() || isTyping(e)) return
      const el = e.target as HTMLElement
      // Un botón enfocado conserva Intro y Espacio, salvo que sea la propia tarjeta.
      const onButton = el.closest?.('button') != null && !el.classList.contains('card-hit')
      const done = (): void => {
        e.preventDefault()
        e.stopImmediatePropagation()
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        done()
        setChecked(new Set(files.map((f) => f.id)))
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape' && checked.size > 0) {
        done()
        clear()
        return
      }

      const at = selectedId != null ? indexOf.get(selectedId) : undefined
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]
      if (step) {
        if (files.length === 0) return
        done()
        const to = at == null ? 0 : at + step
        if (to < 0 || to >= files.length) return
        anchor.current = files[to].id
        onSelect(files[to].id)
        virt.scrollToIndex(Math.floor(to / cols), { align: 'auto' })
        return
      }

      const cur = at != null ? files[at] : null
      const targets = chosen.length > 0 ? chosen : cur ? [cur] : []
      if (targets.length === 0) return
      const key = e.key.toLowerCase()
      if (key === 'enter' && cur && !onButton) act.open(cur)
      else if (key === ' ' && cur && !onButton) {
        if (VIEWABLE_FORMATS.includes(cur.format)) act.view3d(cur)
      } else if (e.repeat) return
      else if (key === 'f') void act.favorite(targets, !targets.every((f) => f.favorite))
      else if (key === 'q') void act.queue(targets)
      else if (key === 'c') act.collect(targets)
      else if (key === 'delete') void act.trash(targets)
      else return
      done()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [files, indexOf, selectedId, checked, chosen, cols, act, virt, onSelect, clear])

  const item = (f: ModelFile) => {
    const on = checked.has(f.id)
    const props = {
      f,
      on,
      selected: f.id === selectedId,
      onClick: (e: React.MouseEvent) => click(e, f),
      onOpen: () => {
        if (checked.size === 0) act.open(f)
      },
      onCheck: (e: React.MouseEvent) => (e.shiftKey ? range(f.id) : toggle(f.id)),
      onFavorite: () => void act.favorite([f], !f.favorite),
      onMenu: (e: React.MouseEvent) => act.menu(e, on ? chosen : [f])
    }
    return list ? <Row key={f.id} {...props} /> : <Card key={f.id} {...props} />
  }

  return (
    <div className={`browser${list ? ' as-list' : ''}${checked.size > 0 ? ' selecting' : ''}`}>
      {list && (
        <div className="row row-head">
          {COLUMNS.map((c) => {
            const active = sort != null && c.sort?.includes(sort)
            return (
              <span key={c.key} className={`c-${c.key}`}>
                {c.sort && onSort ? (
                  <button
                    className={active ? 'on' : ''}
                    onClick={() => onSort(sort === c.sort![0] ? c.sort![1] : c.sort![0])}
                  >
                    {c.label}
                    {active && (ASCENDING.includes(sort) ? ' ↑' : ' ↓')}
                  </button>
                ) : (
                  c.label
                )}
              </span>
            )
          })}
        </div>
      )}
      <div className="browser-scroll" ref={scrollRef}>
        <div className="browser-inner" style={{ height: virt.getTotalSize() }}>
          {virt.getVirtualItems().map((vr) => (
            <div
              key={vr.key}
              className="browser-row"
              style={{
                height: rowH,
                transform: `translateY(${vr.start}px)`,
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`
              }}
            >
              {files.slice(vr.index * cols, (vr.index + 1) * cols).map(item)}
            </div>
          ))}
        </div>
      </div>
      {chosen.length > 0 && <BulkBar files={chosen} onClear={clear} onRemove={onRemove} />}
    </div>
  )
}

interface ItemProps {
  f: ModelFile
  on: boolean
  selected: boolean
  onClick: (e: React.MouseEvent) => void
  onOpen: () => void
  onCheck: (e: React.MouseEvent) => void
  onFavorite: () => void
  onMenu: (e: React.MouseEvent) => void
}

function CheckButton({ f, on, onCheck }: Pick<ItemProps, 'f' | 'on' | 'onCheck'>) {
  return (
    <button
      className={`check${on ? ' on' : ''}`}
      role="checkbox"
      aria-checked={on}
      aria-label={`Seleccionar ${f.name}`}
      tabIndex={-1}
      onClick={onCheck}
    >
      {on && <CheckIcon size={13} plain />}
    </button>
  )
}

function FavButton({ f, onFavorite }: Pick<ItemProps, 'f' | 'onFavorite'>) {
  return (
    <button
      className={`fav${f.favorite ? ' on' : ''}`}
      aria-pressed={f.favorite}
      aria-label={`Favorito: ${f.name}`}
      title={f.favorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
      tabIndex={-1}
      onClick={onFavorite}
    >
      <HeartIcon size={15} filled={f.favorite} />
    </button>
  )
}

function Card({ f, on, selected, onClick, onOpen, onCheck, onFavorite, onMenu }: ItemProps) {
  const facts = [
    f.format.toUpperCase(),
    f.printSeconds != null ? formatDuration(f.printSeconds) : formatBytes(f.size),
    f.filamentG != null ? formatGrams(f.filamentG) : null
  ].filter(Boolean)
  return (
    <div className={`card${selected ? ' current' : ''}${on ? ' checked' : ''}`} onContextMenu={onMenu}>
      <button
        className="card-hit"
        title={f.relPath}
        aria-label={f.name}
        onClick={onClick}
        onDoubleClick={onOpen}
      >
        <span className="tile">
          <Thumb f={f} />
        </span>
        <span className="card-name">{f.name}</span>
        <span className="card-meta">
          <span className="ellipsis">{facts.join(' · ')}</span>
          <FilamentDots colors={f.filamentColors} />
        </span>
      </button>
      <CheckButton f={f} on={on} onCheck={onCheck} />
      <FavButton f={f} onFavorite={onFavorite} />
    </div>
  )
}

function Row({ f, on, selected, onClick, onOpen, onCheck, onFavorite, onMenu }: ItemProps) {
  const dir = f.relPath.slice(0, -f.name.length - 1)
  return (
    <div className={`card row${selected ? ' current' : ''}${on ? ' checked' : ''}`} onContextMenu={onMenu}>
      <button
        className="card-hit"
        title={f.relPath}
        aria-label={f.name}
        onClick={onClick}
        onDoubleClick={onOpen}
      />
      <span className="c-name">
        <CheckButton f={f} on={on} onCheck={onCheck} />
        <span className="tile">
          <Thumb f={f} glyph={18} />
        </span>
        <span className="c-title">
          <span className="ellipsis">{f.name}</span>
          {dir && <span className="ellipsis faint">{dir}</span>}
        </span>
        <FavButton f={f} onFavorite={onFavorite} />
      </span>
      <span className="c-format">{f.format.toUpperCase()}</span>
      <span className="c-dims">{formatDims(f.dim)}</span>
      <span className="c-time">{formatDuration(f.printSeconds)}</span>
      <span className="c-grams">
        {formatGrams(f.filamentG)}
        <FilamentDots colors={f.filamentColors} />
      </span>
      <span className="c-size">{formatBytes(f.size)}</span>
      <span className="c-date">{relativeTime(f.mtimeMs)}</span>
    </div>
  )
}

function BulkBar({
  files,
  onClear,
  onRemove
}: {
  files: ModelFile[]
  onClear: () => void
  onRemove?: (files: ModelFile[]) => void
}) {
  const act = useFileActions()
  const seconds = files.reduce((s, f) => s + (f.printSeconds ?? 0), 0)
  const grams = files.reduce((s, f) => s + (f.filamentG ?? 0), 0)
  const allFav = files.every((f) => f.favorite)
  return (
    <div className="bulk" role="toolbar" aria-label="Acciones sobre la selección">
      <span className="bulk-sum">
        <b>{plural(files.length, 'seleccionado', 'seleccionados')}</b>
        <small>
          {[
            formatBytes(files.reduce((s, f) => s + f.size, 0)),
            seconds > 0 && formatDuration(seconds),
            grams > 0 && formatGrams(grams)
          ]
            .filter(Boolean)
            .join(' · ')}
        </small>
      </span>
      <button className="btn ghost" onClick={() => void act.favorite(files, !allFav)}>
        <HeartIcon size={15} filled={allFav} />
        <span>{allFav ? 'Quitar favorito' : 'Favorito'}</span>
      </button>
      <button className="btn ghost" onClick={() => void act.queue(files)}>
        <PrinterIcon size={15} plain />
        <span>A la cola</span>
      </button>
      <button className="btn ghost" onClick={() => act.collect(files)}>
        <CollectionsIcon size={15} plain />
        <span>Colección</span>
      </button>
      {onRemove && (
        <button className="btn ghost" onClick={() => onRemove(files)}>
          <span>Quitar de aquí</span>
        </button>
      )}
      <button className="btn ghost danger" onClick={() => void act.trash(files)}>
        <TrashIcon size={15} plain />
        <span>Papelera</span>
      </button>
      <button className="icon-btn" onClick={onClear} title="Quitar selección (Esc)" aria-label="Quitar selección">
        <CloseIcon size={15} />
      </button>
    </div>
  )
}
