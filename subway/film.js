import * as T from 'three'
import { story, KEYS, LENGTH, TIMES } from './story.js'
import { likeness } from './likeness.js'

const { smoothstep: smooth, clamp } = T.MathUtils
const DIM = [0.5, 0.2, 0.42, 0.46, 0.34, 0.3, 0.26, 0, 0.42, 0.26, 0.2]

function track(keys) {
  let last = null
  const rows = keys.map(([t, x, y, z, a, b, c, fov, roll]) => {
    const dx = a - x,
      dy = b - y,
      dz = c - z
    let yaw = Math.atan2(-dx, -dz)
    if (last !== null) while (yaw - last > Math.PI) yaw -= 2 * Math.PI
    if (last !== null) while (yaw - last < -Math.PI) yaw += 2 * Math.PI
    last = yaw
    return [t, x, y, z, yaw, Math.atan2(dy, Math.hypot(dx, dz)), fov, roll]
  })
  const slope = rows.map((k, i) => {
    const a = rows[i - 1],
      b = rows[i + 1]
    if (!a || !b) return k.map(() => 0)
    return k.map((v, j) => {
      const l = (v - a[j]) / (k[0] - a[0]),
        r = (b[j] - v) / (b[0] - k[0])
      if (l * r <= 0) return 0
      const w1 = 2 * (b[0] - k[0]) + (k[0] - a[0]),
        w2 = b[0] - k[0] + 2 * (k[0] - a[0])
      return (w1 + w2) / (w1 / l + w2 / r)
    })
  })
  return t => {
    t = clamp(t, 0, LENGTH)
    let i = 0
    while (i < rows.length - 2 && rows[i + 1][0] <= t) i++
    const a = rows[i],
      b = rows[i + 1],
      h = b[0] - a[0],
      u = (t - a[0]) / h,
      u2 = u * u,
      u3 = u2 * u
    return a.map(
      (v, j) =>
        (2 * u3 - 3 * u2 + 1) * v
        + (u3 - 2 * u2 + u) * h * slope[i][j]
        + (3 * u2 - 2 * u3) * b[j]
        + (u3 - u2) * h * slope[i + 1][j]
    )
  }
}

export function film(A) {
  const { cam } = A,
    pose = track(KEYS)
  likeness(A)
  const N = LENGTH * 120,
    gone = new Float32Array(N + 1)
  for (let i = 1, p = pose(0); i <= N; i++) {
    const q = pose(i / 120)
    gone[i] = gone[i - 1] + Math.hypot(q[1] - p[1], q[3] - p[3])
    p = q
  }
  let act = null
  const aim = t => {
    const [, x, y, z, yaw, pitch, fov, roll] = pose(t),
      i = Math.min(N - 1, Math.max(0, t * 120)),
      n = Math.floor(i),
      d = gone[n] + (gone[n + 1] - gone[n]) * (i - n),
      speed = (gone[Math.min(N, n + 12)] - gone[Math.max(0, n - 12)]) / 0.2,
      pace = Math.min(1, speed),
      fast = smooth(speed, 2.2, 3.6),
      up = smooth(y, 1.2, 1.6),
      step = (d / (0.73 + 0.62 * fast)) * Math.PI,
      { breath, strain, shiver } = act.body(t)
    const puff = Math.sin(breath.phase),
      jolt = act.jolt(t),
      s = t * 1
    const shake = strain * (Math.sin(s * 71) + Math.sin(s * 53 + 1)) * 0.5 + shiver * Math.sin(s * 43) * 0.5
    cam.position.set(
      x + Math.cos(yaw) * (0.014 + 0.012 * fast) * pace * up * Math.sin(step) + 0.0035 * shake,
      y
        + (0.018 + 0.028 * fast) * pace * up * Math.sin(step * 2)
        + 0.0035 * breath.size * puff
        + 0.004 * shake
        + jolt.y,
      z - Math.sin(yaw) * (0.014 + 0.012 * fast) * pace * up * Math.sin(step)
    )
    cam.rotation.set(
      pitch
        + 0.0045 * Math.sin(s * 1.31 + 0.4)
        + 0.0028 * Math.sin(s * 2.77 + 2)
        + (0.004 + 0.012 * fast) * pace * up * Math.sin(step * 2 + 0.7)
        + 0.0052 * breath.size * puff
        + 0.007 * shake
        + jolt.pitch,
      yaw
        + 0.006 * Math.sin(s * 0.97 + 1.3)
        + 0.0032 * Math.sin(s * 2.31)
        + (0.004 + 0.01 * fast) * pace * up * Math.sin(step + 0.4)
        + 0.004 * strain * Math.sin(s * 37),
      roll
        + 0.004 * Math.sin(s * 0.83 + 2.2)
        + (0.005 + 0.012 * fast) * pace * up * Math.sin(step)
        + 0.005 * shake
        + jolt.roll
    )
    cam.fov = fov
    cam.updateProjectionMatrix()
  }
  let done = null,
    next = 0,
    home = null,
    cues = []
  const F = (A.film = {
    length: LENGTH,
    times: TIMES,
    on: false,
    t: 0,
    pose,
    sudden: t =>
      [
        [6.1, 6.9],
        [28.3, 29.05],
        [31.35, 31.8],
        [33.3, 34.05],
        [34.7, 35.2],
        [37.25, 37.85],
        [39.9, 40.5],
        [43.4, 44],
        [47.1, 47.8],
        [49.3, 51]
      ].some(([a, b]) => t >= a && t <= b),
    start(end) {
      if (F.on) F.stop()
      act ??= story(A, F)
      A.repair()
      home = {
        doors: A.cfg.trainDoors,
        person: A.cfg.person,
        pos: cam.position.toArray(),
        rot: [cam.rotation.x, cam.rotation.y],
        fov: cam.fov,
        playing: A.playing
      }
      F.on = true
      F.t = 0
      next = 0
      cues = act.cues()
      done = end || null
      A.playing = true
      A.cfg.person = 1
      A.person.S.fresh = true
      A.emberGoal = 0
      A.inferno.set(0)
      A.setDoors(0)
      act.begin()
      act.lights(0, DIM)
      aim(0)
      A.fade = 0
      A.tape.on = true
      act.record(0, A.tape)
      A.fineShadows(true)
      A.resetMeter()
    },
    step(dt) {
      F.t += dt
      while (next < cues.length && cues[next][0] <= F.t) cues[next++][1]()
      act.lights(F.t, DIM)
      aim(F.t)
      act.step(F.t, dt)
      A.fade = act.fade(F.t)
      A.lift = act.lift(F.t)
      A.expose = act.expose(F.t)
      act.record(F.t, A.tape)
      if (F.t >= LENGTH) F.stop(true)
    },
    stop(tell) {
      if (!F.on) return
      F.on = false
      act.end()
      A.tape.on = false
      A.fade = 1
      A.expose = 1
      A.lift = 1
      A.carPower = null
      A.emberGoal = undefined
      A.playing = home.playing
      A.cfg.person = home.person
      A.fineShadows(false)
      A.repair()
      A.setDoors(home.doors)
      cam.position.fromArray(home.pos)
      cam.rotation.set(...home.rot, 0)
      cam.fov = home.fov
      cam.updateProjectionMatrix()
      const f = done
      done = null
      if (tell) f?.()
    }
  })
}
