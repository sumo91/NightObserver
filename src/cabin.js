import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { glassVertex, glassFragment } from './glass.js'
import { randomStream } from './creature.js'

function dialTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const pen = c.getContext('2d')
  pen.translate(256, 256)
  pen.fillStyle = '#090f12'
  pen.fillRect(-256, -256, 512, 512)
  pen.fillStyle = '#feb15d'
  pen.shadowColor = '#f2590b'
  pen.shadowBlur = 9
  pen.textAlign = 'center'
  pen.font = '26px monospace'
  for (let i = 0; i <= 50; i++) {
    const angle = (i / 50 - 0.5) * 4.45
    pen.save()
    pen.rotate(angle)
    pen.fillRect(-2, -232, 4, i % 5 ? 10 : 30)
    pen.restore()
    if (!(i % 5)) pen.fillText(i * 4, Math.sin(angle) * 174, -Math.cos(angle) * 174 + 8)
  }
  pen.font = '18px monospace'
  pen.fillText('km/h', 0, -104)
  pen.fillText('016729', 0, 98)
  pen.rotate(-2.19)
  pen.fillStyle = '#ff5a1c'
  pen.fillRect(-3, -192, 6, 228)
  pen.fillStyle = '#211d18'
  pen.beginPath()
  pen.arc(0, 0, 29, 0, Math.PI * 2)
  pen.fill()
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function cabin(renderer, outside, valley, world) {
  const scene = new T.Scene()
  scene.background = outside.texture
  const rng = randomStream(638)
  const grain = new Uint8Array(256 * 256)
  for (let i = 0; i < grain.length; i++) grain[i] = rng() * 255
  const bumpMap = new T.DataTexture(grain, 256, 256, T.RedFormat)
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping
  bumpMap.needsUpdate = true
  const leather = new T.MeshStandardMaterial({
    color: 0x232a2d,
    bumpMap,
    bumpScale: 0.0008,
    roughness: 0.67,
  })
  const trim = new T.MeshStandardMaterial({ color: 0x455960, roughness: 0.31, metalness: 0.46 })
  const rubber = new T.MeshStandardMaterial({ color: 0x080c10, roughness: 0.53 })
  const light = new T.MeshBasicMaterial({ color: 0xcb742d })
  function mesh(geo, material, x, y, z, angle = 0) {
    const obj = new T.Mesh(geo, material)
    obj.position.set(x, y, z)
    obj.rotation.z = angle
    scene.add(obj)
    return obj
  }
  function box(mat, x, y, z, w, h, d, r = 0.012, a = 0) {
    return mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z, a)
  }
  // Side door, rubber seals, brushed metal trim, roof and angled front pillar.
  box(leather, 0, -1.195, -0.94, 5.8, 1.64, 0.21, 0.052)
  // Extend the cabin past the front and rear pillars at the limits of head movement.
  box(leather, 0, 0.735, -0.1, 5.8, 0.39, 2, 0.055)
  box(leather, -1.38, -0.25, -0.04, 0.18, 2.1, 2.06, 0.056)
  box(rubber, -1.23, -0.327, -0.546, 0.19, 1.55, 0.216, 0.076)
  box(leather, -1.055, -0.294, -0.452, 0.23, 1.23, 0.398, 0.089)
  box(trim, -0.977, -0.17, -0.392, 0.035, 0.561, 0.052)
  box(leather, -0.936, 0.172, -0.422, 0.222, 0.43, 0.427, 0.107)
  box(leather, 1.38, -0.985, -0.147, 0.62, 1.23, 1.97, 0.128)
  box(rubber, 1.393, -0.395, -0.171, 0.58, 0.112, 2.02, 0.048)
  box(trim, 1.17, -0.384, -0.04, 0.022, 0.012, 1.92, 0.005)
  box(trim, 0, -0.378, -0.942, 3.7, 0.027, 0.085)
  box(rubber, 0, -0.356, -0.99, 3.7, 0.03, 0.073)
  box(rubber, 0, -0.505, -0.837, 3.7, 0.013, 0.023)
  box(trim, -0.43, -0.52, -0.78, 0.45, 0.107, 0.062, 0.034)
  box(rubber, -0.43, -0.524, -0.74, 0.39, 0.073, 0.035, 0.018)
  box(trim, -0.444, -0.512, -0.721, 0.28, 0.022, 0.025)
  box(leather, 0, 0.774, -0.93, 3.7, 0.56, 0.25, 0.07)
  box(rubber, 0, 0.525, -0.97, 3.7, 0.072, 0.12, 0.023)
  for (const [x, y, z, w, a] of [
    [0.824, 0.04, -0.98, 0.146, 0.395],
    [-1.126, 0, -1, 0.28, -0.065],
  ]) {
    box(rubber, x, y, z, w + 0.064, 1.59, 0.125, 0.027, a)
    box(leather, x, y, z + 0.044, w, 1.58, 0.172, 0.04, a)
    box(trim, x - 0.53 * w, y, z + 0.045, 0.013, 1.6, 0.045, 0.006, a)
  }
  // Mirror housing and a convex-looking, cropped reflection of the road behind.
  const reflection = valley.clone()
  reflection.repeat.set(-0.39, 0.48)
  reflection.offset.set(0.994, 0.013)
  reflection.needsUpdate = true
  const mirror = new T.MeshBasicMaterial({ map: reflection, color: 0x8aadaa })
  const mirrorAssembly = new T.Group()
  mirrorAssembly.add(
    box(rubber, 0.969, -0.339, -1.29, 0.46, 0.086, 0.159, 0.03, 0.08),
    box(rubber, 0.794, -0.236, -1.29, 0.447, 0.298, 0.116, 0.056, 0.035),
    box(trim, 0.794, -0.235, -1.22, 0.412, 0.266, 0.052, 0.026, 0.035),
    box(mirror, 0.794, -0.235, -1.2, 0.39, 0.246, 0.028, 0.014, 0.035),
  )
  world.add(mirrorAssembly)
  box(leather, 1.355, -0.589, -0.81, 1.48, 0.64, 0.33, 0.093)
  box(rubber, 0.842, -0.402, -0.755, 0.21, 0.186, 0.131, 0.046)
  for (let j = 0; j < 7; j++) box(trim, 0.842, -0.34 - j * 0.019, -0.68, 0.171, 0.007, 0.042, 0.003)
  const dial = new T.MeshBasicMaterial({ map: dialTexture() })
  for (const [x, y, r] of [
    [0.656, -0.36, 0.141],
    [0.958, -0.41, 0.13],
  ]) {
    mesh(new T.TorusGeometry(r, 0.017, 10, 64), trim, x, y, -0.638)
    mesh(new T.CircleGeometry(r, 64), dial, x, y, -0.63)
    mesh(new T.TorusGeometry(r * 0.972, 0.0016, 5, 64), light, x, y, -0.627)
  }
  // Soft highlights catch the bevels around the glass.
  box(trim, 0.741, 0.17, -0.883, 0.019, 0.795, 0.019, 0.008, 0.395)
  box(rubber, 0.705, 0.17, -0.881, 0.014, 0.796, 0.023, 0.006, 0.395)
  box(trim, 0, 0.471, -0.978, 2.08, 0.009, 0.017, 0.004)
  box(leather, -0.488, -0.408, -0.852, 0.668, 0.027, 0.039, 0.011)
  for (const x of [-0.75, -0.235]) {
    mesh(new T.CylinderGeometry(0.019, 0.019, 0.02, 15), trim, x, -0.392, -0.858)
    mesh(new T.CylinderGeometry(0.011, 0.011, 0.03, 13), rubber, x, -0.386, -0.858)
  }
  const wheel = mesh(new T.TorusGeometry(0.338, 0.034, 18, 80), leather, 0.686, -0.453, -0.56)
  wheel.rotation.x = -0.36
  wheel.rotation.y = -0.39
  const seam = mesh(new T.TorusGeometry(0.309, 0.0023, 8, 86), trim, 0.686, -0.453, -0.56)
  seam.rotation.copy(wheel.rotation)
  const steering = new T.Group()
  steering.position.copy(wheel.position)
  steering.rotation.copy(wheel.rotation)
  steering.add(
    box(leather, 0, 0, 0, 0.3, 0.2, 0.104, 0.049),
    box(rubber, 0, 0, -0.019, 0.655, 0.069, 0.038, 0.015),
    box(trim, 0, -0.205, -0.016, 0.079, 0.254, 0.039, 0.018),
  )
  scene.add(steering)
  const rim = new T.DirectionalLight(0xa7def7, 3.25)
  rim.position.set(0.35, 1, -0.4)
  const amber = new T.PointLight(0xff8637, 0.17, 1.52)
  amber.position.set(0.52, -0.29, -0.36)
  scene.add(rim, amber, new T.HemisphereLight(0x91a8bc, 0x705f3e, 0.76))
  const uniforms = {
    outside: { value: outside.texture },
    resolution: { value: new T.Vector2() },
    clock: { value: 0 },
    breath: { value: 0 },
    opening: { value: 0 },
  }
  const pane = mesh(
    new T.PlaneGeometry(2.46, 0.94),
    new T.ShaderMaterial({ uniforms, vertexShader: glassVertex, fragmentShader: glassFragment }),
    0,
    0.069,
    -1.076,
  )
  const windshield = mesh(
    new T.PlaneGeometry(2.46, 1.22),
    new T.ShaderMaterial({
      uniforms: { ...uniforms, opening: { value: 0 }, breath: { value: 0 } },
      vertexShader: glassVertex,
      fragmentShader: glassFragment,
    }),
    1.25,
    0.04,
    0.15,
  )
  windshield.rotation.y = -Math.PI / 2
  return {
    scene,
    update(time, opening, near) {
      renderer.getDrawingBufferSize(uniforms.resolution.value)
      pane.position.y = 0.069 - opening * 0.94
      uniforms.opening.value = opening
      uniforms.clock.value = time
      uniforms.breath.value = near * (0.65 + 0.3 * Math.sin(time * 4))
      amber.intensity = 0.097 + 0.005 * Math.sin(time * 2.5)
    },
  }
}
