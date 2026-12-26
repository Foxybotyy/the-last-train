import * as T from 'three'
import { box, soft, cyl, rod, curve, mesh, batch, group, rng, canvas, std } from '../engine/model.js'
import { sheet, solid, plate, rolled, bolt, strut } from '../engine/shape.js'
import { FINE } from '../engine/layers.js'
import { tiles } from './tiles.js'
import { GATE, gate, benches, signFace } from './entrance.js'
import { metresUV } from './masonry.js'
import {
  BED,
  CEIL,
  EDGE,
  WALL,
  BACK,
  LEFT,
  NEAR,
  FAR,
  COLX,
  COLUMNS,
  RIBS,
  TUNNEL,
  PORTAL,
  VAULT,
  SPRING,
  vaultAt,
  block
} from './layout.js'

const PI = Math.PI,
  LONG = NEAR - FAR,
  MID = (NEAR + FAR) / 2

const wave = (x, k) =>
  Math.sin(x * 1.7 + k) * 0.5
  + Math.sin(x * 4.3 + k * 2.1) * 0.27
  + Math.sin(x * 11.9 + k * 3.7) * 0.15
  + Math.sin(x * 29.3 + k * 1.3) * 0.08

function platform(A) {
  const M = A.mat,
    g = A.object('Platform', 'Structure', 0, 0, 0).body
  const top = sheet(
    g,
    M.slab,
    10,
    36,
    (u, v) => [BACK + 0.05 + u * (EDGE - BACK - 0.1), 0, NEAR - v * LONG],
    { uv: (u, v) => [BACK + 0.05 + u * (EDGE - BACK - 0.1), NEAR - v * LONG] }
  )
  top.name = 'Platform top'
  A.platformTop = top
  g.remove(top)
  const n = 420,
    prof = [
      [0.055, 0],
      [0.03, 0.002],
      [0.008, 0.012],
      [0, 0.034],
      [0, 0.16],
      [0.012, 0.2],
      [0.012, 0.6],
      [0.02, BED * -1 + 0.1]
    ]
  for (const side of [1, -1]) {
    const x = side > 0 ? EDGE : BACK,
      off = v => {
        const k = v * (prof.length - 1),
          i = Math.min(prof.length - 2, Math.floor(k)),
          f = k - i
        return [
          prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f,
          prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f
        ]
      }
    sheet(
      g,
      M.curb,
      n,
      Array.from({ length: 29 }, (_, i) => i / 28),
      (u, v) => {
        const [a, b] = off(v),
          z = side > 0 ? FAR + u * LONG : NEAR - u * LONG
        const bite = Math.max(0, wave(z * 1.3, side * 3) - 0.34) * 0.15,
          nick = Math.max(0, wave(z * 5.7, side * 5 + 1) - 0.5) * 0.05,
          chip =
            (bite + nick) * Math.exp(-(((b - 0.03) / 0.075) ** 2)) * (1 + 0.35 * wave(z * 9 + b * 60, 3)),
          rough = 0.006 * wave(z * 3.1 + b * 9, 7 + side) * Math.min(1, v * 6)
        return [x - side * (a + chip + rough), -b - chip * 0.35 * (b < 0.05 ? 1 : 0), z]
      },
      { uv: (u, v) => [side > 0 ? FAR + u * LONG : NEAR - u * LONG, 0.055 - off(v)[0] - off(v)[1]] }
    )
  }
  block(BACK, EDGE, BED - 0.2, 0, FAR, NEAR, 'platform')
  batch(g)
  g.add(top)
  return g
}

export const BEAM = [0.33, 0.24],
  GIRDER = [0.6, 0.5]

function sweep(g, m, [side, wide], from, to, k, place) {
  const n = Math.max(8, Math.round((to - from) / 0.075)),
    prof = [],
    add = (s, across, down) => prof.push([s, across, down])
  for (const t of [0, 0.03, 0.07, 0.14, 0.3, 0.6, 0.82, 0.92, 0.97, 1])
    add(t * side, -wide / 2 - 0.05 * Math.exp(-t * 16), t * side)
  for (const t of [0.03, 0.08, 0.16, 0.35, 0.65, 0.84, 0.92, 0.97])
    add(side + t * wide, (t - 0.5) * wide, side)
  for (const t of [1, 0.97, 0.92, 0.82, 0.6, 0.3, 0.14, 0.07, 0.03, 0])
    add(side + wide + (1 - t) * side, wide / 2 + 0.05 * Math.exp(-t * 16), t * side)
  return sheet(
    g,
    m,
    n,
    prof.map((_, i) => i),
    (u, i) => {
      const [s, a, d] = prof[i],
        L = from + u * (to - from),
        left = Math.exp(-(((s - side) / 0.035) ** 2)),
        right = Math.exp(-(((s - side - wide) / 0.035) ** 2)),
        bite = c =>
          Math.max(0, wave(L * 1.9, c) - 0.3) * 0.075 + Math.max(0, wave(L * 7.1, c * 1.7) - 0.45) * 0.03,
        e = left * bite(k * 2.3 + 1) + right * bite(k * 3.1 + 4),
        r = 0.0025 * wave(L * 2.7 + s * 5, k)
      return place(L, a - Math.sign(a || 1) * e + r, -d + e * (0.9 + 0.3 * wave(L * 13, k)) + r)
    },
    { uv: (u, i) => [from + u * (to - from), 4 * k + prof[i][0]] }
  )
}

function curls(A, g, beams) {
  const r = rng(6204),
    N = A.small ? 120 : 330,
    kinds = [0.9, 1.7, 3.1].map((bend, k) => {
      const holder = new T.Group(),
        q = rng(77 + k),
        ragged = Array.from({ length: 11 }, () => 0.72 + 0.5 * q()),
        o = sheet(
          holder,
          A.mat.curl,
          10,
          12,
          (u, v) => {
            const w = (u - 0.5) * ragged[Math.round(v * 10)] * (1 - 0.45 * v * v),
              tip = v * (0.86 + 0.14 * ragged[Math.round(u * 10)]),
              R = 1 / bend,
              a = tip * bend * (1 + 0.35 * (u - 0.5))
            return [w, -R * (1 - Math.cos(a)), R * Math.sin(a) - 0.02]
          },
          { uv: (u, v) => [u * 0.2, v * 0.2] }
        )
      return new T.InstancedMesh(o.geometry, A.mat.curl, Math.ceil(N / 3))
    }),
    d = new T.Object3D(),
    used = [0, 0, 0]
  let cx = 0,
    cz = 0
  for (let i = 0; i < N; i++) {
    if (i % 7 === 0) {
      cx = LEFT + 2.4 + r() * (0.5 - LEFT - 2.4)
      cz = FAR + 1 + r() * (LONG - 2)
    }
    const x = Math.max(LEFT + 2.2, Math.min(0.6, cx + (r() - 0.5) * 0.9)),
      z = cz + (r() - 0.5) * 0.9
    if (Math.abs(x - COLX) < 0.4 || beams.some(b => Math.abs(b - z) < 0.2) || z > NEAR - 0.2) continue
    const k = Math.floor(r() * 3),
      s = 0.03 + 0.09 * r() ** 2
    d.position.set(x, CEIL - 0.001, z)
    d.rotation.set(0, r() * 7, (r() - 0.5) * 0.12)
    d.scale.set(s * (1 + 1.4 * r()), s * (0.5 + 0.6 * r()), s)
    d.updateMatrix()
    kinds[k].setMatrixAt(used[k]++, d.matrix)
  }
  kinds.forEach((m, k) => {
    m.count = used[k]
    m.name = 'Paint curls'
    m.receiveShadow = true
    m.frustumCulled = false
    m.layers.set(FINE)
    g.add(m)
  })
}

function roof(A) {
  const M = A.mat,
    g = A.object('Ceiling', 'Structure', 0, 0, 0).body
  const l = LEFT + 2,
    r = 0.79
  const slab = sheet(g, M.ceiling, 8, 24, (u, v) => [l + u * (r - l), CEIL, FAR + v * LONG], {
    uv: (u, v) => [l + u * (r - l), FAR + v * LONG]
  })
  slab.name = 'Ceiling slab'
  const beams = []
  for (let z = NEAR - 1.2; z > FAR + 0.5; z -= 2.4) beams.push(z)
  for (const [i, z] of beams.entries())
    for (const [j, [a, b]] of [
      [l, COLX - 0.24],
      [COLX + 0.24, r]
    ].entries())
      sweep(g, M.beam, BEAM, a, b, i * 2 + j, (L, across, y) => [L, CEIL + y, z - across])
  sweep(g, M.girder, GIRDER, FAR, NEAR, 1, (L, across, y) => [COLX + across, CEIL + y, L])
  const c = rng(3117),
    drips = new T.InstancedMesh(
      new T.ConeGeometry(0.0035, 1, 6).translate(0, -0.5, 0).rotateX(0),
      std(0xa39c88, 0.45),
      90
    ),
    d = new T.Object3D()
  for (let i = 0; i < 90; i++) {
    const z = beams[Math.floor(c() * beams.length)],
      on = c() < 0.6
    d.position.set(
      on ? -7 + c() * 7.4 : COLX + (c() - 0.5) * 0.4,
      CEIL - (on ? 0.332 : 0.602),
      on ? z + (c() - 0.5) * 0.18 : FAR + 1 + c() * (LONG - 2)
    )
    if (on && Math.abs(d.position.x - COLX) < 0.4) d.position.x -= 0.9
    d.rotation.set(PI, 0, 0)
    d.rotation.set(0, c() * 6, 0)
    d.scale.set(0.7 + c(), 0.02 + 0.12 * c() ** 2, 0.7 + c())
    d.updateMatrix()
    drips.setMatrixAt(i, d.matrix)
  }
  drips.name = 'Lime drips'
  drips.layers.set(FINE)
  drips.frustumCulled = false
  g.add(drips)
  const hang = (pts, r) => curve(g, M.cable, pts, r, 90, 8),
    droop = (a, b, sag, n = 8) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n
        return [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
          a[2] + (b[2] - a[2]) * t
        ]
      })
  const y = CEIL - 0.312,
    lane = (x, i) => x + 0.07 * Math.sin(i * 2.3)
  for (const [i, z] of beams.entries()) {
    const n = beams[i + 1]
    if (n === undefined) break
    hang(droop([lane(-2.9, i), y, z], [lane(-2.9, i + 1), y, n], 0.07 + 0.17 * c()), 0.011)
    if (i > 2) hang(droop([lane(-5.3, i * 3), y, z], [lane(-5.3, i * 3 + 3), y, n], 0.1 + 0.2 * c()), 0.008)
    for (const x of [lane(-2.9, i), ...(i > 2 ? [lane(-5.3, i * 3)] : [])])
      soft(g, M.rust, x, CEIL - 0.334, z, 0.05, 0.012, 0.03, 0.003)
  }
  hang(droop([COLX + 0.1, CEIL - 0.585, 3.4], [-1.2, y, 4.6], 0.32), 0.009)
  hang(droop([-1.2, y, 4.6], [0.3, y, 2.2], 0.22), 0.009)
  hang(droop([COLX + 0.1, CEIL - 0.585, -6.2], [-0.9, y, -5], 0.4), 0.01)
  batch(g)
  curls(A, g, beams)
  g.traverse(o => {
    if (o.isMesh) o.castShadow = !o.isInstancedMesh
  })
  A.beams = beams
  return g
}

function column(A, i, z) {
  const M = A.mat,
    g = A.object('Column ' + (i + 1), 'Structure', COLX, 0, z).body,
    H = CEIL - 0.57
  const W = 0.44,
    D = 0.4,
    t = 0.022,
    y0 = 0.5
  for (const s of [-1, 1]) {
    soft(g, M.column, 0, (H + y0) / 2, s * D * 0.5, W, H - y0, t, 0.004)
    soft(g, M.column, 0, (H + y0) / 2, s * (D * 0.5 + 0.018), W - 0.1, H - y0 - 0.02, 0.014, 0.003)
    for (const q of [-1, 1]) {
      soft(g, M.column, q * 0.06, (H + y0) / 2, s * (D * 0.5 - t - 0.006), 0.09, H - y0, 0.012, 0.002)
      soft(g, M.column, q * 0.018, (H + y0) / 2, s * (D * 0.5 - t - 0.045), 0.012, H - y0, 0.09, 0.002)
      soft(
        g,
        M.column,
        s * (W * 0.5 - 0.012),
        (H + y0) / 2,
        q * (D * 0.5 - 0.05),
        0.014,
        H - y0,
        0.075,
        0.003
      )
    }
  }
  box(g, M.column, 0, (H + y0) / 2, 0, 0.014, H - y0, D - t)
  const ped = [
    [0.31, 0],
    [0.31, 0.36],
    [0.3, 0.375],
    [0.235, 0.52],
    [0.228, 0.53]
  ]
  const lvl = ped.length - 1
  sheet(
    g,
    M.column,
    Array.from({ length: 41 }, (_, k) => k / 40),
    Array.from({ length: lvl * 3 + 1 }, (_, k) => k / (lvl * 3)),
    (u, v) => {
      const k = v * lvl,
        a = Math.min(lvl - 1, Math.floor(k)),
        f = k - a,
        w = ped[a][0] + (ped[a + 1][0] - ped[a][0]) * f,
        y = ped[a][1] + (ped[a + 1][1] - ped[a][1]) * f,
        q = (u * 4) % 4,
        s = Math.floor(q),
        e = (q - s) * 2 - 1,
        c = 0.93
      const m = Math.max(-c, Math.min(c, e * 1.0)),
        P = [
          [m, 1],
          [1, -m],
          [-m, -1],
          [-1, m]
        ][s % 4]
      return [P[0] * w * 1.0, y, P[1] * w * 0.96]
    },
    { uv: () => [0, 0] }
  )
  soft(g, M.column, 0, 0.535, 0, 0.5, 0.03, 0.47, 0.006)
  soft(g, M.column, 0, H - 0.02, 0, 0.62, 0.04, 0.6, 0.006)
  soft(g, M.column, 0, H - 0.08, 0, 0.54, 0.07, 0.5, 0.006)
  for (const s of [-1, 1])
    for (const q of [-1, 1]) {
      const sh = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0.16, 0), new T.Vector2(0, -0.26)])
      solid(g, M.column, sh, q * (W / 2), H - 0.11, s * (D * 0.5 - 0.02), 0.014, { edge: 0.002 }).scale.x = q
    }
  const dome = new T.SphereGeometry(0.0165, 8, 4, 0, PI * 2, 0, PI / 2),
    spots = []
  for (let y = y0 + 0.1; y < H - 0.12; y += 0.135)
    for (const s of [-1, 1])
      for (const x of [-0.185, -0.075, 0.075, 0.185])
        spots.push([x, y, s * (D * 0.5 + (Math.abs(x) < 0.17 ? 0.025 : 0.011)), s, 0])
  for (let y = y0 + 0.16; y < H - 0.12; y += 0.135)
    for (const s of [-1, 1])
      for (const q of [-1, 1]) spots.push([s * (W * 0.5 - 0.005), y, q * (D * 0.5 - 0.055), 0, s])
  for (const s of [-1, 1])
    for (const x of [-0.22, 0, 0.22]) {
      spots.push([x, 0.07, s * 0.298, s, 0])
      spots.push([s * 0.311, 0.07, x, 0, s])
    }
  const riv = new T.InstancedMesh(dome, M.column, spots.length),
    o = new T.Object3D()
  spots.forEach(([x, y, zz, fz, fx], k) => {
    o.position.set(x, y, zz)
    o.rotation.set(fz ? (fz * PI) / 2 : 0, 0, fx ? (-fx * PI) / 2 : 0)
    o.scale.set(1, 0.72, 1)
    o.updateMatrix()
    riv.setMatrixAt(k, o.matrix)
  })
  riv.castShadow = false
  riv.receiveShadow = true
  g.add(riv)
  batch(g, 91 + i * 13)
  block(COLX - 0.3, COLX + 0.3, 0, CEIL, z - 0.29, z + 0.29, 'steel')
}

function smoothAlong(g) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    sum = new Map(),
    key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 5000)).join()
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    if (!sum.has(k)) sum.set(k, [])
    sum.get(k).push(new T.Vector3().fromBufferAttribute(n, i))
  }
  const own = new T.Vector3(),
    all = new T.Vector3()
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    own.fromBufferAttribute(n, i)
    all.set(0, 0, 0)
    for (const v of sum.get(key(i))) if (v.dot(own) > 0.86) all.add(v)
    all.normalize().toArray(out, i * 3)
  }
  g.setAttribute('normal', new T.BufferAttribute(out, 3))
}

function vault(A) {
  const M = A.mat
  A.tiles = tiles(A)
  const ribs = A.object('Vault ribs', 'Structure', 0, 0, 0).body
  const heads = []
  RIBS.forEach((z, i) => {
    const line = Array.from({ length: 110 }, (_, k) => k / 109),
      prof = [
        [-0.088, -0.02],
        [-0.088, 0.004],
        [-0.086, 0.014],
        [-0.082, 0.017],
        [-0.02, 0.019],
        [-0.014, 0.022],
        [-0.012, 0.03],
        [-0.012, 0.076],
        [-0.014, 0.081],
        [-0.046, 0.083],
        [-0.05, 0.087],
        [-0.05, 0.099],
        [-0.046, 0.103],
        [0.046, 0.103],
        [0.05, 0.099],
        [0.05, 0.087],
        [0.046, 0.083],
        [0.014, 0.081],
        [0.012, 0.076],
        [0.012, 0.03],
        [0.014, 0.022],
        [0.02, 0.019],
        [0.082, 0.017],
        [0.086, 0.014],
        [0.088, 0.004],
        [0.088, -0.02]
      ],
      across = [0]
    for (let k = 1; k < prof.length; k++)
      across.push(across[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]))
    const point = (s, w, h) => {
      const p = vaultAt(s),
        sway = 0.005 * wave(s * 0.9, i * 5 + 1)
      return [p.x + p.nx * h, p.y + p.ny * h, z + w + sway]
    }
    const skin = sheet(
      ribs,
      M.rib,
      prof.map((_, k) => k),
      line,
      (u, v) => point(v * VAULT, ...prof[u]),
      { uv: (u, v) => [across[u] + i * 0.61, v * VAULT] }
    )
    skin.geometry = skin.geometry.toNonIndexed()
    skin.geometry.computeVertexNormals()
    smoothAlong(skin.geometry)
    const joints = [1.62 + 0.3 * (i % 3), 3.5 + 0.25 * (i % 2)]
    for (const j of joints)
      sheet(
        ribs,
        M.rib,
        [-0.05, -0.0485, 0.0485, 0.05],
        [0, 0.02, 0.5, 0.98, 1],
        (u, v) => {
          const lip = Math.abs(u) > 0.049 || v < 0.01 || v > 0.99
          return point(j - 0.17 + v * 0.34, u * 0.93, lip ? 0.1 : 0.113)
        },
        { uv: (u, v) => [u + 3.1, j + v * 0.34] }
      )
    const head = (s, w, h) => {
      const q = vaultAt(s)
      heads.push([point(s, w, h), [q.nx, q.ny]])
    }
    for (let s = 0.08; s < VAULT - 0.05; s += 0.155) for (const w of [-0.062, 0.062]) head(s, w, 0.017)
    for (const j of joints)
      for (const e of [-0.13, -0.05, 0.05, 0.13]) for (const w of [-0.028, 0.028]) head(j + e, w, 0.112)
  })
  const studs = new T.InstancedMesh(
      new T.SphereGeometry(0.0135, 8, 4, 0, PI * 2, 0, PI / 2),
      M.rib,
      heads.length
    ),
    spot = new T.Object3D()
  heads.forEach(([p, [nx, ny]], k) => {
    spot.position.set(...p)
    spot.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(nx, ny, 0))
    spot.scale.set(1, 0.75, 1)
    spot.updateMatrix()
    studs.setMatrixAt(k, spot.matrix)
  })
  studs.receiveShadow = true
  studs.castShadow = false
  ribs.add(studs)
  batch(ribs)
  const pipes = A.object('Ceiling pipes', 'Fittings', 0, 0, 0).body
  for (const [k, [s, off, r]] of [
    [VAULT - 0.62, 0.13, 0.034],
    [VAULT - 0.42, 0.12, 0.027],
    [VAULT - 0.24, 0.13, 0.03]
  ].entries()) {
    const p = vaultAt(s),
      x = p.x + p.nx * off,
      y = p.y + p.ny * off,
      pts = []
    for (let i = 0; i <= 26; i++) {
      const z = NEAR - 0.05 - (i / 26) * (LONG - 2.4)
      pts.push([x + 0.012 * Math.sin(i * 1.3 + k), y - 0.02 * Math.abs(Math.sin(i * 0.9 + k * 2)), z])
    }
    pts.push(
      [x - 0.05, y - 0.35, FAR + 1.5],
      [x - 0.12, y - 1.0 - 0.1 * k, FAR + 0.7],
      [x - 0.16 + 0.05 * k, y - 1.5 - 0.1 * k, FAR - 0.4]
    )
    curve(pipes, M.pipe, pts, r, 260, 10)
    for (let z = NEAR - 2; z > FAR + 2.4; z -= 3.1)
      cyl(pipes, M.pipe, x, y - 0.012, z, r * 1.45, 0.075, r * 1.45, 12).rotation.x = PI / 2
  }
  for (const z of RIBS) {
    const a = vaultAt(VAULT - 0.74),
      b = vaultAt(VAULT - 0.12)
    strut(
      pipes,
      M.pipe,
      [a.x + a.nx * 0.165, a.y + a.ny * 0.165, z + 1.1],
      [b.x + b.nx * 0.165, b.y + b.ny * 0.165, z + 1.1],
      0.035,
      0.012
    )
  }
  for (const [x, y] of [
    [COLX + 0.33, CEIL - 0.36],
    [COLX + 0.32, CEIL - 0.47],
    [-6.6, CEIL - 0.36]
  ])
    curve(
      pipes,
      M.pipe,
      Array.from({ length: 20 }, (_, i) => [
        x + 0.01 * Math.sin(i * 2.1),
        y - 0.012 * Math.sin(i * 1.4),
        NEAR - 0.1 - (i / 19) * (LONG - 0.3)
      ]),
      x < -6 ? 0.045 : 0.019,
      120,
      10
    )
  batch(pipes)
}

function leftSide(A) {
  const M = A.mat,
    g = A.object('Back vault', 'Structure', 0, 0, 0).body
  const vs = [0]
  for (let i = 0; i <= 26; i++) vs.push(SPRING - BED + ((VAULT - SPRING + BED) * i) / 26)
  sheet(
    g,
    M.plaster,
    16,
    vs,
    (u, s) => {
      const p = vaultAt(s)
      return [LEFT + WALL - p.x, p.y, NEAR - u * LONG]
    },
    { uv: (u, s) => [NEAR - u * LONG, s + BED] }
  )
  for (const z of RIBS)
    sheet(
      g,
      M.plaster,
      [0, 1, 2, 3],
      50,
      (u, v) => {
        const p = vaultAt(v * VAULT),
          h = u === 0 || u === 3 ? -0.02 : 0.13,
          w = [0.2, 0.17, -0.17, -0.2][u]
        return [LEFT + WALL - p.x - p.nx * h, p.y + p.ny * h, z + w]
      },
      { uv: (u, v) => [z + 40 + [0.35, 0.17, -0.17, -0.35][u], v * VAULT + BED] }
    )
  batch(g)
}

function ring(x, y, r, n = 72) {
  const p = new T.Path()
  p.absarc(x, y, r, 0, PI * 2, true)
  return p
}

function ends(A) {
  const M = A.mat,
    g = A.object('Tunnel wall', 'Structure', 0, 0, 0).body
  const s = new T.Shape([
    new T.Vector2(LEFT - 0.2, BED - 0.2),
    new T.Vector2(WALL + 0.2, BED - 0.2),
    new T.Vector2(WALL + 0.2, CEIL + 0.2),
    new T.Vector2(LEFT - 0.2, CEIL + 0.2)
  ])
  s.holes.push(ring(TUNNEL.x, TUNNEL.y, TUNNEL.r + 0.32))
  const door = new T.Path(),
    hw = 1.75
  door.moveTo(PORTAL.x - hw, BED - 0.1)
  door.lineTo(PORTAL.x - hw, 1.7)
  door.absarc(PORTAL.x, 1.7, hw, PI, 0, true)
  door.lineTo(PORTAL.x + hw, BED - 0.1)
  s.holes.push(door)
  const wall = mesh(
    g,
    metresUV(new T.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 60 })),
    M.endwall,
    0,
    0,
    FAR - 0.5
  )
  wall.name = 'Tunnel wall face'
  soft(g, M.beam, -5.2, 1.75, FAR + 0.16, 0.42, 4.7, 0.34, 0.03)
  soft(g, M.beam, (BACK + EDGE) / 2, CEIL - 0.62, FAR + 0.14, EDGE - BACK + 0.4, 0.42, 0.28, 0.03)
  for (const x of [-3.05, -6.75]) {
    soft(g, M.green, x, 1.75, FAR + 0.2, 0.36, 3.5, 0.3, 0.008)
    for (let y = 0.2; y < 3.3; y += 0.16)
      for (const q of [-0.13, 0.13]) bolt(g, M.green, x + q, y, FAR + 0.358, 0.014, 'z', 0.012)
  }
  soft(g, M.rust, -2.42, 1.62, FAR + 0.09, 0.34, 0.46, 0.17, 0.012)
  soft(g, M.rust, -2.42, 1.62, FAR + 0.182, 0.29, 0.41, 0.012, 0.006)
  curve(
    g,
    M.pipe,
    [
      [-2.42, 1.85, FAR + 0.08],
      [-2.42, 2.4, FAR + 0.07],
      [-2.3, 2.62, FAR + 0.07],
      [-1.6, 2.66, FAR + 0.07]
    ],
    0.018,
    40,
    8
  )
  curve(
    g,
    M.pipe,
    [
      [-2.34, 1.38, FAR + 0.08],
      [-2.32, 0.9, FAR + 0.07],
      [-2.35, 0.02, FAR + 0.07]
    ],
    0.018,
    30,
    8
  )

  const t = A.object('Fire tunnel', 'Structure', TUNNEL.x, TUNNEL.y, 0).body,
    pts = []
  let z = FAR + 0.17
  pts.push(
    [TUNNEL.r + 0.44, FAR - 0.02],
    [TUNNEL.r + 0.45, FAR + 0.2],
    [TUNNEL.r + 0.41, FAR + 0.24],
    [TUNNEL.r + 0.3, FAR + 0.24],
    [TUNNEL.r + 0.26, FAR + 0.2],
    [TUNNEL.r + 0.17, FAR - 0.12],
    [TUNNEL.r + 0.13, FAR - 0.14],
    [TUNNEL.r + 0.03, FAR - 0.52],
    [TUNNEL.r - 0.01, FAR - 0.54]
  )
  z = FAR - 0.55
  while (z > TUNNEL.end) {
    pts.push(
      [TUNNEL.r + 0.05, z - 0.06],
      [TUNNEL.r + 0.06, z - 0.19],
      [TUNNEL.r - 0.015, z - 0.205],
      [TUNNEL.r - 0.02, z - 0.275],
      [TUNNEL.r + 0.05, z - 0.29]
    )
    z -= 0.3
  }
  const rows = pts.flatMap(p => [p, p]).slice(1, -1)
  const along = [0]
  for (let k = 1; k < rows.length; k++)
    along.push(along[k - 1] + Math.hypot(rows[k][0] - rows[k - 1][0], rows[k][1] - rows[k - 1][1]))
  const lining = sheet(
    t,
    M.ring,
    96,
    rows.map((_, i) => i),
    (u, v) => {
      const an = (u - 0.25) * PI * 2,
        [q, d] = rows[v],
        k = q * (1 + 0.004 * wave(an * 3 + d * 2.1, 3))
      return [Math.cos(an) * k, Math.sin(an) * k, d]
    },
    { uv: (u, v) => [u * PI * 2 * TUNNEL.r, along[v]], closed: true }
  )
  lining.name = 'Tunnel lining'
  const caps = new T.InstancedMesh(
      new T.SphereGeometry(0.021, 10, 5, 0, PI * 2, 0, PI / 2).rotateX(PI / 2),
      M.ring,
      60
    ),
    spot = new T.Object3D()
  for (let k = 0; k < 60; k++) {
    const an = (k / 60) * PI * 2
    spot.position.set(Math.cos(an) * (TUNNEL.r + 0.355), Math.sin(an) * (TUNNEL.r + 0.355), FAR + 0.238)
    spot.scale.set(1, 1, 0.75)
    spot.updateMatrix()
    caps.setMatrixAt(k, spot.matrix)
  }
  caps.receiveShadow = true
  caps.castShadow = false
  t.add(caps)
  const cap = mesh(t, new T.CircleGeometry(TUNNEL.r + 0.1, 40), A.mat.void, 0, 0, TUNNEL.end + 0.05)
  cap.name = 'Tunnel dark'
  for (const [dx, dy, r] of [
    [-TUNNEL.r + 0.06, 0.35, 0.05],
    [-TUNNEL.r + 0.1, -0.05, 0.05]
  ])
    for (const e of [0, 1]) {
      const q = cyl(t, M.rust, dx - 0.02, dy - e * 0.14, FAR + 0.05, 0.075, 0.54, 0.075, 18)
      q.rotation.z = PI / 2
    }
  for (const [ang, r] of [
    [2.72, 0.022],
    [2.66, 0.016],
    [2.6, 0.02]
  ]) {
    const x = Math.cos(ang) * (TUNNEL.r - 0.06),
      y = Math.sin(ang) * (TUNNEL.r - 0.06)
    rod(t, M.pipe, [x, y, FAR + 0.1], [x, y, TUNNEL.end + 1], r, 8)
  }

  const p = A.object('Dark portal', 'Structure', 0, 0, 0).body,
    arch = []
  arch.push([PORTAL.x - 1.75, BED - 0.1], [PORTAL.x - 1.75, 1.7])
  for (let i = 1; i < 20; i++)
    arch.push([PORTAL.x - 1.75 * Math.cos((i / 20) * PI), 1.7 + 1.75 * Math.sin((i / 20) * PI)])
  arch.push([PORTAL.x + 1.75, 1.7], [PORTAL.x + 1.75, BED - 0.1])
  const inner = M.endwall
  sheet(
    p,
    inner,
    arch.map((_, i) => i),
    8,
    (u, v) => [arch[u][0], arch[u][1], FAR - 0.02 - v * 11],
    { uv: (u, v) => [v * 11, arch[u][1]] }
  )
  box(p, A.mat.void, PORTAL.x, 1, FAR - 11, 4, 5.2, 0.1)

  const near = A.object('Entrance wall', 'Structure', 0, 0, 0).body
  const w = new T.Shape([
    new T.Vector2(LEFT - 0.2, BED - 0.2),
    new T.Vector2(WALL + 0.2, BED - 0.2),
    new T.Vector2(WALL + 0.2, CEIL + 0.2),
    new T.Vector2(LEFT - 0.2, CEIL + 0.2)
  ])
  const { x0, x1, y0, y1 } = GATE
  const hole = new T.Path([
    new T.Vector2(x0, y0),
    new T.Vector2(x1, y0),
    new T.Vector2(x1, y1),
    new T.Vector2(x0, y1)
  ])
  w.holes.push(hole)
  mesh(near, metresUV(new T.ExtrudeGeometry(w, { depth: 0.5, bevelEnabled: false })), M.endwall, 0, 0, NEAR)
  box(near, M.void, (x0 + x1) / 2, (y0 + y1) / 2, NEAR + 0.42, x1 - x0 + 0.2, y1 - y0 + 0.2, 0.04)
  gate(A, near)
  batch(near)
  batch(p)
  batch(t)
  batch(g)
}

function bed(A) {
  const M = A.mat,
    g = A.object('Flooded track', 'Structure', 0, 0, 0).body,
    r = rng(412)
  for (const [x0, x1, z0, z1, c] of [
    [EDGE - 0.1, WALL + 0.1, TUNNEL.end, NEAR, TUNNEL.x],
    [LEFT - 0.1, BACK + 0.1, FAR - 11, NEAR, PORTAL.x]
  ]) {
    sheet(
      g,
      M.bed,
      18,
      Math.round((z1 - z0) / 0.3),
      (u, v) => {
        const x = x0 + u * (x1 - x0),
          z = z1 - v * (z1 - z0)
        return [x, BED + 0.05 * wave(x * 1.9 + z * 0.6, 2) + 0.05 * wave(z * 1.6 - x, 5), z]
      },
      { uv: () => [0, 0] }
    )
    for (let z = z1 - 0.3; z > z0; z -= 0.62)
      if (r() > 0.12)
        soft(g, M.wood, c + (r() - 0.5) * 0.08, BED + 0.07, z, 2.45, 0.16, 0.22, 0.012, (r() - 0.5) * 0.05)
    for (const s of [-0.75, 0.75])
      rolled(
        g,
        M.rust,
        [
          [-0.066, 0],
          [0.066, 0],
          [0.066, 0.012],
          [0.012, 0.03],
          [0.01, 0.105],
          [0.034, 0.12],
          [0.034, 0.15],
          [-0.034, 0.15],
          [-0.034, 0.12],
          [-0.01, 0.105],
          [-0.012, 0.03],
          [-0.066, 0.012]
        ],
        z1 - z0,
        c + s,
        BED + 0.15,
        (z0 + z1) / 2,
        'z'
      )
  }
  batch(g)
  g.traverse(o => o.isMesh && o.layers.enable(5))
}

function furniture(A) {
  const M = A.mat
  benches(A)
  for (const [i, z] of [5.8, -8.6].entries()) {
    const g = A.object('Station sign ' + (i + 1), 'Fittings', COLX + 0.05, 2.62, z + 0.26).body
    g.rotation.z = i ? -0.09 : 0.015
    plate(g, M.black, 0, 0, 0, 1.3, 0.42, 0.012, { r: 0.012 })
    const p = mesh(
      g,
      new T.PlaneGeometry(1.28, 0.4),
      signFace(A, 'Ash Street', 1.28, 0.4, 8831 + i),
      0,
      0,
      0.0075
    )
    p.castShadow = false
    for (const q of [-0.56, 0.56]) bolt(g, M.rust, q, 0.16, 0.01, 0.012, 'z')
    for (const q of [-0.16, 0.16]) box(g, M.rust, q, 0, -0.03, 0.03, 0.34, 0.05)
  }
}

function steps(A) {
  const M = A.mat,
    g = A.object('Steps into the water', 'Structure', 0, 0, 0).body,
    w = 1.05,
    x = EDGE + w / 2
  for (let k = 1; k <= 8; k++) {
    const top = BED + k * 0.18 - (k === 8 ? 0.004 : 0),
      z0 = 10.4 + (k - 1) * 0.29,
      z1 = k === 8 ? NEAR : z0 + 0.29
    soft(g, M.curb, x, (BED + top) / 2 - 0.05, (z0 + z1) / 2, w, top - BED + 0.1, z1 - z0, 0.014)
    if (k > 2) box(g, M.trim, x, top + 0.002, z0 + 0.03, w - 0.12, 0.006, 0.045)
    block(EDGE, EDGE + w, BED, top, z0, z1, 'step')
  }
  const X = EDGE + w - 0.05,
    rail = (y, p = 0.021) =>
      curve(
        g,
        M.rust,
        [
          [X, BED + 0.24 + y, 10.5],
          [X, -0.35 + y, 11.6],
          [X, 0.02 + y, 12.45],
          [X, 0.02 + y, 12.9]
        ],
        p,
        40,
        12
      )
  rail(0.92)
  rail(0.5, 0.016)
  for (const [z, y] of [
    [10.62, BED + 0.18],
    [11.5, BED + 0.72],
    [12.5, 0]
  ]) {
    cyl(g, M.rust, X, y + 0.45, z, 0.02, 0.98, 0.02, 14)
    cyl(g, M.rust, X, y + 0.008, z, 0.055, 0.016, 0.055, 18)
  }
  batch(g)
  g.traverse(o => o.isMesh && o.material === M.curb && metresUV(o.geometry))
}

export function hall(A) {
  steps(A)
  platform(A)
  roof(A)
  COLUMNS.forEach((z, i) => column(A, i, z))
  vault(A)
  leftSide(A)
  ends(A)
  bed(A)
  furniture(A)
}
