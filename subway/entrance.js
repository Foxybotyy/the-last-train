import * as T from 'three'
import { box, soft, cyl, rod, curve, mesh, batch, rng, canvas, std } from '../engine/model.js'
import { sheet, solid, plate, rolled, bolt, lathe } from '../engine/shape.js'
import { patch } from '../engine/surfaces.js'
import { coated } from './linings.js'
import { metresUV } from './masonry.js'
import { CEIL, NEAR, block } from './layout.js'

export const GATE = { x0: -6.95, x1: -4.05, y0: 0.02, y1: 2.52 }

const PI = Math.PI

function grubby(c, w, h, r, n = 260, deep = 0.6, big = 0.14, runs = true) {
  for (let i = 0; i < n; i++) {
    const x = r() * w,
      y = r() < 0.5 ? (r() < 0.5 ? r() * r() * h * 0.25 : h - r() * r() * h * 0.25) : r() * h,
      s = r() ** 5 * h * big + 1
    c.fillStyle = `rgba(${44 + r() * 46},${24 + r() * 18},${12 + r() * 8},${0.3 + deep * r()})`
    c.beginPath()
    const p1 = r() * 7,
      p2 = r() * 7
    for (let k = 0; k < 34; k++) {
      const a = k * 0.185,
        m = s * (0.72 + 0.2 * Math.sin(a * 2 + p1) + 0.13 * Math.sin(a * 5 + p2) + 0.22 * r())
      c.lineTo(x + Math.cos(a) * m, y + Math.sin(a) * m)
    }
    c.fill()
    if (runs && s > h * big * 0.25) c.fillRect(x, y, 2 + r() * 4, r() * h * 0.4)
  }
}

export function signFace(A, words, W, H, seed, arrow) {
  const r = rng(seed),
    map = canvas(1024, Math.round((1024 * H) / W), (c, w, h) => {
      c.fillStyle = '#0c0d0c'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ddd8c6'
      c.fillRect(0, h * 0.08, w, h * 0.03)
      c.font = `bold ${h * 0.5}px Helvetica,Arial,sans-serif`
      c.textBaseline = 'middle'
      let x = w * 0.05
      if (arrow) {
        c.save()
        c.translate(x + h * 0.24, h * 0.57)
        c.lineWidth = h * 0.075
        c.strokeStyle = '#ddd8c6'
        c.beginPath()
        c.moveTo(-h * 0.17, h * 0.17)
        c.lineTo(h * 0.15, -h * 0.15)
        c.moveTo(-h * 0.09, -h * 0.17)
        c.lineTo(h * 0.17, -h * 0.17)
        c.lineTo(h * 0.17, h * 0.09)
        c.stroke()
        c.restore()
        x += h * 0.62
      }
      c.fillText(words, x, h * 0.57)
      grubby(c, w, h, r)
      const gl = c.createLinearGradient(0, 0, 0, h)
      gl.addColorStop(0, 'rgba(60,44,26,.55)')
      gl.addColorStop(0.35, 'rgba(60,44,26,.12)')
      gl.addColorStop(1, 'rgba(30,22,14,.4)')
      c.fillStyle = gl
      c.fillRect(0, 0, w, h)
    })
  const m = new T.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0 })
  return patch(m, 'enamel-grime', s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `float lumi=dot(diffuseColor.rgb,vec3(.33));float brown=clamp((diffuseColor.r-diffuseColor.b)*9.,0.,1.);
   float roughnessFactor=mix(.24+.2*lumi,.85,brown);`
    )
  })
}

function lineMap() {
  const r = rng(5150)
  return canvas(768, 1088, (c, w, h) => {
    c.fillStyle = '#b8ae90'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#26352f'
    c.fillRect(0, 0, w, 118)
    c.fillStyle = '#c9c0a2'
    c.font = 'bold 58px Helvetica,Arial,sans-serif'
    c.textBaseline = 'middle'
    c.fillText('Ash Street Line', 40, 62)
    c.fillStyle = '#93a29a'
    c.beginPath()
    c.moveTo(w, 330)
    c.bezierCurveTo(560, 420, 640, 640, 500, 760)
    c.bezierCurveTo(420, 860, 470, 960, 380, h - 60)
    c.lineTo(470, h - 60)
    c.bezierCurveTo(560, 960, 520, 860, 600, 790)
    c.bezierCurveTo(720, 660, 660, 480, w, 420)
    c.fill()
    const lines = [
        [
          '#7c2f22',
          [
            [90, 190],
            [90, 420],
            [260, 590],
            [260, 930]
          ]
        ],
        [
          '#2f4f6d',
          [
            [680, 200],
            [430, 450],
            [430, 640],
            [180, 890]
          ]
        ],
        [
          '#8a6a22',
          [
            [60, 720],
            [300, 720],
            [560, 460],
            [700, 460]
          ]
        ],
        [
          '#335a3c',
          [
            [250, 180],
            [250, 380],
            [560, 690],
            [560, 960]
          ]
        ]
      ],
      names = [
        'Fenwick',
        'Harlow',
        'Mill Row',
        'Orchard',
        'Ash Street',
        'Regent',
        'Canal',
        'Foundry',
        'Pinegate',
        'Quarry',
        'Dock Lane',
        'North Yard'
      ]
    let n = 0
    c.lineJoin = c.lineCap = 'round'
    for (const [colour, pts] of lines) {
      c.strokeStyle = colour
      c.lineWidth = 13
      c.beginPath()
      pts.forEach(p => c.lineTo(...p))
      c.stroke()
      for (let i = 0; i < pts.length - 1; i++)
        for (const t of [0.12, 0.55, 0.9]) {
          const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
            y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t
          c.fillStyle = '#d9d2ba'
          c.beginPath()
          c.arc(x, y, 7, 0, 7)
          c.fill()
          c.fillStyle = '#25231d'
          c.font = '17px Helvetica,Arial,sans-serif'
          if (t !== 0.55) c.fillText(names[n++ % names.length], x + 14, y - 8)
        }
    }
    c.fillStyle = '#3a362b'
    for (let i = 0; i < 5; i++) c.fillRect(40, h - 52 + i * 9, 300 + r() * 300, 3)
    for (let i = 0; i < 7; i++) {
      const x = r() * w,
        y = i < 5 ? -40 + r() * 60 : h * (0.75 + 0.3 * r()),
        s = 130 + r() * 260,
        edge = Array.from({ length: 40 }, () => 0.86 + 0.2 * r())
      const path = k => {
        c.beginPath()
        for (let q = 0; q <= 40; q++) {
          const a = (q / 40) * PI * 2,
            m =
              (edge[q % 40] * 0.5 + edge[(q + 1) % 40] * 0.5)
              * (1 + 0.16 * Math.sin(a * 3 + i) + 0.1 * Math.sin(a * 7 + i * 2))
              * s
              * k
          c.lineTo(x + Math.cos(a) * m * 0.8, y + Math.sin(a) * m)
        }
      }
      c.fillStyle = 'rgba(104,78,40,.13)'
      for (const k of [1, 0.93, 0.7]) {
        path(k)
        c.fill()
      }
      c.strokeStyle = 'rgba(84,54,24,.34)'
      c.lineWidth = 3
      path(1)
      c.stroke()
    }
    const fade = c.createLinearGradient(0, 0, w, h)
    fade.addColorStop(0, 'rgba(70,58,36,.38)')
    fade.addColorStop(0.5, 'rgba(120,108,76,.16)')
    fade.addColorStop(1, 'rgba(50,40,24,.42)')
    c.fillStyle = fade
    c.fillRect(0, 0, w, h)
    grubby(c, w, h, r, 150, 0.1, 0.006, false)
    c.globalCompositeOperation = 'destination-out'
    const rip = (x0, y0, x1, y1, d) => {
      c.beginPath()
      c.moveTo(x0, y0)
      for (let i = 0; i <= 60; i++) {
        const t = i / 60,
          k = d * Math.sin(t * PI) * (0.6 + 0.4 * Math.sin(t * 9 + x0)) + (r() - 0.5) * 16
        c.lineTo(x0 + (x1 - x0) * t + (y1 === y0 ? 0 : k), y0 + (y1 - y0) * t + (y1 === y0 ? k : 0))
      }
      c.lineTo(x1, y1)
      c.closePath()
      c.fill()
    }
    rip(w, 560, w, h + 20, -330)
    rip(0, 0, 0, 330, 120)
    rip(-10, h, w + 10, h, -70)
    c.fillRect(420, h - 150, w, 160)
  })
}

export function shutterMetal(A, make) {
  A.mat.shutter = make({
    coat: [0.115, 0.118, 0.1],
    pale: [0.2, 0.2, 0.168],
    under: [0.14, 0.095, 0.058],
    loss: 0.1,
    older: 0.15,
    size: 0.6,
    bleed: 0.4,
    dark: 0.85,
    gloss: 0.42,
    metal: 0.45,
    thick: 0.3,
    stain: 1.5,
    foot: [0, 0.8, 0.22]
  })
}

export function shutter(g, M) {
  const { x0, x1, y0, y1 } = GATE,
    pitch = 0.088,
    n = Math.round((y1 - y0) / pitch),
    slat = [
      [0, 0.012],
      [0.05, -0.004],
      [0.12, -0.009],
      [0.2, 0.003],
      [0.34, 0.013],
      [0.5, 0.017],
      [0.66, 0.015],
      [0.8, 0.008],
      [0.88, -0.002],
      [0.93, -0.006],
      [0.97, 0.006]
    ],
    rows = []
  for (let k = 0; k < n; k++) for (const [t, d] of slat) rows.push([k + t, d, k])
  const dent = (x, y) =>
    0.075 * Math.exp(-(((x + 5.0) / 0.5) ** 2) - ((y - 0.75) / 0.34) ** 2)
    + 0.05 * Math.exp(-(((x + 6.3) / 0.36) ** 2) - ((y - 1.35) / 0.28) ** 2)
    + 0.012 * Math.sin(x * 2.1) * Math.sin(y * 1.9)
  sheet(
    g,
    M.shutter,
    26,
    rows.map((_, i) => i),
    (u, i) => {
      const [k, d, id] = rows[i],
        x = x0 + u * (x1 - x0),
        y = y1 - k * pitch
      return [
        x,
        y + 0.004 * Math.sin(id * 7.7) * (u - 0.5),
        NEAR + 0.13 - d + dent(x, y) + 0.003 * Math.sin(id * 3.1)
      ]
    },
    { uv: (u, i) => [u * 2.9, rows[i][0] * pitch] }
  )
  const mid = (x0 + x1) / 2,
    W = x1 - x0
  rolled(
    g,
    M.shutter,
    [
      [-0.05, 0],
      [0.03, 0],
      [0.03, 0.09],
      [0.022, 0.09],
      [0.022, 0.008],
      [-0.05, 0.008]
    ],
    W - 0.03,
    mid,
    y0 + 0.005,
    NEAR + 0.1,
    'x'
  )
  for (const x of [mid - 0.75, mid + 0.75]) {
    curve(
      g,
      M.rust,
      [
        [x - 0.07, 0.13, NEAR + 0.1],
        [x - 0.065, 0.13, NEAR + 0.045],
        [x, 0.13, NEAR + 0.035],
        [x + 0.065, 0.13, NEAR + 0.045],
        [x + 0.07, 0.13, NEAR + 0.1]
      ],
      0.008,
      24,
      8
    )
    for (const e of [-0.07, 0.07])
      plate(g, M.rust, x + e, 0.13, NEAR + 0.098, 0.034, 0.05, 0.005, { r: 0.006 })
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? x0 : x1
    rolled(
      g,
      M.green,
      [
        [-0.075, -0.05],
        [0.075, -0.05],
        [0.075, -0.043],
        [-0.068, -0.043],
        [-0.068, 0.043],
        [0.02, 0.043],
        [0.02, 0.05],
        [-0.075, 0.05]
      ].map(([a, b]) => [a * -s, b]),
      y1 - y0 + 0.2,
      x,
      (y0 + y1) / 2 + 0.1,
      NEAR + 0.03,
      'y'
    )
    plate(g, M.green, x + s * 0.09, (y0 + y1) / 2 + 0.05, NEAR - 0.007, 0.1, y1 - y0 + 0.25, 0.012, {
      r: 0.004
    })
    for (let y = 0.22; y < 2.7; y += 0.42) bolt(g, M.rust, x + s * 0.105, y, NEAR - 0.018, 0.014, 'z')
  }
  const hood = []
  for (let i = 0; i <= 26; i++) {
    const a = PI * (1.5 - i / 26)
    hood.push([0.23 * Math.cos(a) - 0.02, 0.21 * Math.sin(a)])
  }
  rolled(
    g,
    M.shutter,
    [[0.26, -0.21], ...hood, [0.26, 0.21]].map(([a, b]) => [-a, b]),
    W + 0.3,
    mid,
    y1 + 0.24,
    NEAR - 0.06,
    'x'
  )
  for (const s of [-1, 1]) {
    const x = mid + s * (W / 2 + 0.16)
    plate(g, M.green, x, y1 + 0.24, NEAR - 0.09, 0.4, 0.5, 0.012, { r: 0.05, ry: PI / 2 })
    for (const [a, b] of [
      [-0.14, 0.18],
      [0.14, 0.18],
      [-0.14, -0.18]
    ])
      bolt(g, M.rust, x + s * 0.011, y1 + 0.24 + b, NEAR - 0.09 + a, 0.013, 'x')
  }
  plate(g, M.rust, mid, 0.19, NEAR + 0.083, 0.06, 0.16, 0.007, { r: 0.01 })
  const lock = 0.115
  curve(
    g,
    M.chrome,
    [
      [mid - 0.019, lock - 0.01, NEAR + 0.055],
      [mid - 0.019, lock + 0.03, NEAR + 0.055],
      [mid, lock + 0.053, NEAR + 0.058],
      [mid + 0.019, lock + 0.03, NEAR + 0.055],
      [mid + 0.019, lock - 0.01, NEAR + 0.055]
    ],
    0.0045,
    30,
    10
  )
  soft(g, M.brass, mid, lock - 0.03, NEAR + 0.055, 0.058, 0.05, 0.024, 0.005)
  cyl(g, M.black, mid, lock - 0.034, NEAR + 0.0425, 0.005, 0.002, 0.005, 14).rotation.x = PI / 2
}

function fittings(A, g) {
  const M = A.mat,
    fx = -3.18,
    fy = 1.55
  plate(g, M.rust, fx, fy, NEAR - 0.012, 0.86, 1.22, 0.014, { r: 0.006 })
  for (const [x, y, w, h] of [
    [0, 0.6, 0.9, 0.055],
    [0, -0.6, 0.9, 0.055],
    [0.425, 0, 0.055, 1.2],
    [-0.425, 0, 0.055, 1.2]
  ])
    soft(g, M.trim, fx + x, fy + y, NEAR - 0.032, w, h, 0.032, 0.006)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) bolt(g, M.rust, fx + a * 0.425, fy + b * 0.6, NEAR - 0.05, 0.008, 'z')
  const map = lineMap()
  const paper = new T.MeshStandardMaterial({ map, roughness: 0.86, alphaTest: 0.5, side: T.DoubleSide })
  const p = sheet(
    g,
    paper,
    22,
    28,
    (u, v) => {
      const lift = Math.max(0, u - 0.45) * Math.max(0, 0.7 - v)
      return [
        fx + 0.39 - u * 0.78,
        fy - 0.56 + v * 1.12 - 0.05 * lift,
        NEAR - 0.024 - 0.42 * lift * lift - 0.003 * (1 + Math.sin(u * 9 + v * 13))
      ]
    },
    { uv: (u, v) => [u, v] }
  )
  p.name = 'Line map'
  const cx = -2.28,
    cy = 1.62
  soft(g, M.fixture, cx, cy, NEAR - 0.09, 0.46, 0.66, 0.18, 0.012)
  plate(g, M.fixture, cx + 0.006, cy - 0.004, NEAR - 0.192, 0.43, 0.62, 0.012, { r: 0.012, ry: 0.0 })
  for (const y of [-0.22, 0.22]) cyl(g, M.rust, cx + 0.222, cy + y, NEAR - 0.19, 0.009, 0.075, 0.009, 12)
  cyl(g, M.chrome, cx - 0.165, cy, NEAR - 0.204, 0.018, 0.016, 0.018, 20).rotation.x = PI / 2
  soft(g, M.chrome, cx - 0.165, cy - 0.02, NEAR - 0.216, 0.011, 0.062, 0.01, 0.003)
  for (let k = 0; k < 5; k++)
    soft(g, M.black, cx + 0.03, cy - 0.22 + k * 0.018, NEAR - 0.1985, 0.2, 0.006, 0.003, 0.001)
  for (const [dx, r, bend] of [
    [-0.13, 0.0165, 0.02],
    [0, 0.021, -0.01],
    [0.12, 0.0135, 0.03]
  ]) {
    curve(
      g,
      M.pipe,
      [
        [cx + dx, cy + 0.32, NEAR - 0.07],
        [cx + dx, cy + 0.9, NEAR - 0.05],
        [cx + dx + bend, 3.2, NEAR - 0.04],
        [cx + dx + bend, CEIL, NEAR - 0.04]
      ],
      r,
      40,
      12
    )
    cyl(g, M.rust, cx + dx, cy + 0.345, NEAR - 0.07, r * 1.7, 0.04, r * 1.7, 6)
    for (const y of [2.5, 3.35]) {
      soft(g, M.rust, cx + dx + bend * 0.6, y, NEAR - 0.012, r * 5, 0.024, 0.005, 0.002)
      lathe(
        g,
        M.rust,
        [
          [r * 1.02, -0.012],
          [r * 1.25, -0.012],
          [r * 1.25, 0.012],
          [r * 1.02, 0.012]
        ],
        cx + dx + bend * (y > 3 ? 1 : 0.4),
        y,
        NEAR - 0.045,
        16
      )
    }
  }
  const s = A.object('Exit sign', 'Fittings', (GATE.x0 + GATE.x1) / 2, 3.3, NEAR - 0.09).body
  s.rotation.y = PI
  s.rotation.z = -0.022
  plate(s, M.black, 0, 0, 0, 1.9, 0.34, 0.02, { r: 0.01 })
  const face = mesh(
    s,
    new T.PlaneGeometry(1.88, 0.32),
    signFace(A, 'Exit to street', 1.88, 0.32, 912, true),
    0,
    0,
    0.0115
  )
  face.castShadow = false
  for (const q of [-0.86, 0.86]) {
    for (const y of [-0.12, 0.12]) bolt(s, M.rust, q, y, 0.013, 0.01, 'z')
    box(s, M.rust, q * 0.8, 0, -0.045, 0.035, 0.3, 0.07)
  }
  batch(s)
}

export function gate(A, near) {
  shutter(near, A.mat)
  fittings(A, near)
}

const ribbon = (points, widths) => {
  const c = new T.CatmullRomCurve3(points.map(([x, y]) => new T.Vector3(x, y, 0))),
    n = points.length * 7,
    a = [],
    b = []
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = c.getPoint(t),
      d = c.getTangent(t),
      k = t * (widths.length - 1),
      j = Math.min(widths.length - 2, Math.floor(k)),
      w = widths[j] + (widths[j + 1] - widths[j]) * (k - j)
    a.push(new T.Vector2(p.x - d.y * w, p.y + d.x * w))
    b.unshift(new T.Vector2(p.x + d.y * w, p.y - d.x * w))
  }
  return new T.Shape([...a, ...b])
}

export function slatWood(A, wood) {
  const m = coated(A, 'bench-slat', {
    head: 'uniform sampler2D woodMap,woodN;',
    body: `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  float id=floor(wlQ.y+.5),v=wlQ.y-id,own=th(vec2(id,3.7)),two=th(vec2(id,9.1));
  vec2 q=vec2(v+own*7.,wlQ.x*.55+two*9.),dx=vec2(gx.y,gx.x*.55),dy=vec2(gy.y,gy.x*.55);
  vec4 w=textureGrad(woodMap,q,dx,dy);vec3 wn=textureGrad(woodN,q,dx,dy).xyz*2.-1.;
  vec2 s=vec2(wlQ.x*.5+own*5.,v*2.+two*3.);
  vec4 a=peelAt(s,.9),b=peelAt(s,2.7);
  float edge=smoothstep(.026,.042,abs(v)),rub=exp(-pow((wlQ.x-.4*(own-.5))/.62,2.));
  float loss=a.r*.5+b.r*.3+.35*(b.a-.5)+.16*edge+.10*rub+.10*(w.a-.4)-.02,bare=smoothstep(.560,.580,loss),thin=smoothstep(.40,.56,loss)*(1.-bare);
  vec3 lacquer=mix(vec3(.040,.017,.008),vec3(.090,.040,.017),clamp(w.a*1.1,0.,1.))*(.8+.4*own);
  vec3 grey=mix(vec3(.060,.050,.038),vec3(.205,.178,.140),clamp(dot(w.rgb,vec3(.33))*3.2,0.,1.))*(.75+.5*two);
  col=mix(lacquer,mix(lacquer,grey,.45),thin);col=mix(col,grey,bare);
  float split=smoothstep(.0016,.0004,abs(v-.012*sin(wlQ.x*2.3+id)-.006*(b.r-.5)+.01*(two-.5)))*step(.55,two)*smoothstep(.25,.75,abs(wlQ.x));
  col*=1.-.85*split;
  col=mix(col,vec3(.055,.046,.034),smoothstep(.52,.70,a.g)*.45);
  col=mix(col,vec3(.34,.33,.29)*(.6+.7*b.a),smoothstep(.80,.93,b.b)*step(.7,own)*.55);
  rr=mix(mix(.30,.55,thin),.86,bare);
  nt=vec3(wn.y,wn.x,wn.z);nt.xy*=mix(.35,1.1,bare);
  diffuseColor.rgb*=col;`
  })
  return patch(m, 'slat-map', s =>
    Object.assign(s.uniforms, { woodMap: { value: wood.map }, woodN: { value: wood.normalMap } })
  )
}

const legs = [
    ribbon(
      [
        [-0.165, 0.412],
        [-0.215, 0.32],
        [-0.165, 0.17],
        [-0.17, 0.08],
        [-0.235, 0.012]
      ],
      [0.017, 0.015, 0.013, 0.013, 0.018]
    ),
    ribbon(
      [
        [0.265, 0.012],
        [0.185, 0.1],
        [0.155, 0.25],
        [0.155, 0.41],
        [0.2, 0.62],
        [0.262, 0.85]
      ],
      [0.018, 0.014, 0.013, 0.016, 0.013, 0.011]
    ),
    ribbon(
      [
        [-0.19, 0.408],
        [-0.05, 0.394],
        [0.07, 0.396],
        [0.165, 0.41]
      ],
      [0.012, 0.014, 0.014, 0.013]
    ),
    ribbon(
      [
        [-0.17, 0.15],
        [-0.08, 0.235],
        [0.06, 0.25],
        [0.17, 0.17]
      ],
      [0.009, 0.009, 0.009, 0.009]
    )
  ],
  arm = [
    ribbon(
      [
        [-0.185, 0.42],
        [-0.235, 0.52],
        [-0.215, 0.615],
        [-0.12, 0.655],
        [0.03, 0.645],
        [0.205, 0.66]
      ],
      [0.011, 0.012, 0.015, 0.017, 0.015, 0.011]
    ),
    ribbon(
      [
        [-0.215, 0.6],
        [-0.262, 0.592],
        [-0.262, 0.545],
        [-0.232, 0.55]
      ],
      [0.01, 0.009, 0.008, 0.006]
    )
  ]

export function ironBench(g, M, seed = 1, { seat = -1, back = -1, loose = -1 } = {}) {
  const r = rng(8831 + seed)
  let id = seed * 10
  const slat = (y, z, w, h, tilt, roll = 0, slide = 0) => {
    const o = soft(g, M.slat, slide, y, z, 1.74, h, w, 0.007)
    o.geometry = metresUV(o.geometry.clone())
    const uv = o.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setY(i, Math.max(-0.049, Math.min(0.049, uv.getY(i))) + id)
    id++
    o.rotation.x = tilt
    o.rotation.z = roll
    return o
  }
  for (const q of [-0.72, 0, 0.72]) {
    for (const s of q ? [...legs, ...arm] : legs)
      solid(g, M.darkGreen, s, q, 0, 0, 0.034, { ry: PI / 2, edge: 0.004 })
    for (const e of [0.235, -0.265]) {
      soft(g, M.darkGreen, q, 0.007, e, 0.075, 0.014, 0.085, 0.005)
      bolt(g, M.rust, q + 0.024, 0.016, e + 0.02, 0.008)
    }
    for (let k = 0; k < 4; k++)
      if (k !== seat) cyl(g, M.rust, q, 0.4525, -0.15 + k * 0.1, 0.0085, 0.004, 0.0085, 14)
  }
  for (let k = 0; k < 4; k++)
    if (k !== seat)
      slat(
        0.4355 - 0.004 * (k === 1 || k === 2 ? 1 : 0),
        -0.15 + k * 0.1,
        0.086,
        0.032,
        0,
        0,
        (r() - 0.5) * 0.03
      ).rotation.y = (r() - 0.5) * 0.012
  for (let k = 0; k < 3; k++)
    if (k !== back) slat(0.58 + k * 0.115, -0.176 - k * 0.029, 0.028, 0.092, -0.24, k === loose ? 0.13 : 0)
  batch(g, 300 + seed * 7)
}

export function benches(A) {
  for (const [i, [x, z, ry, tilt, broken]] of [
    [-5.9, 7.8, PI / 2, 0, {}],
    [-5.75, -5.9, PI / 2 + 0.12, 0, { seat: 2, loose: 2 }],
    [-5.2, -15.6, 0.7, 0.2, { back: 1 }]
  ].entries()) {
    const g = A.object('Bench ' + (i + 1), 'Fittings', x, 0, z, ry).body
    g.rotation.x = tilt
    ironBench(g, A.mat, i, broken)
    const c = Math.abs(Math.cos(ry)),
      s = Math.abs(Math.sin(ry))
    block(
      x - 0.86 * c - 0.24 * s,
      x + 0.86 * c + 0.24 * s,
      0,
      0.45,
      z - 0.86 * s - 0.24 * c,
      z + 0.86 * s + 0.24 * c,
      'wood'
    )
  }
}
