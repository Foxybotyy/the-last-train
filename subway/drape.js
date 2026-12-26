import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { abs, min, max, hypot, sin, cos, floor, ceil, round, PI } = Math

export const CELL = 0.01,
  SPAN = 72,
  WIDE = SPAN * 2 + 1
const TENT = 3,
  FAT = 3

export function raster(put, a, b, c) {
  const x0 = ceil(min(a[0], b[0], c[0])),
    x1 = floor(max(a[0], b[0], c[0])),
    z0 = ceil(min(a[1], b[1], c[1])),
    z1 = floor(max(a[1], b[1], c[1])),
    k = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
  for (const p of [a, b, c]) put(round(p[0]), round(p[1]), p[2])
  if (abs(k) < 1e-9) return
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (z - c[1])) / k,
        v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (z - c[1])) / k
      if (u >= 0 && v >= 0 && u + v <= 1) put(x, z, u * a[2] + v * b[2] + (1 - u - v) * c[2])
    }
}

export const level = (base, solid) => ({
  find: (x, y, z) => [x, z, y],
  place: (s, t, h) => [s, h, t],
  base,
  solid,
  upright: () => 1,
  hold: s => s,
  allow: 0.03,
  slip: 1
})

export function bend(line, side, wall, base, solid) {
  const STEP = 0.004,
    path = [],
    turn = STEP / 0.045
  let x = line[0][0],
    y = line[0][1],
    i = 0,
    head = null,
    free = false
  while (path.length < 330) {
    if (!free) {
      let left = STEP
      const [u, v] = [x, y]
      while (i < line.length - 1 && left > 0) {
        const [a, b] = line[i + 1],
          d = hypot(a - x, b - y)
        if (d > left) {
          x += ((a - x) * left) / d
          y += ((b - y) * left) / d
          left = 0
        } else {
          left -= d
          ;[x, y] = line[++i]
        }
      }
      const next = Math.atan2(y - v, x - u)
      if (head !== null && x > 0.3 && next < head - turn) {
        free = true
        x = u
        y = v
      } else head = next
    }
    if (free) {
      head = max(-1.45, head - turn)
      x += cos(head) * STEP
      y += sin(head) * STEP
    }
    path.push([x, y, cos(head), sin(head)])
  }
  const spot = q => {
    const f = max(0, min(path.length - 1.001, q / STEP)),
      k = floor(f)
    return path[k].map((v, j) => v + (path[k + 1][j] - v) * (f - k))
  }
  const most = path.findIndex(p => p[0] > 0.32 && p[1] < 0.6) * STEP
  return {
    hold: s => -side * min(-side * s, most),
    find(px, py, pz) {
      const a = side * (wall - px)
      let best = 9,
        k = 0
      const seek = (from, to, step) => {
        for (let j = max(0, from); j < min(path.length, to); j += step) {
          const d = (path[j][0] - a) ** 2 + (path[j][1] - py) ** 2
          if (d < best) {
            best = d
            k = j
          }
        }
      }
      seek(0, path.length, 10)
      seek(k - 9, k + 10, 1)
      const [u, v, c, d] = path[k]
      return [-side * (k * STEP + (a - u) * c + (py - v) * d), pz, (py - v) * c - (a - u) * d]
    },
    place(s, t, h) {
      const [a, b, c, d] = spot(-side * s),
        l = hypot(c, d)
      return [wall - side * (a - (d / l) * h), b + (c / l) * h, t]
    },
    upright: s => spot(-side * s)[2],
    base,
    solid,
    allow: 0.055,
    slip: 0.2
  }
}

const spread = (f, reach, pick) => {
  const g = new Float32Array(WIDE * WIDE)
  for (const [across, down] of [
    [1, WIDE],
    [WIDE, 1]
  ]) {
    g.set(f)
    for (let j = 0; j < WIDE; j++)
      for (let i = 0; i < WIDE; i++) {
        let v = pick.start
        for (let k = max(-reach, -i); k <= min(reach, WIDE - 1 - i); k++)
          v = pick.join(v, g[j * down + (i + k) * across], k)
        f[j * down + i * across] = v
      }
  }
}

const widen = (f, reach) => spread(f, reach, { start: 0, join: (v, h) => max(v, h) }),
  blur = f => {
    for (let k = 0; k < 2; k++) spread(f, 1, { start: 0, join: (v, h) => v + h / 3 })
  },
  soften = (f, reach) => {
    widen(f, reach)
    blur(f)
  },
  blend = (f, x, z) => {
    const i = max(0, min(WIDE - 2, floor(x))),
      j = max(0, min(WIDE - 2, floor(z))),
      u = x - i,
      v = z - j,
      k = j * WIDE + i
    return (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + WIDE] * (1 - u) + f[k + WIDE + 1] * u) * v
  }

export class Sheet {
  constructor(shape, frame, x, y, z, turn) {
    Object.assign(this, { shape, frame, c: cos(turn), d: sin(turn) })
    const [u, t] = frame.find(x, y, z),
      s = frame.hold(u)
    this.s = s
    this.t = t
    this.os = s
    this.ot = t
    this.field = new Float32Array(WIDE * WIDE)
    this.top = new Float32Array(WIDE * WIDE)
    for (let j = 0; j < WIDE; j++)
      for (let i = 0; i < WIDE; i++) {
        const u = this.s + (i - SPAN) * CELL,
          v = this.t + (j - SPAN) * CELL
        this.field[j * WIDE + i] = frame.solid(u, v) ? 1 : frame.base(u, v)
      }
  }
  cell(s, t) {
    return [(s - this.os) / CELL + SPAN, (t - this.ot) / CELL + SPAN]
  }
  put(to) {
    return (i, j, h) => {
      if (i >= 0 && j >= 0 && i < WIDE && j < WIDE && h > to[j * WIDE + i]) to[j * WIDE + i] = h
    }
  }
  over(x, y, z, r) {
    const [s, t, h] = this.frame.find(x, y, z)
    return max(abs(s - this.os), abs(t - this.ot)) < SPAN * CELL + r && abs(h) < 0.3 + r
  }
  under(geo, m) {
    const p = geo.attributes.position,
      ix = geo.index,
      v = new T.Vector3(),
      at = [],
      put = this.put(this.field)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      if (m) v.applyMatrix4(m)
      const [s, t, h] = this.frame.find(v.x, v.y, v.z)
      at.push([...this.cell(s, t), h])
    }
    for (let i = 0; i < (ix ? ix.count : p.count); i += 3) {
      const q = [0, 1, 2].map(k => at[ix ? ix.getX(i + k) : i + k])
      if (q.some(w => w[2] > 0.0015)) raster(put, ...q)
    }
  }
  local(s, t) {
    const x = s - this.s,
      z = t - this.t
    return [x * this.c - z * this.d, x * this.d + z * this.c]
  }
  covers(s, t, grow = 0) {
    const [x, z] = this.local(s, t),
      [w, h] = this.shape.userData.size
    return abs(x) < w / 2 + grow && abs(z) < h / 2 + grow
  }
  worst() {
    let most = 0
    for (let j = 0; j < WIDE; j++)
      for (let i = 0; i < WIDE; i++) {
        const h = this.field[j * WIDE + i]
        if (h > most && this.covers(this.os + (i - SPAN) * CELL, this.ot + (j - SPAN) * CELL, 0.01)) most = h
      }
    return most
  }
  settle() {
    let best = 9,
      to = [this.os, this.ot]
    search: for (let k = 0; k < 11; k++)
      for (let a = 0; a < (k ? 16 : 1); a++) {
        this.s = this.os + cos((a * PI) / 8) * k * 0.035 * this.frame.slip
        this.t = this.ot + sin((a * PI) / 8) * k * 0.035
        const w = this.worst()
        if (w < best - 0.004) {
          best = w
          to = [this.s, this.t]
        }
        if (best < this.frame.allow) break search
      }
    ;[this.s, this.t] = to
    const f = this.field
    for (let j = 0; j < WIDE; j++)
      for (let i = 0; i < WIDE; i++)
        if (
          f[j * WIDE + i] > 0.5
          || !this.covers(this.os + (i - SPAN) * CELL, this.ot + (j - SPAN) * CELL, 0.03)
        )
          f[j * WIDE + i] = 0
    widen(f, FAT)
    spread(f, 14, { start: 0, join: (v, h, k) => max(v, h - TENT * (k * CELL) ** 2) })
    blur(f)
  }
  lay() {
    this.settle()
    const g = this.shape.clone(),
      p = g.attributes.position,
      at = [],
      put = this.put(this.top)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        s = this.s + x * this.c + z * this.d,
        t = this.t - x * this.d + z * this.c,
        h = blend(this.field, ...this.cell(s, t)) + p.getY(i)
      p.setXYZ(i, ...this.frame.place(s, t, h))
      at.push([...this.cell(s, t), h])
    }
    for (let i = 0; i < g.index.count; i += 3)
      raster(put, at[g.index.getX(i)], at[g.index.getX(i + 1)], at[g.index.getX(i + 2)])
    g.computeVertexNormals()
    return (this.geo = g)
  }
  avoid(x, y, z, r) {
    const [s, t, h] = this.frame.find(x, y, z),
      [i, j] = this.cell(s, t).map(round),
      k = ceil(r / CELL),
      put = this.put(this.field)
    if (abs(h) < 0.12)
      for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) if (hypot(a, b) <= k) put(i + a, j + b, 1)
  }
  rise(x, y, z) {
    const [s, t, h] = this.frame.find(x, y, z)
    if (abs(h) > 0.12 || !this.covers(s, t) || this.frame.upright(s) < 0.6) return 0
    const [i, j] = this.cell(s, t).map(round)
    return max(0, this.top[j * WIDE + i] - h)
  }
}

export function stack(low, high) {
  const f = new Float32Array(WIDE * WIDE),
    p = low.attributes.position,
    q = high.attributes.position,
    ix = low.index,
    cell = v => v / CELL + SPAN,
    at = k => [cell(p.getX(k)), cell(p.getZ(k)), p.getY(k)],
    put = (i, j, h) => {
      if (h > f[j * WIDE + i]) f[j * WIDE + i] = h
    }
  for (let i = 0; i < ix.count; i += 3) raster(put, at(ix.getX(i)), at(ix.getX(i + 1)), at(ix.getX(i + 2)))
  soften(f, 2)
  for (let i = 0; i < q.count; i++) {
    const a = q.getY(i),
      b = blend(f, cell(q.getX(i)), cell(q.getZ(i))) + 0.0015
    q.setY(i, (a + b + hypot(a - b, 0.002)) / 2)
  }
  high.computeVertexNormals()
  return [low, high]
}

export const gather = sheets => mergeGeometries(sheets.map(s => s.geo))
