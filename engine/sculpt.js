import * as T from 'three'

const { abs, min, max, hypot, floor, sqrt } = Math

export const smin = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}

export const smax = (a, b, k) => -smin(-a, -b, k)

export const egg = (x, y, z, a, b, c) => {
  const k = hypot(x / a, y / b, z / c),
    l = hypot(x / (a * a), y / (b * b), z / (c * c))
  return l < 1e-9 ? -min(a, b, c) : (k * (k - 1)) / l
}

export const bone = (x, y, z, a, b, r, q = r) => {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    px = x - a[0],
    py = y - a[1],
    pz = z - a[2],
    h = min(1, max(0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)))
  return hypot(px - ux * h, py - uy * h, pz - uz * h) - (r + (q - r) * h)
}

export const along = (x, y, z, a, b) => {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2]
  return ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)
}

export const slab = (x, y, z, a, b, c, r) => {
  const i = abs(x) - a + r,
    j = abs(y) - b + r,
    k = abs(z) - c + r
  return hypot(max(i, 0), max(j, 0), max(k, 0)) + min(max(i, j, k), 0) - r
}

const hash = (x, y, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 1274126177)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const grain3 = (x, y, z) => {
  const i = floor(x),
    j = floor(y),
    k = floor(z)
  let a = x - i,
    b = y - j,
    c = z - k
  a *= a * (3 - 2 * a)
  b *= b * (3 - 2 * b)
  c *= c * (3 - 2 * c)
  const m = (p, q, t) => p + (q - p) * t
  return m(
    m(m(hash(i, j, k), hash(i + 1, j, k), a), m(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b),
    m(
      m(hash(i, j, k + 1), hash(i + 1, j, k + 1), a),
      m(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a),
      b
    ),
    c
  )
}

export function sculpt(f, lo, hi, step) {
  const B = 4,
    n = lo.map((l, i) => Math.ceil((hi[i] - l) / step / B) * B),
    [nx, ny, nz] = n,
    sx = nx + 1,
    sy = ny + 1,
    v = new Float32Array(sx * sy * (nz + 1)).fill(NaN),
    id = (x, y, z) => (z * sy + y) * sx + x,
    at = (x, y, z) => {
      const i = id(x, y, z)
      return v[i] === v[i] ? v[i] : (v[i] = f(lo[0] + x * step, lo[1] + y * step, lo[2] + z * step))
    },
    span = B * step * 0.5 * sqrt(3) * 1.25,
    busy = []
  for (let z = 0; z < nz; z += B)
    for (let y = 0; y < ny; y += B)
      for (let x = 0; x < nx; x += B)
        if (abs(f(lo[0] + (x + B / 2) * step, lo[1] + (y + B / 2) * step, lo[2] + (z + B / 2) * step)) < span)
          busy.push([x, y, z])
  const point = new Map(),
    pos = [],
    idx = []
  const cell = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1]
  ]
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7]
  ]
  const vertex = (x, y, z) => {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return -1
    const key = id(x, y, z)
    let p = point.get(key)
    if (p !== undefined) return p
    const d = cell.map(c => at(x + c[0], y + c[1], z + c[2]))
    let a = 0,
      b = 0,
      c = 0,
      k = 0
    for (const [i, j] of edges) {
      if (d[i] < 0 === d[j] < 0) continue
      const t = d[i] / (d[i] - d[j]),
        p0 = cell[i],
        p1 = cell[j]
      a += p0[0] + (p1[0] - p0[0]) * t
      b += p0[1] + (p1[1] - p0[1]) * t
      c += p0[2] + (p1[2] - p0[2]) * t
      k++
    }
    p = k ? pos.length / 3 : -1
    if (k) pos.push(lo[0] + (x + a / k) * step, lo[1] + (y + b / k) * step, lo[2] + (z + c / k) * step)
    point.set(key, p)
    return p
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d)
  }
  for (const [X, Y, Z] of busy)
    for (let z = Z; z < Z + B; z++)
      for (let y = Y; y < Y + B; y++)
        for (let x = X; x < X + B; x++) {
          const o = at(x, y, z) < 0
          if (at(x + 1, y, z) < 0 !== o)
            quad(vertex(x, y - 1, z - 1), vertex(x, y, z - 1), vertex(x, y, z), vertex(x, y - 1, z), !o)
          if (at(x, y + 1, z) < 0 !== o)
            quad(vertex(x - 1, y, z - 1), vertex(x - 1, y, z), vertex(x, y, z), vertex(x, y, z - 1), !o)
          if (at(x, y, z + 1) < 0 !== o)
            quad(vertex(x - 1, y - 1, z), vertex(x, y - 1, z), vertex(x, y, z), vertex(x - 1, y, z), !o)
        }
  const nor = new Float32Array(pos.length),
    e = step * 0.6
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i],
      y = pos[i + 1],
      z = pos[i + 2],
      a = f(x + e, y - e, z - e),
      b = f(x - e, y - e, z + e),
      c = f(x - e, y + e, z - e),
      d = f(x + e, y + e, z + e),
      p = a - b - c + d,
      q = -a - b + c + d,
      r = -a + b - c + d,
      l = hypot(p, q, r) || 1
    nor[i] = p / l
    nor[i + 1] = q / l
    nor[i + 2] = r / l
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}
