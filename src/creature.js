import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { smooth } from './night.js'
import { envelope } from './sound.js'

const V = T.Vector3
export function randomStream(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function makeCoat(parent, rng) {
  const bones = [],
    points = [],
    colors = [],
    normals = []
  const hair = new T.Color()
  function volume(pos, scale, rx, rz, count, length, color = 0x182326) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx, 0, rz))
    const center = new V(...pos),
      size = new V(...scale)
    const sphere = new T.SphereGeometry(1, 30, 20)
    sphere
      .scale(...scale)
      .applyQuaternion(q)
      .translate(...pos)
    bones.push(sphere)
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2,
        y = 2 * rng() - 1,
        r = Math.sqrt(1 - y * y)
      const d = new V(Math.cos(a) * r, y, Math.sin(a) * r)
      const p = d.clone().multiply(size).applyQuaternion(q).add(center)
      const normal = d.clone().divide(size).applyQuaternion(q).normalize()
      const side = new V(normal.z, 0.17 * (rng() - 0.5), -normal.x).normalize()
      const l = length * (0.22 + rng() ** 2)
      const w = side.clone().multiplyScalar(0.0021 + 0.024 * l * rng())
      const curl = Math.sin(22 * p.x + 4 * p.y + 2 * Math.sin(7 * p.z))
      const flow = new V(
        normal.x * 0.37 + rng() * 0.28 - 0.14 + curl * 0.16,
        -0.91 + Math.max(0, normal.y) * 0.76,
        normal.z * 0.27 - 0.24 - 0.74 * Math.max(0, normal.y),
      )
      if (normal.y > 0.72) flow.y += 0.48
      const base = p.clone().addScaledVector(normal, -0.007)
      const mid = p
        .clone()
        .addScaledVector(normal, l * 0.22)
        .addScaledVector(flow, l * 0.35)
      const tip = p
        .clone()
        .addScaledVector(normal, l * 0.19)
        .addScaledVector(flow, l)
      hair.setHex(color).multiplyScalar(0.36 + 1.42 * rng() ** 3)
      for (const [point, edge, glow] of [
        [base, -1, 0.43],
        [base, 1, 0.5],
        [mid, 1, 1],
        [base, -1, 0.43],
        [mid, 1, 1],
        [mid, -1, 0.85],
        [mid, -1, 0.85],
        [mid, 1, 1],
        [tip, 0, 0.44],
      ]) {
        points.push(point.x + w.x * edge, point.y + w.y * edge, point.z + w.z * edge)
        colors.push(hair.r * glow, hair.g * glow, hair.b * glow)
        normals.push(normal.x + edge * side.x * 0.36, normal.y, normal.z + edge * side.z * 0.36)
      }
    }
  }
  function finish() {
    const geo = new T.BufferGeometry()
    for (const [name, list] of [
      ['position', points],
      ['color', colors],
      ['normal', normals],
    ]) {
      geo.setAttribute(name, new T.Float32BufferAttribute(list, 3))
    }
    const fibersMap = new Uint8Array(512 * 512)
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const f = x + 2 * Math.sin(y * 0.09 + x * 0.13) + 3 * Math.cos(y * 0.036 + 0.046 * x)
        fibersMap[y * 512 + x] = 75 + rng() * 55 + Math.sin(f * 1.96) * 26 + Math.cos(f * 0.44) * 20
      }
    const bumpMap = new T.DataTexture(fibersMap, 512, 512, T.RedFormat)
    bumpMap.wrapS = T.RepeatWrapping
    bumpMap.needsUpdate = true
    const hide = new T.MeshStandardMaterial({
      color: 0x10191b,
      roughness: 0.8,
      bumpMap,
      bumpScale: 0.014,
    })
    const fibers = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.54 })
    parent.add(new T.Mesh(mergeGeometries(bones), hide), new T.Mesh(geo, fibers))
  }
  return { volume, finish }
}

function crown(parent, rng) {
  const horns = []
  function stem(path, width) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new V(...p)))
    const segments = path.length * 5
    const g = new T.TubeGeometry(curve, segments, 1, 9, false)
    const v = g.attributes.position,
      n = g.attributes.normal
    for (let j = 0; j <= segments; j++) {
      const t = j / segments
      const p = curve.getPointAt(t)
      const thickness = width * Math.pow(1 - t, 0.79) * (1 + 0.055 * Math.sin(t * 87))
      for (let k = 0; k <= 9; k++) {
        const i = j * 10 + k
        const r = thickness * (1 + 0.052 * Math.sin(k * 4.89 + t * 12))
        v.setXYZ(i, p.x + r * n.getX(i), p.y + r * n.getY(i), p.z + r * n.getZ(i))
      }
    }
    g.computeVertexNormals()
    horns.push(g)
  }
  for (const s of [-1, 1]) {
    const branch = (r, ...nodes) =>
      stem(
        nodes.map(([x, y, z]) => [s * x, y * (s === 1 ? 0.95 : 1), z]),
        r,
      )
    branch(
      0.205,
      [0.39, 0.48, -0.1],
      [0.78, 0.92, -0.19],
      [1.47, 1.22, -0.32],
      [2.4, 1.43, -0.53],
      [2.98, 1.9, -0.44],
      [3.27, 2.46, -0.34],
      [3.14, 3.38, 0.05],
    )
    branch(
      0.117,
      [1.42, 1.2, -0.32],
      [1.82, 1.65, -0.32],
      [1.77, 2.33, -0.18],
      [1.98, 2.79, 0],
      [2.45, 3.18, 0.29],
    )
    branch(0.09, [2.26, 1.4, -0.5], [2.56, 1.97, -0.62], [2.56, 2.63, -0.7], [2.83, 3.2, -0.44])
    branch(0.103, [0.75, 0.9, -0.19], [0.99, 1.4, -0.15], [0.97, 1.85, 0.17], [0.65, 2.55, 0.53])
    branch(0.07, [1.77, 2.19, -0.21], [1.52, 2.57, -0.26], [1.6, 3.38 + rng() * 0.33, -0.1])
    branch(0.08, [2.94, 1.86, -0.46], [3.48, 2.14, -0.76], [3.89, 2.97, -1], [4.31, 3.16, -1])
    branch(0.06, [3.25, 2.47, -0.34], [3.57, 2.98, -0.2], [3.56, 3.5, 0.09])
    branch(0.057, [2.54, 2.43, -0.66], [2.24, 2.9, -0.95], [2.29, 3.51, -0.9])
    branch(0.08, [0.64, 0.84, -0.14], [1.21, 0.96, 0.34], [1.66, 1.26, 0.68], [1.85, 1.88, 0.85])
    branch(0.061, [1, 1.45, -0.13], [1.31, 1.84, -0.33], [1.25, 2.3, -0.29])
  }
  parent.add(
    new T.Mesh(mergeGeometries(horns), new T.MeshStandardMaterial({ color: 0x2e302a, roughness: 0.46 })),
  )
}

export function createCreature(halo) {
  const rng = randomStream(277)
  const root = new T.Group(),
    head = new T.Group(),
    neck = new T.Group()
  const torso = makeCoat(neck, rng),
    mask = makeCoat(head, rng)
  torso.volume([-1.97, 0.65, -2.62], [2.16, 2.68, 3.1], 0.37, -0.4, 14300, 0.87)
  torso.volume([-0.59, 0.42, -1.36], [1.21, 1.69, 1.92], 0.34, 0.35, 8200, 0.74)
  torso.volume([-3.25, -1.92, -2.5], [0.82, 3.4, 1.15], -0.13, -0.16, 3700, 0.61)
  torso.volume([-0.84, -1.89, -2.8], [0.91, 3.35, 1.28], -0.1, 0.19, 3000, 0.64)
  torso.finish()
  mask.volume([0, 0.19, -0.07], [0.76, 0.9, 0.72], -0.13, 0, 8800, 0.31)
  mask.volume([0, -0.37, 0.33], [0.51, 0.91, 0.5], -0.48, 0, 5300, 0.16)
  mask.volume([0, -0.58, 0.64], [0.343, 0.68, 0.358], -0.47, 0, 3100, 0.106, 0x293536)
  const eyes = []
  const black = new T.MeshStandardMaterial({ color: 0x050909, roughness: 0.29 })
  function detail(x, y, z, w, h, d, mat, rz = 0) {
    const m = new T.Mesh(new T.SphereGeometry(1, 26, 16), mat)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    m.rotation.z = rz
    head.add(m)
    return m
  }
  const velvet = new T.MeshStandardMaterial({ color: 0x0b1212, roughness: 0.63 })
  const nose = detail(0, -1.112, 0.915, 0.292, 0.257, 0.242, velvet)
  nose.rotation.x = -0.4
  mask.volume([0, -1.03, 0.694], [0.308, 0.284, 0.32], -0.39, 0, 1460, 0.093)
  mask.volume([0, -0.905, 0.331], [0.294, 0.317, 0.26], -0.36, 0, 2130, 0.24)
  mask.volume([0, 0.54, 0.462], [0.367, 0.65, 0.222], -0.3, 0, 2420, 0.165)
  const glints = []
  for (const s of [-1, 1]) {
    mask.volume([s * 0.536, -0.15, -0.055], [0.29, 0.63, 0.52], -0.29, s * -0.28, 2150, 0.43)
    mask.volume([s * 0.416, 0.216, 0.469], [0.372, 0.134, 0.198], -0.19, s * 0.57, 1470, 0.102)
    mask.volume([s * 0.34, -0.276, 0.563], [0.132, 0.395, 0.176], -0.27, s * 0.37, 1160, 0.135, 0x303c39)
    mask.volume([s * 0.934, 0.439, -0.19], [0.56, 0.204, 0.134], 0.16, s * 0.48, 730, 0.135)
    detail(
      0.146 * s,
      -1.115,
      1.109,
      0.059,
      0.096,
      0.049,
      new T.MeshBasicMaterial({ color: 0x010304 }),
      s * -0.48,
    )
    detail(0.181 * s, -1.066, 1.084, 0.075, 0.106, 0.047, velvet, s * -0.41)
    detail(0.435 * s, 0.002, 0.582, 0.159, 0.107, 0.112, black, s * 0.28)
    const iris = detail(
      0.426 * s,
      0.002,
      0.681,
      0.06,
      0.038,
      0.038,
      new T.MeshBasicMaterial({ color: 0xfe8b21 }),
      s * 0.28,
    )
    glints.push(
      detail(0.423 * s, 0.007, 0.714, 0.021, 0.019, 0.014, new T.MeshBasicMaterial({ color: 0xffefa6 })),
    )
    glints.push(detail(0.425 * s, 0.006, 0.728, 0.006, 0.02, 0.003, black))
    const glow = halo(0xff6714, 0.56)
    glow.position.set(0.426 * s, 0.002, 0.743)
    head.add(glow)
    eyes.push({ glow, iris })
  }
  mask.finish()
  crown(head, rng)
  root.add(head, neck)
  return {
    root,
    update(time, t, e) {
      const arrival = smooth(-4, 1.7, e.offset)
      const depart = smooth(1.15, 4.75, e.delta)
      const approach = arrival * (1 - depart)
      const gait = Math.sin(t * 2.85) * (1 - e.near)
      const d = e.index ? 6.65 : 9.1
      const distance = T.MathUtils.lerp(18.5, d, approach)
      const x = (-23 + 22.5 * arrival + depart * 23) * (1 - e.near) - 0.33 * e.near
      const z = T.MathUtils.lerp(-distance, -2.62, e.near)
      root.position.set(x, 2.35 - 1.67 * approach - 0.54 * e.near + 0.055 * gait, z)
      const call = envelope(e)
      head.position.set(
        0.08 * Math.sin(time * 1.72),
        Math.sin(time * 2.57) * 0.04 + 0.14 * call,
        0.055 * Math.sin(time * 3),
      )
      head.rotation.set(
        0.053 + 0.036 * Math.sin(time * 2) - call * 0.17,
        0.93 - 0.81 * e.turn + gait * 0.053 + depart * 0.31,
        -0.075 + 0.205 * e.near + Math.sin(time) * 0.048,
      )
      neck.rotation.z = 0.06 * gait
      neck.scale.y = 1 + 0.023 * Math.sin(2.57 * time)
      const blink = 1 - 0.94 * Math.pow(Math.max(0, Math.cos(time * 1.27)), 180)
      for (const glint of glints) glint.visible = blink > 0.48
      for (const { glow, iris } of eyes) {
        iris.scale.y = 0.038 * blink
        glow.material.opacity = (0.42 + 0.32 * e.turn) * blink * smooth(0, 0.25, approach)
      }
    },
  }
}
