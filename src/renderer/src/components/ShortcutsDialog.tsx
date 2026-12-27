import { Modal } from './Modal'

const GROUPS: { title: string; rows: [string[], string][] }[] = [
  {
    title: 'Moverse',
    rows: [
      [['/'], 'Buscar'],
      [['Ctrl', '1…5'], 'Cambiar de sección'],
      [['←', '↑', '↓', '→'], 'Recorrer los modelos'],
      [['Esc'], 'Quitar la selección o cerrar el panel']
    ]
  },
  {
    title: 'Con un modelo seleccionado',
    rows: [
      [['Intro'], 'Abrir en el laminador'],
      [['Espacio'], 'Ver en 3D'],
      [['F'], 'Marcar como favorito'],
      [['Q'], 'Añadir a la cola'],
      [['C'], 'Añadir a una colección'],
      [['Supr'], 'Mover a la papelera']
    ]
  },
  {
    title: 'Seleccionar varios',
    rows: [
      [['Ctrl', 'clic'], 'Añadir o quitar uno'],
      [['Mayús', 'clic'], 'Seleccionar un rango'],
      [['Ctrl', 'A'], 'Seleccionar todos']
    ]
  }
]

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal label="Atajos de teclado" className="wide" onClose={onClose}>
      <h2 className="modal-title">Atajos de teclado</h2>
      <div className="keys">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            <dl>
              {g.rows.map(([keys, what]) => (
                <div key={what}>
                  <dt>{what}</dt>
                  <dd>
                    {keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={onClose} autoFocus>
          Cerrar
        </button>
      </div>
    </Modal>
  )
}
