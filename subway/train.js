import * as T from 'three'
import { box, soft, cyl, rod, curve, mesh, batch, group, rng, canvas } from '../engine/model.js'
import { sheet, solid, rounded, plate } from '../engine/shape.js'
import { FINE } from '../engine/layers.js'
import { TRAINX, BED, block } from './layout.js'
import { linings } from './linings.js'
import { carriage } from './carriage.js'
import { fittings, carWindow, doorLeaf, doorway, louvre, rivet, decal } from './fittings.js'

const PI = Math.PI,
  W = 1.36,
  LEN = 14.9,
  LOW = -0.32,
  SILL = 0.03,
  TOP = 2.18

const DOORS = [-5.0, 0, 5.0],
  WIN = [-6.55, -3.35, -1.68, 1.68, 3.35, 6.55]

const dw = 1.22,
  dh = 1.98,
  ww = 1.02,
  wh = 0.78,
  wy = 1.42

function shards(r, w, h) {
  const faces = [],
    edge = [],
    rim = [],
    n = 11 + Math.floor(r() * 5),
    around = a => {
      const c = Math.cos(a),
        s = Math.sin(a),
        k = Math.min(w / 2 / Math.max(1e-3, Math.abs(c)), h / 2 / Math.max(1e-3, Math.abs(s)))
      return [c * k, s * k]
    }
  let a = r() * 0.4
  const marks = []
  for (let i = 0; i < n; i++) {
    marks.push(a)
    a += ((PI * 2) / n) * (0.55 + 0.9 * r())
  }
  const full = (a - marks[0]) / (PI * 2)
  marks.forEach((m, i) => (marks[i] = marks[0] + (m - marks[0]) / full))
  const side = Math.min(w, h) * 0.5
  for (let i = 0; i < n; i++) {
    const a0 = marks[i],
      a1 = i + 1 < n ? marks[i + 1] : marks[0] + PI * 2,
      steps = Math.max(3, Math.ceil((a1 - a0) / 0.12)),
      edgePts = Array.from({ length: steps + 1 }, (_, k) => around(a0 + ((a1 - a0) * k) / steps)),
      lean = 0.25 + 0.5 * r(),
      mid = around(a0 + (a1 - a0) * lean),
      deep = side * (r() < 0.16 ? 0.6 + 0.35 * r() : 0.08 + 0.4 * r() ** 1.7),
      l = Math.hypot(...mid),
      tip = [mid[0] * (1 - deep / l) + (r() - 0.5) * 0.06, mid[1] * (1 - deep / l) + (r() - 0.5) * 0.06],
      foot = 0.012 + 0.03 * r()
    const shrink = p => {
      const k = Math.hypot(...p)
      return [p[0] * (1 - foot / k), p[1] * (1 - foot / k)]
    }
    const A0 = shrink(edgePts[0]),
      A1 = shrink(edgePts.at(-1)),
      bend = (p, q, k) => [
        p[0] + (q[0] - p[0]) * 0.5 + k * (q[1] - p[1]),
        p[1] + (q[1] - p[1]) * 0.5 - k * (q[0] - p[0])
      ],
      B0 = bend(A0, tip, (r() - 0.6) * 0.16),
      B1 = bend(tip, A1, (r() - 0.6) * 0.16),
      run = (p, m, q) =>
        [0.2, 0.4, 0.6, 0.8].map(t => {
          const j = () => (r() - 0.5) * 0.009
          return [
            (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * m[0] + t * t * q[0] + j(),
            (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * m[1] + t * t * q[1] + j()
          ]
        }),
      inner = [A0, ...run(A0, B0, tip), tip, ...run(tip, B1, A1), A1]
    const outer = edgePts
    let j = 0
    for (let k = 0; k < outer.length - 1; k++) {
      const goal = Math.floor(((k + 1) / (outer.length - 1)) * (inner.length - 1))
      faces.push([outer[k], outer[k + 1], inner[j]])
      while (j < goal) {
        faces.push([outer[k + 1], inner[j + 1], inner[j]])
        j++
      }
    }
    for (let k = 0; k < inner.length - 1; k++) edge.push([inner[k], inner[k + 1]])
  }
  return { faces, edge }
}

export function train(A) {
  const M = A.mat,
    r = rng(1187),
    odd = rng(5519)
  A.panes = []
  linings(A)
  fittings(A)
  M.deadTube = new T.MeshStandardMaterial({ color: 0x77786c, roughness: 0.32 })
  const rooms = []
  const glassy = { whole: [], broken: [] }
  const doorsAt = []

  function car(name, z0, len, { openDoor = -1, ...inside } = {}) {
    const root = A.object(name, 'Train', TRAINX, 0, z0),
      g = root.body,
      half = len / 2,
      keep = q => Math.abs(q) < half - 0.75
    const doors = DOORS.filter(keep),
      wins = WIN.filter(keep)
    for (const s of [-1, 1]) {
      const sh = new T.Shape([
        new T.Vector2(-half, LOW),
        new T.Vector2(half, LOW),
        new T.Vector2(half, TOP),
        new T.Vector2(-half, TOP)
      ])
      for (const d of doors) sh.holes.push(rounded(dw, dh, 0.09, d, SILL + dh / 2, T.Path))
      for (const w of wins) sh.holes.push(rounded(ww, wh, 0.12, w, wy, T.Path))
      const wall = solid(g, M.steel, sh, s * (W - 0.02), 0, 0, 0.05, {
        edge: 0.006,
        ry: (s * PI) / 2,
        steps: 8
      })
      wall.name = 'side'
      const at = q => -s * q
      for (const w of wins) {
        const zz = at(w),
          f = group(g, '', s * W, wy, zz, (s * PI) / 2)
        carWindow(f, M, ww, wh, 0.12, odd)
        soft(f, M.trim, 0, 0.12, -0.012, ww, 0.034, 0.03, 0.006)
        const broken = s > 0 ? r() < 0.78 : r() < 0.55
        for (const [y, h] of [
          [-0.13, 0.47],
          [0.255, 0.23]
        ])
          glassy[broken && (h > 0.4 || r() < 0.6) ? 'broken' : 'whole'].push({
            car: root,
            x: s * (W - 0.012),
            y: wy + y,
            z: zz,
            w: ww - 0.05,
            h,
            s
          })
      }
      doors.forEach((d, di) => {
        const zz = at(d),
          f = group(g, '', s * (W - 0.02), SILL, zz, (s * PI) / 2)
        for (const q of [-1, 1]) soft(f, M.trim, q * (dw / 2 + 0.012), dh / 2, 0.02, 0.05, dh, 0.05, 0.01)
        soft(f, M.trim, 0, dh + 0.012, 0.02, dw + 0.07, 0.05, 0.05, 0.01)
        soft(f, M.trim, 0, -0.012, 0.02, dw + 0.1, 0.03, 0.13, 0.006)
        doorway(f, M, dw, dh, odd)
        decal(f, M, 'release', dw / 2 + 0.13, 1.125, 0.0212, 0.085, 0.058, 0.03)
        const open = s > 0 && di === openDoor
        const pair = open
          ? { car: root, z: z0 + zz, open: 1, goal: 1, rate: 0.7, leaves: [], panes: [], v: 0 }
          : null
        if (pair) doorsAt.push(pair)
        for (const q of [-1, 1]) {
          const leaf = group(f, '', q * (dw / 4 + (open ? 0.5 : 0) + (open ? 0 : 0.004)), dh / 2, -0.035)
          if (pair) {
            leaf.userData.articulated = true
            pair.leaves.push({ leaf, q })
          }
          const lw = dw / 2 - 0.01,
            lf = rounded(lw, dh - 0.02, 0.03)
          lf.holes.push(rounded(0.33, 0.78, 0.09, 0, 0.4, T.Path))
          solid(leaf, M.steel, lf, 0, 0, 0, 0.034, { edge: 0.005, steps: 7 })
          doorLeaf(leaf, M, lw, dh - 0.02, q, odd)
          if (odd() < 0.75)
            decal(
              leaf,
              M,
              q > 0 ? 'lean' : 'hands',
              0.03 * (odd() - 0.5),
              -0.075,
              0.0178,
              0.17,
              0.115,
              0.05 * (odd() - 0.5)
            )
          const pane = {
            car: root,
            x: s * (W - 0.055),
            y: SILL + dh / 2 + 0.4,
            z: zz - s * leaf.position.x,
            w: 0.33,
            h: 0.78,
            s
          }
          pane.door = !!pair
          glassy[r() < 0.6 && !pair ? 'broken' : 'whole'].push(pane)
          if (pair) pair.panes.push({ pane, q, home: pane.z })
        }
      })
      const spans = []
      let from = -half + 0.04
      for (const d of doors) {
        spans.push([from, d - dw / 2 - 0.06])
        from = d + dw / 2 + 0.06
      }
      spans.push([from, half - 0.04])
      for (const [a, b] of spans) {
        if (b - a < 0.1) continue
        for (const y of [0.34, 0.86, 0.9]) {
          const o = cyl(g, M.trim, s * (W + 0.006), y, at((a + b) / 2), 0.016, b - a, 0.016, 8)
          o.rotation.x = PI / 2
        }
        box(g, M.trim, s * (W + 0.004), 2.09, at((a + b) / 2), 0.012, 0.02, b - a)
        const side = group(g, '', s * (W + 0.005), 0, 0, (s * PI) / 2)
        for (const y of [2.062, 1.978, 0.292, 0.948])
          for (let q = a + 0.03; q < b - 0.02; q += 0.088)
            if (odd() > 0.012) rivet(side, M.steel, q, y, 0, 0.0066)
        for (const q of [a + 0.03, b - 0.03])
          for (let y = 0.4; y < 1.95; y += 0.088) rivet(side, M.steel, q, y, 0, 0.0066)
        const long = b - a
        for (const t of long > 2 ? [0.5] : []) {
          const q = a + long * t
          box(side, M.under, q, (0.948 + 0.3) / 2, -0.0012, 0.0045, 0.62, 0.006)
          box(side, M.under, q, 2.02, -0.0012, 0.0045, 0.12, 0.006)
          for (const o of [-0.026, 0.026])
            for (let y = 0.4; y < 0.93; y += 0.088) rivet(side, M.steel, q + o, y, 0, 0.0066)
        }
        if (long > 2.4) louvre(side, M, a + long * 0.27, 0.61, 0.002, 0.42, 0.3)
        else if (long > 1) louvre(side, M, (a + b) / 2, 0.61, 0.002, 0.34, 0.26)
      }
      box(g, M.under, s * (W - 0.05), LOW - 0.05, 0, 0.1, 0.14, len - 0.1)
      for (let q = -half + 0.5; q < half - 0.4; q += 0.94)
        box(g, M.under, s * (W - 0.03), LOW - 0.02, q, 0.09, 0.09, 0.05)
      const lampAt = at(-half + 0.32)
      cyl(g, M.black, s * (W + 0.022), 1.92, lampAt, 0.05, 0.05, 0.05, 14).rotation.z = PI / 2
    }
    const roofPts = []
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * PI,
        c = Math.cos(a),
        q = Math.sin(a)
      roofPts.push([Math.sign(c) * Math.abs(c) ** 0.62 * (W + 0.012), TOP - 0.02 + 0.47 * q ** 0.72])
    }
    const rise = [0]
    for (let i = 1; i < roofPts.length; i++)
      rise.push(
        rise[i - 1] + Math.hypot(roofPts[i][0] - roofPts[i - 1][0], roofPts[i][1] - roofPts[i - 1][1])
      )
    sheet(
      g,
      M.steelRoof,
      roofPts.map((_, i) => roofPts.length - 1 - i),
      24,
      (u, v) => [roofPts[u][0], roofPts[u][1] + 0.004 * Math.sin(v * 80 + u), half - v * len],
      { uv: (u, v) => [z0 + v * len, Math.min(rise[u], rise.at(-1) - rise[u])] }
    )
    for (let i = 3; i <= 19; i += 1.6) {
      const k = Math.floor(i)
      const o = cyl(g, M.steelRoof, roofPts[k][0], roofPts[k][1] + 0.002, 0, 0.012, len - 0.3, 0.012, 6)
      o.rotation.x = PI / 2
    }
    for (const s of [-1, 1]) box(g, M.trim, s * (W + 0.012), TOP + 0.012, 0, 0.05, 0.03, len)
    for (const q of [-half * 0.5, half * 0.5]) {
      soft(g, M.steelRoof, 0, TOP + 0.46, q, 0.7, 0.12, 1.5, 0.05)
      for (let k = 0; k < 9; k++) box(g, M.under, 0, TOP + 0.525, q - 0.6 + k * 0.15, 0.6, 0.012, 0.03)
    }
    box(g, M.under, 0, -0.035, 0, W * 2 - 0.08, 0.06, len - 0.1)
    box(g, M.under, 0, LOW - 0.02, 0, W * 2 - 0.16, 0.06, len - 0.2)
    for (const e of [-1, 1]) {
      const sh = new T.Shape([
        new T.Vector2(-W + 0.02, LOW),
        new T.Vector2(W - 0.02, LOW),
        new T.Vector2(W - 0.02, TOP)
      ])
      for (let i = 1; i < 14; i++) {
        const a = (i / 14) * PI
        sh.lineTo(Math.cos(a) * (W - 0.03), TOP + 0.42 * Math.sin(a) ** 0.72)
      }
      sh.lineTo(-W + 0.02, TOP)
      sh.holes.push(rounded(0.72, 1.96, 0.08, 0, 1.03, T.Path))
      for (const x of [-0.86, 0.86]) sh.holes.push(rounded(0.56, 0.72, 0.1, x, 1.48, T.Path))
      solid(g, M.steel, sh, 0, 0, e * (half - 0.03), 0.06, { edge: 0.008, steps: 8 })
      for (const x of [-0.86, 0.86]) {
        const fr = rounded(0.63, 0.79, 0.13)
        fr.holes.push(rounded(0.5, 0.66, 0.08, 0, 0, T.Path))
        solid(g, M.trim, fr, x, 1.48, e * half, 0.03, { edge: 0.007, steps: 8 })
      }
      const ef = rounded(0.8, 2.04, 0.1)
      ef.holes.push(rounded(0.7, 1.94, 0.07, 0, 0, T.Path))
      solid(g, M.trim, ef, 0, 1.03, e * half, 0.035, { edge: 0.007, steps: 8 })
      for (const x of [-0.42, 0.42]) {
        rod(g, M.trim, [x, 0.1, e * (half + 0.055)], [x, 1.7, e * (half + 0.055)], 0.014)
        for (const y of [0.12, 1.68]) rod(g, M.trim, [x, y, e * half], [x, y, e * (half + 0.055)], 0.012)
      }
      box(g, M.under, 0, -0.16, e * (half + 0.2), 0.7, 0.05, 0.42)
      for (const x of [-1.12, 1.12])
        for (let k = 0; k < 5; k++)
          rod(
            g,
            M.under,
            [x, 0.0 + k * 0.3, e * half],
            [x + 0.03 * Math.sin(k), 0.0 + k * 0.3, e * (half + 0.36)],
            0.009,
            6
          )
      soft(g, M.under, 0, LOW - 0.22, e * (half + 0.12), 0.34, 0.26, 0.5, 0.03)
    }
    for (const e of [-1, 1]) {
      const zc = e * (half - 2.2)
      if (half < 4) continue
      for (const a of [-0.98, 0.98])
        for (const s of [-1, 1]) {
          const o = cyl(g, M.rust, s * 0.75, BED + 0.72, zc + a, 0.42, 0.13, 0.42, 30)
          o.rotation.z = PI / 2
          const h = cyl(g, M.under, s * 0.86, BED + 0.72, zc + a, 0.14, 0.14, 0.14, 16)
          h.rotation.z = PI / 2
        }
      for (const s of [-1, 1]) {
        soft(g, M.under, s * 0.96, BED + 0.78, zc, 0.12, 0.2, 2.7, 0.03)
        for (const q of [-0.28, 0.28]) cyl(g, M.rust, s * 0.98, BED + 0.92, zc + q, 0.1, 0.24, 0.1, 14)
      }
    }
    rooms.push(
      carriage(A, 'Carriage' + name.slice(9), TRAINX, z0, len, {
        doors,
        wins,
        open: openDoor,
        dw,
        dh,
        ww,
        wh,
        wy,
        SILL,
        ...inside
      })
    )
    const badge = mesh(
      g,
      new T.CircleGeometry(0.15, 28),
      A.mat.badge,
      W + 0.0075,
      1.5,
      0.86 + (len < 8 ? 1 : 0),
      PI / 2
    )
    badge.castShadow = false
    if (len > 8)
      for (const s of [-1, 1]) {
        const side = group(g, '', s * (W + 0.0068), 0, 0, (s * PI) / 2)
        for (const q of [-2.5, 2.5])
          decal(side, M, name.endsWith('1') ? '4127' : '4128', q, 1.52, 0, 0.34, 0.17)
      }
    batch(g, 500 + Math.round(z0 * 3))
    for (const d of doorsAt)
      if (d.car === root) d.leaves.forEach(({ leaf }, i) => batch(leaf, 520 + Math.round(z0 * 3) + i))
    g.updateWorldMatrix(true, true)
    g.traverse(o => {
      if (
        !o.isMesh
        || o.castShadow
        || (o.material !== M.alloy && o.material !== M.steel && o.material !== M.under)
      )
        return
      o.geometry.computeBoundingSphere()
      o.boundingSphere = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld)
      o.layers.set(FINE)
      ;(A.fineLitter ??= []).push({ m: o, near: 9 })
    })
    root.userData.gap = openDoor
    return root
  }
  A.mat.badge = new T.MeshStandardMaterial({
    roughness: 0.45,
    transparent: true,
    map: canvas(256, 256, (c, w) => {
      c.fillStyle = '#c9c0a8'
      c.beginPath()
      c.arc(w / 2, w / 2, w / 2 - 2, 0, 7)
      c.fill()
      c.strokeStyle = '#54483a'
      c.lineWidth = 7
      c.beginPath()
      c.arc(w / 2, w / 2, w / 2 - 20, 0, 7)
      c.stroke()
      c.fillStyle = '#463b30'
      c.font = 'bold 118px Helvetica,Arial,sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText('A', w / 2, w / 2 + 8)
      for (let i = 0; i < 420; i++) {
        const s = r() ** 4 * 22
        c.fillStyle = `rgba(${80 + r() * 40},${45 + r() * 25},${20},${0.4 + r() * 0.5})`
        c.beginPath()
        c.ellipse(r() * w, r() * w, s * 0.6, s * (0.2 + r() * 0.6), r() * 6, 0, 7)
        c.fill()
      }
    })
  })
  const cars = [
    car('Train car 1', 3.2, LEN, { openDoor: 1, lit: [3, 7], spare: [1, 5], shut: [false, true], seed: 1 }),
    car('Train car 2', 3.2 - LEN - 0.75, LEN, {
      openDoor: 0,
      lit: [6],
      spare: [2],
      shut: [true, false],
      seed: 2
    }),
    car('Train car 3', 3.2 - LEN * 1.5 - 1.5 - 3.4, 6.8, {
      plain: true,
      spare: [3],
      shut: [true, true],
      seed: 3
    })
  ]
  const x0 = TRAINX - W,
    x1 = TRAINX + W,
    rear = 3.2 + LEN / 2,
    tail = -34
  const gaps = [3.2 - 0, 3.2 - LEN - 0.75 + 5.0]
  let from = tail
  const cut = gaps.map(z => [z - dw / 2 + 0.04, z + dw / 2 - 0.04]).sort((a, b) => a[0] - b[0])
  for (const [a, b] of [...cut, [rear, rear]]) {
    block(x1 - 0.15, x1 + 0.02, LOW, TOP, from, a, 'steel')
    from = b
  }
  for (const [a, b] of cut) block(x1 - 0.15, x1 + 0.02, dh + 0.03, TOP, a, b, 'steel')
  block(x0 - 0.02, x0 + 0.15, LOW, TOP, tail, rear, 'steel')
  block(x0, x1, LOW, 0, tail, rear, 'steel')
  block(x0, x1, TOP, TOP + 0.45, tail, rear, 'steel')
  for (const z of [rear, 3.2 - LEN / 2, 3.2 - LEN / 2 - 0.75, 3.2 - LEN * 1.5 - 0.75]) {
    block(x0, TRAINX - 0.36, LOW, TOP, z - 0.05, z + 0.05, 'steel')
    block(TRAINX + 0.36, x1, LOW, TOP, z - 0.05, z + 0.05, 'steel')
  }
  block(TRAINX - 0.4, TRAINX + 0.4, 0, TOP, rear - 0.05, rear + 0.05, 'steel')
  block(TRAINX - 0.4, TRAINX + 0.4, 0, TOP, 3.2 - LEN * 1.5 - 0.8, 3.2 - LEN * 1.5 - 0.7, 'steel')
  block(x0, x0 + 0.63, 0, 0.46, tail, rear, 'seat')
  let seat = tail
  for (const [a, b] of [...cut, [rear, rear]]) {
    block(x1 - 0.63, x1, 0, 0.46, seat, a - 0.1, 'seat')
    seat = b + 0.1
  }
  for (const d of doorsAt)
    d.block = block(x1 - 0.13, x1 + 0.01, -99, -98, d.z - dw / 2, d.z + dw / 2, 'steel')
  A.trainGaps = cut
  A.cars = cars
  A.carriages = rooms

  const whole = glassy.whole.map(p => ({ ...p, intact: true })),
    geo = new T.BufferGeometry(),
    pos = [],
    nor = [],
    kind = []
  const list = [...glassy.broken.map(p => ({ ...p, intact: false })), ...whole]
  const pane = []
  for (const [id, p] of list.entries()) {
    const c = p.car.position,
      X = c.x + p.x
    const vert = (a, b, x, k, e, nz = 0, ny = 0) => {
      pos.push(X + x, c.y + p.y + b, c.z + p.z - p.s * a)
      nor.push(e ? 0 : p.s, ny, nz)
      pane.push(a, b, id, e)
      kind.push(id, k)
    }
    p.at = new T.Vector3(X, c.y + p.y, c.z + p.z)
    p.from = pos.length / 3
    const { faces, edge } = shards(r, p.w, p.h)
    for (const t of faces) for (const [a, b] of t) vert(a, b, 0, 1, 0)
    for (const [u, v] of edge) {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1,
        nz = (p.s * (v[1] - u[1])) / l,
        ny = (v[0] - u[0]) / l,
        t = 0.003
      for (const [q, x] of [
        [u, -t],
        [v, -t],
        [v, t],
        [u, -t],
        [v, t],
        [u, t]
      ])
        vert(q[0], q[1], x, 1, 1, nz, ny)
    }
    if (p.intact) {
      const a = p.w / 2,
        b = p.h / 2
      for (const [x, y] of [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, -b],
        [a, b],
        [-a, b]
      ])
        vert(x, y, 0, 2, 0)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  geo.setAttribute('pane', new T.Float32BufferAttribute(pane, 4))
  geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  for (const [i, p] of list.entries()) p.to = list[i + 1]?.from ?? pos.length / 3
  const state = new Float32Array(list.length)
  list.forEach((p, i) => (state[i] = p.intact ? 1 : 0))
  const order = []
  const index = () => {
    order.length = 0
    for (let i = 0; i < kind.length / 2; i++) {
      const id = kind[i * 2],
        k = kind[i * 2 + 1]
      if (state[id] ? k === 2 : k === 1) order.push(i)
    }
    geo.setIndex(order)
  }
  index()
  const panes = A.object('Train windows', 'Train', 0, 0, 0).body
  const m = mesh(panes, geo, M.shard)
  m.renderOrder = 4
  m.name = 'Train glass'
  for (const d of doorsAt)
    for (const p of d.panes)
      p.at = list.find(w => w.x === p.pane.x && w.z === p.pane.z && w.car === p.pane.car)
  const spots = geo.attributes.position
  const slide = d => {
    const o = d.open,
      jerk = d.goal !== o && o > 0.02 && o < 0.98 ? 0.0035 * Math.sin(A.time * 61) : 0
    for (const { leaf, q } of d.leaves)
      leaf.position.set(q * (dw / 4 + 0.004 + 0.496 * o), dh / 2 + jerk, -0.035)
    for (const p of d.panes) {
      const goal = p.home + p.q * 0.496 * (1 - o),
        by = goal - p.at.z
      if (Math.abs(by) < 1e-6) continue
      for (let i = p.at.from; i < p.at.to; i++) spots.setZ(i, spots.getZ(i) + by)
      p.at.z = goal
      p.at.at.z += by
      spots.needsUpdate = true
    }
    d.block.y0 = o < 0.75 ? LOW : -99
    d.block.y1 = o < 0.75 ? TOP : -98
    for (const l of A.tubesAll || []) if (l.fixed) for (const x of l.lights) x.dirty = true
  }
  let wanted = null
  A.doors = doorsAt
  A.moveDoors = (goal, rate = 0.7, which = doorsAt) => {
    for (const d of which) Object.assign(d, { goal, rate })
  }
  A.placeDoor = (d, open) => {
    if (d.open === open) return
    d.open = d.goal = open
    d.v = 0
    slide(d)
  }
  A.setDoors = (open, which = doorsAt) => {
    for (const d of which) {
      Object.assign(d, { open, goal: open, v: 0 })
      slide(d)
    }
  }
  A.stepDoors = dt => {
    if (A.cfg.trainDoors !== wanted) {
      if (wanted !== null || A.cfg.trainDoors !== 1) A.moveDoors(A.cfg.trainDoors)
      wanted = A.cfg.trainDoors
    }
    for (const d of doorsAt) {
      if (d.open === d.goal) continue
      const way = Math.sign(d.goal - d.open),
        grind =
          way > 0
            ? 0.35
              + 0.65
                * T.MathUtils.smoothstep(Math.sin(d.open * 17 + 1.1) + 0.6 * Math.sin(d.open * 41), -0.9, 0.5)
            : 1
      d.v = Math.min(d.rate, d.v + d.rate * dt * (way > 0 ? 4 : 5))
      d.open = way > 0 ? Math.min(d.goal, d.open + d.v * grind * dt) : Math.max(d.goal, d.open - d.v * dt)
      if (d.open === d.goal) {
        d.v = 0
        A.onDoor?.(d)
      }
      slide(d)
    }
  }
  A.trainGlass = {
    list,
    state,
    smash(p, reach, ok = () => true) {
      const out = []
      list.forEach((w, i) => {
        if (state[i] && ok(w) && w.at.distanceTo(p) < reach) {
          state[i] = 0
          out.push(w)
        }
      })
      if (out.length) index()
      return out
    },
    reset() {
      list.forEach((w, i) => (state[i] = w.intact ? 1 : 0))
      index()
    }
  }
}
