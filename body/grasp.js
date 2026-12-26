import * as T from 'three'

const { min, max } = Math
const V = (a = [0, 0, 0]) => new T.Vector3(...a)

export function grasps(FINGER, flip, DIGITS) {
  const sets = {}
  for (const s of ['L', 'R']) {
    sets[s] = FINGER.map((f, d) => {
      const rest = f.map(m => (s === 'L' ? m : flip(m)))
      return {
        rel: rest.map((m, j) => (j ? rest[j - 1].clone().invert().multiply(m) : m)),
        end: (DIGITS[d].b[2].l - 6) / 1000
      }
    })
  }
  const H = new T.Matrix4(),
    M = new T.Matrix4(),
    R = new T.Matrix4(),
    x = V(),
    y = V(),
    z = V(),
    pts = [V(), V(), V(), V()]
  const joints = (f, b) => {
    M.copy(H)
    for (let j = 0; j < 3; j++) {
      M.multiply(f.rel[j])
      pts[j].setFromMatrixPosition(M)
      M.multiply(R.makeRotationX(-b[j]))
    }
    pts[3].set(0, f.end, 0).applyMatrix4(M)
    return pts
  }
  const LOW = [-0.45, 0, -0.3],
    HIGH = [1.45, 1.85, 1.25]
  const away = (p, at, plane) =>
    (p.x + at.x - plane.p[0]) * plane.n[0]
    + (p.y + at.y - plane.p[1]) * plane.n[1]
    + (p.z + at.z - plane.p[2]) * plane.n[2]
  const turn = (tip, thumb) => {
    y.set(...tip)
      .normalize()
      .negate()
    z.set(...thumb)
      .normalize()
      .negate()
    z.addScaledVector(y, -z.dot(y)).normalize()
    x.crossVectors(y, z)
    H.makeBasis(x, y, z)
  }
  return (side, o) => {
    const fingers = sets[side],
      at = V(),
      each = []
    turn(o.tip, o.thumb)
    const lead = joints(fingers[o.finger ?? 2], o.curl)[o.lead]
    at.set(...o.at).sub(lead)
    const miss = (f, b) => {
      const p = joints(f, b),
        out = o.touch.map(([j, plane, dist, w]) => (away(p[j], at, o.planes[plane]) * 1000 - dist) * w)
      for (let j = 0; j < 3; j++) out.push((b[j] - o.curl[j]) * (o.stiff?.[j] ?? 3))
      return out
    }
    const settle = (f, b) => {
      for (let k = 0; k < 9; k++) {
        const r = miss(f, b),
          J = b.map((v, j) => {
            const c = [...b]
            c[j] += 0.004
            return miss(f, c).map((q, i) => (q - r[i]) / 0.004)
          })
        const a = J.map((p, i) => [
          ...J.map((q, j) => p.reduce((s, v, n) => s + v * q[n], 0) + (i === j ? 40 : 0)),
          -p.reduce((s, v, n) => s + v * r[n], 0)
        ])
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            if (i === j) continue
            const q = a[j][i] / a[i][i]
            for (let n = i; n < 4; n++) a[j][n] -= q * a[i][n]
          }
        }
        for (let i = 0; i < 3; i++)
          b[i] = min(HIGH[i], max(LOW[i], b[i] + min(0.35, max(-0.35, a[i][3] / a[i][i]))))
      }
      return b
    }
    for (let d = 0; d < 5; d++) {
      if (!d) {
        each.push(o.grip)
        continue
      }
      const b = settle(fingers[d], [...o.curl])
      const tip = joints(fingers[d], b)[3]
      if (o.rest && o.planes.every(p => away(tip, at, p) * 1000 < 3)) {
        const touch = o.touch
        o.touch = o.rest
        b.splice(0, 3, ...settle(fingers[d], [0.3, 0.5, 0.3]))
        o.touch = touch
      }
      each.push(b)
    }
    return { at: at.toArray(), tip: o.tip, thumb: o.thumb, each }
  }
}
