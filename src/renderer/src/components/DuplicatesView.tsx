import { useCallback, useEffect, useState } from 'react'
import type { DuplicateGroup, DuplicateGroupMember } from '@shared/types'
import { formatBytes, formatCount, relativeTime } from '../lib/format'
import { toast } from '../lib/toast'
import { thumbUrl } from './FileBrowser'
import { CheckIcon, CubeIcon, TrashIcon } from './icons'

type Rule = 'oldest' | 'newest' | 'shortest'

const RULES: Record<Rule, { label: string; pick: (m: DuplicateGroupMember[]) => DuplicateGroupMember }> = {
  oldest: {
    label: 'Conservar la más antigua',
    pick: (m) => m.reduce((a, b) => (b.mtimeMs < a.mtimeMs ? b : a))
  },
  newest: {
    label: 'Conservar la más reciente',
    pick: (m) => m.reduce((a, b) => (b.mtimeMs > a.mtimeMs ? b : a))
  },
  shortest: {
    label: 'Conservar la de ruta más corta',
    pick: (m) => m.reduce((a, b) => (b.path.length < a.path.length ? b : a))
  }
}

export function DuplicatesView() {
  const [groups, setGroups] = useState<DuplicateGroup[] | null>(null)
  const [rule, setRule] = useState<Rule>('oldest')
  /** Elecciones a mano; mandan sobre la regla. */
  const [manual, setManual] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    setGroups(await window.api.listDuplicateGroups())
  }, [])

  useEffect(() => {
    void refresh()
    return window.api.onLibraryChanged(() => void refresh())
  }, [refresh])

  const keepOf = (g: DuplicateGroup): number => {
    const chosen = manual[g.hash]
    return g.members.some((m) => m.id === chosen) ? chosen : RULES[rule].pick(g.members).id
  }
  const extras = (gs: DuplicateGroup[]): number[] =>
    gs.flatMap((g) => {
      const keep = keepOf(g)
      return g.members.filter((m) => m.id !== keep).map((m) => m.id)
    })

  const clean = async (gs: DuplicateGroup[]): Promise<void> => {
    setBusy(true)
    try {
      const n = await window.api.trashFiles(extras(gs))
      if (n > 0)
        toast(`${formatCount(n)} ${n === 1 ? 'copia movida' : 'copias movidas'} a la papelera`)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  if (groups == null) return <div className="page" />

  const wasted = groups.reduce((s, g) => s + g.wasted, 0)

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Duplicados</h1>
          <p>
            {groups.length === 0
              ? 'Todo limpio'
              : `${formatCount(groups.length)} ${groups.length === 1 ? 'modelo repetido' : 'modelos repetidos'} · puedes recuperar ${formatBytes(wasted)}`}
          </p>
        </div>
        {groups.length > 0 && (
          <>
            <select
              className="sel"
              aria-label="Qué copia conservar"
              value={rule}
              onChange={(e) => {
                setRule(e.target.value as Rule)
                setManual({})
              }}
            >
              {Object.entries(RULES).map(([k, r]) => (
                <option key={k} value={k}>
                  {r.label}
                </option>
              ))}
            </select>
            <button className="btn danger" disabled={busy} onClick={() => void clean(groups)}>
              <TrashIcon size={15} plain />
              Limpiar todos ({formatCount(extras(groups).length)})
            </button>
          </>
        )}
      </header>

      {groups.length === 0 ? (
        <div className="blank">
          <CheckIcon size={30} plain />
          <h2>No hay archivos repetidos</h2>
          <p>Se comparan por contenido, así que aparecerían aquí aunque tuvieran otro nombre.</p>
        </div>
      ) : (
        <div className="dupes">
          {groups.map((g) => {
            const keep = keepOf(g)
            const thumb = thumbUrl({ thumbStatus: 'ready', thumbFile: g.thumbFile })
            const rest = g.members.length - 1
            return (
              <article className="dupe" key={g.hash}>
                <span className="tile">
                  {thumb ? (
                    <img src={thumb} alt="" loading="lazy" draggable={false} />
                  ) : (
                    <span className="ph-glyph">
                      <CubeIcon size={26} />
                    </span>
                  )}
                </span>
                <div className="dupe-main">
                  {g.members.map((m) => (
                    <label
                      key={m.id}
                      className={`dupe-member${m.id === keep ? ' keep' : ''}`}
                      title={m.path}
                    >
                      <input
                        type="radio"
                        name={g.hash}
                        checked={m.id === keep}
                        onChange={() => setManual((k) => ({ ...k, [g.hash]: m.id }))}
                      />
                      <span className="ellipsis dupe-path">{m.relPath}</span>
                      <span className="faint">{m.rootLabel}</span>
                      <span className="faint dupe-date">{relativeTime(m.mtimeMs)}</span>
                      <span className="dupe-state">{m.id === keep ? 'Se conserva' : 'A la papelera'}</span>
                    </label>
                  ))}
                </div>
                <div className="dupe-side">
                  <span>
                    <b>{formatBytes(g.wasted)}</b> de más
                  </span>
                  <button className="btn sm" disabled={busy} onClick={() => void clean([g])}>
                    <TrashIcon size={13} plain />
                    {rest === 1 ? 'Quitar la otra' : `Quitar las otras ${rest}`}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
