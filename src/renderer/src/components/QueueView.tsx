import { useCallback, useEffect, useState } from 'react'
import type { Printer, QueueItem } from '@shared/types'
import { Thumb } from './FileBrowser'
import { formatBytes, formatDuration, formatGrams, plural } from '../lib/format'
import { confirmDialog, promptDialog } from '../lib/dialog'
import { toast } from '../lib/toast'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  CloseIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
  UndoIcon
} from './icons'

/** Dónde caería el trabajo que se está arrastrando. */
interface DropSpot {
  printerId: number | null
  beforeId: number | null
}

function totals(items: QueueItem[]): string {
  const s = items.reduce((a, i) => a + (i.file.printSeconds ?? 0), 0)
  const g = items.reduce((a, i) => a + (i.file.filamentG ?? 0), 0)
  return [s > 0 && formatDuration(s), g > 0 && formatGrams(g)].filter(Boolean).join(' · ')
}

export function QueueView({
  selectedId,
  onSelect
}: {
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const [printers, setPrinters] = useState<Printer[]>([])
  const [items, setItems] = useState<QueueItem[] | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [spot, setSpot] = useState<DropSpot | null>(null)

  const refresh = useCallback(async () => {
    const [p, q] = await Promise.all([window.api.listPrinters(), window.api.listQueue()])
    setPrinters(p)
    setItems(q)
  }, [])

  useEffect(() => {
    void refresh()
    return window.api.onLibraryChanged(() => void refresh())
  }, [refresh])

  const addPrinter = async (): Promise<void> => {
    const name = await promptDialog({
      title: 'Nueva impresora',
      placeholder: 'p. ej. Bambu A1',
      confirmLabel: 'Añadir'
    })
    if (!name) return
    await window.api.createPrinter(name)
    toast(`Impresora “${name}” añadida`, 'success')
    await refresh()
  }
  const renamePrinter = async (p: Printer): Promise<void> => {
    const name = await promptDialog({
      title: 'Renombrar impresora',
      defaultValue: p.name,
      confirmLabel: 'Guardar'
    })
    if (!name || name === p.name) return
    await window.api.renamePrinter(p.id, name)
    await refresh()
  }
  const deletePrinter = async (p: Printer): Promise<void> => {
    const ok = await confirmDialog({
      title: `¿Eliminar “${p.name}”?`,
      message: 'Sus trabajos no se pierden: pasan a “Sin asignar”.',
      confirmLabel: 'Eliminar',
      danger: true
    })
    if (!ok) return
    await window.api.deletePrinter(p.id)
    await refresh()
  }

  if (items == null) return <div className="page" />

  const pending = items.filter((i) => !i.printed)
  const printed = items.filter((i) => i.printed)
  const sum = totals(pending)

  const clearPrinted = async (): Promise<void> => {
    await Promise.all(printed.map((i) => window.api.removeFromQueue(i.id)))
    await refresh()
  }

  const drop = async (): Promise<void> => {
    if (dragId != null && spot && spot.beforeId !== dragId) {
      await window.api.placeQueueItem(dragId, spot.printerId, spot.beforeId)
      await refresh()
    }
    setDragId(null)
    setSpot(null)
  }

  const lanes: { printer: Printer | null; items: QueueItem[] }[] = [
    ...printers.map((p) => ({ printer: p, items: pending.filter((i) => i.printerId === p.id) })),
    { printer: null, items: pending.filter((i) => i.printerId == null) }
  ]

  const job = (it: QueueItem, i: number, all: QueueItem[]) => (
    <article
      key={it.id}
      className={`job${it.printed ? ' done' : ''}${it.file.id === selectedId ? ' current' : ''}${
        it.id === dragId ? ' dragging' : ''
      }${spot && spot.beforeId === it.id && dragId !== it.id ? ' drop-before' : ''}`}
      draggable={!it.printed}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', it.file.name)
        setDragId(it.id)
      }}
      onDragEnd={() => {
        setDragId(null)
        setSpot(null)
      }}
      onDragOver={(e) => {
        if (dragId == null || it.printed) return
        e.preventDefault()
        e.stopPropagation()
        const r = e.currentTarget.getBoundingClientRect()
        const before = e.clientY < r.top + r.height / 2 ? it.id : (all[i + 1]?.id ?? null)
        if (spot?.beforeId !== before || spot?.printerId !== it.printerId)
          setSpot({ printerId: it.printerId, beforeId: before })
      }}
    >
      <button className="job-main" onClick={() => onSelect(it.file.id)}>
        <span className="tile">
          <Thumb f={it.file} glyph={20} />
        </span>
        <span className="job-text">
          <span className="job-name">{it.file.name}</span>
          <span className="faint">{totals([it]) || formatBytes(it.file.size)}</span>
        </span>
      </button>
      <div className="job-tools">
        {!it.printed && (
          <>
            <select
              className="sel sm"
              aria-label="Impresora"
              value={it.printerId ?? ''}
              onChange={(e) =>
                void window.api
                  .updateQueueItem(it.id, {
                    printerId: e.target.value ? Number(e.target.value) : null
                  })
                  .then(refresh)
              }
            >
              <option value="">Sin asignar</option>
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <span className="spacer" />
            <button
              className="icon-btn"
              title="Subir"
              aria-label="Subir"
              disabled={i === 0}
              onClick={() => void window.api.moveQueueItem(it.id, 'up').then(refresh)}
            >
              <ArrowUpIcon size={14} />
            </button>
            <button
              className="icon-btn"
              title="Bajar"
              aria-label="Bajar"
              disabled={i === all.length - 1}
              onClick={() => void window.api.moveQueueItem(it.id, 'down').then(refresh)}
            >
              <ArrowDownIcon size={14} />
            </button>
          </>
        )}
        {it.printed && <span className="spacer" />}
        <button
          className="icon-btn"
          title={it.printed ? 'Volver a la cola' : 'Marcar como impreso'}
          aria-label={it.printed ? 'Volver a la cola' : 'Marcar como impreso'}
          onClick={() =>
            void window.api.updateQueueItem(it.id, { printed: !it.printed }).then(refresh)
          }
        >
          {it.printed ? <UndoIcon size={14} /> : <CheckIcon size={15} />}
        </button>
        <button
          className="icon-btn"
          title="Quitar de la cola"
          aria-label="Quitar de la cola"
          onClick={() => void window.api.removeFromQueue(it.id).then(refresh)}
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </article>
  )

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Cola de impresión</h1>
          <p>
            {pending.length === 0
              ? 'Nada pendiente'
              : `${plural(pending.length, 'trabajo', 'trabajos')}${sum ? ` · ${sum} en total` : ''}`}
          </p>
        </div>
        <button className="btn" onClick={addPrinter}>
          <PlusIcon size={15} plain />
          Impresora
        </button>
      </header>

      {items.length === 0 && printers.length === 0 ? (
        <div className="blank">
          <PrinterIcon size={30} plain />
          <h2>La cola está vacía</h2>
          <p>
            Elige un modelo en la biblioteca y pulsa “A la cola”, o la tecla <kbd>Q</kbd>. Añade tus
            impresoras para repartir los trabajos entre ellas.
          </p>
        </div>
      ) : (
        <div className="lanes">
          {lanes.map(({ printer, items: jobs }) => {
            const pid = printer?.id ?? null
            const over = spot != null && spot.printerId === pid
            return (
              <section
                key={pid ?? 'none'}
                className={`lane${over ? ' over' : ''}`}
                onDragOver={(e) => {
                  if (dragId == null) return
                  e.preventDefault()
                  if (!over || spot.beforeId != null) setSpot({ printerId: pid, beforeId: null })
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  void drop()
                }}
              >
                <header className="lane-head">
                  <div>
                    <h2 className="ellipsis">{printer?.name ?? 'Sin asignar'}</h2>
                    <span className="faint">{totals(jobs) || plural(jobs.length, 'trabajo', 'trabajos')}</span>
                  </div>
                  {printer && (
                    <>
                      <button
                        className="icon-btn"
                        title="Renombrar"
                        aria-label={`Renombrar ${printer.name}`}
                        onClick={() => void renamePrinter(printer)}
                      >
                        <PencilIcon size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        title="Eliminar impresora"
                        aria-label={`Eliminar ${printer.name}`}
                        onClick={() => void deletePrinter(printer)}
                      >
                        <TrashIcon size={14} plain />
                      </button>
                    </>
                  )}
                </header>
                <div className="lane-body">
                  {jobs.map(job)}
                  {jobs.length === 0 && <p className="lane-empty">Arrastra aquí un trabajo</p>}
                  {over && spot.beforeId == null && jobs.length > 0 && <div className="drop-end" />}
                </div>
              </section>
            )
          })}

          {printed.length > 0 && (
            <section className="lane printed">
              <header className="lane-head">
                <div>
                  <h2>Impresos</h2>
                  <span className="faint">{totals(printed) || plural(printed.length, 'trabajo', 'trabajos')}</span>
                </div>
                <button className="btn ghost sm" onClick={clearPrinted}>
                  Vaciar
                </button>
              </header>
              <div className="lane-body">{printed.map(job)}</div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
