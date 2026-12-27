import { useEffect, useState } from 'react'
import { resolveDialog, subscribeDialog, type DialogRequest } from '../lib/dialog'
import { Modal } from './Modal'

export function DialogHost() {
  const [req, setReq] = useState<DialogRequest | null>(null)
  useEffect(() => subscribeDialog(setReq), [])
  return req ? <DialogForm key={req.id} req={req} /> : null
}

function DialogForm({ req }: { req: DialogRequest }) {
  const [value, setValue] = useState(req.defaultValue ?? '')
  const prompt = req.kind === 'prompt'

  return (
    <Modal label={req.title} onClose={() => resolveDialog(prompt ? null : false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!prompt) resolveDialog(true)
          else if (value.trim()) resolveDialog(value.trim())
        }}
      >
        <h2 className="modal-title">{req.title}</h2>
        {req.message && <p className="modal-msg">{req.message}</p>}
        {prompt && (
          <input
            className="field"
            value={value}
            placeholder={req.placeholder}
            autoFocus
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() => resolveDialog(prompt ? null : false)}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={`btn ${req.danger ? 'danger' : 'accent'}`}
            autoFocus={!prompt}
            disabled={prompt && !value.trim()}
          >
            {req.confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
