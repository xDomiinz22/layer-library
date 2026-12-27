import { useEffect, useState } from 'react'
import type { Collection, ModelFile } from '@shared/types'
import { formatCount } from '../lib/format'
import { toast } from '../lib/toast'
import { Modal } from './Modal'
import { PlusIcon } from './icons'

/** Elige una colección (o crea una al vuelo) y mete en ella los archivos dados. */
export function CollectionPicker({ files, onClose }: { files: ModelFile[]; onClose: () => void }) {
  const [all, setAll] = useState<Collection[]>([])
  const [text, setText] = useState('')

  useEffect(() => {
    void window.api.listCollections().then(setAll)
  }, [])

  const q = text.trim().toLowerCase()
  const shown = all.filter((c) => c.name.toLowerCase().includes(q))
  const exact = all.some((c) => c.name.toLowerCase() === q)

  const add = async (c: Collection): Promise<void> => {
    await window.api.setFilesCollection(
      files.map((f) => f.id),
      c.id,
      true
    )
    toast(
      files.length === 1
        ? `“${files[0].name}” añadido a ${c.name}`
        : `${formatCount(files.length)} modelos añadidos a ${c.name}`,
      'success'
    )
    onClose()
  }
  const create = async (): Promise<void> =>
    add(await window.api.createCollection(text.trim(), 'collection'))

  return (
    <Modal label="Añadir a colección" onClose={onClose}>
      <h2 className="modal-title">
        Añadir {files.length === 1 ? 'a una colección' : `${formatCount(files.length)} modelos a una colección`}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!q) return
          if (shown.length > 0) void add(shown.find((c) => c.name.toLowerCase() === q) ?? shown[0])
          else void create()
        }}
      >
        <input
          className="field"
          autoFocus
          placeholder="Busca o escribe un nombre nuevo"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </form>
      <div className="pick-list">
        {shown.map((c) => (
          <button key={c.id} className="pick-item" onClick={() => void add(c)}>
            <span className="ellipsis">{c.name}</span>
            <span className="faint">
              {c.kind === 'creator' ? 'creador · ' : ''}
              {formatCount(c.fileCount)}
            </span>
          </button>
        ))}
        {q && !exact && (
          <button className="pick-item new" onClick={() => void create()}>
            <PlusIcon size={14} plain />
            <span className="ellipsis">Crear “{text.trim()}”</span>
          </button>
        )}
        {!q && all.length === 0 && (
          <p className="faint pick-empty">Aún no hay colecciones. Escribe un nombre para crear la primera.</p>
        )}
      </div>
    </Modal>
  )
}
