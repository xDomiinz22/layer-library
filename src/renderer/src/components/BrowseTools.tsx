import { LibraryIcon, ListIcon } from './icons'

export type ViewMode = 'grid' | 'list'
export const SIZE_MIN = 120
export const SIZE_MAX = 300

/** Conmutador rejilla/lista y tamaño de las tarjetas. */
export function BrowseTools({
  mode,
  onMode,
  size,
  onSize
}: {
  mode: ViewMode
  onMode: (m: ViewMode) => void
  size: number
  onSize: (s: number) => void
}) {
  return (
    <div className="tools">
      {mode === 'grid' && (
        <input
          type="range"
          className="slider"
          min={SIZE_MIN}
          max={SIZE_MAX}
          step={4}
          value={size}
          aria-label="Tamaño de las miniaturas"
          title="Tamaño de las miniaturas"
          onChange={(e) => onSize(Number(e.target.value))}
        />
      )}
      <div className="seg" role="group" aria-label="Vista">
        <button
          className={mode === 'grid' ? 'on' : ''}
          aria-pressed={mode === 'grid'}
          aria-label="Rejilla"
          title="Rejilla"
          onClick={() => onMode('grid')}
        >
          <LibraryIcon size={15} plain />
        </button>
        <button
          className={mode === 'list' ? 'on' : ''}
          aria-pressed={mode === 'list'}
          aria-label="Lista"
          title="Lista"
          onClick={() => onMode('list')}
        >
          <ListIcon size={15} />
        </button>
      </div>
    </div>
  )
}
