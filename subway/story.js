import * as T from 'three'
import { prying } from './prying.js'
import { stock } from './rubble.js'
import { TRAINX } from './layout.js'

const { smoothstep: smooth, lerp, clamp } = T.MathUtils
const { sin, cos, exp, max, min, PI } = Math

export const LENGTH = 51

export const TIMES = {
  touch: 5.0,
  wake: 9.4,
  window: 17,
  wrong: 23,
  doors: 28.2,
  slip: 31.5,
  brace: 33.4,
  wedge: 36.9,
  through: 40.1,
  fireball: 41.9,
  trip: 43.6,
  pour: 45.2,
  suck: 49.1,
  blast: 50.05,
  black: 50.93
}

const OUT = TRAINX + 1.36,
  PANE = TRAINX + 1.348 + 0.003,
  DOOR = 3.2

export const KEYS = [
  [0.0, -4.7, 1.64, 12.3, -5.6, 1.35, -8, 62, 0],
  [1.4, -4.72, 1.64, 12.2, -5.6, 1.3, -8, 62, 0],
  [2.6, -5.0, 1.64, 11.1, -5.45, 0.8, 6, 62, 0],
  [3.4, -5.35, 1.6, 10.3, -5.6, 0, 9.72, 62, 0.01],
  [3.9, -5.6, 1.6, 9.8, -5.85, 0, 9.2, 62, 0.01],
  [4.7, -6.05, 1.63, 9.2, -7.0, 0.8, 7.2, 62, 0],
  [5.5, -6.45, 1.63, 8.7, -7.5, 1.12, 7.4, 60, 0.02],
  [6.4, -6.9, 1.63, 8.1, -7.6, 1.1, 6.9, 60, 0.02],
  [7.7, -7.05, 1.62, 7.12, -7.6, 1.12, 6.0, 60, 0.015],
  [8.6, -7.07, 1.61, 6.82, -7.55, 1.14, 5.9, 60, 0.01],
  [9.3, -7.05, 1.62, 6.74, -7.5, 1.2, 5.6, 60, 0],
  [10.0, -6.85, 1.63, 6.55, -7.45, 1.35, -9, 60, 0],
  [11.4, -6.7, 1.63, 6.45, -7.6, 1.4, -16, 50, 0],
  [12.9, -6.62, 1.63, 6.45, -7.6, 1.4, -14, 48, 0],
  [14.2, -6.45, 1.63, 6.5, -7.7, 1.4, 0, 58, 0],
  [15.6, -6.3, 1.62, 6.6, -8.5, 1.4, 5.9, 60, 0],
  [17.2, -6.6, 1.55, 6.6, -8.5, 1.36, 6.5, 57, 0],
  [18.6, -6.95, 1.38, 6.57, -8.5, 1.31, 6.55, 57, 0],
  [20.0, -7.13, 1.33, 6.55, -8.5, 1.3, 6.5, 60, 0.0],
  [21.2, -7.16, 1.32, 6.55, -8.5, 1.3, 6.5, 59, 0.14],
  [22.3, -7.13, 1.32, 6.55, -8.5, 1.3, 6.48, 59, 0.12],
  [23.0, -6.75, 1.46, 6.4, -8.3, 1.4, 4.4, 50, 0.02],
  [23.9, -6.0, 1.63, 5.9, -4.4, 1.2, -20, 60, -0.02],
  [25.4, -5.85, 1.63, 5.4, -4.0, 0.95, -20, 55, 0],
  [26.8, -5.95, 1.63, 5.15, -4.4, 1.2, -20, 56, 0.01],
  [27.5, -6.3, 1.63, 4.4, -7.6, 1.3, 1.6, 64, 0.02],
  [28.3, -6.94, 1.61, 3.24, -7.75, 1.3, 3.2, 66, 0],
  [29.1, -7.1, 1.57, 3.2, -7.6, 1.24, 3.2, 66, 0],
  [30.4, -7.1, 1.55, 3.2, -7.6, 1.22, 3.2, 65, 0.03],
  [31.45, -7.06, 1.54, 3.2, -7.6, 1.2, 3.2, 65, -0.03],
  [31.75, -6.62, 1.58, 3.26, -8.2, 1.3, 3.2, 66, 0.05],
  [32.5, -6.46, 1.6, 3.2, -4.8, 1.2, -16, 62, -0.03],
  [33.2, -6.6, 1.6, 3.15, -5.2, 1.2, -16, 60, 0],
  [33.9, -7.1, 1.57, 3.18, -7.62, 1.2, 3.22, 67, 0.05],
  [34.75, -7.15, 1.57, 3.18, -7.62, 1.16, 3.24, 67, 0.06],
  [35.15, -7.17, 1.57, 3.17, -7.57, 1.07, 3.16, 69, 0.08],
  [35.8, -7.18, 1.57, 3.16, -7.61, 1.12, 3.24, 68, 0.09],
  [36.6, -7.18, 1.57, 3.16, -7.7, 1.14, 3.26, 68, 0.05],
  [37.4, -7.22, 1.58, 3.24, -7.62, 1.3, 2.4, 68, -0.03],
  [38.2, -7.34, 1.57, 3.13, -7.5, 1.3, 2.45, 69, -0.05],
  [38.75, -7.36, 1.57, 3.12, -6.3, 1.3, -6, 68, -0.03],
  [39.25, -7.38, 1.57, 3.07, -7.6, 1.26, 2.3, 69, 0.03],
  [39.95, -7.5, 1.54, 3.02, -8.3, 1.15, 2.2, 69, 0.06],
  [40.5, -8.35, 1.22, 3.35, -9.8, 0.55, 3.9, 70, 0.16],
  [41.0, -8.8, 1.3, 3.75, -8.9, 0.9, 7.5, 69, 0.05],
  [41.7, -9.02, 1.58, 4.7, -8.9, 1.2, 12, 68, 0],
  [42.3, -9.05, 1.6, 6.0, -8.4, 1.25, 12, 68, 0.02],
  [42.9, -9.08, 1.58, 7.3, -8.9, 0.95, 13, 68, -0.02],
  [43.5, -9.1, 1.45, 8.45, -8.95, 0.6, 12, 69, 0.03],
  [43.95, -9.1, 0.8, 9.0, -9.0, 0.0, 10.4, 70, 0.2],
  [44.3, -9.1, 0.45, 9.12, -8.9, 0.02, 10.0, 70, 0.32],
  [44.9, -9.12, 0.58, 9.1, -7.6, 0.5, 9.0, 70, 0.14],
  [45.5, -9.14, 0.74, 9.05, -8.35, 0.9, 3.2, 68, 0.02],
  [46.6, -9.16, 0.77, 9.1, -8.45, 0.98, 3.2, 66, 0],
  [48.2, -9.18, 0.75, 9.3, -8.6, 1.15, 3.2, 68, -0.03],
  [49.1, -9.2, 0.72, 9.45, -8.62, 1.18, 3.2, 69, 0.02],
  [49.6, -9.18, 0.76, 9.46, -8.5, 1.12, 3.2, 64, -0.01],
  [50.05, -9.17, 0.77, 9.47, -8.45, 1.12, 3.2, 62, -0.02],
  [50.22, -9.18, 0.75, 9.55, -8.45, 1.2, 3.2, 66, 0.05],
  [50.5, -9.22, 0.66, 9.8, -8.6, 1.45, 3.2, 72, 0.16],
  [51.2, -9.26, 0.56, 9.98, -8.8, 1.8, 3.2, 76, 0.3]
]

const span = (t, a, b, c, d) => smooth(t, a, b) * (1 - smooth(t, c, d))
const blend = (a, b, k) => a.map((v, i) => lerp(v, b[i], k))

export function story(A, F) {
  const S = A.person.S,
    me = A.person,
    power = [0, 0, 0],
    clunk = [-9, -9, -9]
  const news = stock(A).news,
    sheets = [0, 1, 2, 0].map((k, i) => {
      const m = new T.Mesh(
        news.shapes[k % news.shapes.length].near
          ?? news.shapes[k % news.shapes.length].geo
          ?? news.shapes[k % news.shapes.length],
        news.mat
      )
      m.visible = false
      m.name = 'Blown paper ' + (i + 1)
      A.scene.add(m)
      return m
    })
  const doors = A.doors.filter(d => Math.abs(d.z - DOOR) < 0.5)
  const at = new T.Vector3(),
    v = new T.Vector3()
  let clock = 0,
    breathPhase = 0,
    snapped = 0,
    focus = 0

  const effort = t => {
    const a = span(t, 28.9, 29.5, 31.35, 31.5),
      b = span(t, 34.0, 34.7, 36.5, 36.9),
      c = span(t, 37.5, 37.9, 38.6, 38.8) + span(t, 39.1, 39.35, 39.75, 40.0)
    return max(a, b, c)
  }
  const rate = t =>
    t < 28 ? lerp(1.55, 2.6, smooth(t, 22, 27)) : t < 40 ? 4.2 : t < 49.3 ? 6.6 : t < 50.05 ? 1.2 : 7.5
  const depth = t =>
    t < 9 ? 1 : t < 22 ? 1.2 : t < 40 ? 2.2 : t < 44 ? 2.6 : t < 49.3 ? 3.3 : t < 50.05 ? 0.5 : 3.6

  const HEAVES = [
    [29.2, 29.75, 0.045, 1],
    [29.95, 30.5, 0.045, 1],
    [30.7, 31.2, 0.025, 1],
    [34.1, 34.65, 0.13, 2],
    [35.3, 35.85, 0.1, 2],
    [36.05, 36.55, 0.08, 2],
    [37.75, 38.45, 0.2, 2],
    [39.2, 39.85, 0.36, 2]
  ]
  const heave = t => HEAVES.reduce((s, [a, b]) => s + span(t, a - 0.2, a + 0.08, b - 0.12, b + 0.3), 0)
  const travel = (t, go) =>
    HEAVES.reduce(
      (s, [a, b, by, n]) =>
        n === go ? s + by * smooth(t, a, b) - 0.12 * by * span(t, b, b + 0.1, b + 0.15, b + 0.5) : s,
      0
    )
  const gap = t => {
    if (t < 28.9) return 0
    if (t < 31.42)
      return (
        0.012 * smooth(t, 28.95, 29.15) + travel(t, 1) + 0.004 * sin(t * 57) * effort(t) * smooth(t, 29.2, 30)
      )
    if (t < 33.8) return 0.127 * clamp(1 - (t - 31.45) / 0.12, 0, 1)
    return (
      0.012 * smooth(t, 33.9, 34.1) + travel(t, 2) + 0.004 * sin(t * 61) * effort(t) * smooth(t, 34.1, 34.5)
    )
  }
  const grip = prying(me.grasp, OUT - 0.034, OUT - 0.072)

  const loose = o => ({
    ...o,
    each: [
      o.grip || [0.1, 0.25, 0.2],
      ...[1, 2, 3, 4].map(d => o.curl.map((c, j) => c + (d - 2) * (o.fan || 0) * (j ? 0.5 : 1)))
    ]
  })
  const ready = (t, side, out = 0.2, down = 0.52) => {
    const c = F.pose(t),
      l = Math.hypot(c[4] - c[1], c[6] - c[3]),
      f = [(c[4] - c[1]) / l, (c[6] - c[3]) / l],
      e = side === 'L' ? -1 : 1
    return loose({
      at: [c[1] + f[0] * 0.27 - f[1] * e * out, c[2] - down, c[3] + f[1] * 0.27 + f[0] * e * out],
      tip: [f[0], 0.35, f[1]],
      thumb: [f[1] * e, 0.1, -f[0] * e],
      curl: [0.18, 0.26, 0.16],
      fan: 0.04
    })
  }
  const between = (a, b, k, lift = [0, 0, 0], arc = 0) => {
    if (k <= 0) return a
    if (k >= 1) return b
    const up = sin(k * PI)
    return {
      at: blend(a.at, b.at, k).map((v, i) => v + lift[i] * up),
      tip: blend(a.tip, b.tip, k),
      thumb: blend(a.thumb, b.thumb, k).map((v, i) => v + (i === 2 ? arc * up : 0)),
      each: a.each.map((f, i) => blend(f, b.each[i], k))
    }
  }

  const hands = t => {
    const L = { w: 0 },
      R = { w: 0 },
      g = 0.004 + 0.496 * max(0, gap(t)),
      tremble = effort(t) * 0.0035
    const q = sin(t * 67) * tremble,
      p = cos(t * 73) * tremble
    if (t > 5.9 && t < 10.4) {
      const rest = ready(t, 'L'),
        steel = grip.palm(
          'L',
          [OUT + 0.005, 0, 0],
          [1, 0, 0],
          [OUT + 0.005, 1.3, 7.36],
          [0, 0.78, -0.62],
          0.04 * smooth(t, 7.4, 8)
        ),
        glass = grip.palm(
          'L',
          [PANE, 0, 0],
          [1, 0, 0],
          [PANE, 1.24, 6.66 - 0.03 * smooth(t, 8.8, 9.4)],
          [0, 0.82, -0.57],
          0.03 * sin(t * 1.7)
        ),
        a = between(rest, steel, smooth(t, 6.3, 6.85), [0.05, 0, 0])
      Object.assign(
        L,
        t < 8
          ? a
          : between(
              steel,
              t < 9.45 ? glass : between(glass, rest, smooth(t, 9.45, 10)),
              smooth(t, 7.95, 8.45),
              [0.07, 0.02, 0]
            ),
        { w: span(t, 6.0, 6.3, 10, 10.35), work: 0.2, pole: [-0.7, -1, 0.2] }
      )
    }
    if (t > 17.8 && t < 23.6) {
      const rest = ready(t, 'R'),
        glass = grip.palm(
          'R',
          [PANE, 0, 0],
          [1, 0, 0],
          [PANE, 1.17 - 0.012 * smooth(t, 20.6, 21.8), 6.3],
          [0, 1, -0.22],
          0.02 + 0.03 * smooth(t, 21, 22)
        )
      Object.assign(R, between(rest, glass, span(t, 18.7, 19.6, 22.2, 22.8), [0.05, 0, 0]), {
        w: span(t, 18.2, 18.7, 22.8, 23.3),
        work: 0.2,
        pole: [0.6, -1, 0.1]
      })
    }
    const half = 0.496 * max(0, t > 31.4 && t < 32.7 ? gap(31.4) : gap(t)) - 0.003,
      far = DOOR + half,
      near = DOOR - half,
      work = 0.35 + 0.9 * heave(t)
    if (t > 27.8 && t < 32.6) {
      const k = span(t, 28.35, 28.98, 31.4, 31.66),
        w = span(t, 27.9, 28.3, 31.9, 32.4)
      const off = 0.13 * smooth(t, 31.4, 31.48),
        back = g => (off ? { ...g, at: [g.at[0] + off, g.at[1] + off * 0.2, g.at[2]] } : g)
      Object.assign(
        L,
        between(ready(t, 'L'), back(grip.dig('L', 1, far, half, 1.35 + p, q * 4)), k, [0.04, 0.03, 0.03]),
        { w, work, pole: [-1, -0.5, 0.15] }
      )
      Object.assign(
        R,
        between(ready(t, 'R'), back(grip.dig('R', -1, near, half, 1.2 + q, p * 4)), k, [0.04, 0.03, -0.03]),
        { w, work, pole: [1, -0.6, 0.15] }
      )
    }
    if (t > 32.9 && t < 41.4) {
      const enter = smooth(t, 33.4, 33.98),
        swap = smooth(t, 34.72, 35.14),
        turn = smooth(t, 37.3, 37.78),
        dive = smooth(t, 39.95, 40.36),
        w = span(t, 33.0, 33.35, 40.8, 41.2)
      let l, r
      if (t < 37.78) {
        l = grip.dig('L', 1, far, half, 1.38 + p, q * 4)
        r = between(
          swap < 1 ? grip.dig('R', -1, near, half, 1.22 + q, p * 4) : null,
          swap > 0 ? grip.through('R', 1, far, 1.21 + q, p * 4) : null,
          swap,
          [0.09, 0, 0],
          1
        )
        if (enter < 1) {
          l = between(ready(t, 'L'), l, enter, [0.04, 0.03, 0])
          r = between(ready(t, 'R'), r, enter, [0.04, 0.03, 0])
        }
      }
      if (turn > 0) {
        l = between(l, grip.flat('L', -1, near, 1.02 + p), turn, [0.12, 0, 0], -1)
        r = between(r, grip.flat('R', -1, near, 1.44 + q), turn, [0.12, 0, 0], 1)
      }
      if (dive > 0) {
        l = between(
          l,
          loose({
            at: [-9.25, 0.82, 3.65],
            tip: [-0.9, 0.35, 0.3],
            thumb: [0, 0.2, -1],
            curl: [0.15, 0.25, 0.15]
          }),
          dive,
          [0, 0, 0.1]
        )
        r = between(
          r,
          loose({
            at: [-9.15, 0.86, 3.2],
            tip: [-0.9, 0.3, 0.1],
            thumb: [0, 0.2, 1],
            curl: [0.15, 0.25, 0.15]
          }),
          dive,
          [0, 0, 0.1]
        )
      }
      Object.assign(L, l, {
        w,
        work,
        pole: blend(blend([-1, -0.5, 0.15], [-1, -0.7, 0.4], turn), [-1, -0.4, 0.4], dive)
      })
      Object.assign(R, r, {
        w,
        work,
        pole: blend(
          blend(blend([1, -0.6, 0.15], [1, -0.7, 0.3], swap), [0.7, -1, 0.3], turn),
          [1, -0.4, 0.4],
          dive
        )
      })
    }
    if (t > 43.4 && t < 44.8) {
      const k = span(t, 43.5, 43.75, 44.4, 44.75)
      Object.assign(L, {
        w: k,
        at: [-8.88, 0.09, 9.5],
        tip: [0.15, -0.05, 1],
        thumb: [-1, -0.05, 0.3],
        curl: [0.05, 0.12, 0.08],
        fan: 0.08,
        pole: [-1, 0.4, 0.2]
      })
      Object.assign(R, {
        w: k,
        at: [-9.28, 0.09, 9.46],
        tip: [-0.15, -0.05, 1],
        thumb: [1, -0.05, 0.3],
        curl: [0.05, 0.12, 0.08],
        fan: 0.08,
        pole: [1, 0.4, 0.2]
      })
    }
    if (t >= 44.8) {
      const c = F.pose(t),
        floor = 1,
        shield = 0.92 * span(t, 47.2, 47.7, 49.35, 49.85) + smooth(t, 50.08, 50.24),
        shake = 0.007 + 0.004 * sin(t * 2.3),
        a = shake * sin(t * 47),
        b = shake * cos(t * 53)
      const wrist = [c[1], c[2], c[3]]
      Object.assign(L, {
        w: 1,
        at: blend(
          [wrist[0] - 0.15 + b, wrist[1] - 0.235 + a, wrist[2] - 0.36],
          [wrist[0] - 0.36, 0.07, wrist[2] + 0.16],
          floor
        ),
        tip: blend([0.14, 0.8, -0.62], [-0.5, -0.03, 0.9], floor),
        thumb: blend([-1, 0.1, -0.2], [0.9, 0, 0.5], floor),
        curl: blend([0.12 + a * 6, 0.3, 0.2], [0.05, 0.12, 0.08], floor),
        fan: 0.05 + 0.07 * (1 - floor),
        pole: blend([-0.7, -1, 0.2], [-1, 0.2, 0.8], floor)
      })
      const down = blend(
          [wrist[0] + 0.15 - a, wrist[1] - 0.245 + b, wrist[2] - 0.37],
          [wrist[0] + 0.36, 0.07, wrist[2] + 0.16],
          floor
        ),
        guard = [wrist[0] + 0.05 + a, wrist[1] - 0.04 + b, wrist[2] - 0.34]
      Object.assign(R, {
        w: 1,
        at: blend(down, guard, shield),
        tip: blend(blend([-0.14, 0.8, -0.62], [0.5, -0.03, 0.9], floor), [-0.3, 0.95, 0.02], shield),
        thumb: blend(blend([1, 0.1, -0.2], [-0.9, 0, 0.5], floor), [-0.8, -0.5, 0.1], shield),
        curl: blend(blend([0.12 + b * 6, 0.3, 0.2], [0.05, 0.12, 0.08], floor), [0.12, 0.2, 0.14], shield),
        fan: 0.06 + 0.06 * (1 - floor),
        pole: blend(blend([0.7, -1, 0.2], [1, 0.2, 0.8], floor), [0.45, -1, 0.1], shield)
      })
    }
    return { L, R }
  }

  const stance = t => {
    const out = { hands: hands(t), feet: {}, lean: 0 },
      strain = effort(t)
    out.lean = 0.26 * span(t, 28.3, 29, 31.4, 31.6) - 0.08 * heave(t) * (t < 32 ? 1 : 0)
    out.side = 0.05 * heave(t) * (t > 33 && t < 37 ? 1 : 0)
    if (t > 15 && t < 25) {
      const y = F.pose(t)[2] - 1.62
      out.hip = [0, Math.min(0, y * 0.6), y * 0.42]
      out.lean = Math.max(0, -y * 0.55)
      out.turn = 0.3 * span(t, 18.6, 19.6, 22.2, 22.9)
    }
    if (t > 5.9 && t < 10.4) {
      const k = span(t, 6.2, 6.9, 9.5, 10.1)
      out.hip = [-0.05 * k, 0, -0.07 * k]
      out.turn = -0.3 * k
      out.side = 0.05 * k
    }
    if (t > 28 && t < 40.4) {
      const k = max(
        span(t, 28.3, 28.95, 31.4, 31.6),
        span(t, 33.4, 34, 36.8, 37.4),
        0.9 * span(t, 37.3, 37.8, 39.9, 40.3)
      )
      out.hip = [
        0,
        -0.02 * k,
        (-0.17 + 0.05 * smooth(t, 32, 33) + 0.035 * heave(t)) * k
          + 0.055 * span(t, 28.5, 28.85, 29.08, 29.5)
          + 0.03 * span(t, 28.5, 28.85, 31.45, 31.7)
          + 0.025 * span(t, 31.18, 31.36, 31.5, 31.7)
          + 0.065 * span(t, 34.6, 34.92, 35.06, 35.42)
          + 0.045 * span(t, 34.6, 34.92, 35.7, 36.25)
      ]
    }
    if (t > 33.2 && t < 37.3) {
      const k = span(t, 34.7, 35.2, 36.7, 37.1)
      out.feet.R = { w: k, at: [OUT + 0.36, 0, 2.93], pitch: 0, yaw: -0.2 }
      out.lean = 0.22 * span(t, 33.4, 34, 36.7, 37.2) - 0.1 * heave(t)
      out.turn = 0.12 * k
    }
    if (t >= 37.3 && t < 40.4) out.lean = 0.16 * span(t, 37.3, 37.8, 39.9, 40.3) + 0.14 * heave(t)
    if (t > 40 && t < 41.8) {
      const k = span(t, 40.1, 40.5, 40.9, 41.7)
      out.hip = [0, -0.34 * k, 0]
      out.lean = 0.55 * k
    }
    if (t >= 44.75) {
      const c = F.pose(t),
        push = clamp((c[3] - 9.05) / 0.65, 0, 1),
        a = push * 3 * PI,
        step = (z, k) => z - 0.0 + 0.05 * sin(a + k)
      const root = { x: c[1] + 0.0, y: 0, z: c[3] - 0.215, yaw: 0 }
      out.root = root
      out.hip = [0, -0.865 + (c[2] - 0.74) * 0.35, 0]
      out.tilt = 0.5
      out.lean = -0.34 - 0.012 * sin(breathPhase) * 1.4
      const lift = k => 0.05 * max(0, sin(a + k)) * (push > 0.01 && push < 0.99 ? 1 : 0)
      out.feet.L = {
        w: 1,
        at: [root.x - 0.17, 0.1 + lift(0), step(root.z - 0.66, 0)],
        pitch: 0.42,
        yaw: 0.22,
        pole: [-0.18, 1, -0.3]
      }
      out.feet.R = {
        w: 1,
        at: [root.x + 0.2, 0.12 + lift(PI), step(root.z - 0.8, PI)],
        pitch: 0.55,
        yaw: -0.3,
        pole: [0.22, 1, -0.3]
      }
    }
    return out
  }

  const blow = [
    [23.5, -4.9, 8.6, 1, 0.9],
    [24.5, -5.4, 9.6, 1.25, 2.6],
    [25.4, -4.2, 8.2, 1.4, 4.4],
    [31.9, -5.1, 6.0, 2.2, 1.3]
  ]
  const papers = t => {
    for (const [i, [t0, x, z, fast, seed]] of blow.entries()) {
      const m = sheets[i],
        s = t - t0
      m.visible = s > -0.4 && s < 8
      if (!m.visible) continue
      const k = max(0, s),
        go = fast * (1.1 * k + 0.42 * k * k),
        hop = max(0, sin(k * 2.3 * fast + seed)) * smooth(k, 0.6, 2) * 0.22 * fast
      m.position.set(x + 0.35 * sin(k * 1.3 + seed) + 0.1 * k, 0.012 + hop, z - go)
      m.rotation.set(
        -0.12 * smooth(k, 0, 0.4) - hop * (0.9 + 0.6 * sin(k * 5)),
        seed + 0.8 * sin(k * 1.1),
        hop * 2.2 * sin(k * 3.7 + seed)
      )
      if (m.position.z < -22) m.visible = false
    }
  }

  const shafts = [
    {
      at: new T.Vector3(-6.75, 1.05, 4.4),
      size: new T.Vector3(0.8, 0.75, 4.6),
      color: new T.Color(0.93, 1, 0.88),
      power: 0
    },
    {
      at: new T.Vector3(-6.3, 1.0, -12),
      size: new T.Vector3(1.3, 0.95, 6.4),
      color: new T.Color(0.86, 1, 0.94),
      power: 0
    },
    {
      at: new T.Vector3(-3.4, 1.3, -24),
      size: new T.Vector3(3.6, 1.5, 5.5),
      color: new T.Color(1, 0.36, 0.09),
      power: 0
    }
  ]
  const windowsGo = []
  const smashNear = z => () => {
    const panes = A.trainGlass.smash(at.set(OUT, 1.4, z), 1.25, p => p.s > 0 && (!p.door || p.at.z > 7))
    A.shatter(panes)
    if (panes.length) {
      A.rockStraps(1.6, 0)
      clunk[0] = F.t
    }
  }
  for (let i = 0; i < 8; i++) windowsGo.push([42.15 + 0.2 * i, smashNear(-3.35 + 1.9 * i)])

  const draught = way => {
    const r = A.debris.rand
    for (let i = 0; i < 130; i++) {
      at.set(
        TRAINX + 2 * (r() - 0.5),
        way > 0 ? 0.15 + 1.9 * r() : 0.4 + 1.5 * r(),
        way > 0 ? 3.4 + 2.5 * r() : 4.5 + 5 * r()
      )
      if (way > 0) v.set(1.6 * (r() - 0.5), 1.2 * (r() - 0.3), 7 + 9 * r())
      else v.set(0.8 * (r() - 0.5), 0.5 * (r() - 0.5), -2.5 - 5 * r())
      if (i % 3 || way < 0)
        A.debris.spark(at, v, 0.5 + 0.9 * r(), {
          drag: 0.6 + r(),
          trail: 0.014,
          wide: 0.0014 + 0.0022 * r(),
          bright: way > 0 ? 12 + 16 * r() : 3 + 7 * r()
        })
      else A.debris.add('flake', at, v, 0.008 + 0.03 * r() ** 2, [0.2, 0.18, 0.15])
    }
  }
  const burst = () => {
    const panes = A.trainGlass.smash(at.set(TRAINX, 1.4, 6), 6, () => true)
    A.shatter(panes)
    A.swingStraps(at.set(-8.2, 1.3, 1), 2.6)
    snapped = F.t
  }

  const bump = (t, a, k, w) => (t < a ? 0 : k * exp(-(t - a) * w) * sin((t - a) * 34))
  return {
    begin() {
      focus = A.cfg.focusAt || 0
      clock = 0
      breathPhase = 0
      snapped = 0
      power.fill(0)
      clunk.fill(-9)
      me.soot.value = 0
      S.pin = null
      S.act = null
      A.cut = null
      A.trail.w = 1
      A.trail.x = A.trail.y = 0
      A.trail.z = 1.13
      this.step(0, 0)
    },
    end() {
      me.soot.value = 0
      S.pin = S.act = null
      S.breath = undefined
      A.footlight = A.spill = 0
      A.cfg.focusAt = focus
      S.fresh = true
      A.airs = []
      A.smog = 0
      A.cut = null
      A.trail.w = 0
      me.root.visible = false
      for (const m of sheets) m.visible = false
    },
    cues: () => [
      [9.4, () => ((power[2] = 11), (clunk[2] = 9.4), A.rockStraps(0.4))],
      [11.6, () => ((power[1] = 8), (clunk[1] = 11.6))],
      [13.9, () => ((power[0] = 1.3), (clunk[0] = 13.9), A.rockStraps(0.8, 0))],
      [21.7, () => (A.emberGoal = 0.9)],
      [23.6, () => (A.emberGoal = 1.35)],
      [
        24.2,
        () =>
          A.tubesAll.forEach(
            (l, i) => !l.fixed && ((l.vx -= 0.9 + 0.25 * sin(i * 3)), (l.vz += 0.5 * sin(i * 5)))
          )
      ],
      [26.0, () => A.tubesAll.forEach((l, i) => !l.fixed && (l.vx -= 1.2 + 0.4 * sin(i * 7)))],
      [30.4, () => A.rockStraps(0.5, 0)],
      [31.42, () => (A.rockStraps(1.2, 0), (snapped = F.t))],
      [36.1, () => (snapped = F.t)],
      [37.0, () => (A.emberGoal = 1.7)],
      [40.35, () => (snapped = F.t)],
      [TIMES.fireball, () => A.fireball(true)],
      ...windowsGo,
      [43.95, () => (snapped = F.t)],
      [44.0, () => A.kindle(-5.3, 5.0, 0.6, 24, 0.8)],
      [
        TIMES.pour,
        () => (
          A.flashover.start({ suck: TIMES.suck - TIMES.pour, blast: TIMES.blast - TIMES.pour }),
          A.swingStraps(at.set(-8, 1.4, 1), 1.9)
        )
      ],
      [46.2, () => A.scorch(at.set(-8.8, 2.1, 4.2), 1.5)],
      [47.5, () => A.scorch(at.set(-8.9, 2.2, 6.2), 1.6)],
      [48.2, () => A.swingStraps(at.set(-8.8, 1.3, 3), 1.6)],
      [TIMES.suck, () => A.swingStraps(at.set(-8.8, 1.3, 12), 1.5)],
      [TIMES.suck + 0.1, () => draught(-1)],
      [TIMES.blast, burst],
      [TIMES.blast + 0.06, () => draught(1)]
    ],
    body: t => ({
      breath: { phase: breathPhase, size: depth(t) },
      strain: effort(t) * (0.4 + 0.6 * heave(t)),
      shiver: 0.35 * smooth(t, 44.6, 45.4) + 1.6 * smooth(t, 50.05, 50.12)
    }),
    jolt(t) {
      const k = snapped ? t - snapped : 9,
        hit = k < 1.2 ? exp(-k * 6) * sin(k * 38) : 0
      const boom = bump(t, TIMES.blast + 0.03, 1, 5)
      return {
        y: 0.016 * hit + 0.05 * boom,
        pitch: 0.022 * hit + 0.07 * boom,
        roll: 0.02 * hit - 0.06 * boom
      }
    },
    step(t, dt) {
      breathPhase += dt * rate(t)
      const o = gap(t)
      for (const d of doors) A.placeDoor(d, clamp(o, 0, 1))
      if (t > 5.2 && t < 51) {
        const c = F.pose(min(t, 9.42))
        if (!A.trail.y) A.trail.y = F.pose(5.5)[3] - 0.56
        A.trail.x = t < 5.5 ? A.trail.y : min(A.trail.y, c[3] - 0.56)
      }
      S.breath = sin(breathPhase) * depth(t) * 0.8
      me.soot.value = 0.92 * smooth(t, 46.5, 51)
      S.pin = null
      S.act = stance(t)
      A.spill =
        (1.05 + 0.15 * (A.carPower?.[0] ?? 0))
        * max(
          span(t, 27.6, 28.6, 31.6, 32.2),
          span(t, 33.2, 33.9, 39.8, 40.4),
          0.17 * span(t, 18.2, 19.6, 22.3, 22.9)
        )
      A.cut = null
      A.cfg.focusAt = t > 28.9 && t < 31.5 ? 0.62 : t > 33.95 && t < 36.7 ? 0.6 : t > 45 ? 3.4 : focus
      me.rec.value = 1
      A.cfg.person = t > 44.5 && t < 45.3 ? 0 : 1
      papers(t)
      if (t > 23.4 && t < 40 && Math.floor(t * 9) !== clock) {
        clock = Math.floor(t * 9)
        const r = A.debris.rand
        at.set(-6.8 + 4.6 * r(), 0.05 + 0.25 * r(), 7.5 - 9 * r())
        A.debris.add(
          'flake',
          at,
          v.set(0.5 * (r() - 0.5), 0.5 + 0.7 * r(), -(1.6 + 2.6 * r())),
          0.008 + 0.02 * r() ** 2,
          [0.3, 0.27, 0.2]
        )
      }
    },
    lights(t, DIM) {
      for (const [i, l] of A.tubesAll.entries()) {
        if (l.fixed || t > 43) continue
        const spark = sin(t * 2.9 + 1) + sin(t * 5.3) > 0.55 && sin(t * 61) * sin(t * 23) > -0.2,
          gasp = t > 23.2 && t < 24 ? (sin(t * 70 + i) > 0 ? 1.15 : 0.25) : 1,
          left = t < 23.6 ? 1 : t < 28 ? 0.8 : 1.5
        l.health = i === 7 ? (t < 9 && spark ? 0.7 : 0.03) : DIM[i] * gasp * left
      }
      const strike = k => {
        const s = t - clunk[k]
        return s < 0 || s > 0.9
          ? 1
          : s < 0.09
            ? 1.5
            : sin(s * 83) * sin(s * 31) > -0.1
              ? 0.75 + 0.3 * s
              : 0.12
      }
      const dip = 1 - 0.965 * span(t, 18.5, 18.8, 23.0, 23.2) * (sin(t * 43) * sin(t * 17) > 0.93 ? 0.4 : 1),
        fail =
          t < 40
            ? t > 28 && sin(t * 41) * sin(t * 13 + 2) < -0.72
              ? 0.35
              : 1
            : t < 45.2
              ? sin(t * 47) * sin(t * 19 + 1) > -0.25
                ? 0.75
                : 0.15
              : t < 46.5
                ? 0.35 * max(0, sin(t * 61))
                : 0
      A.carPower = power.map(
        (p, i) => p * strike(i) * (i ? lerp(1, 0.4, 1 - dip) : dip) * (t < 40 && i ? 1 : fail)
      )
      const [a, b, c] = shafts,
        out = 1 - smooth(t, 39.9, 40.4)
      a.power = 0.006 * A.carPower[0] * out
      b.power = 0.00085 * (A.carPower[1] + 0.7 * A.carPower[2]) * out
      c.power =
        0.02 * (A.emberGoal || 0) * smooth(t, 21.7, 25) * (1 + 0.12 * sin(t * 13) + 0.1 * sin(t * 29)) * out
      A.airs = [...shafts]
      A.smog = max(A.smog, 0.005)
    },
    fade: () => 1,
    record(t, r) {
      const near = [...clunk, snapped].some(c => c > 0 && t >= c && t < c + 0.12),
        b = t - TIMES.blast
      r.t = t
      r.boot = t < 0.62 ? 1 : 0
      r.gate = t < 0.62 || t >= TIMES.black ? 1 : 0
      r.gain = this.expose(t) * (t < 40 ? 1.25 : 0.8)
      r.level =
        b > 0
          ? 1.15
          : clamp(
              (0.1 + 0.16 * depth(t)) * (0.45 + 0.55 * max(0, sin(breathPhase)))
                + (near ? 0.6 : 0)
                + 0.3 * smooth(t, 26, 40) * (1 - smooth(t, 49.1, 49.5))
                + 0.3 * span(t, 45.2, 45.5, 49, 49.3),
              0.05,
              1
            )
      r.hot = t > 46.4 ? 1 : 0
      r.hunt = [
        [0.7, 1.5],
        [6.3, 7],
        [18.8, 19.9],
        [23.1, 23.8],
        [28.9, 29.5],
        [33.9, 34.5],
        [45.2, 45.8],
        [49.7, 50.05]
      ].reduce((s, [a, e]) => (t >= a && t < e + 0.35 ? (t < e ? 1 : 0.4) : s), 0)
      const pop = [
        [0.6, 0.78, 0.55],
        [9.4, 9.48, 0.2],
        [13.9, 14, 0.3],
        [23.25, 23.33, 0.2],
        [31.45, 31.55, 0.3],
        [41.95, 42.05, 0.35],
        [43.95, 44.12, 0.5],
        [45.2, 45.3, 0.35],
        [49.2, 49.26, 0.2]
      ].find(([a, e]) => t >= a && t < e)
      const roll = Math.abs(sin(Math.floor(t * 24) * 91.7) * 43758.5) % 1
      r.glitch =
        b > 0
          ? (b < 0.1 ? 0.6 : b < 0.55 ? 0.14 : 0.2 + 0.8 * smooth(b, 0.55, 0.85)) * (0.6 + 0.4 * roll)
          : pop
            ? pop[2] * (0.6 + 0.4 * roll)
            : 0
    },
    lift: t => 0.72 + 0.75 * smooth(t, 9, 11) * (1 - 0.6 * smooth(t, 40, 41)),
    expose(t) {
      let e = 2.6
      e = lerp(e, 1.6, smooth(t, 13.8, 15.5))
      e = lerp(e, 3.4, span(t, 18.5, 19.2, 22.9, 23.4))
      e = lerp(e, 1.75, smooth(t, 23.2, 24.2))
      e = lerp(e, 1.65, smooth(t, 27.6, 28.6))
      e = lerp(e, 1.4, smooth(t, 34, 36))
      e = lerp(e, 1.15, smooth(t, 40, 41))
      e = lerp(e, 0.78, smooth(t, 44.8, 45.8))
      e = lerp(e, 1.7, span(t, 49.15, 49.7, 50.05, 50.12))
      e = lerp(e, 0.13, smooth(t, 50.38, 50.62))
      return e
    }
  }
}
