import * as T from 'three'

export function straps(A) {
  const all = A.carriages.filter(c => c.straps.hung.length).map(c => c.straps),
    turn = new T.Matrix4(),
    angles = new T.Euler(),
    d = new T.Vector3()
  const lay = (S, s) => {
    const e = turn.makeRotationFromEuler(angles.set(s.ax, 0, s.az)).elements,
      [a, b, c, , d, f, g, , h, i, j] = e,
      { x, y, z } = s.at
    for (const [key, count, from] of s.parts) {
      const m = S.merged.get(key),
        { p0, n0 } = m,
        p = m.p.array,
        n = m.n.array
      for (let k = from * 3, end = (from + count) * 3; k < end; k += 3) {
        const u = p0[k] - x,
          v = p0[k + 1] - y,
          w = p0[k + 2] - z,
          l = n0[k],
          o = n0[k + 1],
          q = n0[k + 2]
        p[k] = a * u + d * v + h * w + x
        p[k + 1] = b * u + f * v + i * w + y
        p[k + 2] = c * u + g * v + j * w + z
        n[k] = a * l + d * o + h * q
        n[k + 1] = b * l + f * o + i * q
        n[k + 2] = c * l + g * o + j * q
      }
    }
  }
  const still = s => Math.abs(s.ax) + Math.abs(s.az) + Math.abs(s.vx) + Math.abs(s.vz) < 0.004
  A.swingStraps = (p, strength) => {
    for (const S of all)
      for (const s of S.hung) {
        d.set(S.x + s.at.x, s.at.y - 0.2, S.z + s.at.z).sub(p)
        const far = Math.max(0.7, d.length()),
          push = (strength * 9) / (0.8 + far * 0.7),
          w = 0.75 + 0.5 * Math.abs(Math.sin(s.seed * 12.9))
        d.normalize()
        s.vx += T.MathUtils.clamp(-d.z * push * w, -9, 9)
        s.vz += T.MathUtils.clamp(d.x * push * w, -9, 9)
      }
  }
  A.rockStraps = (amount, car) => {
    for (const [i, S] of all.entries())
      if (car === undefined || car === i)
        for (const s of S.hung) {
          const w = 0.7 + 0.6 * Math.abs(Math.sin(s.seed * 7.3))
          s.vx += amount * w
          s.vz += amount * 0.35 * Math.sin(s.seed * 5.1)
        }
  }
  A.stepStraps = dt => {
    dt = Math.min(dt, 0.05)
    for (const S of all) {
      let moved = false
      for (const s of S.hung) {
        if (still(s)) {
          if (s.ax || s.az) {
            s.ax = s.az = s.vx = s.vz = 0
            lay(S, s)
            moved = true
          }
          continue
        }
        const k = 38 + 9 * Math.sin(s.seed * 3.7)
        for (let i = 0; i < 2; i++) {
          const h = dt / 2
          s.vx += (-k * Math.sin(s.ax) - 0.62 * s.vx) * h
          s.vz += (-k * Math.sin(s.az) - 0.62 * s.vz) * h
          s.ax = T.MathUtils.clamp(s.ax + s.vx * h, -1.3, 1.3)
          s.az = T.MathUtils.clamp(s.az + s.vz * h, -1.3, 1.3)
        }
        lay(S, s)
        moved = true
      }
      if (moved) for (const m of S.merged.values()) m.p.needsUpdate = m.n.needsUpdate = true
      S.moving = moved
    }
  }
  A.stillStraps = () => {
    for (const S of all) {
      for (const s of S.hung) {
        s.ax = s.az = s.vx = s.vz = 0
        lay(S, s)
      }
      for (const m of S.merged.values()) m.p.needsUpdate = m.n.needsUpdate = true
    }
  }
}
