import type { DateWindow, FileSort, FormatCount, ModelFormat } from '@shared/types'
import { formatCount } from '../lib/format'

export interface Filters {
  formats: ModelFormat[]
  dateWindow: DateWindow
  sort: FileSort
  onlyDuplicates: boolean
}

export const DEFAULT_FILTERS: Filters = {
  formats: [],
  dateWindow: 'any',
  sort: 'recent',
  onlyDuplicates: false
}

const DATE_LABELS: Record<DateWindow, string> = {
  any: 'Cualquier fecha',
  '24h': 'Últimas 24 h',
  '7d': 'Última semana',
  '30d': 'Último mes',
  '365d': 'Último año'
}

const SORT_LABELS: Record<FileSort, string> = {
  recent: 'Más recientes',
  oldest: 'Más antiguos',
  name: 'Nombre, A–Z',
  'name-desc': 'Nombre, Z–A',
  size: 'Más pesados',
  'size-asc': 'Más ligeros',
  time: 'Impresión más larga',
  'time-asc': 'Impresión más corta',
  grams: 'Más filamento',
  'grams-asc': 'Menos filamento'
}

export function readSort(): FileSort {
  const v = localStorage.getItem('sort')
  return v && v in SORT_LABELS ? (v as FileSort) : DEFAULT_FILTERS.sort
}

export function filtersActive(f: Filters): boolean {
  return f.formats.length > 0 || f.dateWindow !== 'any' || f.onlyDuplicates
}

export function FilterBar({
  filters,
  onChange,
  formats,
  counts
}: {
  filters: Filters
  onChange: (f: Filters) => void
  formats: FormatCount[]
  /** Muestra cuántos hay de cada formato (solo tiene sentido en la biblioteca). */
  counts: boolean
}) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]): void =>
    onChange({ ...filters, [k]: v })

  const toggleFormat = (fmt: ModelFormat): void =>
    set(
      'formats',
      filters.formats.includes(fmt)
        ? filters.formats.filter((x) => x !== fmt)
        : [...filters.formats, fmt]
    )

  return (
    <div className="filterbar">
      {formats.map(({ format, count }) => {
        const on = filters.formats.includes(format)
        return (
          <button
            key={format}
            className={`chip${on ? ' on' : ''}`}
            aria-pressed={on}
            onClick={() => toggleFormat(format)}
          >
            {format.toUpperCase()}
            {counts && <small>{formatCount(count)}</small>}
          </button>
        )
      })}
      <button
        className={`chip${filters.onlyDuplicates ? ' on' : ''}`}
        aria-pressed={filters.onlyDuplicates}
        onClick={() => set('onlyDuplicates', !filters.onlyDuplicates)}
      >
        Repetidos
      </button>
      {filtersActive(filters) && (
        <button
          className="chip bare"
          onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}
        >
          Limpiar filtros
        </button>
      )}

      <span className="spacer" />

      <select
        className="sel"
        aria-label="Fecha"
        value={filters.dateWindow}
        onChange={(e) => set('dateWindow', e.target.value as DateWindow)}
      >
        {Object.entries(DATE_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      <select
        className="sel"
        aria-label="Orden"
        value={filters.sort}
        onChange={(e) => set('sort', e.target.value as FileSort)}
      >
        {Object.entries(SORT_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )
}
