export const PLATFORM = 0,
  WATER = -0.55,
  BED = -1.45,
  CEIL = 4.05,
  EDGE = -1.9,
  WALL = 2.75,
  BACK = -7.25,
  LEFT = -10.9,
  NEAR = 13,
  FAR = -23,
  COLX = -3.7,
  TRAINX = -8.85,
  SPRING = 1.35

export const TUNNEL = { x: 0.42, y: 0.85, r: 2.15, end: -46 }
export const PORTAL = { x: -8.95, y: 1.0, r: 2.05, end: -34 }
export const COLUMNS = [10.6, 5.8, 1.0, -3.8, -8.6, -13.4, -18.2]
export const RIBS = [8.2, 3.4, -1.4, -6.2, -11.0, -15.8, -20.6]

const ARC = { cx: 0.75, a: 2.0, b: 2.7 }

const steps = 240,
  table = []

{
  let s = 0,
    px = WALL,
    py = BED
  table.push([0, px, py])
  s = SPRING - BED
  px = WALL
  py = SPRING
  table.push([s, px, py])
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 0.5,
      x = ARC.cx + ARC.a * Math.cos(t),
      y = SPRING + ARC.b * Math.sin(t)
    s += Math.hypot(x - px, y - py)
    table.push([s, x, y])
    px = x
    py = y
  }
}

export const VAULT = table.at(-1)[0]

export function vaultAt(s) {
  let i = 1
  while (i < table.length - 1 && table[i][0] < s) i++
  const [a, ax, ay] = table[i - 1],
    [b, bx, by] = table[i],
    k = Math.max(0, Math.min(1, (s - a) / (b - a))),
    l = Math.hypot(bx - ax, by - ay)
  return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k, nx: -(by - ay) / l, ny: (bx - ax) / l }
}

export function vaultS(x, y) {
  let best = 1e9,
    at = 0
  for (const [s, a, b] of table.slice(1)) {
    const d = (x - a) ** 2 + (y - b) ** 2
    if (d < best) {
      best = d
      at = s
    }
  }
  return y < SPRING ? y - BED : at
}

const blocks = []

export const block = (x0, x1, y0, y1, z0, z1, tag) => {
  const b = { x0, x1, y0, y1, z0, z1, tag }
  blocks.push(b)
  return b
}

export const solids = blocks

export function push(p, r) {
  let hit = null
  const out = (nx, ny, nz, d, tag) => {
    p.x += nx * d
    p.y += ny * d
    p.z += nz * d
    hit = { x: nx, y: ny, z: nz, tag }
  }
  const inTunnel = p.z < FAR && Math.hypot(p.x - TUNNEL.x, p.y - TUNNEL.y) < TUNNEL.r + 0.4
  if (inTunnel) {
    const dx = p.x - TUNNEL.x,
      dy = p.y - TUNNEL.y,
      l = Math.hypot(dx, dy)
    if (l > TUNNEL.r - r) out(-dx / l, -dy / l, 0, l - TUNNEL.r + r, 'iron')
    if (p.z < TUNNEL.end + r) out(0, 0, 1, TUNNEL.end + r - p.z, 'stone')
    if (p.y < BED + r) out(0, 1, 0, BED + r - p.y, 'bed')
    return hit
  }
  for (const b of blocks) {
    const ax = p.x - (b.x0 - r),
      bx = b.x1 + r - p.x,
      ay = p.y - (b.y0 - r),
      by = b.y1 + r - p.y,
      az = p.z - (b.z0 - r),
      bz = b.z1 + r - p.z
    if (ax <= 0 || bx <= 0 || ay <= 0 || by <= 0 || az <= 0 || bz <= 0) continue
    const m = Math.min(ax, bx, ay, by, az, bz)
    if (m === ax) out(-1, 0, 0, ax, b.tag)
    else if (m === bx) out(1, 0, 0, bx, b.tag)
    else if (m === ay) out(0, -1, 0, ay, b.tag)
    else if (m === by) out(0, 1, 0, by, b.tag)
    else if (m === az) out(0, 0, -1, az, b.tag)
    else out(0, 0, 1, bz, b.tag)
  }
  if (p.y > CEIL - r) out(0, -1, 0, p.y - CEIL + r, 'ceiling')
  if (p.y < BED + r) out(0, 1, 0, BED + r - p.y, 'bed')
  const open = Math.hypot(p.x - TUNNEL.x, p.y - TUNNEL.y) < TUNNEL.r - r
  if (p.z < FAR + r && !open) out(0, 0, 1, FAR + r - p.z, 'wall')
  if (p.z > NEAR - r) out(0, 0, -1, p.z - NEAR + r, 'wall')
  if (p.y < SPRING) {
    if (p.x > WALL - r) out(-1, 0, 0, p.x - WALL + r, 'tile')
  } else {
    const u = (p.x - ARC.cx) / (ARC.a - r),
      v = (p.y - SPRING) / (ARC.b - r),
      l = Math.hypot(u, v)
    if (p.x > ARC.cx && l > 1) {
      const nx = u / (ARC.a - r),
        ny = v / (ARC.b - r),
        n = Math.hypot(nx, ny)
      out(-nx / n, -ny / n, 0, (l - 1) / n, 'tile')
    }
  }
  if (p.x < LEFT + r) out(1, 0, 0, LEFT + r - p.x, 'wall')
  return hit
}
