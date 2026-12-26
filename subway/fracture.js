import * as T from 'three'
import { rng } from '../engine/model.js'

const { cos, sin, hypot, abs, min, max, PI, floor } = Math

function roughen(a, b, r, levels, amount) {
  let pts = [a, b]
  for (let n = 0; n < levels; n++) {
    const out = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1],
        q = pts[i],
        x = q[0] - p[0],
        y = q[1] - p[1],
        t = 0.32 + 0.36 * r(),
        o = (r() + r() - 1) * amount
      out.push([p[0] + x * t - y * o, p[1] + y * t + x * o], q)
    }
    pts = out
    amount *= 0.92
  }
  return pts
}

function path(r, x, y, turn, length, wide, out, depth = 0) {
  const spine = [[x, y]]
  let a = turn,
    left = length
  while (left > 0) {
    const l = min(left, 0.05 + 0.15 * r() ** 1.5)
    const kink = (r() - 0.5) * (r() < 0.3 ? 1.9 : 0.7)
    a = turn + (a - turn) * 0.55 + kink
    const p = spine.at(-1)
    spine.push([p[0] + cos(a) * l, p[1] + sin(a) * l])
    left -= l
  }
  const all = []
  for (let i = 1; i < spine.length; i++) {
    const s = roughen(spine[i - 1], spine[i], r, 4, 0.34)
    all.push(...(i > 1 ? s.slice(1) : s))
  }
  let run = 0,
    swell = 0.7
  const n = all.length
  for (let i = 1; i < n; i++) {
    const t = i / n
    if (i % 5 === 0) swell += (0.35 + 1.25 * r() ** 2 - swell) * 0.6
    const taper = min(1, (1 - t) * 2.4) * (depth ? 1 : min(1, t * 6)),
      w = wide * taper * swell
    out.push([all[i - 1], all[i], run, w])
    run = w
    if (depth < 2 && i > 6 && i < n - 8 && r() < (depth ? 0.012 : 0.026)) {
      const q = all[min(n - 1, i + 3)],
        o = all[i - 3],
        way = Math.atan2(q[1] - o[1], q[0] - o[0]) + (r() < 0.5 ? -1 : 1) * (0.45 + 0.75 * r())
      path(r, ...all[i], way, length * (0.12 + 0.3 * r()), max(0.00012, w * 0.62), out, depth + 1)
    }
  }
}

export function crackPaths(r, target, metres = 3) {
  const q = rng(2207),
    list = []
  for (let i = 0; i < 7; i++)
    path(q, q() * metres, q() * metres, q() * 2 * PI, 0.9 + 1.6 * q(), 0.0004 + 0.0011 * q() ** 1.6, list)
  for (let i = 0; i < 13; i++)
    path(q, q() * metres, q() * metres, q() * 2 * PI, 0.18 + 0.5 * q(), 0.00016 + 0.00022 * q(), list, 1)
  const M = 0.021,
    ends = [],
    wide = [],
    at = [],
    index = []
  let n = 0
  for (const [a, b, w0, w1] of list) {
    const l = hypot(b[0] - a[0], b[1] - a[1]) || 1e-6,
      ux = (b[0] - a[0]) / l,
      uy = (b[1] - a[1]) / l,
      lx = min(a[0], b[0]) - M,
      hx = max(a[0], b[0]) + M,
      ly = min(a[1], b[1]) - M,
      hy = max(a[1], b[1]) + M
    for (let i = floor(lx / metres); i <= floor(hx / metres); i++)
      for (let j = floor(ly / metres); j <= floor(hy / metres); j++) {
        const ox = -i * metres,
          oy = -j * metres
        for (const [s, t] of [
          [-M, -M],
          [l + M, -M],
          [l + M, M],
          [-M, M]
        ]) {
          at.push(a[0] + ox + ux * s - uy * t, a[1] + oy + uy * s + ux * t, 0)
          ends.push(s, t, l)
          wide.push(w0, w1)
        }
        index.push(n, n + 1, n + 2, n, n + 2, n + 3)
        n += 4
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('ends', new T.Float32BufferAttribute(ends, 3))
  g.setAttribute('wide', new T.Float32BufferAttribute(wide, 2))
  g.setIndex(index)
  const m = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    transparent: true,
    blending: T.CustomBlending,
    blendEquation: T.MinEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    uniforms: { metres: { value: metres } },
    vertexShader: `attribute vec3 ends;attribute vec2 wide;varying vec3 e;varying vec2 w;uniform float metres;
  void main(){e=ends;w=wide;gl_Position=vec4(position.xy/metres*2.-1.,0.,1.);}`,
    fragmentShader: `varying vec3 e;varying vec2 w;
  void main(){
    float x=clamp(e.x,0.,e.z),d=length(vec2(e.x-x,e.y))-mix(w.x,w.y,x/e.z);
    gl_FragColor=vec4(clamp((d+.002)/.022,0.,1.),1.,1.,1.);
  }`
  })
  const scene = new T.Scene(),
    o = new T.Mesh(g, m),
    before = r.getRenderTarget(),
    auto = r.autoClear
  o.frustumCulled = false
  scene.add(o)
  r.autoClear = false
  r.setRenderTarget(target)
  r.render(scene, new T.Camera())
  r.setRenderTarget(before)
  r.autoClear = auto
  g.dispose()
  m.dispose()
}

export function tileBreaks(cols, rows, { seed = 4117, amount = 1, weak = () => 0.5 } = {}) {
  const r = rng(seed),
    data = new Float32Array(cols * rows * 3 * 4).fill(-1),
    has = new Uint8Array(cols * rows)
  const put = (i, j, a, b) => {
    if (i < 0 || j < 0 || i >= cols || j >= rows) return false
    const k = j * cols + i
    if (has[k] > 1) return false
    data.set([...a, ...b], ((j + has[k] * rows) * cols + i) * 4)
    has[k]++
    return true
  }
  const run = (x, y, turn, length, depth) => {
    let i = floor(x),
      j = floor(y),
      px = x - i,
      py = y - j,
      a = turn
    for (let n = 0; n < length; n++) {
      a = turn + (a - turn) * 0.5 + (r() - 0.5) * 0.9
      const c = cos(a) || 1e-6,
        s = sin(a) || 1e-6,
        tx = c > 0 ? (1 - px) / c : -px / c,
        ty = s > 0 ? (1 - py) / s : -py / s,
        t = max(0.02, min(tx, ty)),
        qx = min(1, max(0, px + c * t)),
        qy = min(1, max(0, py + s * t))
      if (hypot(qx - px, qy - py) > 0.12 && !(r() < 0.12)) if (!put(i, j, [px, py], [qx, qy])) return
      if (!depth && n > 1 && r() < 0.16)
        run(
          i + px + (qx - px) * 0.5,
          j + py + (qy - py) * 0.5,
          a + (r() < 0.5 ? -1 : 1) * (0.7 + 0.5 * r()),
          1 + r() * 4,
          1
        )
      const jump = r() < 0.45 ? (r() - 0.5) * 0.22 : 0
      if (tx < ty) {
        i += c > 0 ? 1 : -1
        px = c > 0 ? 0 : 1
        py = min(0.97, max(0.03, qy + jump))
      } else {
        j += s > 0 ? 1 : -1
        py = s > 0 ? 0 : 1
        px = min(0.97, max(0.03, qx + jump))
      }
      if (i < 0 || j < 0 || i >= cols || j >= rows) return
    }
  }
  const tiles = cols * rows * amount
  for (let n = 0; n < tiles * 0.0065; n++) {
    let x = 0,
      y = 0
    for (let k = 0; k < 6; k++) {
      x = r() * cols
      y = r() * rows
      if (r() < weak(x, y)) break
    }
    const steep = (r() < 0.5 ? 1 : -1) * (0.55 + 0.75 * r())
    run(x, y, steep + (r() < 0.5 ? PI : 0), 3 + 11 * r() ** 1.6, 0)
  }
  for (let n = 0; n < tiles * 0.022; n++) {
    const i = floor(r() * cols),
      j = floor(r() * rows),
      u = 0.14 + 0.42 * r() ** 1.4,
      v = 0.14 + 0.42 * r() ** 1.4,
      l = r() < 0.5,
      d = r() < 0.5
    put(i, j, l ? [0, d ? v : 1 - v] : [1, d ? v : 1 - v], [l ? u : 1 - u, d ? 0 : 1])
  }
  const map = new T.DataTexture(data, cols, rows * 3, T.RGBAFormat, T.FloatType)
  map.magFilter = map.minFilter = T.NearestFilter
  map.needsUpdate = true
  const from = cols * rows * 8
  return {
    map,
    has,
    show(tiles) {
      for (let i = 0; i < tiles.length; i++) data[from + i] = tiles[i] / 255
      map.needsUpdate = true
    }
  }
}
