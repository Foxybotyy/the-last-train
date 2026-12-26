import { sheet } from '../engine/shape.js'
import { glazedTiles, cloud, hash, soft, FINE } from './glazed.js'
import { VAULT, vaultAt, vaultS, NEAR, FAR, BED, RIBS, SPRING, WATER } from './layout.js'

export const TILE = 0.15
const COLS = Math.round((NEAR - FAR) / TILE),
  ROWS = Math.ceil(VAULT / TILE)

const zOf = i => FAR + (i + 0.5) * TILE,
  sOf = j => (j + 0.5) * TILE

function wear(x, s) {
  const z = x + FAR,
    y = vaultAt(Math.max(0, Math.min(VAULT, s))).y
  let rib = 9
  for (const q of RIBS)
    rib = Math.min(rib, Math.abs(q - z + 0.16 * Math.sin(s * 2.3 + q) + 0.07 * Math.sin(s * 6.1 + q * 3)))
  const n = cloud(z * 0.55, s * 0.42, 3),
    m = cloud(z * 1.7 + 40, s * 1.1, 9),
    high = Math.max(0, (y - 2.2) / 1.8)
  return (
    (n - 0.585) * 2.5
    + (m - 0.6) * 0.9
    + 0.3 * high * high
    + 0.98 * Math.exp(-((rib / 0.33) ** 2)) * (0.22 + 1.12 * soft(s * 1.3, z, 21))
    - 0.02
  )
}

export function tiles(A) {
  const {
    material: m,
    data,
    hurt,
    HW,
    fresh,
    touch
  } = glazedTiles(A.renderer, A.masonry, {
    tile: TILE,
    cols: COLS,
    rows: ROWS,
    wear,
    green: y => (y > 1.42 && y < 2.03) || y < WATER + 0.52,
    height: s => vaultAt(s).y,
    ribs: RIBS.map(z => z - FAR),
    water: WATER,
    small: A.small
  })
  A.vaultTiles = m
  const vs = [0, SPRING - BED]
  for (let i = 1; i <= 34; i++) vs.push(SPRING - BED + ((VAULT - SPRING + BED) * i) / 34)
  const cuts = [NEAR, RIBS[1], RIBS[4], FAR]
  for (let n = 0; n < 3; n++) {
    const z0 = cuts[n + 1],
      z1 = cuts[n],
      wall = sheet(
        A.object('Tiled vault ' + (n + 1), 'Structure', 0, 0, 0).body,
        m,
        4,
        vs,
        (k, s) => {
          const p = vaultAt(s)
          return [p.x, p.y, z0 + k * (z1 - z0)]
        },
        { uv: (k, s) => [z0 + k * (z1 - z0) - FAR, s] }
      )
    wall.name = 'Tiled wall'
  }
  return {
    material: m,
    fresh,
    smash(p, reach) {
      const s0 = vaultS(p.x, p.y),
        out = []
      const i0 = Math.max(0, Math.floor((p.z - reach - FAR) / TILE)),
        i1 = Math.min(COLS - 1, Math.ceil((p.z + reach - FAR) / TILE)),
        j0 = Math.max(0, Math.floor((s0 - reach) / TILE)),
        j1 = Math.min(ROWS - 1, Math.ceil((s0 + reach) / TILE))
      for (let j = j0; j <= j1; j++) {
        const s = sOf(j),
          w = vaultAt(s)
        for (let i = i0; i <= i1; i++) {
          const z = zOf(i),
            d = Math.hypot(w.x - p.x, w.y - p.y, z - p.z) / reach,
            o = (j * COLS + i) * 4
          if (d > 1 || data[o] < 200) continue
          const force = 1 - d + 0.5 * (cloud(z * 2.3 + 7, s * 2.3, 31) - 0.5)
          if (force < 0.28 + 0.3 * hash(i, j, 41)) continue
          data[o] = 0
          out.push({ x: w.x, y: w.y, z, nx: w.nx, ny: w.ny, green: data[o + 3] > 128, d })
        }
      }
      const f0 = i0 * FINE,
        f1 = (i1 + 1) * FINE,
        g0 = j0 * FINE,
        g1 = (j1 + 1) * FINE
      for (let j = g0; j < g1; j++) {
        const s = ((j + 0.5) / FINE) * TILE,
          w = vaultAt(s)
        for (let i = f0; i < f1; i++) {
          const z = FAR + ((i + 0.5) / FINE) * TILE,
            d = Math.hypot(w.x - p.x, w.y - p.y, z - p.z) / reach
          if (d > 1.15) continue
          const force = 1 - d + 0.5 * (cloud(z * 2.3 + 7, s * 2.3, 31) - 0.5),
            o = (j * HW + i) * 4
          hurt[o] = Math.max(hurt[o], Math.min(255, 255 * (0.36 + 0.46 * force)))
        }
      }
      touch()
      return out
    }
  }
}
