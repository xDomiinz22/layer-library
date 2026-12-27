import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { ModelFile } from '@shared/types'
import { buildScene, disposeTree, parseModel, stlMaterial } from '../lib/mesh'
import { formatDims, formatTris } from '../lib/format'
import { Modal } from './Modal'
import { CloseIcon } from './icons'

const NEUTRAL = '#c4c8d0'
const COLORS = [NEUTRAL, '#e4572e', '#f2b632', '#5fa83b', '#2f7fd1', '#33363b']

interface Stage {
  wireframe: (on: boolean) => void
  spin: (on: boolean) => void
  reset: () => void
}

/** Monta la escena en `host`. Devuelve los controles y cómo desmontarla. */
function mount(host: HTMLElement, format: string, data: Uint8Array): [Stage, () => void] {
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
  const object = parseModel(format, buffer)
  const wrap = new THREE.Group()
  wrap.add(object)
  wrap.rotation.x = -Math.PI / 2 // Z-up -> Y-up
  wrap.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(wrap)
  if (box.isEmpty()) {
    disposeTree(object)
    throw new Error('geometría vacía')
  }
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  // Centrado en planta y apoyado sobre la cama.
  wrap.position.set(-center.x, -box.min.y, -center.z)

  const max = Math.max(size.x, size.y, size.z) || 1
  const scene = buildScene()
  scene.add(wrap)

  // Cama de impresión: cuadros de 10 mm, o mayores si la pieza es enorme.
  const cell = 10 * Math.pow(10, Math.max(0, Math.ceil(Math.log10(max / 400))))
  const cells = Math.max(4, Math.ceil((Math.max(size.x, size.z) * 1.6) / cell / 2) * 2)
  const grid = new THREE.GridHelper(cells * cell, cells, 0x808678, 0x808678)
  grid.material.transparent = true
  grid.material.opacity = 0.32
  grid.position.y = -max * 0.001
  scene.add(grid)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  host.appendChild(renderer.domElement)

  const camera = new THREE.PerspectiveCamera(34, 1, max / 100, max * 40)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.autoRotateSpeed = 1.6
  controls.minDistance = max * 0.3
  controls.maxDistance = max * 12

  const reset = (): void => {
    const d = (max / 2 / Math.tan((camera.fov * Math.PI) / 360)) * 1.5
    camera.position.set(d * 0.66, size.y / 2 + d * 0.5, d * 0.8)
    controls.target.set(0, size.y / 2, 0)
    controls.update()
  }
  reset()

  const fit = (): void => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  fit()
  const ro = new ResizeObserver(fit)
  ro.observe(host)
  renderer.setAnimationLoop(() => {
    controls.update()
    renderer.render(scene, camera)
  })

  const stage: Stage = {
    wireframe: (on) =>
      object.traverse((o) => {
        const m = (o as THREE.Mesh).material
        if (!m) return
        for (const x of Array.isArray(m) ? m : [m]) (x as THREE.MeshStandardMaterial).wireframe = on
      }),
    spin: (on) => {
      controls.autoRotate = on
    },
    reset
  }
  return [
    stage,
    () => {
      ro.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      disposeTree(object)
      grid.dispose()
      stlMaterial.wireframe = false
      stlMaterial.color.set(NEUTRAL)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  ]
}

export default function Viewer3D({ file, onClose }: { file: ModelFile; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | string>('loading')
  const [wire, setWire] = useState(false)
  const [spin, setSpin] = useState(false)
  const [color, setColor] = useState(NEUTRAL)

  useEffect(() => {
    let dead = false
    let unmount: (() => void) | null = null
    void (async () => {
      const res = await window.api.readModel(file.id)
      // Deja pintar el "Cargando" antes de bloquear el hilo con el parseo.
      await new Promise((r) => setTimeout(r, 30))
      if (dead) return
      if (!res.ok) return setState(res.error)
      try {
        ;[stage.current, unmount] = mount(host.current!, file.format, res.data)
        setState('ready')
      } catch {
        setState('No se ha podido interpretar la geometría de este archivo.')
      }
    })()
    return () => {
      dead = true
      stage.current = null
      unmount?.()
    }
  }, [file.id, file.format])

  // Además de los fijos, ofrece los filamentos con los que se laminó.
  const colors = [...new Set([...COLORS, ...file.filamentColors.map((c) => c.toLowerCase())])]

  return (
    <Modal label={`Vista 3D de ${file.name}`} className="viewer" onClose={onClose}>
      <header className="viewer-head">
        <div className="viewer-title">
          <h2 className="ellipsis">{file.name}</h2>
          {(file.dim || file.triCount != null) && (
            <span className="faint">
              {[file.dim && formatDims(file.dim), file.triCount != null && formatTris(file.triCount)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
        <button className="icon-btn" onClick={onClose} title="Cerrar (Esc)" aria-label="Cerrar">
          <CloseIcon size={16} />
        </button>
      </header>
      <div className="viewer-stage" ref={host}>
        {state === 'loading' && (
          <div className="viewer-msg">
            <span className="spinner" /> Cargando modelo…
          </div>
        )}
        {state !== 'loading' && state !== 'ready' && <div className="viewer-msg">{state}</div>}
      </div>
      <footer className="viewer-bar">
        <div className="swatches" role="group" aria-label="Color de la pieza">
          {colors.map((c) => (
            <button
              key={c}
              className={`swatch-btn${c === color ? ' on' : ''}`}
              style={{ background: c }}
              title={c === NEUTRAL ? 'Neutro' : c}
              aria-label={`Color ${c}`}
              aria-pressed={c === color}
              disabled={state !== 'ready'}
              onClick={() => {
                setColor(c)
                stlMaterial.color.set(c)
              }}
            />
          ))}
        </div>
        <span className="faint viewer-hint">Arrastra para girar · rueda para acercar</span>
        <button
          className={`chip${wire ? ' on' : ''}`}
          aria-pressed={wire}
          disabled={state !== 'ready'}
          onClick={() => {
            stage.current?.wireframe(!wire)
            setWire(!wire)
          }}
        >
          Malla
        </button>
        <button
          className={`chip${spin ? ' on' : ''}`}
          aria-pressed={spin}
          disabled={state !== 'ready'}
          onClick={() => {
            stage.current?.spin(!spin)
            setSpin(!spin)
          }}
        >
          Girar
        </button>
        <button className="chip" disabled={state !== 'ready'} onClick={() => stage.current?.reset()}>
          Centrar
        </button>
      </footer>
    </Modal>
  )
}
