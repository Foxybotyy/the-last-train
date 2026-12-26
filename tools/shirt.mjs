import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import { B, BONES, HIP, THIGH, ANKLE, SHOULDER, UARM, FARM, BALL, NAPE, pose, newPose } from '../body/pose.js'
import { bodySolids } from '../body/solids.js'
import { DRAPES, LEAN, swing } from '../body/sleeve.js'

const V = (...a) => new T.Vector3(...a),
  { sin, cos, exp, abs, max, min, hypot, sign, PI, round, floor } = Math,
  lerp = (a, b, k) => a + (b - a) * k,
  ss = (x, a, b) => {
    const t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

const WING = 0.62,
  HEM = 0.866,
  PIT = 1.262,
  CUFF = 0.168,
  C = 36,
  K = 54,
  R = 26,
  J = 24

const bind = BONES.map(() => new T.Matrix4())

{
  const put = (n, p, q) => bind[B[n]].compose(p, q || new T.Quaternion(), V(1, 1, 1))
  put('pelvis', V(0, 0.985, 0))
  put('chest', V(0, 1.09, 5e-3))
  put('head', V(...NAPE))
  for (const [s, e] of [
    ['L', -1],
    ['R', 1]
  ]) {
    const x = e * HIP[0],
      q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), e * WING),
      d = V(0, -1, 0).applyQuaternion(q),
      a = V(e * SHOULDER[0], SHOULDER[1], SHOULDER[2]),
      b = a.clone().addScaledVector(d, UARM)
    put('thigh' + s, V(x, HIP[1], 0))
    put('shin' + s, V(x, HIP[1] - THIGH, 0))
    put('foot' + s, V(x, ANKLE, 0))
    put('toe' + s, V(x, 0, BALL[2]))
    put('uarm' + s, a, q)
    put('farm' + s, b, q)
    put('hand' + s, b.clone().addScaledVector(d, FARM), q)
  }
}

const inv = bind.map(m => m.clone().invert())

const solids = bodySolids(bind, inv).filter(
  s =>
    (s.bone === B.pelvis && s.b.y < 0.02)
    || s.bone === B.chest
    || (/^a/.test(s.tag) && s.bone !== B.handL && s.bone !== B.handR)
    || (/^(L|R)$/.test(s.tag) && s.ra > 0.07)
)

const TROUSER = [
  [0.78, 0.186, -0.112, 0.13],
  [0.85, 0.184, -0.11, 0.149],
  [0.91, 0.185, -0.116, 0.151],
  [0.95, 0.184, -0.13, 0.147],
  [0.98, 0.182, -0.142, 0.139],
  [1.012, 0.177, -0.141, 0.129],
  [1.05, 0.172, -0.132, 0.125],
  [1.1, 0.165, -0.12, 0.118]
]

const trouser = y => {
  let i = 0
  while (i < TROUSER.length - 2 && TROUSER[i + 1][0] < y) i++
  const a = TROUSER[i],
    b = TROUSER[i + 1],
    k = min(1, max(0, (y - a[0]) / (b[0] - a[0])))
  return [1, 2, 3].map(j => lerp(a[j], b[j], k))
}

const pos = [],
  side = [],
  quads = [],
  add = (p, s) => (pos.push(...p), side.push(s), pos.length / 3 - 1)

const collar = a => {
  const f = ss(cos(a), -0.2, 1),
    b = ss(-cos(a), -0.2, 1)
  return [0.079 * sin(a), 1.494 - 0.045 * f ** 1.4 + 0.004 * b, 0.001 - (cos(a) > 0 ? 0.081 : 0.08) * cos(a)]
}

const girth = [],
  M = 4 * C

for (let k = 0; k <= K; k++) {
  const y = lerp(HEM, PIT, k / K),
    row = []
  for (let i = 0; i < M; i++) {
    const a = (i / M) * 2 * PI - PI / 2,
      s = sin(a),
      c = cos(a),
      w = 0.198,
      d = 0.145
    row.push(add([w * sign(s) * abs(s) ** 0.8, y, 0.004 - d * sign(c) * abs(c) ** 0.8], 0))
  }
  girth.push(row)
}

for (let k = 0; k < K; k++)
  for (let i = 0; i < M; i++)
    quads.push([girth[k][i], girth[k][(i + 1) % M], girth[k + 1][(i + 1) % M], girth[k + 1][i]])

const pit = girth[K],
  UN = 16,
  panel = f => {
    const g = []
    for (let r = 0; r <= R; r++) {
      const row = [],
        v = r / R
      for (let i = 0; i <= 2 * C; i++) {
        if (!r) {
          row.push(f < 0 ? pit[i] : pit[(M - i) % M])
          continue
        }
        if (r === R && f > 0 && abs(i - C) >= UN) {
          row.push(shoulder[i])
          continue
        }
        const u = (i - C) / C,
          au = abs(i - C),
          edge = lerp(0.198, 0.187, v) - 0.026 * sin(PI * v ** 0.8),
          p = pos.slice(row0(f, i) * 3, row0(f, i) * 3 + 3)
        let top
        if (au >= UN) {
          const q = (au - UN) / (C - UN)
          top = [sign(u) * lerp(0.079, 0.19, q), lerp(1.496, 1.487, q), 0.006]
        } else {
          const a = ((u * C) / UN) * (PI / 2)
          top = collar(f < 0 ? a : PI - a)
        }
        const x0 = u * edge,
          k = ss(v, 0.25, 1),
          y = lerp(PIT, top[1], v),
          z = lerp(p[2], top[2], v ** 3.2)
        row.push(add([lerp(x0, top[0], k), y, z], 0))
      }
      g.push(row)
      if (r === R && f < 0) for (let i = 0; i <= 2 * C; i++) shoulder[i] = row[i]
    }
    return g
  },
  shoulder = [],
  row0 = (f, i) => (f < 0 ? pit[i] : pit[(M - i) % M])

const front = panel(-1),
  back = panel(1)

for (let r = 0; r < R; r++)
  for (let i = 0; i < 2 * C; i++) {
    quads.push([front[r][i], front[r][i + 1], front[r + 1][i + 1], front[r + 1][i]])
    quads.push([back[r][i + 1], back[r][i], back[r + 1][i], back[r + 1][i + 1]])
  }

const rings = {}

for (const e of [-1, 1]) {
  const col = e < 0 ? 0 : 2 * C,
    loop = []
  for (let r = 0; r <= R; r++) loop.push(front[r][col])
  for (let r = R - 1; r > 0; r--) loop.push(back[r][col])
  const L = loop.length,
    d = V(e * sin(WING), -cos(WING), 0),
    up = V(e * cos(WING), sin(WING), 0),
    S = V(e * SHOULDER[0], SHOULDER[1], SHOULDER[2]),
    all = [loop]
  for (let j = 1; j <= J; j++) {
    const v = j / J,
      row = []
    for (let i = 0; i < L; i++) {
      const a = (i / L) * 2 * PI,
        p = V().fromArray(pos, loop[i] * 3),
        q = S.clone()
          .addScaledVector(d, CUFF)
          .addScaledVector(up, -0.0615 * cos(a) - 0.002)
          .add(V(0, 0, -0.0605 * sin(a)))
      row.push(add(p.lerp(q, v).toArray(), e))
    }
    all.push(row)
  }
  rings[e] = all
  for (let j = 0; j < J; j++)
    for (let i = 0; i < L; i++) {
      const k = (i + 1) % L,
        q = [all[j][i], all[j][k], all[j + 1][k], all[j + 1][i]]
      quads.push(e < 0 ? q : q.reverse())
    }
}

const n = pos.length / 3,
  P = Float64Array.from(pos),
  seam = new Uint8Array(n)
for (const e of [-1, 1]) for (const v of rings[e][0]) seam[v] = 1
const collarRim = []

for (let i = C - UN; i <= C + UN; i++) {
  collarRim.push(front[R][i])
  if (i > C - UN && i < C + UN) collarRim.push(back[R][i])
}

const fixed = new Uint8Array(n)
for (const v of collarRim) fixed[v] = 1

const near = Array.from({ length: n }, () => new Set())
for (const q of quads)
  for (let k = 0; k < 4; k++) (near[q[k]].add(q[(k + 1) % 4]), near[q[(k + 1) % 4]].add(q[k]))
const ring1 = near.map(s => [...s])

const along = (v, e) =>
  (P[v * 3] - e * SHOULDER[0]) * e * sin(WING) - (P[v * 3 + 1] - SHOULDER[1]) * cos(WING)

const shove = (x, y, z, list, ease, out) => {
  for (const s of list) {
    const ax = s.A[0],
      ay = s.A[1],
      az = s.A[2],
      bx = s.D[0],
      by = s.D[1],
      bz = s.D[2],
      px = x - ax,
      py = y - ay,
      pz = z - az,
      reach = s.far + ease
    if (px * px + py * py + pz * pz > reach * reach) continue
    const t = min(1, max(0, (px * bx + py * by + pz * bz) / s.DD)),
      qx = px - bx * t,
      qy = py - by * t,
      qz = pz - bz * t,
      r = s.ra + (s.rb - s.ra) * t + ease,
      l2 = qx * qx + qy * qy + qz * qz
    if (l2 < r * r) {
      const l = Math.sqrt(l2) || 1e-6,
        k = (r - l) / l
      x += qx * k
      y += qy * k
      z += qz * k
      out.hit = 1
    }
  }
  out.x = x
  out.y = y
  out.z = z
}

const placed = live =>
  solids.map(s => {
    const a = s.a.clone().applyMatrix4(live[s.bone]),
      b = s.b.clone().applyMatrix4(live[s.bone]).sub(a)
    return {
      ...s,
      A: a.toArray(),
      D: b.toArray(),
      DD: b.lengthSq() || 1e-9,
      far: b.length() + max(s.ra, s.rb)
    }
  })

const belt = (x, y, z, m, mi, ease, out) => {
  const a = mi,
    ly = a[1] * x + a[5] * y + a[9] * z + a[13]
  if (ly < -0.215 || ly > 0.115) return
  const lx = a[0] * x + a[4] * y + a[8] * z + a[12],
    lz = a[2] * x + a[6] * y + a[10] * z + a[14],
    [w, f, b] = trouser(ly + 0.985),
    c = (f + b) / 2,
    d = (b - f) / 2 + ease,
    W = w + ease,
    l = (abs(lx / W) ** 2.3 + abs((lz - c) / d) ** 2.3) ** (1 / 2.3)
  if (l >= 1) return
  const k = 1 / max(l, 0.3),
    nx = lx * k,
    nz = c + (lz - c) * k
  out.x = m[0] * nx + m[4] * ly + m[8] * nz + m[12]
  out.y = m[1] * nx + m[5] * ly + m[9] * nz + m[13]
  out.z = m[2] * nx + m[6] * ly + m[10] * nz + m[14]
  out.hit = 1
}

const groups = all => {
  const chest = all.filter(s => s.bone === B.chest || s.bone === B.pelvis),
    arm = k => all.filter(s => s.tag === 'a' + k),
    leg = all.filter(s => s.bone === B.thighL || s.bone === B.thighR)
  return {
    '-1': [...chest, ...arm('L')],
    1: [...chest, ...arm('R')],
    0: [...chest, ...arm('L'), ...arm('R'), ...leg]
  }
}

{
  const g = groups(placed(bind)),
    pm = bind[B.pelvis].elements,
    pi = inv[B.pelvis].elements,
    o = {},
    N = new Float64Array(n * 3),
    hemRow = new Set(girth[0]),
    trunk = g[0].filter(s => !/^a/.test(s.tag))
  for (let it = 0; it < 420; it++) {
    for (let v = 0; v < n; v++) {
      const l = ring1[v]
      let x = 0,
        y = 0,
        z = 0
      for (const w of l) {
        x += P[w * 3]
        y += P[w * 3 + 1]
        z += P[w * 3 + 2]
      }
      N[v * 3] = x / l.length
      N[v * 3 + 1] = y / l.length
      N[v * 3 + 2] = z / l.length
    }
    for (let v = 0; v < n; v++) {
      if (fixed[v]) continue
      const e = side[v],
        k = 0.5
      let x = lerp(P[v * 3], N[v * 3], k),
        y = e || seam[v] || P[v * 3 + 1] > PIT + 0.03 ? lerp(P[v * 3 + 1], N[v * 3 + 1], k) : P[v * 3 + 1],
        z = lerp(P[v * 3 + 2], N[v * 3 + 2], k)
      if (hemRow.has(v)) y = HEM
      o.hit = 0
      const ease = e ? 0.0085 + 0.004 * ss(along(v, e), 0.05, CUFF) : 0.013
      shove(x, y, z, e || seam[v] || y > 1.38 ? g[e || (x < 0 ? -1 : 1)] : trunk, ease, o)
      if (!e) belt(o.x, o.y, o.z, pm, pi, 0.007, o)
      P[v * 3] = o.x
      P[v * 3 + 1] = o.y
      P[v * 3 + 2] = o.z
    }
    for (const e of [-1, 1]) {
      const d = [e * sin(WING), -cos(WING)]
      for (let j = 1; j <= J; j++)
        for (const [i, v] of rings[e][j].entries()) {
          const a = along(rings[e][0][i], e),
            want = lerp(a, CUFF, j / J),
            k = (want - along(v, e)) * ss(j / J, 0.1, 0.7)
          P[v * 3] += d[0] * k
          P[v * 3 + 1] += d[1] * k
        }
    }
  }
}

const tri = []
quads.forEach(([a, b, c, d], i) =>
  (i + floor(i / 7)) % 2 ? tri.push(a, c, b, a, d, c) : tri.push(a, d, b, b, d, c)
)

const armShare = Float64Array.from(side, (e, v) => (seam[v] ? 0.5 : e ? 1 : 0))

{
  const q = new Float64Array(n)
  for (let it = 0; it < 26; it++) {
    for (let v = 0; v < n; v++) {
      let s = 0
      for (const w of ring1[v]) s += armShare[w]
      q[v] = lerp(armShare[v], s / ring1[v].length, 0.7)
    }
    armShare.set(q)
  }
  for (let v = 0; v < n; v++) armShare[v] = armShare[v] < 0.012 ? 0 : armShare[v]
}

const si = new Uint8Array(n * 4),
  sw = new Uint8Array(n * 4)

for (let v = 0; v < n; v++) {
  const y = P[v * 3 + 1],
    a = round(255 * armShare[v]),
    p = min(255 - a, round((255 - a) * (1 - ss(y, 0.95, 1.16))))
  si.set([B.chest, B.pelvis, P[v * 3] < 0 ? B.uarmL : B.uarmR, 0], v * 4)
  sw.set([255 - a - p, p, a, 0], v * 4)
}

const dressed = live => {
  const out = live.slice()
  for (const s of ['L', 'R']) swing(live, s, WING, (out[B['uarm' + s]] = new T.Matrix4()))
  return out
}

const blend = (v, mats, o) => {
  o.fill(0)
  for (let k = 0; k < 3; k++) {
    const w = sw[v * 4 + k] / 255
    if (w) for (let i = 0; i < 16; i++) o[i] += w * mats[si[v * 4 + k]][i]
  }
  return o
}

const skinned = live =>
  dressed(live).map((m, i) => (i < 16 ? new T.Matrix4().multiplyMatrices(m, inv[i]).elements : null))

let seed = 7
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const waves = Array.from({ length: 24 }, () => [
  rand() * 30 - 15,
  rand() * 30 - 15,
  rand() * 30 - 15,
  rand() * 6.28
])

const uneven = v =>
  waves.reduce(
    (s, [a, b, c, d]) => s + sin(P[v * 3] * a * 2 + P[v * 3 + 1] * b * 2 + P[v * 3 + 2] * c * 2 + d),
    0
  ) / 5

const links = []

{
  const link = (a, b, soft) =>
      links.push([
        a,
        b,
        hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])
          * (1.004 + 0.008 * uneven(a)),
        soft
      ]),
    once = new Set(),
    edge = (a, b) => {
      const k = min(a, b) * 1e6 + max(a, b)
      if (once.has(k)) return
      once.add(k)
      link(a, b, 0)
    }
  for (const [a, b, c, d] of quads) {
    edge(a, b)
    edge(b, c)
    edge(c, d)
    edge(d, a)
    link(a, c, 1)
    link(b, d, 1)
  }
  const line = l => {
    for (let i = 0; i + 2 < l.length; i++) link(l[i], l[i + 2], 2)
    for (let i = 0; i + 4 < l.length; i += 2) link(l[i], l[i + 4], 3)
  }
  for (const r of girth) line([...r, r[0], r[1]])
  for (let i = 0; i < M; i++) line(girth.map(r => r[i]))
  for (const g of [front, back]) {
    for (const r of g) line(r)
    for (let i = 0; i <= 2 * C; i++) line([girth[K - 1][g === front ? i : (M - i) % M], ...g.map(r => r[i])])
  }
  for (const e of [-1, 1]) {
    const all = rings[e]
    for (const r of all) line([...r, r[0], r[1]])
    for (let i = 0; i < all[0].length; i++) line(all.map(r => r[i]))
  }
}

const hemSet = new Set([...girth.slice(0, 4).flat(), ...[-1, 1].flatMap(e => rings[e].slice(-4).flat())])
for (const l of links) if (l[3] >= 2 && hemSet.has(l[0]) && hemSet.has(l[1])) l[3] = 4
links.sort((a, b) => a[3] - b[3])

const LA = Int32Array.from(links, l => l[0] * 3),
  LB = Int32Array.from(links, l => l[1] * 3),
  LR = Float64Array.from(links, l => l[2]),
  LS = Float64Array.from(links, l => [2e-8, 1.1e-6, 7e-6, 9e-6, 2.5e-6][l[3]])

const NV = new Float64Array(n * 3)

const unfold = (X, g) => {
  NV.fill(0)
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3,
      b = tri[t + 1] * 3,
      c = tri[t + 2] * 3,
      ux = X[b] - X[a],
      uy = X[b + 1] - X[a + 1],
      uz = X[b + 2] - X[a + 2],
      vx = X[c] - X[a],
      vy = X[c + 1] - X[a + 1],
      vz = X[c + 2] - X[a + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    for (const o of [a, b, c]) {
      NV[o] += x
      NV[o + 1] += y
      NV[o + 2] += z
    }
  }
  for (let v = 0; v < n; v++) {
    if (fixed[v] || ring1[v].length < 4) continue
    const j = v * 3,
      list = g[side[v] || (seam[v] || armShare[v] > 0.01 ? (P[j] < 0 ? -1 : 1) : 0)]
    let best = 9,
      nx = 0,
      ny = 0,
      nz = 0
    for (const s of list) {
      const px = X[j] - s.A[0],
        py = X[j + 1] - s.A[1],
        pz = X[j + 2] - s.A[2],
        t = min(1, max(0, (px * s.D[0] + py * s.D[1] + pz * s.D[2]) / s.DD)),
        qx = px - s.D[0] * t,
        qy = py - s.D[1] * t,
        qz = pz - s.D[2] * t,
        l = hypot(qx, qy, qz),
        d = l - s.ra - (s.rb - s.ra) * t
      if (d < best) {
        best = d
        nx = qx / l
        ny = qy / l
        nz = qz / l
      }
    }
    const l = hypot(NV[j], NV[j + 1], NV[j + 2]) || 1,
      dot = (NV[j] * nx + NV[j + 1] * ny + NV[j + 2] * nz) / l
    if (dot > 0.45) continue
    const k = 0.6 * (1 - ss(dot, 0, 0.45))
    for (let a = 0; a < 3; a++) {
      let q = 0
      for (const w of ring1[v]) q += X[w * 3 + a]
      X[j + a] = lerp(X[j + a], q / ring1[v].length, k)
    }
  }
}

const STEPS = +(process.env.STEPS || 900)

const settle = (from, live, { move = 0.7, rest = 1.6, state, keep, friction = 0.35 } = {}) => {
  const dt = 1 / STEPS,
    total = round((move + rest) * STEPS),
    X = state?.X || new Float64Array(n * 3),
    U = state?.U || new Float64Array(n * 3),
    was = new Float64Array(n * 3),
    o = {},
    e16 = new Float64Array(16)
  let g, pm, pi, pins
  const place = t => {
    const m = from(t)
    g = groups(placed(m))
    pm = m[B.pelvis].elements
    pi = m[B.pelvis].clone().multiply(inv[B.pelvis]).multiply(bind[B.pelvis]).invert().elements
    const mats = skinned(m)
    pins = mats[B.chest]
    return mats
  }
  let mats = place(0)
  if (!state)
    for (let v = 0; v < n; v++) {
      const m = blend(v, mats, e16),
        x = P[v * 3],
        y = P[v * 3 + 1],
        z = P[v * 3 + 2]
      for (let a = 0; a < 3; a++) X[v * 3 + a] = m[a] * x + m[4 + a] * y + m[8 + a] * z + m[12 + a]
    }
  const alpha = LS.map(a => a / (dt * dt))
  for (let s = 1; s <= total; s++) {
    const t = s * dt,
      moving = t < move + 0.02 || keep
    if (moving && s % 3 === 0) place(t)
    const drag = keep ? 0.9985 : moving ? 0.997 : t > move + rest * 0.6 ? 0.985 : 0.9965
    was.set(X)
    for (let i = 0; i < n * 3; i++) {
      if (i % 3 === 1) U[i] -= 9.8 * dt
      U[i] *= drag
      X[i] += U[i] * dt
    }
    for (let l = 0; l < LA.length; l++) {
      const a = LA[l],
        b = LB[l],
        x = X[a] - X[b],
        y = X[a + 1] - X[b + 1],
        z = X[a + 2] - X[b + 2],
        d = Math.sqrt(x * x + y * y + z * z) || 1e-9,
        k = (0.5 * (LR[l] - d)) / d / (1 + 0.5 * alpha[l])
      X[a] += x * k
      X[a + 1] += y * k
      X[a + 2] += z * k
      X[b] -= x * k
      X[b + 1] -= y * k
      X[b + 2] -= z * k
    }
    for (let v = 0; v < n; v++) {
      const j = v * 3
      if (fixed[v]) {
        const x = P[j],
          y = P[j + 1],
          z = P[j + 2]
        for (let a = 0; a < 3; a++) X[j + a] = pins[a] * x + pins[4 + a] * y + pins[8 + a] * z + pins[12 + a]
        continue
      }
      o.hit = 0
      shove(
        X[j],
        X[j + 1],
        X[j + 2],
        seam[v] ? g[P[j] < 0 ? -1 : 1] : g[side[v]],
        side[v] ? 0.0058 : 0.0052,
        o
      )
      if (!side[v]) belt(o.x, o.y, o.z, pm, pi, 0.004, o)
      if (o.hit) {
        const f = moving ? 0.02 : friction
        X[j] = lerp(o.x, was[j], f)
        X[j + 1] = lerp(o.y, was[j + 1], f)
        X[j + 2] = lerp(o.z, was[j + 2], f)
      }
    }
    if (s % 3 === 0) unfold(X, g)
    for (let i = 0; i < n * 3; i++) U[i] = max(-3, min(3, (X[i] - was[i]) / dt))
    keep?.(t, X)
  }
  return { X, U }
}

const ease = new T.Quaternion(),
  between = (A, Z) =>
    A.map((m, i) => ({
      a: V().setFromMatrixPosition(m),
      b: V().setFromMatrixPosition(Z[i]),
      p: new T.Quaternion().setFromRotationMatrix(m),
      q: new T.Quaternion().setFromRotationMatrix(Z[i])
    })),
  glide = (A, Z, move) => {
    const t = between(A, Z)
    return s => {
      const k = ss(s / move, 0, 1)
      return t.map(({ a, b, p, q }) =>
        new T.Matrix4().compose(a.clone().lerp(b, k), ease.copy(p).slerp(q, k), V(1, 1, 1))
      )
    }
  }

const SOFT = 0.0125

const patch = Array.from({ length: n }, (_, v) => {
  const far = new Map([[v, 0]]),
    line = [v]
  for (let i = 0; i < line.length; i++) {
    const a = line[i]
    for (const w of ring1[a]) {
      const d =
        far.get(a) + hypot(P[a * 3] - P[w * 3], P[a * 3 + 1] - P[w * 3 + 1], P[a * 3 + 2] - P[w * 3 + 2])
      if (d > SOFT * 2.8) continue
      if (!far.has(w)) line.push(w)
      if (d < (far.get(w) ?? 9)) far.set(w, d)
    }
  }
  const list = line.map(w => [
      w,
      (exp(-0.5 * (far.get(w) / SOFT) ** 2)
        * ring1[w].reduce(
          (q, u) => q + hypot(P[u * 3] - P[w * 3], P[u * 3 + 1] - P[w * 3 + 1], P[u * 3 + 2] - P[w * 3 + 2]),
          0
        ))
        / ring1[w].length
    ]),
    all = list.reduce((q, l) => q + l[1], 0)
  return list.map(([w, k]) => [w, k / all])
})

const blur = D => {
  const Q = new Float64Array(n * 3)
  for (let v = 0; v < n; v++)
    for (const [w, k] of patch[v]) for (let a = 0; a < 3; a++) Q[v * 3 + a] += k * D[w * 3 + a]
  return Q
}

const iron = D => {
  const one = blur(D),
    two = blur(one),
    out = new Float64Array(n * 3)
  for (let v = 0; v < n; v++)
    for (let j = v * 3; j < v * 3 + 3; j++) out[j] = fixed[v] ? D[j] : 2 * one[j] - two[j]
  return out
}

const smoothBack = (X, live) => {
  const mats = skinned(live),
    g = groups(placed(live)),
    pm = live[B.pelvis].elements,
    pi = live[B.pelvis].clone().invert().elements,
    e = new Float64Array(16),
    m = new T.Matrix4(),
    p = V(),
    o = {}
  let D = new Float64Array(n * 3)
  for (let v = 0; v < n; v++) {
    m.fromArray(blend(v, mats, e)).invert()
    p.fromArray(X, v * 3).applyMatrix4(m)
    D.set([p.x - P[v * 3], p.y - P[v * 3 + 1], p.z - P[v * 3 + 2]], v * 3)
  }
  D = iron(D)
  for (let v = 0; v < n; v++) {
    if (fixed[v]) continue
    m.fromArray(blend(v, mats, e))
    p.set(P[v * 3] + D[v * 3], P[v * 3 + 1] + D[v * 3 + 1], P[v * 3 + 2] + D[v * 3 + 2]).applyMatrix4(m)
    o.hit = 0
    shove(p.x, p.y, p.z, seam[v] ? g[P[v * 3] < 0 ? -1 : 1] : g[side[v]], 0.0045, o)
    if (!side[v]) belt(o.x, o.y, o.z, pm, pi, 0.004, o)
    if (!o.hit) continue
    p.set(o.x, o.y, o.z).applyMatrix4(m.invert())
    D.set([p.x - P[v * 3], p.y - P[v * 3 + 1], p.z - P[v * 3 + 2]], v * 3)
  }
  return Float32Array.from(D)
}

const reaching = (d, act = {}) => {
  const hands = {},
    base = pose(newPose(), { act: { ...act, hands: {}, feet: {} } }),
    c = new T.Quaternion().setFromRotationMatrix(base[B.chest])
  for (const [s, e] of [
    ['L', -1],
    ['R', 1]
  ]) {
    const k = V(e * d.x, d.y, d.z).applyQuaternion(c),
      sh = V().setFromMatrixPosition(base[B['uarm' + s]]),
      el = sh.clone().addScaledVector(k, UARM),
      f = V(-e * 0.25, 0.25, -1).normalize()
    if (d.z > 0.3) f.set(0, -0.6, 0.5).normalize()
    const at = el.clone().addScaledVector(f, FARM),
      pole = el.clone().sub(sh.clone().lerp(at, 0.5)).normalize()
    hands[s] = { w: 1, at: at.toArray(), tip: f.toArray(), thumb: [-e, 0.2, 0], pole: pole.toArray() }
  }
  return pose(newPose(), { act: { ...act, hands, feet: {} } })
}

const POSES = {
  idle: pose(newPose(), {}),
  ahead: reaching(LEAN[1], { lean: 0.24, hip: [0, -0.02, -0.1] }),
  high: reaching(LEAN[2], { lean: 0.16, hip: [0, -0.02, -0.08] }),
  across: reaching(LEAN[3], { lean: 0.22, hip: [0, -0.02, -0.1], side: 0.03 }),
  palms: reaching(LEAN[4], { lean: -0.1, tilt: 0.2 }),
  behind: reaching(LEAN[5], { lean: -0.16, tilt: 0.25 })
}

export { P, tri, n, side, seam, si, sw, solids, POSES, bind, inv, rings, dressed, armShare }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
  const began = Date.now(),
    only = process.env.ONLY?.split(','),
    say = k => console.log(k, ((Date.now() - began) / 1000).toFixed(0) + ' s'),
    frames = {},
    out = {},
    names = DRAPES.filter(k => !only || only.includes(k))
  let idle
  for (const k of names) {
    const r = settle(glide(bind, POSES[k], 0.7), null)
    if (k === 'idle') idle = r
    out[k + '0'] = smoothBack(r.X, POSES[k])
    frames[k] = 1
    say(k)
  }
  for (const [g, count, beat, cycles] of [
    ['walk', 12, 1.02, 2],
    ['run', 10, 0.72, 3]
  ]) {
    if (only && !only.includes(g)) continue
    const at = t => pose(newPose(), { [g]: 1, phase: (t / beat) % 1 }),
      first = at(0),
      start = settle(glide(POSES.idle, first, 0.5), null, {
        move: 0.5,
        rest: 0.3,
        state: { X: idle.X.slice(), U: new Float64Array(n * 3) }
      }),
      shots = new Map()
    settle(at, null, {
      move: 0,
      rest: beat * cycles + 0.01,
      state: start,
      keep: (t, X) => {
        const f = (t / beat - (cycles - 1)) * count,
          i = floor(f + 1e-6)
        if (i >= 0 && i < count && !shots.has(i)) shots.set(i, X.slice())
      }
    })
    for (let i = 0; i < count; i++) out[g + i] = smoothBack(shots.get(i), at((i / count) * beat))
    frames[g] = count
    say(g)
  }
  const head = { shirt: { frames, hem: HEM, cuff: CUFF } },
    parts = [],
    o = head.shirt,
    small = (k, list, unit) => {
      const m = list.length,
        b = new Uint8Array(m * 2)
      for (let c = 0; c < 3; c++) {
        let last = 0
        for (let i = c, j = 0; i < m; i += 3, j++) {
          const q = max(-32000, min(32000, round(list[i] / unit))),
            d = ((q - last) << 16) >> 16,
            z = ((d << 1) ^ (d >> 31)) & 65535,
            t = (c * m) / 3 + j
          last = q
          b[t] = z & 255
          b[m + t] = z >> 8
        }
      }
      o[k] = ['delta', m, unit, 3]
      parts.push(b)
    },
    put = (k, b) => {
      o[k] = ['Uint8Array', b.length]
      parts.push(b)
    }
  small('pos', P, 5e-5)
  const hi = new Uint8Array(tri.length * 3)
  let last = 0
  tri.forEach((v, i) => {
    const d = v - last,
      z = ((d << 1) ^ (d >> 31)) >>> 0
    last = v
    hi[i] = z & 255
    hi[i + tri.length] = (z >> 8) & 255
    hi[i + 2 * tri.length] = (z >> 16) & 255
  })
  put('idx3', hi)
  put('si', si)
  put('sw', sw)
  put(
    'arm',
    Uint8Array.from(side, (e, v) => (seam[v] ? 1 : e ? 2 : 0))
  )
  for (const k in out) small(k, out[k], 1e-4)
  const h = Buffer.from(JSON.stringify(head)),
    l = Buffer.alloc(4)
  l.writeUInt32LE(h.length)
  const z = zlib.deflateRawSync(Buffer.concat([l, h, ...parts.map(b => Buffer.from(b))]), { level: 9 })
  fs.writeFileSync(process.env.OUT || 'assets/shirt.bin', z)
  console.log(n, 'points', tri.length / 3, 'triangles', (z.length / 1048576).toFixed(2), 'MB')
}
