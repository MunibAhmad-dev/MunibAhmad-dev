/**
 * A year of commits as a turning ring of blocks: 53 weeks round, 7 days deep, one block a day.
 * The taller and brighter the block, the more was done that day. The name stands in the middle.
 * render.mjs calls drawAt(0..1); 0 and 1 are the same picture, so the film loops without a jump.
 */
import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const q = new URLSearchParams(location.search), W = +q.get('w') || 1280, H = +q.get('h') || 560
const [days, name] = await Promise.all(['days.json', 'name.json'].map(f => fetch('/scene/' + f).then(r => r.json())))

const NIGHT = '#1d0a26', INNER = 5.5, STEP = 0.5
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(W, H); renderer.setPixelRatio(1); document.body.append(renderer.domElement)
renderer.toneMapping = THREE.NeutralToneMapping
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap

const scene = new THREE.Scene(); scene.background = new THREE.Color(NIGHT); scene.fog = new THREE.Fog(NIGHT, 21, 40)
const room = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05)
scene.environment = room.texture; scene.environmentIntensity = 0.32
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 60)
camera.position.set(0, 7.5, 18.4); camera.lookAt(0, 0.95, 0)

const key = new THREE.DirectionalLight('#fff0dc', 3.1); key.position.set(-7, 11, 8); key.castShadow = true
key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 4; key.shadow.normalBias = 0.03; key.shadow.bias = -0.0003
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 34 })
const rim = new THREE.DirectionalLight('#c63bd0', 1.5); rim.position.set(8, 4, -9)
scene.add(key, rim)

const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#2b1038', roughness: 0.72, metalness: 0.1 }))
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground)

// ── The year ──
const RAMP = ['#3a1a4b', '#7d1773', '#c4154f', '#f0592b', '#ffd21f'].map(c => new THREE.Color(c))
const counts = days.map(d => d.count).filter(Boolean).sort((a, b) => a - b)
const full = counts[Math.floor(counts.length * 0.94)] || 1      // one wild day should not flatten the rest
const ring = new THREE.Group(); scene.add(ring)
const weeks = Math.ceil((days.length + days[0].weekday) / 7) + 1 // one empty week marks where the year starts
const block = new RoundedBoxGeometry(1, 1, 1, 3, 0.09); block.translate(0, 0.5, 0)
const year = new THREE.InstancedMesh(block, new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.05 }), days.length)
const hot = new THREE.InstancedMesh(block, new THREE.MeshStandardMaterial({ roughness: 0.3, emissive: '#ffb300', emissiveIntensity: 0.42 }), days.length)
const at = new THREE.Object3D(), tint = new THREE.Color(); let a = 0, b = 0
days.forEach((d, i) => {
  const week = Math.floor((i + days[0].weekday) / 7), angle = week / weeks * Math.PI * 2, r = INNER + d.weekday * STEP
  const k = d.count ? 0.2 + 0.8 * Math.min(1, d.count / full) ** 0.75 : 0, over = Math.min(1, Math.max(0, d.count / full - 1) / 4)
  at.position.set(Math.sin(angle) * r, 0, Math.cos(angle) * r); at.rotation.y = angle
  at.scale.set(Math.PI * 2 * r / weeks * 0.86, 0.1 + k * 1.5 + over * 0.7, STEP * 0.86); at.updateMatrix()
  const t = k * (RAMP.length - 1), n = Math.min(RAMP.length - 2, Math.floor(t)); tint.copy(RAMP[n]).lerp(RAMP[n + 1], t - n)
  const to = k > 0.9 ? hot : year, at2 = k > 0.9 ? b++ : a++; to.setMatrixAt(at2, at.matrix); to.setColorAt(at2, tint)
})
year.count = a; hot.count = b
for (const m of [year, hot]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; ring.add(m) }

// ── The name ──
const words = new THREE.Group(), face = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36 }), side = new THREE.MeshStandardMaterial({ color: '#ffd21f', roughness: 0.45 })
const WIDE = 9.2, GAP = 0.34
let base = 0 // both words are set to the same width, the second one at the bottom
for (const line of [...name.lines].reverse()) {
const scale = WIDE / line.width
for (const d of line.letters) for (const path of new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths) {
  const geo = new THREE.ExtrudeGeometry(SVGLoader.createShapes(path), { depth: 0.5 / scale, bevelEnabled: true, bevelSize: 0.018 / scale, bevelThickness: 0.018 / scale, bevelSegments: 2, curveSegments: 10 })
  geo.scale(scale, -scale, scale); geo.translate(-WIDE / 2, base, 0) // svg points down; the flip also turns the faces round, so turn them back
  const ix = geo.index, p = geo.attributes.position
  if (ix) for (let i = 0; i < ix.count; i += 3) { const x = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, x) }
  else for (let i = 0; i < p.count; i += 3) for (const at of Object.values(geo.attributes)) for (let c = 0; c < at.itemSize; c++) { const x = at.getComponent(i, c); at.setComponent(i, c, at.getComponent(i + 2, c)); at.setComponent(i + 2, c, x) }
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, [face, side]); m.castShadow = m.receiveShadow = true; words.add(m)
}
base += name.ascent * scale + GAP
}
words.position.set(0, 1.35, -0.8); words.rotation.x = -0.1; scene.add(words)

window.drawAt = t => { ring.rotation.y = -(t + 0.6) * Math.PI * 2; renderer.render(scene, camera) }
drawAt(+q.get('t') || 0); window.ready = true
