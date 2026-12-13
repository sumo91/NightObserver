import valleyURL from '../art/valley.png'
import * as T from 'three'
import { createCreature, randomStream } from './creature.js'
import { cabin } from './cabin.js'
import { encounter } from './night.js'
import { impact } from './sound.js'

function radial() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d')
  const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [r, a] of [
    [0, 1],
    [0.09, 0.5],
    [0.3, 0.16],
    [0.7, 0.03],
    [1, 0],
  ])
    glow.addColorStop(r, 'rgba(255,255,255,' + a + ')')
  c.fillStyle = glow
  c.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
function landscape(scene, valley, halo) {
  const rng = randomStream(9812)
  // A distant panorama wrapped around the parked car. Near branches and
  // marker lamps sit at different depths in front of the animal.
  const geo = new T.CylinderGeometry(64, 64, 90, 144, 1, true)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const angle = Math.atan2(pos.getX(i), -pos.getZ(i))
    uv.setXY(i, 0.5 + angle / 2.1, uv.getY(i))
  }
  valley.wrapS = T.MirroredRepeatWrapping
  const backdrop = new T.Mesh(geo, new T.MeshBasicMaterial({ map: valley, side: T.BackSide, fog: false }))
  backdrop.position.y = 6
  scene.add(backdrop)
  const lights = []
  for (const [x, y, z] of [
    [-3.74, -1.15, -5.6],
    [5.8, -1.7, -9],
    [6.54, -1.82, -11.4],
  ]) {
    const post = new T.Mesh(
      new T.CylinderGeometry(0.022, 0.037, 1.28, 7),
      new T.MeshStandardMaterial({ color: 0x40332a }),
    )
    post.position.set(x, y - 0.66, z)
    const lamp = new T.Mesh(
      new T.SphereGeometry(0.032, 10, 10),
      new T.MeshBasicMaterial({ color: 0xffd391 }),
    )
    lamp.position.set(x, y, z)
    const glow = halo(0xff7b18, 0.92)
    glow.position.set(x, y, z + 0.055)
    scene.add(post, lamp, glow)
    lights.push(glow)
  }
  const trees = []
  function fir(x, y, z, height) {
    const pts = [],
      colors = []
    const tone = new T.Color(0x081718)
    function needle(a, b, width) {
      pts.push(a[0] - width, a[1], a[2], b[0], b[1], b[2], a[0] + width, a[1], a[2])
      const v = 0.42 + rng() * 0.78
      for (let i = 0; i < 3; i++) colors.push(tone.r * v, tone.g * v, tone.b * v)
    }
    needle([0, 0, 0], [0, height, 0], height * 0.022)
    for (let i = 0; i < 145; i++) {
      const h = (0.16 + 0.82 * rng()) * height
      const w = (height - h) ** 0.86 * (0.12 + rng() * 0.18) * (i % 2 ? 1 : -1)
      const dz = rng() - 0.5
      for (let j = 0; j < 44; j++) {
        const k = j / 44
        const px = w * k,
          py = h - Math.abs(w) * (0.7 * k - 0.53 * k * k * k)
        const l = (0.018 + 0.061 * rng()) * height * (1 - k)
        needle(
          [px, py, dz * k],
          [px + l * (rng() - 0.3) * Math.sign(w), py - l * (rng() - 0.19), dz * k + 0.05],
          0.012 * height * (1 - k),
        )
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
    mesh.position.set(x, y, z)
    scene.add(mesh)
    trees.push(mesh)
  }
  for (const p of [
    [-4.44, -2.8, -5.35, 7],
    [-3.72, -2.66, -5.97, 4.59],
    [-2.98, -3.36, -6.12, 2.66],
    [4.27, -2.93, -5.8, 4.8],
    [5.28, -3, -6.1, 7.3],
  ])
    fir(...p)
  const rain = new Float32Array(6 * 1550)
  const velocities = []
  for (let i = 0; i < rain.length; i += 6) {
    const z = -1.35 - rng() * 8
    const x = (rng() - 0.5) * z * 3.2,
      y = (rng() - 0.5) * 14
    rain.set([x, y, z, x + 0.023, y + 0.125 + rng() * 0.09, z], i)
    velocities.push(6 + rng() * 4)
  }
  const drops = new T.BufferGeometry()
  const attr = new T.BufferAttribute(rain, 3)
  drops.setAttribute('position', attr)
  const streaks = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({ color: 0xb4e1f0, transparent: true, opacity: 0.105, depthWrite: false }),
  )
  streaks.frustumCulled = false
  scene.add(streaks)
  return (time, dt, shake) => {
    for (let i = 0; i < rain.length; i += 6) {
      const fall = dt * velocities[i / 6]
      for (const k of [i, i + 3]) {
        rain[k + 1] -= fall
        rain[k] -= fall * 0.146
      }
      if (rain[i + 1] < -7) {
        rain[i + 1] += 14
        rain[i + 4] += 14
        rain[i] += 2.044
        rain[i + 3] += 2.044
      }
    }
    attr.needsUpdate = true
    trees.forEach((tree, i) => (tree.rotation.z = 0.009 * Math.sin(time * 2 + i) + shake * 0.027))
    lights.forEach((lamp, i) => (lamp.material.opacity = 0.79 + 0.12 * Math.sin(time * 4 + i)))
  }
}

export async function createScene(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const camera = new T.PerspectiveCamera(58, 1, 0.045, 140)
  const world = new T.Scene()
  const target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace })
  const valley = await new T.TextureLoader().loadAsync(valleyURL)
  valley.colorSpace = T.SRGBColorSpace
  const sprite = radial()
  function halo(color, size) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: sprite,
        color,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    )
    s.scale.set(size, size, 1)
    return s
  }
  world.fog = new T.FogExp2(0x396970, 0.029)
  const surroundings = landscape(world, valley, halo)
  const animal = createCreature(halo)
  const moon = new T.DirectionalLight(0xa5ecff, 5.7)
  moon.position.set(3, 5, -4)
  const edge = new T.DirectionalLight(0x82ccdc, 0.86)
  edge.position.set(-4, 2, 1)
  const warm = new T.PointLight(0xf79b52, 0.84, 4.7)
  warm.position.set(0.45, -0.3, -0.81)
  world.add(animal.root, moon, edge, warm, new T.HemisphereLight(0x87abba, 0x344248, 0.36))
  const car = cabin(renderer, target, valley, world)
  let width = 0,
    height = 0,
    currentYaw = 0,
    currentPitch = 0
  return function draw(time, dt, night, look) {
    if (width !== innerWidth || height !== innerHeight) {
      width = innerWidth
      height = innerHeight
      const ratio = Math.min(devicePixelRatio, 1.6, Math.sqrt(2400000 / (width * height)))
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height, false)
      target.setSize(Math.floor(width * ratio), Math.floor(height * ratio))
      camera.aspect = width / height
      camera.fov = (2 * Math.atan(Math.max(0.49, Math.min(0.68, 0.99 / camera.aspect))) * 180) / Math.PI
      camera.updateProjectionMatrix()
    }
    const t = night.time,
      e = encounter(t)
    const shake = impact(t) + e.near * 0.21
    const ease = 1 - Math.exp(-14 * dt)
    currentYaw += (look.x - currentYaw) * ease
    currentPitch += (look.y - currentPitch) * ease
    camera.rotation.order = 'YXZ'
    camera.rotation.y = currentYaw + 0.003 * Math.cos(time * 1.57) + 0.004 * shake * Math.sin(time * 29)
    camera.rotation.x = currentPitch + 0.005 * Math.sin(time * 1.83) + 0.006 * shake * Math.sin(time * 42)
    camera.position.set(0.055 * currentYaw, 0.045 * currentPitch, 0)
    surroundings(time, dt, shake)
    animal.update(time, t, e)
    car.update(time, night.opening, e.near)
    renderer.setRenderTarget(target)
    renderer.render(world, camera)
    renderer.setRenderTarget(null)
    renderer.render(car.scene, camera)
  }
}
