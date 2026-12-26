import * as T from 'three'

export function walking(A, { solids, floorAt, inside, eye = 1.64, radius = 0.27, wade = () => 0 }) {
  const v = new T.Vector3(),
    dir = new T.Vector3()
  let stride = 0,
    fall = 0
  A.solids = () => {}
  A.inside = inside
  A.floor = (x, z, from = A.cam.position.y - eye) => floorAt(x, z, from)
  A.clear = p => {
    const foot = p.y - eye
    for (let k = 0; k < 4; k++) {
      let moved = false
      for (const s of solids) {
        if (s.y1 <= foot + 0.42 || s.y0 >= foot + 1.72) continue
        const a = p.x - (s.x0 - radius),
          b = s.x1 + radius - p.x,
          c = p.z - (s.z0 - radius),
          d = s.z1 + radius - p.z
        if (a <= 0 || b <= 0 || c <= 0 || d <= 0) continue
        const n = Math.min(a, b, c, d)
        if (n === a) p.x -= a
        else if (n === b) p.x += b
        else if (n === c) p.z -= c
        else p.z += d
        moved = true
      }
      if (!moved) break
    }
    A.keepInside(p, radius)
    return p
  }
  A.reach = 1e3
  A.walk = (dt, dx, dz, fast) => {
    const p = A.cam.position,
      yaw = A.cam.rotation.y,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      l = Math.max(1, Math.hypot(dx, dz)),
      deep = wade(p.y - eye)
    dir
      .set((dx * c + dz * s) / l, 0, (dz * c - dx * s) / l)
      .multiplyScalar((fast ? 4.4 : 1.9) * (1 - 0.5 * deep))
    v.lerp(dir, 1 - Math.exp(-9 * dt))
    const x = p.x,
      z = p.z,
      n = Math.max(1, Math.ceil((v.length() * dt) / 0.1))
    for (let i = 0; i < n; i++) {
      p.x += (v.x * dt) / n
      p.z += (v.z * dt) / n
      A.clear(p)
    }
    const went = Math.hypot(p.x - x, p.z - z)
    stride += went
    A.stride = stride
    A.speed = dt ? went / dt : 0
    const foot = p.y - eye,
      ground = floorAt(p.x, p.z, foot),
      goal = ground + eye + (went > 1e-4 ? 0.016 : 0.003) * Math.sin(stride * 4.4)
    if (goal < p.y - 0.25) {
      fall += 9.8 * dt
      p.y = Math.max(goal, p.y - fall * dt)
      if (p.y === goal) A.onLand?.(fall)
    } else {
      if (fall > 1) A.onLand?.(fall)
      fall = 0
      p.y = T.MathUtils.damp(p.y, goal, 11, dt)
    }
  }
  A.stopWalk = () => {
    v.set(0, 0, 0)
    fall = 0
  }
}
