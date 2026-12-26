import * as T from 'three'

const { smoothstep: smooth, lerp } = T.MathUtils
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k))

export function prying(solve, face, back) {
  const meet = (a, b, k) =>
    k <= 0
      ? a
      : k >= 1
        ? b
        : {
            at: mix(a.at, b.at, k),
            tip: mix(a.tip, b.tip, k),
            thumb: mix(a.thumb, b.thumb, k),
            each: a.each.map((f, i) => mix(f, b.each[i], k))
          }
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const poke = (side, s, edge, depth, y, tilt = 0) =>
    solve(side, {
      tip: [-0.8, -0.34 + tilt, -s * 0.55],
      thumb: [0.06, side === 'L' ? -s : s, 0],
      planes: [
        { p: [face - depth, 0, 0], n: [1, 0, 0] },
        { p: [0, 0, edge], n: [0, 0, -s] }
      ],
      lead: 3,
      at: [face - depth + 0.004, y, edge - s * 0.006],
      curl: [0.06, 0.16, 0.1],
      stiff: [2.5, 4, 4],
      grip: [0.2, 0.3, 0.3],
      touch: [
        [3, 0, 4, 0.8],
        [3, 1, 5, 2]
      ]
    })
  return {
    dig(side, s, edge, half, y, tilt) {
      const k = smooth(half, 0.008, 0.026)
      return meet(
        poke(side, s, edge, 0.03 * smooth(half, 0.003, 0.012), y, tilt),
        k > 0 ? this.through(side, s, edge, y, tilt, 0.3) : null,
        k
      )
    },
    palm(side, p, n, at, tip, bend = 0) {
      const into = n.map(v => -v)
      return solve(side, {
        tip,
        thumb: side === 'L' ? cross(into, tip) : cross(tip, into),
        planes: [{ p, n }],
        lead: 0,
        at: at.map((v, i) => v + n[i] * 0.0165),
        curl: [0.1 + bend, 0.14 + bend, 0.08],
        stiff: [4, 4, 4],
        grip: [0.08, 0.2, 0.15],
        touch: [
          [1, 0, 9.6, 1],
          [2, 0, 7.6, 1],
          [3, 0, 5.4, 1.4]
        ]
      })
    },
    through(side, s, edge, y, tilt = 0, skew = 0.1) {
      return solve(side, {
        tip: [-1, 0.12 + tilt, -s * skew],
        thumb: [0.1, side === 'L' ? -s : s, 0],
        planes: [
          { p: [0, 0, edge], n: [0, 0, -s] },
          { p: [back, 0, 0], n: [-1, 0, 0] }
        ],
        lead: 1,
        at: [back - 0.0105, y, edge - s * 0.0098],
        curl: [0.06, 1.35, 0.5],
        stiff: [4, 2, 4],
        grip: [0.2, 0.25, 0.25],
        touch: [
          [1, 0, 9.8, 1],
          [2, 1, 7.6, 1.2],
          [3, 1, 5.6, 1.6]
        ]
      })
    },
    flat(side, s, edge, y) {
      const g = solve(side, {
        tip: [0.12, 1, 0],
        thumb: [side === 'L' ? -s : s, 0.12, 0],
        planes: [{ p: [0, 0, edge], n: [0, 0, -s] }],
        lead: 0,
        at: [(face + back) / 2 + 0.004, y, edge - s * 0.0165],
        curl: [0.12, 0.12, 0.06],
        stiff: [4, 4, 4],
        grip: [0.1, 0.35, 0.4],
        touch: [
          [1, 0, 9.6, 1],
          [2, 0, 7.6, 1],
          [3, 0, 5.8, 1]
        ]
      })
      g.each[4] = g.each[4].map((v, i) => v + [0.1, 0.3, 0.2][i])
      return g
    }
  }
}
