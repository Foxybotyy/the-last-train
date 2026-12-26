import * as T from 'three'
import { curve, mesh, box, rng } from '../engine/model.js'
import { sheet } from '../engine/shape.js'
import { FINE } from '../engine/layers.js'
import { coated } from './linings.js'

const { PI, sin, cos, max, min, floor, abs } = Math

export function tatterPaint(A) {
  const m = coated(A, 'tatter', {
    settings: { side: T.DoubleSide },
    body: `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec4 a=peelAt(wlQ+wlAt.zy*.37,.9),b=peelAt(wlQ*1.7+wlAt.xz,3.1),K=crackAt(wlQ*2.1+wlAt.zx*.3);
  float edgeW=smoothstep(.42,.62,b.a*.5+a.g*.5);
  vec3 face=mix(vec3(.30,.262,.172),vec3(.43,.385,.27),a.r)*(.66+.5*b.r);
  face=mix(face,vec3(.135,.092,.050)*(.6+.8*K.a),edgeW*.55);
  vec3 back=mix(vec3(.190,.130,.078),vec3(.085,.052,.030),smoothstep(.40,.62,a.g))*(.55+.8*b.a);
  col=gl_FrontFacing?face:back;
  rr=gl_FrontFacing?.50:.92;nt=grainAt(wlQ*2.).xyz*2.-1.;nt=vec3(nt.xy*.7,1.);
  diffuseColor.rgb*=col;`
  })
  return m
}

const kinds = [0.8, 1.6, 2.9, 4.4]
let shapes

const flakes = () =>
  (shapes ??= kinds.map((bend, k) => {
    const q = rng(177 + k * 5),
      ragged = Array.from({ length: 13 }, () => 0.62 + 0.55 * q()),
      edge = Array.from({ length: 11 }, () => 0.8 + 0.2 * q()),
      o = sheet(
        new T.Group(),
        new T.MeshBasicMaterial(),
        10,
        12,
        (u, v) => {
          const w = (u - 0.5) * ragged[floor(v * 12 + 0.5)] * (1 - 0.35 * v * v),
            tip = v * edge[floor(u * 10 + 0.5)],
            R = 1 / bend,
            a = tip * bend * (1 + 0.5 * (u - 0.5))
          return [w, -R * (1 - cos(a)) - 0.02 * v * sin(u * 9 + k), R * sin(a)]
        },
        { uv: (u, v) => [u * 0.12, v * 0.12] }
      )
    return o.geometry
  }))

export function tatters(A, g, { half, IN, EAVE, PEAK, wins, doors, ww, wh, wy, dw, dh, seed, top, plain }) {
  const M = A.mat,
    r = rng(9100 + seed * 31),
    few = A.small ? 0.35 : 1,
    N = 700,
    sets = flakes().map(q => new T.InstancedMesh(q, M.tatter, N)),
    used = kinds.map(() => 0),
    tint = new T.Color(),
    X = new T.Vector3(),
    Y = new T.Vector3(),
    Z = new T.Vector3(),
    S = new T.Vector3(),
    m4 = new T.Matrix4()
  const put = (x, y, z, n, grow, size, long, k = floor(r() * kinds.length)) => {
    if (used[k] >= N) return
    Y.set(-n[0], -n[1], -n[2])
    Z.set(...grow)
      .addScaledVector(Y, -Y.dot(Z))
      .normalize()
    X.crossVectors(Y, Z)
    m4.makeBasis(X, Y, Z)
      .scale(S.set(size, size * long, size * long))
      .setPosition(x + n[0] * 0.0006, y + n[1] * 0.0006, z + n[2] * 0.0006)
    sets[k].setMatrixAt(used[k], m4)
    const t = 0.62 + 0.5 * r()
    sets[k].setColorAt(used[k]++, tint.setRGB(t, t * (0.95 + 0.06 * r()), t * (0.88 + 0.12 * r())))
  }
  const ends = half - 0.1,
    clear = z => !doors.some(d => abs(d - z) < dw / 2 + 0.06) && abs(z) < ends - 0.04
  for (const s of [-1, 1]) {
    const n = [-s, 0, 0],
      x = s * (IN - 0.0005),
      down = () => [0, -1, (r() - 0.5) * 1.5]
    for (const w of wins) {
      const z0 = -s * w
      for (let c = 0; c < 5 * few + 1; c++) {
        const side = r() < 0.5 ? -1 : 1,
          low = true,
          cz = z0 + side * (low ? r() * (ww / 2) : ww / 2 + 0.12 + 0.05 * r()),
          cy = low ? wy - wh / 2 - 0.13 - 0.05 * r() : wy + (r() - 0.6) * wh
        for (let i = 0; i < 9; i++) {
          const z = cz + (r() - 0.5) * 0.16,
            y = cy + (r() - 0.5) * 0.14
          if (clear(-s * z)) put(x, y, z, n, down(), 0.014 + 0.03 * r() ** 2, 0.8 + 0.9 * r(), floor(r() * 2))
        }
      }
    }
  }
  for (let c = 0; c < 62 * few; c++) {
    const s = r() < 0.5 ? -1 : 1,
      cx = 0.52 + r() * 0.32,
      cz = (r() - 0.5) * 2 * ends,
      many = 4 + floor(r() * 9),
      big = r() < 0.3
    for (let i = 0; i < many; i++) {
      const x = min(0.86, max(0.5, cx + (r() - 0.5) * 0.2)),
        z = min(ends, max(-ends, cz + (r() - 0.5) * 0.36))
      put(
        s * x,
        top(x),
        z,
        [0, -1, 0],
        [r() - 0.5, 0, r() - 0.5],
        (big ? 0.05 : 0.016) + (big ? 0.09 : 0.05) * r() ** 2,
        0.8 + 1.1 * r()
      )
    }
  }
  sets.forEach((m, k) => {
    m.count = used[k]
    m.name = 'Curling paint'
    m.receiveShadow = true
    m.castShadow = false
    m.frustumCulled = false
    m.layers.set(FINE)
    m.userData.articulated = true
    g.add(m)
  })
  if (plain) return
  const wire = (x, y, z, l, k, thick = 0.0034) => {
    const a = r() * 7,
      w = 0.05 + 0.09 * r(),
      pts = [[x, y + 0.03, z]]
    for (let i = 1; i <= 7; i++) {
      const t = i / 7
      pts.push([
        x + w * k * sin(t * 2.6) * cos(a),
        y - l * sin(t * 1.9) * 1.05,
        z + w * sin(t * 2.6) * sin(a) * k
      ])
    }
    curve(g, M.cable, pts, thick, 48, 7)
    const e = pts[7],
      q = pts[6]
    curve(
      g,
      M.trim,
      [e, [e[0] + (e[0] - q[0]) * 0.35, e[1] + (e[1] - q[1]) * 0.35, e[2] + (e[2] - q[2]) * 0.35]],
      thick * 0.45,
      2,
      5
    )
  }
  for (let k = 0; k < 6; k++) {
    const s = k % 2 ? -1 : 1,
      z = -ends + 1.3 + (k * (2 * ends - 2.4)) / 5.4 + (r() - 0.5) * 0.7,
      long = 0.42 + 0.42 * r(),
      dir = r() < 0.5 ? -1 : 1,
      fall = 0.95 + 0.5 * r(),
      ragged = Array.from({ length: 9 }, () => 0.82 + 0.18 * r()),
      twist = (r() - 0.5) * 0.5
    const hole = sheet(
      g,
      M.black,
      14,
      14,
      (u, v) => {
        const a = u * 2 * PI,
          q = v * (0.86 + 0.14 * sin(a * 3 + k) + 0.06 * sin(a * 7 + k * 2)),
          px = 0.68 + 0.165 * cos(a) * q,
          pz = z + dir * long * 0.5 + long * 0.52 * sin(a) * q
        return [s * px, top(px) - 0.0014, pz]
      },
      { closed: true }
    )
    hole.castShadow = false
    hole.material = M.hollow
    sheet(
      g,
      M.tatter,
      8,
      18,
      (u, v) => {
        const l = long * ragged[floor(u * 8 + 0.5)],
          px = 0.52 + 0.32 * u + 0.006 * sin(v * 4 + u * 3)
        let y = 0,
          w = 0
        for (let i = 0; i < 24; i++) {
          const t = ((i + 0.5) / 24) * v,
            a = fall * (1 + twist * (u - 0.5)) * (1 - Math.exp(-t * 7)) - 0.35 * t * t
          y += (sin(a) * l * v) / 24
          w += (cos(a) * l * v) / 24
        }
        return [s * px, top(px) - 0.004 - y - 0.012 * sin(u * PI) * v, z + dir * w]
      },
      { uv: (u, v) => [u * 0.32, v * long] }
    )
    for (let j = 0; j < 2 + 3 * r(); j++)
      wire(
        s * (0.6 + 0.16 * r()),
        PEAK - 0.07,
        z + dir * long * (0.66 + 0.26 * r()),
        0.12 + 0.34 * r() ** 1.4,
        r() < 0.5 ? -1 : 1,
        0.0024 + 0.0024 * r()
      )
  }
  for (let k = 0; k < 6; k++)
    wire(
      (r() < 0.5 ? -1 : 1) * 0.39,
      PEAK - 0.02,
      (r() - 0.5) * 2 * (ends - 1),
      0.14 + 0.3 * r(),
      r() < 0.5 ? -1 : 1
    )
}
