/** Carga y escena de modelos 3D, compartidas por el thumbnailer y el visor. */
import * as THREE from 'three'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'

/** Material de las piezas sin color propio. */
export const stlMaterial = new THREE.MeshStandardMaterial({
  color: 0xc4c8d0,
  roughness: 0.72,
  metalness: 0.04,
  flatShading: true,
  side: THREE.DoubleSide
})

export function buildScene(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f4a, 2.1))
  const key = new THREE.DirectionalLight(0xffffff, 2.6)
  key.position.set(1, 1.6, 1.1)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xdfe6ff, 0.8)
  fill.position.set(-1.4, -0.4, -1)
  scene.add(fill)
  return scene
}

function parseStl(buffer: ArrayBuffer): THREE.Object3D {
  const geometry = new STLLoader().parse(buffer)
  if (!geometry.attributes.normal) geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, stlMaterial)
}

function parseObj(buffer: ArrayBuffer): THREE.Object3D {
  const text = new TextDecoder().decode(buffer)
  const object = new OBJLoader().parse(text)
  object.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals()
    m.material = stlMaterial
  })
  return object
}

function parse3mf(buffer: ArrayBuffer): THREE.Object3D {
  const object = new ThreeMFLoader().parse(buffer)
  object.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals()
    const first = Array.isArray(m.material) ? m.material[0] : m.material
    const hasRealColor =
      !!m.geometry.attributes.color ||
      !!(first as THREE.MeshStandardMaterial)?.map ||
      Array.isArray(m.material)
    if (hasRealColor) {
      ;(Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => {
        if (mat) mat.side = THREE.DoubleSide
      })
    } else {
      m.material = stlMaterial
    }
  })
  return object
}

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    mats.forEach((x) => {
      if (x && x !== stlMaterial) x.dispose()
    })
  })
}

export function parseModel(format: string, buffer: ArrayBuffer): THREE.Object3D {
  if (format === 'stl') return parseStl(buffer)
  if (format === 'obj') return parseObj(buffer)
  return parse3mf(buffer)
}
