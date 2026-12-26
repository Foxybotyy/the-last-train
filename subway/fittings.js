import * as T from 'three'
import { box, soft, cyl, mesh, group, canvas, rng } from '../engine/model.js'
import { plate } from '../engine/shape.js'
import { coated } from './linings.js'
import { paintedMetal } from './metalwork.js'

const { PI, cos, sin, hypot } = Math

export function gasket(A) {
  return coated(A, 'gasket', {
    body: `
  vec3 an=abs(wlN);vec2 q=an.y>max(an.x,an.z)?wlAt.xz:an.x>an.z?wlAt.zy:wlAt.xy;
  gx=dFdx(q);gy=dFdy(q);wallFrame();float fw=max(length(gx),length(gy));
  vec2 u=wlQ;float px=fwidth(u.x);
  vec4 P=peelAt(q,1.9),P2=peelAt(q.yx+.4,5.3),C=cementAt(q*3.1),S=streakAt(q*1.6);
  float cell=floor(u.x/.0085),jit=th(vec2(cell,floor(u.y*70.))),x=abs(fract(u.x/.0085+.35*(P2.a-.5))-.5-.55*(jit-.5))*.0085;
  float perish=smoothstep(.0007+px*.7,.0001,x+.0022*(1.-smoothstep(.42,.62,P.r+.35*(jit-.5))))*smoothstep(.0026,.0006,px);
  float chalk=smoothstep(.38,.70,P.g*.6+P2.r*.4),rub=smoothstep(.55,.72,P2.g+.18*(C.a-.5));
  col=mix(vec3(.0125,.0122,.0118),vec3(.052,.050,.046),chalk*.75)*(.62+.75*C.a);
  col=mix(col,vec3(.085,.081,.073),rub*.38);
  col=mix(col,vec3(.004),perish*.9);
  float up=smoothstep(.15,.75,wlN.y),dust=clamp(up*.75+.30*smoothstep(.45,.70,P.r)+.22*S.g,0.,.9);
  col=mix(col,vec3(.128,.110,.082)*(.5+.85*C.a),dust*.72);
  col=mix(col,vec3(.085,.036,.015)*(.6+.8*C.a),clamp(S.r*.8,0.,.55));
  rr=mix(mix(.40,.72,chalk),.95,dust);rr=mix(rr,.9,perish);
  nt=textureGrad(cementN,q*1.5,gx*1.5,gy*1.5).xyz*2.-1.;nt.xy*=.55;nt.x+=perish*.4;
  diffuseColor.rgb=col;`
  })
}

const outlineOf = (w, h, r, bend = 7, gap = 0.12) => {
  const pts = [],
    arc = (cx, cy, a0) => {
      for (let i = 0; i <= bend; i++) {
        const a = a0 + ((PI / 2) * i) / bend
        pts.push([cx + r * cos(a), cy + r * sin(a), cos(a), sin(a)])
      }
    },
    x = w / 2 - r,
    y = h / 2 - r
  arc(x, -y, -PI / 2)
  arc(x, y, 0)
  arc(-x, y, PI / 2)
  arc(-x, -y, PI)
  const out = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length],
      l = hypot(q[0] - p[0], q[1] - p[1]),
      n = Math.max(1, Math.ceil(l / gap))
    for (let k = 0; k < n; k++) {
      const t = k / n
      out.push([
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        n > 1 && k ? q[2] : p[2],
        n > 1 && k ? q[3] : p[3]
      ])
    }
  })
  return out
}

export function moulding(w, h, r, section, { crisp = 0.75, bend = 7 } = {}) {
  const line = outlineOf(w, h, r, bend),
    n = line.length,
    m = section.length,
    pos = [],
    nor = [],
    uv = [],
    idx = [],
    slopes = []
  for (let j = 0; j < m - 1; j++) {
    const a = section[j + 1][0] - section[j][0],
      b = section[j + 1][1] - section[j][1],
      l = hypot(a, b) || 1
    slopes.push([-b / l, a / l])
  }
  let run = 0
  const runs = line.map((p, i) => {
    const q = line[(i + 1) % n],
      was = run
    run += hypot(q[0] - p[0], q[1] - p[1])
    return was
  })
  let across = 0
  for (let j = 0; j < m - 1; j++) {
    const s = slopes[j],
      len = hypot(section[j + 1][0] - section[j][0], section[j + 1][1] - section[j][1])
    for (const e of [0, 1]) {
      const o = slopes[j + (e ? 1 : -1)],
        same = o && o[0] * s[0] + o[1] * s[1] > crisp,
        a = same ? s[0] + o[0] : s[0],
        b = same ? s[1] + o[1] : s[1],
        l = hypot(a, b),
        [d, z] = section[j + e]
      for (let i = 0; i <= n; i++) {
        const [x, y, nx, ny] = line[i % n]
        pos.push(x + nx * d, y + ny * d, z)
        nor.push((nx * a) / l, (ny * a) / l, b / l)
        uv.push(i === n ? run : runs[i], across + e * len)
      }
    }
    across += len
    const from = j * 2 * (n + 1)
    for (let i = 0; i < n; i++)
      idx.push(from + i, from + i + n + 1, from + i + 1, from + i + 1, from + i + n + 1, from + i + n + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

const SEAL = [
    [-0.0155, -0.006],
    [-0.0148, 0.005],
    [-0.0125, 0.0105],
    [-0.0095, 0.0128],
    [-0.0062, 0.0126],
    [-0.0046, 0.0092],
    [-0.0022, 0.0092],
    [-0.0008, 0.0128],
    [0.0026, 0.0142],
    [0.0056, 0.0124],
    [0.0078, 0.0085],
    [0.0085, 0]
  ],
  CLAMP = [
    [-0.02, 0],
    [-0.02, 0.0052],
    [-0.0185, 0.0072],
    [-0.011, 0.0086],
    [0.0, 0.0092],
    [0.011, 0.0086],
    [0.0185, 0.007],
    [0.02, 0.005],
    [0.02, 0]
  ],
  FLANGE = [
    [-0.033, 0.0],
    [-0.033, 0.017],
    [-0.031, 0.0195],
    [-0.024, 0.0198],
    [-0.0215, 0.0175],
    [-0.0205, 0.0098],
    [-0.018, 0.0085],
    [0.0, 0.0085],
    [0.024, 0.0078],
    [0.0305, 0.0062],
    [0.0325, 0.0035],
    [0.0325, 0]
  ],
  BEAD = [
    [-0.007, 0],
    [-0.0052, 0.0022],
    [-0.0018, 0.0036],
    [0.0018, 0.0036],
    [0.0052, 0.0022],
    [0.007, 0]
  ]

const dome = (() => {
  let g
  return () => {
    if (g) return g
    g = new T.SphereGeometry(1, 8, 2, 0, PI * 2, 0, PI / 2).rotateX(PI / 2)
    g.userData.stud = true
    return g
  }
})()

export function rivet(g, m, x, y, z, r = 0.0062, high = 0.5) {
  const o = mesh(g, dome(), m, x, y, z)
  o.scale.set(r, r, r * high)
  o.castShadow = false
  return o
}

function screws(g, M, w, h, r, count, z, size, turn) {
  const line = outlineOf(w, h, r, 7, 0.012),
    n = line.length
  let long = 0
  const at = line.map((p, i) => {
    const q = line[(i + 1) % n],
      was = long
    long += hypot(q[0] - p[0], q[1] - p[1])
    return was
  })
  for (let k = 0; k < count; k++) {
    const goal = ((k + 0.5) / count) * long
    let i = at.findIndex(v => v >= goal)
    if (i < 0) i = 0
    const [x, y] = line[i]
    if (turn() < 0.05) {
      cyl(g, M.under, x, y, z - 0.0004, size * 0.55, 0.0012, size * 0.55, 8).rotation.x = PI / 2
      continue
    }
    rivet(g, M.alloy, x, y, z - 0.0004, size, 0.42)
    const a = turn() * PI
    const s = box(g, M.under, x, y, z + size * 0.36, size * 1.55, size * 0.24, size * 0.16)
    s.rotation.z = a
    s.castShadow = false
  }
}

export function doorWindow(g, M, x, y, z, w, h, r, turn) {
  const f = group(g, '', x, y, z)
  mesh(f, moulding(w + 0.05, h + 0.05, r + 0.025, CLAMP), M.alloy)
  mesh(f, moulding(w - 0.004, h - 0.004, r, SEAL, { crisp: 0.3 }), M.gasket)
  screws(f, M, w + 0.05, h + 0.05, r + 0.025, 14, 0.0092, 0.0046, turn)
  const back = group(g, '', x, y, -z, PI)
  mesh(back, moulding(w + 0.03, h + 0.03, r + 0.015, CLAMP), M.alloy)
  mesh(back, moulding(w - 0.004, h - 0.004, r, SEAL, { crisp: 0.3 }), M.gasket)
}

export function carWindow(g, M, w, h, r, turn) {
  mesh(g, moulding(w + 0.03, h + 0.03, r + 0.014, FLANGE), M.alloy)
  mesh(g, moulding(w - 0.042, h - 0.042, r - 0.02, SEAL, { crisp: 0.3 }), M.gasket)
  screws(g, M, w + 0.044, h + 0.044, r + 0.02, 20, 0.0081, 0.005, turn)
  soft(g, M.gasket, 0, 0.12 - 0.0225, -0.006, w - 0.06, 0.012, 0.024, 0.004)
  soft(g, M.gasket, 0, 0.12 + 0.0225, -0.006, w - 0.06, 0.012, 0.024, 0.004)
  soft(g, M.alloy, 0, h / 2 + 0.066, 0.012, w + 0.1, 0.01, 0.034, 0.003)
  for (const q of [-0.3, 0.3]) soft(g, M.under, q, -h / 2 - 0.006, 0.0085, 0.034, 0.006, 0.002, 0.0009)
}

export function doorLeaf(g, M, w, h, q, turn) {
  doorWindow(g, M, 0, 0.4, 0.0165, 0.33, 0.78, 0.085, turn)
  const edge = q * -(w / 2)
  box(g, M.gasket, edge, 0, 0, 0.016, h - 0.04, 0.03)
  for (const z of [-0.011, 0, 0.011]) cyl(g, M.gasket, edge - q * 0.007, 0, z, 0.0052, h - 0.04, 0.0052, 8)
  soft(g, M.alloy, edge + q * 0.021, 0, 0.0175, 0.024, h - 0.05, 0.005, 0.002)
  for (let y = -h / 2 + 0.07; y < h / 2 - 0.04; y += 0.115)
    rivet(g, M.alloy, edge + q * 0.021, y, 0.0198, 0.0042)
  const mid = -0.36
  mesh(g, moulding(w - 0.13, 0.5, 0.045, BEAD), M.steel, 0, mid, 0.0168)
  mesh(g, moulding(w - 0.2, 0.43, 0.03, BEAD), M.steel, 0, mid, 0.0168)
  plate(g, M.alloy, 0, -h / 2 + 0.135, 0.0185, w - 0.075, 0.2, 0.004, { r: 0.008, edge: 0.0012 })
  for (let k = 0; k < 7; k++)
    for (const y of [0.05, 0.22]) rivet(g, M.alloy, (k / 6 - 0.5) * (w - 0.11), -h / 2 + y, 0.0203, 0.005)
  for (let k = 0; k < 4; k++)
    soft(g, M.alloy, 0, -h / 2 + 0.09 + k * 0.03, 0.0205, w - 0.15, 0.007, 0.004, 0.0018)
  const px = edge + q * 0.075,
    py = -0.05
  mesh(
    g,
    moulding(
      0.034,
      0.13,
      0.016,
      CLAMP.map(([a, b]) => [a * 0.42, b * 0.6])
    ),
    M.alloy,
    px,
    py,
    0.0168
  )
  plate(g, M.under, px, py, 0.0166, 0.03, 0.126, 0.002, { r: 0.014, edge: 0.0004 })
  for (const s of [-1, 1]) {
    soft(g, M.alloy, s * (w / 2 - 0.09), h / 2 - 0.05, 0.02, 0.07, 0.05, 0.008, 0.003)
    for (const o of [-0.022, 0.022])
      rivet(g, M.alloy, s * (w / 2 - 0.09) + o, h / 2 - 0.05, 0.0238, 0.0058, 0.6)
  }
}

export function doorway(g, M, w, h, turn) {
  for (const s of [-1, 1]) {
    for (let y = 0.05; y < h; y += 0.098) rivet(g, M.alloy, s * (w / 2 + 0.026), y, 0.0445, 0.0056)
    soft(g, M.gasket, s * (w / 2 - 0.004), h / 2, 0.012, 0.014, h - 0.02, 0.03, 0.004)
  }
  for (let x = -w / 2 + 0.04; x < w / 2; x += 0.095) rivet(g, M.alloy, x, h + 0.012, 0.0445, 0.0056)
  for (let k = 0; k < 7; k++) box(g, M.alloy, 0, 0.0045, -0.03 + k * 0.0165, w + 0.06, 0.004, 0.006)
  soft(g, M.steel, 0, h + 0.072, 0.03, w + 0.16, 0.06, 0.038, 0.006)
  for (const x of [-0.46, 0, 0.46]) {
    cyl(g, M.alloy, x, h + 0.072, 0.0505, 0.0125, 0.004, 0.0125, 14).rotation.x = PI / 2
    const s = box(g, M.under, x, h + 0.072, 0.053, 0.017, 0.0026, 0.0012)
    s.rotation.z = turn() * PI
  }
  const e = group(g, '', w / 2 + 0.13, 1.02, 0.02)
  plate(e, M.alloy, 0, 0, 0.002, 0.082, 0.122, 0.005, { r: 0.012, edge: 0.0015 })
  cyl(e, M.under, 0, 0.018, 0.0058, 0.019, 0.004, 0.019, 18).rotation.x = PI / 2
  cyl(e, M.alloy, 0, 0.018, 0.009, 0.012, 0.004, 0.012, 6).rotation.x = PI / 2
  for (const x of [-0.031, 0.031]) for (const y of [-0.051, 0.051]) rivet(e, M.alloy, x, y, 0.0044, 0.0042)
}

export function louvre(g, M, x, y, z, w, h) {
  const f = group(g, '', x, y, z)
  plate(f, M.under, 0, 0, 0.0005, w, h, 0.003, { r: 0.012, edge: 0.0005 })
  mesh(
    f,
    moulding(
      w,
      h,
      0.014,
      CLAMP.map(([a, b]) => [a * 0.7, b])
    ),
    M.alloy
  )
  const n = Math.round(h / 0.026)
  for (let k = 0; k < n; k++) {
    const o = box(f, M.steel, 0, -h / 2 + ((k + 0.5) / n) * h, 0.006, w - 0.016, 0.02, 0.0025)
    o.rotation.x = -0.62
  }
  for (const a of [-1, 1])
    for (const b of [-1, 1]) rivet(f, M.alloy, a * (w / 2), b * (h / 2 - 0.02), 0.0088, 0.0045)
}

export function decals() {
  const r = rng(8123)
  const map = canvas(1024, 512, (c, W, H) => {
    c.clearRect(0, 0, W, H)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    ;['4127', '4128', '4129'].forEach((t, i) => {
      c.fillStyle = '#14130f'
      c.font = 'bold 128px Helvetica,Arial,sans-serif'
      c.fillText(t, 170 + i * 341, 128, 320)
    })
    const sticker = (x, w, bg, ink, lines) => {
      c.fillStyle = bg
      c.fillRect(x, 270, w, 220)
      c.strokeStyle = ink
      c.lineWidth = 7
      c.strokeRect(x + 12, 282, w - 24, 196)
      c.fillStyle = ink
      lines.forEach(([t, s], k) => {
        c.font = `bold ${s}px Helvetica,Arial,sans-serif`
        c.fillText(t, x + w / 2, 380 + (k - (lines.length - 1) / 2) * 50, w - 50)
      })
    }
    sticker(10, 320, '#b8ae92', '#6e1712', [
      ['DO NOT LEAN', 40],
      ['ON THE DOOR', 40]
    ])
    sticker(350, 320, '#b8ae92', '#26241f', [
      ['KEEP HANDS', 40],
      ['CLEAR', 46]
    ])
    sticker(690, 320, '#8c2a1c', '#cfc4a4', [
      ['EMERGENCY', 42],
      ['DOOR RELEASE', 38]
    ])
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 1500; i++) {
      const s = r() ** 6 * 46 + 0.8
      c.globalAlpha = 0.35 + 0.65 * r()
      c.beginPath()
      c.ellipse(r() * W, r() * H, s, s * (0.25 + r() * 0.7), r() * 6, 0, 7)
      c.fill()
    }
    for (let i = 0; i < 150; i++) {
      c.globalAlpha = 0.5
      c.fillRect(r() * W, r() * H, 30 + 140 * r(), 0.8 + r() * 1.6)
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-atop'
    for (let i = 0; i < 420; i++) {
      const s = r() ** 4 * 50 + 2
      c.fillStyle = `rgba(${70 + r() * 40},${42 + r() * 26},${20 + r() * 12},${0.08 + 0.28 * r()})`
      c.beginPath()
      c.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 6, 0, 7)
      c.fill()
    }
  })
  return new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  })
}

const CUTS = {
  4127: [0, 0.5, 0.333, 0.5],
  4128: [0.333, 0.5, 0.333, 0.5],
  4129: [0.666, 0.5, 0.333, 0.5],
  lean: [0.0098, 0.043, 0.3125, 0.43],
  hands: [0.3418, 0.043, 0.3125, 0.43],
  release: [0.6738, 0.043, 0.3125, 0.43]
}

export function decal(g, M, name, x, y, z, w, h, tilt = 0) {
  const geo = new T.PlaneGeometry(w, h),
    uv = geo.attributes.uv,
    [a, b, c, d] = CUTS[name]
  for (let i = 0; i < 4; i++) uv.setXY(i, a + uv.getX(i) * c, b + uv.getY(i) * d)
  const o = mesh(g, geo, M.decal, x, y, z)
  o.rotation.z = tilt
  o.castShadow = false
  return o
}

export function fittings(A) {
  const M = A.mat
  M.gasket = gasket(A)
  M.decal = decals()
  M.alloy = paintedMetal(A, {
    coat: [0.33, 0.315, 0.28],
    pale: [0.47, 0.45, 0.4],
    under: [0.19, 0.125, 0.075],
    loss: -0.02,
    older: 0.05,
    size: 0.28,
    bleed: 0.28,
    gloss: 0.36,
    metal: 0.8,
    thick: 0.2,
    stain: 1.15,
    wrap: true
  })
}
