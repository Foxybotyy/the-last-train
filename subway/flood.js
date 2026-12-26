import * as T from 'three'
import { rng } from '../engine/model.js'
import { makeWater } from '../engine/water.js'
import { makeSpray } from '../engine/spray.js'
import {
  WATER,
  BED,
  EDGE,
  WALL,
  NEAR,
  FAR,
  TUNNEL,
  LEFT,
  BACK,
  CEIL,
  RIBS,
  vaultAt,
  VAULT
} from './layout.js'
import { inWater } from './bits.js'

export function flood(A) {
  const water = (A.water = makeWater(A, {
    level: WATER,
    areas: [
      { x0: EDGE, x1: WALL, z0: TUNNEL.end, z1: NEAR, bed: BED },
      { x0: LEFT, x1: BACK, z0: FAR, z1: NEAR, bed: BED }
    ],
    round: [{ x: TUNNEL.x, y: TUNNEL.y, r: TUNNEL.r, z0: TUNNEL.end, z1: FAR }]
  }))
  const spray = (A.spray = makeSpray(A, water, { roof: CEIL, ground: () => 0 })),
    r = rng(5150),
    leaks = []
  for (const z of RIBS) {
    const p = vaultAt(VAULT * (0.8 + 0.12 * r()))
    leaks.push({ at: new T.Vector3(p.x - 0.12, p.y - 0.1, z + 0.1), every: 0.7 + 2.4 * r(), next: r() })
  }
  for (let i = 0; i < 6; i++)
    leaks.push({
      at: new T.Vector3(-1.75 - r() * 4.6, CEIL - 0.29, NEAR - 2.4 - r() * 32),
      every: 1.1 + 3 * r(),
      next: 2 * r()
    })
  leaks.push({ at: new T.Vector3(EDGE + 0.03, -0.05, -7.6), every: 0.16, next: 0 })
  leaks.push({ at: new T.Vector3(EDGE + 0.03, -0.05, 2.2), every: 0.24, next: 0.4 })
  const last = new T.Vector3()
  let trail = 0
  A.stepFlood = dt => {
    for (const l of leaks) {
      l.next -= dt
      if (l.next <= 0) {
        l.next = l.every * (0.6 + 0.8 * r())
        spray.drip(l.at)
      }
    }
    const p = A.cam.position,
      moved = Math.hypot(p.x - last.x, p.z - last.z)
    if (A.playing && moved < 1 && inWater(p) && p.y - 1.64 < WATER) {
      trail += moved
      if (trail > 0.16) {
        trail = 0
        water.disturb(p.x, p.z, 0.24, 1.6 + 1.2 * (A.speed || 0))
        A.onWade?.()
      }
    }
    last.copy(p)
    spray.step(dt)
    water.step(dt)
  }
}
