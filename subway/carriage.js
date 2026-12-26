import * as T from 'three'
import { box, soft, cyl, rod, curve, mesh, batch, group, rng, canvas } from '../engine/model.js'
import { sheet, solid, rounded, plate, lathe } from '../engine/shape.js'
import { SEAT } from './linings.js'
import { raster } from './drape.js'
import { tatters } from './tatters.js'

const PI = Math.PI,
  { cos, sin, min, max, abs, hypot, floor, round, sign, exp: exp4 } = Math
export const IN = 1.215
const EAVE = 1.93,
  PEAK = 2.4,
  LAMPS = 1.5

const ease = T.MathUtils.smoothstep

const outline = [
  [0.44, 0.352],
  [0.472, 0.36],
  [0.488, 0.392],
  [0.478, 0.425],
  [0.44, 0.436],
  [0.36, 0.421],
  [0.26, 0.406],
  [0.175, 0.404],
  [0.122, 0.428],
  [0.098, 0.482],
  [0.084, 0.57],
  [0.066, 0.69],
  [0.05, 0.8],
  [0.04, 0.862],
  [0.02, 0.884],
  [0, 0.882]
].map(([x, y]) => new T.Vector3(x, y, 0))

const profile = new T.CatmullRomCurve3(outline, false, 'centripetal'),
  ARC = profile.getLength(),
  ACROSS = [
    -0.5, -0.482, -0.462, -0.448, -0.43, -0.4, -0.35, -0.25, -0.12, 0, 0.12, 0.25, 0.35, 0.4, 0.43, 0.448,
    0.462, 0.482
  ]

const rows = 34,
  spots = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows,
      p = profile.getPointAt(t),
      d = profile.getTangentAt(t)
    return { p, n: [d.y, -d.x], a: t * ARC }
  })

let glowTex

const glowMap = () =>
  (glowTex ??= canvas(64, 128, (c, w, h) => {
    const d = c.createImageData(w, h)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = (i + 0.5) / w - 0.5,
          y = abs((j + 0.5) / h - 0.5),
          q = exp4(-(((abs(x) - 0.23) / 0.13) ** 2)) * (1 - ease(y, 0.4, 0.5)) + 0.18,
          k = (j * w + i) * 4
        d.data[k] = 205 * q
        d.data[k + 1] = 240 * q
        d.data[k + 2] = 208 * q
        d.data[k + 3] = 255
      }
    c.putImageData(d, 0, 0)
  }))

const wide = SEAT / 2 - 0.021

const shell = (u, v, count) => {
  const { p, n, a } = spots[v],
    k = min(count - 1, floor(u)),
    x = (u - k - 0.5) * SEAT,
    i = abs(x) - wide + 0.075,
    j = abs(a - 0.475) - 0.392 + 0.075,
    d = hypot(max(i, 0), max(j, 0)) + min(max(i, j), 0) - 0.075,
    deep =
      0.013 * ease(-d, -0.002, 0.03)
      + 0.014 * ease(-d, 0.02, 0.2)
      + (d > 0 ? -0.0035 * ease(d, 0, 0.012) : 0),
    end = max(0, 1 - min(u, count - u) / 0.09) ** 2 * 0.012
  return [p.x - n[0] * (deep + end), p.y + n[1] * (deep + end)]
}

const across = count => {
  const us = []
  for (let k = 0; k < count; k++) for (const a of ACROSS) us.push(k + 0.5 + a)
  us.push(count)
  return us
}

const along = Array.from({ length: rows + 1 }, (_, i) => i)
export const seatLine = spots.map(({ p }) => [p.x, p.y]).reverse()

export function bench(g, M, s, z0, count, seed) {
  return sheet(
    g,
    M.seat,
    across(count),
    along,
    (u, v) => {
      const [a, y] = shell(u, v, count)
      return [s * (IN - a), y, z0 + s * u * SEAT]
    },
    { uv: (u, v) => [(seed + u) * SEAT, spots[v].a] }
  )
}

export function seatTop() {
  const N = 50,
    f = new Float32Array(N * N),
    us = across(3).filter(u => u >= 1 && u <= 2),
    put = (i, j, h) => {
      if (i >= 0 && j >= 0 && i < N && j < N && h > f[j * N + i]) f[j * N + i] = h
    },
    at = (u, v) => {
      const [a, y] = shell(u, v, 3)
      return [a * 100, (u - 1) * (N - 1), y]
    }
  for (let i = 0; i < us.length - 1; i++)
    for (let v = 0; v < rows; v++) {
      const q = [at(us[i], v), at(us[i + 1], v), at(us[i], v + 1), at(us[i + 1], v + 1)]
      raster(put, q[0], q[1], q[2])
      raster(put, q[2], q[1], q[3])
    }
  return (a, u) => f[round((u - floor(u)) * (N - 1)) * N + max(0, min(N - 1, round(a * 100)))]
}

export function carriage(
  A,
  name,
  x0,
  z0,
  len,
  {
    doors,
    wins,
    lit = [],
    spare = [],
    open = -1,
    shut = [false, false],
    dw,
    dh,
    ww,
    wh,
    wy,
    SILL,
    plain = false,
    seed = 1
  }
) {
  const M = A.mat,
    r = rng(5500 + seed * 97),
    root = A.object(name, 'Train', x0, 0, z0),
    g = root.body,
    half = len / 2,
    ends = half - 0.1,
    seats = [],
    posts = []
  const lineAlong = (s, m, pts, a, b, uv) =>
    sheet(
      g,
      m,
      pts.length - 1,
      max(1, Math.ceil((b - a) / 0.6)),
      (u, v) => {
        const p = pts[Math.round(u * (pts.length - 1))],
          z = s > 0 ? b - v * (b - a) : a + v * (b - a)
        return [s * p[0], p[1], z]
      },
      { uv: uv || (() => [0, 0]) }
    )

  const loops = group(g, 'straps'),
    hung = []
  loops.userData.articulated = true

  for (const s of [-1, 1]) {
    const at = q => -s * q
    const wall = new T.Shape([
      new T.Vector2(-ends, 0),
      new T.Vector2(ends, 0),
      new T.Vector2(ends, EAVE + 0.02),
      new T.Vector2(-ends, EAVE + 0.02)
    ])
    for (const d of doors)
      wall.holes.push(rounded(dw + 0.03, dh - 0.09, 0.05, d, SILL + dh / 2 - 0.075, T.Path))
    for (const w of wins) wall.holes.push(rounded(ww + 0.13, wh + 0.13, 0.17, w, wy, T.Path))
    solid(g, M.enamel, wall, s * IN, 0, 0, 0.014, { edge: 0.002, ry: (s * PI) / 2, steps: 9 })
    for (const w of wins) {
      const f = group(g, '', s * IN, wy, at(w), (s * PI) / 2),
        pts = off => {
          const q = rounded(ww + 2 * off, wh + 2 * off, 0.12 + off).getPoints(10)
          return q
        }
      const rim = [
        [0.098, -0.006],
        [0.094, -0.016],
        [0.08, -0.021],
        [0.058, -0.019],
        [0.036, -0.008],
        [0.02, 0.014],
        [0.008, 0.05],
        [0.0, 0.088]
      ].map(([o, z]) => ({ q: pts(o), z }))
      const n = rim[0].q.length - 1
      sheet(
        f,
        M.enamel,
        n,
        rim.length - 1,
        (u, v) => {
          const k = rim[Math.round(v * (rim.length - 1))],
            p = k.q[n - Math.round(u * n)]
          return [p.x, p.y, k.z]
        },
        { closed: true }
      )
      const fr = rounded(ww + 0.02, wh + 0.02, 0.12)
      fr.holes.push(rounded(ww - 0.06, wh - 0.06, 0.095, 0, 0, T.Path))
      solid(f, M.trim, fr, 0, 0, 0.077, 0.02, { edge: 0.005, steps: 9 })
      soft(f, M.trim, 0, 0.12, 0.072, ww - 0.03, 0.036, 0.03, 0.006)
      for (const q of [-0.3, 0.3]) soft(f, M.trim, q, 0.146, 0.05, 0.075, 0.02, 0.02, 0.005)
      box(f, M.trim, 0, -wh / 2 - 0.045, -0.004, ww - 0.04, 0.012, 0.055)
    }
    for (const d of doors) {
      const f = group(g, '', s * IN, 0, at(d), (s * PI) / 2)
      for (const q of [-1, 1]) {
        soft(f, M.trim, q * (dw / 2 + 0.022), dh / 2 - 0.03, 0.026, 0.032, dh - 0.02, 0.085, 0.006)
        soft(f, M.enamel, q * (dw / 2 + 0.03), dh / 2 - 0.03, 0.066, 0.05, dh, 0.05, 0.005)
      }
      soft(f, M.enamel, 0, dh - 0.055, 0.03, dw + 0.08, 0.08, 0.13, 0.008)
      plate(f, M.enamel, 0, dh + 0.005, -0.016, dw + 0.05, 0.095, 0.02, { r: 0.012 })
      for (const q of [-0.52, 0.52])
        cyl(f, M.trim, q, dh + 0.005, -0.028, 0.008, 0.006, 0.008, 8).rotation.x = PI / 2
      box(f, M.trim, 0, 0.004, 0.05, dw, 0.012, 0.15)
    }
    const bolts = (q, y0, y1) => {
      const f = group(g, '', s * IN, 0, at(q), (s * PI) / 2)
      plate(f, M.enamel, 0, (y0 + y1) / 2, -0.01, 0.034, y1 - y0, 0.006, { r: 0.003, edge: 0.0015 })
      for (let y = y0 + 0.05; y < y1; y += 0.19)
        if (r() > 0.08) cyl(f, M.trim, 0, y, -0.0145, 0.0062, 0.004, 0.0062, 8).rotation.x = PI / 2
    }
    const cuts = [
      ...doors.map(d => [d - dw / 2 - 0.02, d + dw / 2 + 0.02]),
      ...wins.map(w => [w - ww / 2 - 0.11, w + ww / 2 + 0.11])
    ].sort((a, b) => a[0] - b[0])
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i][1],
        b = cuts[i + 1][0]
      if (b - a < 0.26) continue
      bolts(a + 0.028, 0.9, EAVE)
      bolts(b - 0.028, 0.9, EAVE)
      const w = min(0.36, b - a - 0.14),
        h = 0.62,
        c = (a + b) / 2,
        f = group(g, '', s * (IN - 0.012), 1.47, at(c), (s * PI) / 2),
        fr = rounded(w, h, 0.02),
        k = floor(r() * 8)
      fr.holes.push(rounded(w - 0.036, h - 0.036, 0.008, 0, 0, T.Path))
      solid(f, M.trim, fr, 0, 0, 0, 0.016, { edge: 0.004 })
      const p = mesh(f, new T.PlaneGeometry(w - 0.03, h - 0.03).rotateY(PI), M.print, 0, 0, 0.002)
      const uv = p.geometry.attributes.uv
      for (let j = 0; j < 4; j++) uv.setXY(j, (k + 0.02 + uv.getX(j) * 0.96) / 8, 0.005 + uv.getY(j) * 0.49)
      p.castShadow = false
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          cyl(f, M.trim, x * (w / 2 - 0.009), y * (h / 2 - 0.03), -0.009, 0.004, 0.003, 0.004, 6).rotation.x =
            PI / 2
    }

    const cove = []
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * PI * 0.5
      cove.push([0.88 + 0.335 * cos(a) ** 0.85, EAVE + 0.012 + 0.335 * sin(a) ** 0.95])
    }
    lineAlong(s, M.enamel, cove, -ends, ends)
    soft(g, M.trim, s * (IN - 0.012), EAVE + 0.006, 0, 0.026, 0.028, 2 * ends, 0.005)
    soft(g, M.trim, s * 0.885, EAVE + 0.342, 0, 0.03, 0.018, 2 * ends, 0.004)
    const inner = cove.slice(1, 9).map(([x, y]) => [x - 0.012, y - 0.01]),
      reach = [0]
    for (let i = 1; i < inner.length; i++)
      reach.push(reach[i - 1] + hypot(inner[i][0] - inner[i - 1][0], inner[i][1] - inner[i - 1][1]))
    const many = floor((2 * ends) / 0.84)
    for (let k = 0; k < many; k++) {
      const c = -ends + ((k + 0.5) * 2 * ends) / many,
        id = floor(r() * 8)
      if (r() > 0.16) {
        const sag = r() < 0.14 ? 0.035 : 0
        const o = sheet(
          g,
          M.print,
          inner.length - 1,
          6,
          (u, v) => {
            const p = inner[Math.round(u * (inner.length - 1))],
              z = c + (s > 0 ? 0.5 - v : v - 0.5) * 0.76
            return [s * (p[0] - sag * u * (0.4 + v)), p[1] - sag * u * v, z]
          },
          {
            uv: (u, v) => [
              ((id % 4) + 0.01 + 0.98 * (1 - v)) / 4,
              1
                - (floor(id / 4) + 0.99 - 0.98 * (reach[Math.round(u * (inner.length - 1))] / reach.at(-1)))
                  / 4
            ]
          }
        )
        o.castShadow = false
      }
      curve(
        g,
        M.trim,
        cove
          .slice(0, 10)
          .filter((_, i) => i % 3 === 0)
          .map(([x, y]) => [s * (x - 0.014), y - 0.012, c + (0.42 * 2 * ends) / many / 0.84]),
        0.008,
        12,
        6
      )
    }
    const top = x => PEAK - 0.125 * (x / 0.88) ** 2
    const run = (a, b) => Array.from({ length: 7 }, (_, i) => a + ((b - a) * i) / 6).map(x => [x, top(x)])
    lineAlong(s, M.roofing, run(0.89, 0.475), -ends, ends)
    lineAlong(s, M.roofing, run(0.315, 0.12), -ends, ends)
    for (let z = -ends + 0.9; z < ends - 0.4; z += 1.23) {
      box(g, M.roofing, s * 0.68, top(0.68) - 0.003, z, 0.42, 0.006, 0.045).rotation.z = s * 0.2
      for (const x of [0.52, 0.68, 0.84]) cyl(g, M.trim, s * x, top(x) - 0.007, z, 0.006, 0.005, 0.006, 8)
    }
    box(g, M.black, s * 0.395, top(0.4) + 0.045, 0, 0.17, 0.01, 2 * ends)
    for (const x of [0.313, 0.477]) soft(g, M.duct, s * x, top(x) - 0.004, 0, 0.026, 0.05, 2 * ends, 0.005)
    for (const x of [0.352, 0.395, 0.438]) box(g, M.duct, s * x, top(x) + 0.004, 0, 0.011, 0.03, 2 * ends)
    for (let z = -ends + 0.4; z < ends; z += 0.82)
      box(g, M.duct, s * 0.395, top(0.395) + 0.008, z, 0.15, 0.022, 0.014)
    for (let k = -1; k <= 1; k++) {
      const z = k * half * 0.55 + 0.4 * s
      lathe(
        g,
        M.roofing,
        [
          [0.0, -0.022],
          [0.05, -0.022],
          [0.052, -0.012],
          [0.07, -0.012],
          [0.072, -0.02],
          [0.095, -0.018],
          [0.1, -0.006],
          [0.128, -0.004],
          [0.134, 0.004]
        ].reverse(),
        s * 0.68,
        top(0.68) - 0.004,
        z,
        26
      )
    }

    const pipe = cyl(g, M.pole, s * 0.78, EAVE + 0.005, 0, 0.0165, 2 * ends - 0.3, 0.0165, 14)
    pipe.rotation.x = PI / 2
    for (let z = -ends + 0.35; z < ends; z += 1.22) {
      rod(g, M.pole, [s * 0.78, EAVE + 0.01, z], [s * 0.9, EAVE + 0.34, z], 0.012, 10)
      soft(g, M.trim, s * 0.78, EAVE + 0.006, z, 0.046, 0.044, 0.05, 0.012)
      if (plain) continue
      for (const dz of [0.36, 0.68]) {
        if (r() < 0.3) continue
        const a = (r() - 0.5) * 0.25,
          h = group(loops, '', s * 0.78, EAVE + 0.002, z + dz)
        hung.push({
          h,
          at: h.position.clone(),
          seed: dz * 7 + z * 3 + s,
          ax: 0,
          az: 0,
          vx: 0,
          vz: 0,
          parts: []
        })
        h.rotation.set((r() - 0.5) * 0.12, 0, a)
        soft(g, M.trim, s * 0.78, EAVE + 0.002, z + dz, 0.04, 0.042, 0.034, 0.01)
        soft(h, M.rubber, 0, -0.092, 0, 0.0075, 0.15, 0.03, 0.003)
        soft(h, M.trim, 0, -0.158, 0, 0.018, 0.024, 0.038, 0.005)
        curve(
          h,
          M.pole,
          [
            [0, -0.164, 0.002],
            [0, -0.176, 0.022],
            [0, -0.222, 0.05],
            [0, -0.262, 0.069],
            [0, -0.284, 0.062],
            [0, -0.291, 0.034],
            [0, -0.292, 0],
            [0, -0.291, -0.034],
            [0, -0.284, -0.062],
            [0, -0.262, -0.069],
            [0, -0.222, -0.05],
            [0, -0.176, -0.022],
            [0, -0.164, -0.002]
          ],
          0.0082,
          72,
          12
        )
      }
    }

    let a = -ends + 0.02
    for (const [i, d] of [...doors, half + dw / 2].entries()) {
      const b = min(ends - 0.02, d - dw / 2 - 0.09)
      if (b - a > 0.5) {
        const n = floor((b - a) / SEAT),
          c = (a + b) / 2,
          w = n * SEAT,
          z = at(c),
          lo = z - w / 2,
          hi = z + w / 2
        seats.push({ s, lo: z0 + lo, hi: z0 + hi })
        bench(g, M, s, s > 0 ? lo : hi, n, seed * 40 + i * 10 + (s > 0 ? 0 : 300))
        box(g, M.vent, s * (IN - 0.19), 0.185, z, 0.38, 0.37, w - 0.05)
        soft(g, M.duct, s * (IN - 0.195), 0.03, z, 0.4, 0.06, w - 0.03, 0.006)
        soft(g, M.duct, s * (IN - 0.2), 0.355, z, 0.42, 0.03, w - 0.02, 0.006)
        for (const e of [lo, hi]) {
          const k = e === lo ? -1 : 1,
            side = new T.Shape(
              spots.filter((_, j) => j % 2 === 0).map(q => new T.Vector2(q.p.x + 0.002, q.p.y + 0.001))
            )
          side.lineTo(0, 0.352)
          const cap = solid(g, M.enamel, side, s * IN, 0, e + k * 0.005, 0.014, { edge: 0.004, ry: 0 })
          cap.geometry = cap.geometry.clone()
          if (s > 0) {
            cap.geometry.scale(-1, 1, 1)
            const ix = cap.geometry.index
            if (ix) {
              for (let j = 0; j < ix.count; j += 3) {
                const t = ix.getX(j)
                ix.setX(j, ix.getX(j + 1))
                ix.setX(j + 1, t)
              }
            } else
              for (const v of Object.values(cap.geometry.attributes)) {
                const t = v.array,
                  m = v.itemSize
                for (let j = 0; j < v.count; j += 3)
                  for (let q = 0; q < m; q++)
                    [t[j * m + q], t[(j + 1) * m + q]] = [t[(j + 1) * m + q], t[j * m + q]]
              }
          }
          const p = e + k * 0.045,
            x = q => s * (IN - q)
          posts.push([x0 + x(0.5), z0 + p, 0.045])
          rod(g, M.pole, [x(0.5), 0.0, p], [x(0.5), EAVE, p], 0.0165, 14)
          curve(
            g,
            M.pole,
            [
              [x(0.0), 0.98, p],
              [x(0.12), 0.975, p],
              [x(0.24), 0.93, p],
              [x(0.36), 0.79, p],
              [x(0.44), 0.74, p],
              [x(0.5), 0.735, p]
            ],
            0.0155,
            34,
            12
          )
          lathe(
            g,
            M.trim,
            [
              [0.0165, 0.022],
              [0.034, 0.012],
              [0.04, 0]
            ].reverse(),
            x(0.5),
            0.001,
            p,
            16
          )
          for (const y of [EAVE - 0.03, 0.735])
            lathe(
              g,
              M.trim,
              [
                [0.0168, 0.026],
                [0.024, 0.02],
                [0.024, -0.02],
                [0.0168, -0.026]
              ].reverse(),
              x(0.5),
              y,
              p,
              16
            )
          cyl(g, M.trim, x(0.004), 0.98, p, 0.034, 0.008, 0.034, 16).rotation.z = PI / 2
        }
      }
      a = d + dw / 2 + 0.09
    }
  }

  const strip = group(g, '')
  for (const s of [-1, 1]) soft(strip, M.duct, s * 0.128, PEAK - 0.02, 0, 0.022, 0.055, 2 * ends, 0.005)
  box(strip, M.roofing, 0, PEAK + 0.012, 0, 0.25, 0.012, 2 * ends)
  const count = floor((2 * ends) / LAMPS),
    lights = []
  const tubeGeo = new T.CylinderGeometry(0.0155, 0.0155, 1.12, 12, 1).rotateX(PI / 2)
  for (let k = 0; k < count; k++) {
    const z = -ends + ((k + 0.5) * 2 * ends) / count,
      dim = spare.includes(k),
      on = dim || lit.includes(k)
    for (const e of [-1, 1]) soft(strip, M.fixture, 0, PEAK - 0.012, z + e * 0.6, 0.23, 0.06, 0.055, 0.008)
    soft(strip, M.duct, 0, PEAK - 0.012, z + (LAMPS * 1.0) / 2 - 0.02, 0.24, 0.04, 0.2, 0.006)
    const f = group(g, '', 0, PEAK - 0.036, z)
    const bulbs = []
    for (const s of [-1, 1]) {
      const missing = !on && r() < 0.25
      if (missing) continue
      const drop = !on && r() < 0.18
      const b = mesh(f, tubeGeo, on ? new T.MeshBasicMaterial() : M.deadTube, s * 0.052, drop ? -0.09 : 0, 0)
      if (drop) b.rotation.x = 0.16
      b.castShadow = false
      b.name = on ? 'tubes' : 'dead tube'
      if (on) bulbs.push(b)
      for (const e of [-1, 1])
        if (!drop) soft(strip, M.fixture, s * 0.052, PEAK - 0.03, z + e * 0.565, 0.036, 0.05, 0.02, 0.005)
    }
    if (on) {
      const back = mesh(
        f,
        new T.PlaneGeometry(0.225, 1.14).rotateX(PI / 2),
        new T.MeshBasicMaterial({ map: glowMap() }),
        0,
        0.04,
        0
      )
      back.castShadow = false
      back.name = 'reflector'
      f.back = back
      f.userData.articulated = true
      lights.push({ f, bulbs, z: z0 + z, k, spare: dim })
    }
  }
  for (const z1 of [-half + 1.35, -half * 0.33, 0.0 + half * 0.02, half * 0.33, half - 1.35]) {
    if (plain && abs(z1) > half - 1) continue
    posts.push([x0, z0 + z1, 0.05])
    rod(g, M.pole, [0, 0, z1], [0, PEAK - 0.02, z1], 0.0185, 16)
    lathe(
      g,
      M.trim,
      [
        [0.0186, 0.03],
        [0.04, 0.014],
        [0.046, 0]
      ].reverse(),
      0,
      0.001,
      z1,
      18
    )
    lathe(
      g,
      M.trim,
      [
        [0.0186, 0.0],
        [0.03, 0.03],
        [0.032, 0.075],
        [0.05, 0.09]
      ],
      0,
      PEAK - 0.12,
      z1,
      18
    )
  }

  for (const [i, e] of [-1, 1].entries()) {
    const sh = new T.Shape([new T.Vector2(-IN, 0), new T.Vector2(IN, 0), new T.Vector2(IN, EAVE)])
    for (let k = 1; k <= 9; k++) {
      const a = (k / 9) * PI * 0.5
      sh.lineTo(0.88 + 0.335 * cos(a) ** 0.85, EAVE + 0.012 + 0.335 * sin(a) ** 0.95)
    }
    sh.lineTo(0, PEAK + 0.02)
    for (let k = 9; k >= 0; k--) {
      const a = (k / 9) * PI * 0.5
      sh.lineTo(-0.88 - 0.335 * cos(a) ** 0.85, EAVE + 0.012 + 0.335 * sin(a) ** 0.95)
    }
    sh.holes.push(rounded(0.74, 1.98, 0.08, 0, 1.03, T.Path))
    for (const x of [-0.86, 0.86]) sh.holes.push(rounded(0.52, 0.68, 0.1, x, 1.48, T.Path))
    solid(g, M.enamel, sh, 0, 0, e * ends, 0.016, { edge: 0.003, steps: 8 })
    const fr = rounded(0.83, 2.07, 0.11)
    fr.holes.push(rounded(0.72, 1.95, 0.075, 0, 0, T.Path))
    solid(g, M.trim, fr, 0, 1.03, e * (ends - 0.014), 0.024, { edge: 0.006, steps: 8 })
    for (const x of [-0.86, 0.86]) {
      const f2 = rounded(0.6, 0.76, 0.13)
      f2.holes.push(rounded(0.49, 0.65, 0.085, 0, 0, T.Path))
      solid(g, M.trim, f2, x, 1.48, e * (ends - 0.012), 0.024, { edge: 0.006, steps: 8 })
    }
    if (shut[i]) {
      const leaf = rounded(0.735, 1.97, 0.075)
      leaf.holes.push(rounded(0.42, 0.56, 0.08, 0, 0.46, T.Path))
      solid(g, M.door, leaf, 0, 1.03, e * (ends + 0.03), 0.036, { edge: 0.005, steps: 8 })
      const wf = rounded(0.5, 0.64, 0.1)
      wf.holes.push(rounded(0.4, 0.54, 0.07, 0, 0, T.Path))
      solid(g, M.black, wf, 0, 1.49, e * (ends + 0.01), 0.014, { edge: 0.004, steps: 8 })
      soft(g, M.trim, 0.29, 0.98, e * (ends - 0.012), 0.024, 0.17, 0.03, 0.008)
      plate(g, M.trim, 0, 0.17, e * (ends + 0.01), 0.64, 0.22, 0.004, { r: 0.006 })
    }
  }
  tatters(A, g, {
    half,
    IN,
    EAVE,
    PEAK,
    wins,
    doors,
    ww,
    wh,
    wy,
    dw,
    dh,
    seed,
    plain,
    top: x => PEAK - 0.125 * (x / 0.88) ** 2
  })
  mesh(
    g,
    new T.PlaneGeometry(2 * IN + 0.1, 2 * ends + 0.14).rotateX(-PI / 2),
    M.lino,
    0,
    0.002,
    0
  ).castShadow = false
  batch(g, 900 + seed * 13)
  for (const s of hung)
    s.h.traverse(
      o =>
        o.isMesh
        && s.parts.push([
          o.material.uuid + o.castShadow + o.renderOrder + !!o.geometry.attributes.color,
          o.geometry.attributes.position.count
        ])
    )
  const totals = new Map()
  for (const s of hung)
    for (const p of s.parts) {
      const from = totals.get(p[0]) || 0
      totals.set(p[0], from + p[1])
      p[2] = from
    }
  batch(loops, 930 + seed * 13)
  const merged = new Map(
    loops.children
      .filter(o => o.isMesh)
      .map(o => [
        o.material.uuid + o.castShadow + o.renderOrder + !!o.geometry.attributes.color,
        { o, p: o.geometry.attributes.position, n: o.geometry.attributes.normal }
      ])
  )
  for (const m of merged.values()) {
    m.p0 = m.p.array.slice()
    m.n0 = m.n.array.slice()
  }
  return { root, lights, seats, posts, straps: { hung, merged, x: x0, z: z0 } }
}
