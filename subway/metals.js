import * as T from 'three'
import { peelField } from './oldwall.js'
import { metalwork, paintedMetal } from './metalwork.js'
import { shutterMetal, slatWood } from './entrance.js'

const PITCH = 0.135

export const columnRivets = `
  float up=side?.66:.60,y=abs(fract((p.y-up)/${PITCH}+.5)-.5)*${PITCH};
  if(p.y<up-.03||(side?abs(p.x)<.20:abs(p.z)<.20))return 1.;
  float x=side?abs(abs(p.z)-.145):min(abs(abs(p.x)-.185),abs(abs(p.x)-.075));
  return length(vec2(x,y));`

const LONG = 14.9,
  X0 = -LONG / 2,
  Y0 = -0.34,
  TALL = 2.58

function trainWear(small) {
  const w = small ? 1024 : 2048,
    h = small ? 176 : 352,
    data = new Uint8Array(w * h * 4),
    step = (a, b, v) => T.MathUtils.smoothstep(v, a, b),
    openings = [
      ...[-6.55, -3.35, -1.68, 1.68, 3.35, 6.55].map(x => [x, 1.42, 0.55, 0.43, 0.13, 1]),
      ...[-5, 0, 5].map(x => [x, 1.02, 0.65, 1.02, 0.1, 0.75])
    ]
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = X0 + ((i + 0.5) / w) * LONG,
        y = Y0 + ((j + 0.5) / h) * TALL
      let rust = 0,
        fall = 0
      for (const [cx, cy, a, b, r, k] of openings) {
        const dx = Math.abs(x - cx) - a + r,
          dy = Math.abs(y - cy) - b + r,
          d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r
        const corner = step(0.24, 0.02, Math.hypot(Math.abs(x - cx) - a, y - (cy - b)))
        rust = Math.max(rust, k * step(0.07, 0, d) * (0.55 + 0.25 * step(cy, cy - b, y)), k * corner * 0.95)
        const under = cy - b - y
        if (under > -0.02)
          fall = Math.max(
            fall,
            k
              * step(0.05, -0.02, Math.abs(x - cx) - a)
              * Math.exp(-Math.max(0, under) * 2.4)
              * (0.45 + 0.55 * step(a * 0.72, a, Math.abs(x - cx)))
          )
      }
      for (const [y1, k] of [
        [2.12, 0.8],
        [0.92, 0.45],
        [0.34, 0.5]
      ]) {
        const d = y1 - y
        rust = Math.max(rust, k * step(0.06, 0, Math.abs(d)) * 0.8)
        if (d > -0.01) fall = Math.max(fall, k * Math.exp(-Math.max(0, d) * 3.6))
      }
      rust = Math.max(rust, 0.95 * step(0.24, 0, y - Y0), 0.6 * step(0.1, 0, LONG / 2 - Math.abs(x)))
      const o = (j * w + i) * 4
      data[o] = 255 * Math.min(1, rust)
      data[o + 1] = 255 * Math.min(1, fall)
      data[o + 3] = 255
    }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return { map, box: [X0, Y0, 1 / LONG, 1 / TALL] }
}

export function metals(A) {
  A.peelField ??= peelField(A.renderer, A.masonry.size)
  A.metal = metalwork(A.renderer, A.masonry, A.small)
  const M = A.mat,
    make = o => paintedMetal(A, o)
  const deep = {
    under: [0.19, 0.172, 0.118],
    coat: [0.012, 0.055, 0.04],
    pale: [0.034, 0.094, 0.07],
    gloss: 0.27
  }
  M.green = make({ ...deep, loss: 0.02, older: 0.2, dark: 0.78, foot: [0, 0.6, 0.2] })
  M.column = make({
    ...deep,
    loss: 0.034,
    older: 0.2,
    dark: 0.78,
    foot: [0, 0.75, 0.24],
    rivets: columnRivets
  })
  M.darkGreen = make({
    coat: [0.01, 0.036, 0.027],
    pale: [0.026, 0.066, 0.05],
    loss: 0.01,
    gloss: 0.36,
    foot: [0, 0.2, 0.05]
  })
  M.steel = make({
    coat: [0.27, 0.245, 0.2],
    pale: [0.39, 0.365, 0.305],
    under: [0.2, 0.15, 0.1],
    loss: -0.19,
    older: 0.12,
    size: 0.6,
    bleed: 0.34,
    dark: 0.8,
    gloss: 0.33,
    metal: 0.35,
    thick: 0.4,
    stain: 1.25,
    foot: [-0.33, 0.6, 0.03],
    panel: trainWear(A.small)
  })
  M.steelRoof = make({
    coat: [0.15, 0.125, 0.098],
    pale: [0.24, 0.21, 0.17],
    under: [0.12, 0.075, 0.045],
    loss: 0.12,
    older: 0.15,
    size: 0.75,
    bleed: 0.34,
    dark: 0.85,
    gloss: 0.36,
    metal: 0.35,
    thick: 0.4,
    wrap: true
  })
  M.steelRoof.side = T.DoubleSide
  M.trim = make({
    coat: [0.38, 0.355, 0.31],
    pale: [0.5, 0.475, 0.42],
    under: [0.2, 0.13, 0.08],
    loss: -0.06,
    older: 0.05,
    size: 0.35,
    bleed: 0.3,
    gloss: 0.3,
    metal: 0.85,
    thick: 0.25,
    edges: 0.5
  })
  M.chrome = make({
    coat: [0.5, 0.49, 0.46],
    pale: [0.6, 0.59, 0.56],
    under: [0.2, 0.13, 0.08],
    loss: -0.12,
    older: 0.05,
    size: 0.3,
    bleed: 0.25,
    gloss: 0.2,
    metal: 1,
    thick: 0.2,
    wrap: true
  })
  M.fixture = make({
    coat: [0.3, 0.295, 0.25],
    pale: [0.4, 0.39, 0.33],
    under: [0.16, 0.11, 0.07],
    loss: 0,
    older: 0.1,
    size: 0.4,
    bleed: 0.25,
    gloss: 0.34,
    thick: 0.35
  })
  M.brass = make({
    coat: [0.3, 0.21, 0.08],
    pale: [0.42, 0.31, 0.13],
    under: [0.12, 0.1, 0.05],
    loss: 0.05,
    older: 0.1,
    size: 0.2,
    gloss: 0.34,
    metal: 0.9,
    thick: 0.15
  })
  shutterMetal(A, make)
  M.slat = slatWood(A, M.woodMaps)
  M.under = make({
    coat: [0.03, 0.026, 0.021],
    pale: [0.05, 0.043, 0.034],
    loss: 0.36,
    older: 0.05,
    gloss: 0.6,
    dark: 0.5
  })
  M.rust = make({
    coat: [0.05, 0.046, 0.036],
    pale: [0.085, 0.076, 0.058],
    under: [0.12, 0.075, 0.045],
    loss: 0.36,
    older: 0.15,
    size: 0.5,
    gloss: 0.5,
    wrap: true
  })
  M.rib = make({
    coat: [0.035, 0.04, 0.032],
    pale: [0.06, 0.064, 0.05],
    under: [0.12, 0.09, 0.06],
    loss: 0.33,
    older: 0.2,
    size: 0.7,
    gloss: 0.42,
    wrap: true,
    thick: 1.3
  })
  M.ring = make({
    coat: [0.07, 0.064, 0.052],
    pale: [0.12, 0.108, 0.086],
    under: [0.12, 0.085, 0.055],
    loss: 0.24,
    older: 0.2,
    size: 0.8,
    bleed: 0.25,
    gloss: 0.45,
    wrap: true,
    thick: 1.4,
    stain: 0.6
  })
  M.pipe = make({
    coat: [0.075, 0.07, 0.056],
    pale: [0.12, 0.11, 0.088],
    under: [0.13, 0.085, 0.05],
    loss: 0.25,
    older: 0.15,
    size: 0.4,
    bleed: 0.2,
    gloss: 0.42,
    wrap: true
  })
}
