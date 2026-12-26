import * as T from 'three'
import { soft, cyl, rod, curve, mesh, batch, group, rng } from '../engine/model.js'
import { rolled, plate } from '../engine/shape.js'
import { CEIL } from './layout.js'

const PI = Math.PI,
  L = 1.24,
  COOL = new T.Color(0.8, 1, 0.9)

const LIST = [
  [-1.0, 4.4, 0.0, 0.62, 1],
  [-0.95, -0.9, 0.06, 0.58, 1],
  [-1.15, -5.7, 0.02, 0.6, 0.9],
  [-0.8, -11.3, -0.09, 0.66, 1],
  [-1.1, -17.4, 0.02, 0.6, 0.9],
  [-1.05, 9.6, 0.0, 0.6, 0.85],
  [-5.7, 8.3, 0.02, 0.6, 0.85],
  [-5.6, 0.7, 0.0, 0.6, 1],
  [-5.75, -7.6, 0.03, 0.62, 0.95],
  [-5.6, -15.9, -0.02, 0.6, 0.95],
  [-5.1, 10.7, 0.05, 0.62, 1.2]
]

export function lamps(A) {
  const M = A.mat,
    r = rng(6021),
    all = []
  const tubeGeo = new T.CylinderGeometry(0.0165, 0.0165, L - 0.05, 12, 1).rotateX(PI / 2)
  LIST.forEach(([x, z, tilt, drop, power], i) => {
    const g = A.object('Tube light ' + (i + 1), 'Lights', x, CEIL, z).body,
      swing = group(g, 'swing')
    swing.userData.articulated = true
    const f = group(swing, '', 0, -drop, 0)
    f.rotation.x = tilt
    f.rotation.z = (r() - 0.5) * 0.06
    const bulbs = [-1, 1].map(s => {
      const b = mesh(f, tubeGeo, new T.MeshBasicMaterial(), s * 0.058, 0, 0)
      b.castShadow = false
      b.name = 'tubes'
      for (const e of [-1, 1])
        soft(f, M.fixture, s * 0.058, 0.012, e * (L / 2 - 0.012), 0.034, 0.055, 0.022, 0.006).castShadow =
          false
      return b
    })
    const parts = group(f, 'tray')
    rolled(
      parts,
      M.fixture,
      [
        [0.128, 0.004],
        [0.132, 0.008],
        [0.07, 0.11],
        [-0.07, 0.11],
        [-0.132, 0.008],
        [-0.128, 0.004],
        [-0.066, 0.062],
        [0.066, 0.062]
      ],
      L + 0.06,
      0,
      0,
      0,
      'z'
    )
    for (const e of [-1, 1])
      plate(parts, M.fixture, 0, 0.055, e * (L / 2 + 0.032), 0.262, 0.108, 0.006, { r: 0.02 })
    soft(parts, M.black, 0, 0.145, 0.1, 0.11, 0.07, 0.34, 0.01)
    for (const o of parts.children) o.castShadow = false
    batch(parts, 40 + i)
    parts.children.forEach(o => (o.castShadow = false))
    const hold = group(swing, 'chains')
    for (const e of [-1, 1]) {
      const y = -drop + 0.11 - e * 0.45 * Math.sin(tilt)
      rod(hold, M.rust, [0, 0, e * 0.42], [0, y, e * 0.45], 0.0065, 6)
      cyl(hold, M.rust, 0, y + 0.01, e * 0.45, 0.02, 0.03, 0.02, 10)
    }
    batch(hold)
    const side = x > -3 ? -1 : 1,
      span = 1.5 + r() * 1.2
    curve(
      g,
      M.cable,
      [
        [side * -1.15 + 0.1, -0.05, -span],
        [side * -0.75, -0.32 - r() * 0.3, -span * 0.66],
        [side * -0.25, -0.62 - r() * 0.35, -span * 0.26],
        [side * -0.08, -drop + 0.02, 0.02],
        [0, -drop + 0.16, 0.1]
      ],
      0.0105,
      44,
      7
    )
    if (i % 2 === 0)
      curve(
        g,
        M.cable,
        [
          [0.02, -drop + 0.16, 0.15],
          [0.18, -drop - 0.3 - r() * 0.2, 0.3],
          [0.42, -drop - 0.15, 0.42],
          [0.5, -0.4, 0.5],
          [0.52, -0.03, 0.55]
        ],
        0.009,
        40,
        7
      )
    batch(g, 70 + i)
    const k = z > 2.5 ? 'near' : z > -9 ? 'middle' : 'far'
    const lamp = {
      name: 'Tube light ' + (i + 1),
      g: A.props.get('Tube light ' + (i + 1)),
      swing,
      f,
      bulbs,
      zone: k,
      base: power,
      health: 1,
      level: power,
      ax: 0,
      az: 0,
      vx: 0,
      vz: 0,
      seed: r() * 50,
      at: new T.Vector3(),
      lights: []
    }
    for (const s of A.small ? [0] : [-0.36, 0.36]) {
      const l = A.lamp(f, k, 0, -0.03, s, {
        rgb: [0.8, 1, 0.84],
        power: 8 * (A.small ? 2 : 1),
        reach: 17,
        near: 0.12,
        wide: 78,
        level: () => lamp.level
      })
      l.second = s > 0
      lamp.lights.push(l)
    }
    lamp.lights.push(
      A.lamp(f, k, 0, 0.06, 0, {
        dir: [0, 1, 0],
        rgb: [0.8, 1, 0.84],
        power: 7,
        reach: 14,
        near: 0.06,
        wide: 84,
        level: () => lamp.level
      })
    )
    all.push(lamp)
  })
  for (const [n, room] of A.carriages.entries())
    for (const q of room.lights) {
      const zone = 'car' + (n + 1)
      const lamp = {
        name: 'Carriage light ' + (n + 1),
        car: n,
        spare: q.spare,
        g: room.root,
        swing: q.f,
        f: q.f,
        bulbs: q.bulbs,
        zone,
        fixed: true,
        base: q.spare ? 0.8 : n ? 0.6 : q.k > 5 ? 0.55 : 1,
        health: 1,
        level: 1,
        ax: 0,
        az: 0,
        vx: 0,
        vz: 0,
        seed: 9 + n * 5,
        at: new T.Vector3(),
        lights: []
      }
      const one = n || q.k > 5 || q.spare || A.small
      for (const s of one ? [0] : [-0.33, 0.33])
        lamp.lights.push(
          A.lamp(q.f, zone, 0, -0.05, s, {
            rgb: [0.8, 1, 0.84],
            power: 8.5 * (one ? 2 : 1),
            reach: 11,
            near: 0.06,
            wide: 84,
            level: () => (A.tracing ? lamp.base : lamp.level)
          })
        )
      all.push(lamp)
    }
  A.tubesAll = all
  const colour = new T.Color()
  const pulse = (t, s) =>
    Math.sin(t * 1.7 + s) + Math.sin(t * 0.61 + s * 2) > 1.2
      ? Math.sin(t * 71 + s) * Math.sin(t * 37) > 0.05
        ? 1
        : 0.1
      : 1
  A.carPower = null
  const strike = (t, s) => {
    const a = 0.1 + 0.07 * Math.sin(s * 5),
      b = 0.42 + 0.12 * Math.sin(s * 3),
      c = 0.86 + 0.2 * Math.sin(s * 7)
    if (t < 0) return 0
    if (t < a) return 0.9
    if (t < b) return 0.02
    if (t < b + 0.06) return 0.75
    if (t < b + 0.17) return 0.05
    if (t < b + 0.23) return 0.6
    if (t < c) return 0.12 + 0.05 * Math.sin(t * 90)
    return 1 - 0.35 * Math.exp(-(t - c) * 2.2)
  }
  A.stepTubes = dt => {
    dt = Math.min(dt, 0.05)
    const c = A.cfg,
      t = A.time
    for (const l of all) {
      if (Math.abs(l.ax) + Math.abs(l.az) + Math.abs(l.vx) + Math.abs(l.vz) > 0.0006) {
        for (let k = 0; k < 2; k++) {
          const h = dt / 2
          l.vx += (-13 * Math.sin(l.ax) - 0.55 * l.vx) * h
          l.vz += (-13 * Math.sin(l.az) - 0.55 * l.vz) * h
          l.ax = T.MathUtils.clamp(l.ax + l.vx * h, -1.25, 1.25)
          l.az = T.MathUtils.clamp(l.az + l.vz * h, -1.25, 1.25)
        }
        l.swing.rotation.set(l.ax, 0, l.az)
        for (const q of l.lights) q.dirty = true
      }
      let k = l.base * l.health
      if (l.fixed) {
        const p = A.carPower ? A.carPower[l.car] : l.spare ? c.trainPower : 1
        if (p <= 0.001) l.since = -1
        else if (l.since === undefined || l.since === -1) l.since = l.since === undefined || dt <= 0 ? 9 : 0
        else l.since += dt
        k *= p * (p > 0.001 ? strike(l.since, l.seed) : 0)
      }
      if (l.base < 0.5 && k > 0) k *= pulse(t * 1.3, l.seed) * (0.6 + 0.4 * Math.sin(t * 9 + l.seed))
      else if (l === all[3]) k *= 1 - c.flicker * (1 - pulse(t, l.seed))
      if (l.shock > 0) {
        l.shock -= dt
        k *= Math.sin(t * 83 + l.seed * 7) * Math.sin(t * 47 + l.seed) > -0.15 ? 1 : 0.05
      }
      l.level = k
      for (const b of l.bulbs)
        b.material.color.copy(colour.copy(COOL).multiplyScalar(0.02 + 15 * k * c.tubeLight))
      if (l.f.back) l.f.back.material.color.setScalar(0.03 + 1.5 * k * c.tubeLight)
      b0.set(0, -0.04, 0)
      l.at.copy(l.f.localToWorld(b0))
    }
  }
  const b0 = new T.Vector3()
  A.hitTubes = (p, strength) => {
    const d = new T.Vector3()
    for (const l of all) {
      d.subVectors(l.at, p)
      const far = Math.max(0.6, d.length()),
        push = (strength * 6.5) / (0.6 + far * 0.42)
      d.normalize()
      if (!l.fixed) l.vx += T.MathUtils.clamp(-d.z * push, -7, 7)
      if (!l.fixed) l.vz += T.MathUtils.clamp(d.x * push, -7, 7)
      if (!l.base) continue
      if (far < 1.9 * strength && l.health) {
        l.health = 0
        A.onLampDeath?.(l)
      } else if (far < 9 * strength) l.shock = 0.35 + 1.1 / far
    }
  }
  A.resetTubes = () => {
    for (const l of all) {
      l.health = 1
      l.shock = l.ax = l.az = l.vx = l.vz = 0
      l.swing.rotation.set(0, 0, 0)
      for (const q of l.lights) q.dirty = true
    }
  }
}
