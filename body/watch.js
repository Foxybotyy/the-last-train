import * as T from 'three'
import { KIND } from './look.js'

const Y0 = -39

export function watch() {
  const pos = [],
    nor = [],
    mark = [],
    kind = [],
    idx = []
  const put = (p, n, m, k) => {
    pos.push(...p)
    nor.push(...n)
    mark.push(...m)
    kind.push(k)
    return pos.length / 3 - 1
  }
  const lathe = (rows, k, cx, cy, cz, axis = 2, seg = 64) => {
    let old = null
    rows.forEach(([r, h, nr, nh, kk], j) => {
      const row = []
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          P = axis === 2 ? [cx + r * c, cy + r * s, cz + h] : [cx + r * c, cy + h, cz + r * s],
          N = axis === 2 ? [nr * c, nr * s, nh] : [nr * c, nh, nr * s]
        row.push(put(P, N, [r * s, -r * c, a * 20, h], kk ?? k))
      }
      if (old)
        for (let i = 0; i < seg; i++) {
          const [a, b, c, d] = [old[i], old[i + 1], row[i], row[i + 1]]
          axis === 2 ? idx.push(a, b, c, c, b, d) : idx.push(a, c, b, c, d, b)
        }
      old = row
    })
  }
  const Z = 18.6,
    S = KIND.steel,
    q = Math.SQRT1_2
  lathe(
    [
      [17.5, 0, 0, -1],
      [18.2, 0, 0, -1],
      [18.2, 0, q, -q],
      [19.6, 1.6, 1, 0],
      [19.6, 6.2, 1, 0],
      [19.6, 6.2, q, q],
      [18.9, 7.0, q, q],
      [18.9, 7.0, 0.95, 0.3],
      [18.6, 8.6, 0.95, 0.3],
      [18.6, 8.6, 0, 1],
      [16.4, 8.9, 0, 1],
      [16.4, 8.9, -1, 0],
      [16.3, 7.9, -1, 0]
    ],
    S,
    0,
    Y0,
    Z
  )
  lathe(
    [
      [16.35, 7.9, 0.34, 0.94],
      [12, 8.1, 0.25, 0.97],
      [8, 8.2, 0.17, 0.985],
      [4, 8.25, 0.085, 0.996],
      [0.01, 8.3, 0, 1]
    ],
    KIND.dial,
    0,
    Y0,
    Z
  )
  lathe(
    [
      [0.01, 24.2, 0, 1],
      [2.6, 24.2, 0, 1],
      [2.9, 23.9, q, q],
      [2.9, 20.6, 1, 0],
      [1.8, 20.4, 1, 0],
      [1.8, 18.6, 1, 0]
    ],
    S,
    0,
    Y0,
    Z + 4.4,
    1,
    24
  )
  for (const e of [-1, 1])
    for (const f of [-1, 1]) {
      const x0 = e * 14,
        x1 = e * 23.2,
        y0 = Y0 + f * 11.2,
        y1 = Y0 + f * 14.2,
        A = [
          [x0, Z + 5.6],
          [x1, Z + 2.4],
          [x1, Z - 1.4],
          [x0, Z + 0.4]
        ]
      const face = (l, n) => {
        const o = l.map(p => put(p, n, [p[0], p[1], 0, 0], S)),
          u = new T.Vector3(...l[1]).sub(new T.Vector3(...l[0])),
          v = new T.Vector3(...l[2]).sub(new T.Vector3(...l[0]))
        u.cross(v).dot(new T.Vector3(...n)) > 0
          ? idx.push(o[0], o[1], o[2], o[0], o[2], o[3])
          : idx.push(o[0], o[2], o[1], o[0], o[3], o[2])
      }
      for (const [y, n] of [
        [y0, -f],
        [y1, f]
      ])
        face(
          A.map(p => [p[0], y, p[1]]),
          [0, n, 0]
        )
      for (let i = 0; i < 3; i++) {
        const [a, b] = [A[i], A[i + 1]],
          n = [b[1] - a[1], 0, a[0] - b[0]].map(c => -e * c),
          l = Math.hypot(...n)
        face(
          [
            [a[0], y0, a[1]],
            [b[0], y0, b[1]],
            [b[0], y1, b[1]],
            [a[0], y1, a[1]]
          ],
          n.map(c => c / l)
        )
      }
    }
  const strap = (grow, thick, a0, a1, w0, w1, kk) => {
    const seg = 90,
      ring = []
    for (let i = 0; i <= seg; i++) {
      const t = i / seg,
        a = a0 + (a1 - a0) * t,
        c = Math.cos(a),
        s = Math.sin(a),
        half = w0 + (w1 - w0) * Math.sin(Math.PI * t),
        A = 28.1 + grow,
        B = 20.4 + grow,
        n = [c / A, s / B],
        l = Math.hypot(...n),
        N = [n[0] / l, 0, n[1] / l],
        along = a * 25,
        row = []
      for (const [y, h, ny, nn] of [
        [-1, 0, -1, 0],
        [-1, 0.62, -1, 0],
        [-1, 0.62, -q, q],
        [-0.9, 1, -0.3, 0.95],
        [0.9, 1, 0.3, 0.95],
        [1, 0.62, q, q],
        [1, 0.62, 1, 0],
        [1, 0, 1, 0]
      ])
        row.push(
          put(
            [A * c + N[0] * h * thick, Y0 + y * half, B * s + N[2] * h * thick],
            [N[0] * nn, ny, N[2] * nn],
            [along, y * half, half, h],
            kk
          )
        )
      ring.push(row)
    }
    for (let i = 0; i < seg; i++)
      for (let j = 0; j < 7; j++) {
        if (j === 1 || j === 5) continue
        const [a, b, c, d] = [ring[i][j], ring[i][j + 1], ring[i + 1][j], ring[i + 1][j + 1]]
        idx.push(a, b, c, c, b, d)
      }
  }
  const P = Math.PI
  strap(0.6, 2.4, P * 0.79, P * 2.21, 10.6, 9.4, KIND.strap)
  strap(3.1, 1.7, P * 1.18, P * 1.47, 9.3, 9.3, KIND.strap)
  strap(3.0, 2.6, P * 1.26, P * 1.285, 10.4, 10.4, KIND.strap)
  strap(3.0, 2.8, P * 1.5, P * 1.53, 11.4, 11.4, S)
  const g = new T.BufferGeometry(),
    n = kind.length,
    out = new Float32Array(n * 3),
    N = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    out.set([-pos[i * 3] * 1e-3, -pos[i * 3 + 1] * 1e-3, pos[i * 3 + 2] * 1e-3], i * 3)
    const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1
    N.set([-nor[i * 3] / l, -nor[i * 3 + 1] / l, nor[i * 3 + 2] / l], i * 3)
  }
  g.setAttribute('position', new T.BufferAttribute(out, 3))
  g.setAttribute('normal', new T.BufferAttribute(N, 3))
  g.setAttribute('aAt', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('aKind', new T.Float32BufferAttribute(kind, 1))
  g.setAttribute('aMark', new T.Float32BufferAttribute(mark, 4))
  g.setIndex(idx)
  return g
}
