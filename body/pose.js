import * as T from 'three'

const BONES = [
  'pelvis',
  'chest',
  'thighL',
  'shinL',
  'footL',
  'toeL',
  'thighR',
  'shinR',
  'footR',
  'toeR',
  'uarmL',
  'farmL',
  'handL',
  'uarmR',
  'farmR',
  'handR'
]

for (const s of 'LR')
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky'])
    for (const k of [0, 1, 2]) BONES.push(f + k + s)
BONES.push('head', 'cuff')
const B = Object.fromEntries(BONES.map((n, i) => [n, i]))

const HIP = [0.093, 0.925, 0],
  THIGH = 0.432,
  SHIN = 0.413,
  ANKLE = 0.08,
  SHOULDER = [0.182, 1.425, 0.012],
  UARM = 0.292,
  FARM = 0.258

const CHEST = [0, 1.09, 5e-3],
  EYE = [0, 1.64, -0.105],
  NAPE = [0, 1.53, 2e-3]
const BALL = [0, -ANKLE, -0.128],
  HEEL = 0.195
const V = (x, y, z) => new T.Vector3(x, y, z),
  { lerp, clamp, smoothstep: ss } = T.MathUtils,
  TAU = Math.PI * 2

const GAIT = {
  walk: {
    length: 1.46,
    stance: 0.6,
    ahead: 0.505,
    lift: 0.05,
    strike: 0.36,
    push: 1.02,
    drop: 0.026,
    bob: 0.017,
    lean: 0.03,
    arm: 0.4,
    elbow: [0.26, 0.3],
    toe: 0.55
  },
  run: {
    length: 2.7,
    stance: 0.34,
    ahead: 0.44,
    lift: 0.185,
    strike: 0.16,
    push: 1.1,
    drop: 0.056,
    bob: 0.013,
    lean: 0.17,
    arm: 0.62,
    elbow: [1.5, 0.28],
    toe: 0.5
  }
}

const herm = (a, b, ma, mb, u) => {
  const u2 = u * u,
    u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb
}

function foot(g, p) {
  p -= Math.floor(p)
  const S = g.stance,
    back = g.ahead - g.length * S
  let z,
    y,
    pitch,
    toe = 0
  if (p < S) {
    z = g.ahead - g.length * p
    const u = p / S
    pitch = g.strike * (1 - ss(u, 0, 0.2)) - g.push * Math.pow(ss(u, 0.52, 1.02), 1.35)
    y = pitch > 0 ? Math.sin(pitch) * HEEL : 0
    toe = pitch < 0 ? -pitch * g.toe * 1.6 : 0
    toe = Math.min(toe, 0.62)
  } else {
    const u = (p - S) / (1 - S),
      m2 = -g.length * (1 - S)
    z = herm(back, g.ahead, m2, m2, u)
    const end = -g.push * Math.pow(ss(1, 0.52, 1.02), 1.35)
    pitch = lerp(end, g.strike, ss(u, 0.02, 0.86))
    if (g.lift > 0.1) pitch -= 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.25))
    y =
      g.lift * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 1.1)
      + Math.max(0, Math.sin(Math.max(0, pitch)) * HEEL) * ss(u, 0.55, 1)
    toe = Math.min(0.62, Math.max(0, -end) * g.toe * 1.6) * (1 - ss(u, 0, 0.35))
  }
  return { z: -z, y, pitch, toe }
}

const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  q = new T.Quaternion(),
  q2 = new T.Quaternion(),
  m = new T.Matrix4(),
  one = V(1, 1, 1)

const eul = (x, y, z, o = 'YXZ') => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, o))

function reach(a, b, l1, l2, pole) {
  const d = b.clone().sub(a),
    l = Math.min(d.length(), (l1 + l2) * 0.9995)
  d.normalize()
  const c = (l1 * l1 + l * l - l2 * l2) / (2 * l1 * l),
    h = Math.sqrt(Math.max(0, 1 - c * c)) * l1,
    side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
  return {
    mid: a
      .clone()
      .addScaledVector(d, c * l1)
      .addScaledVector(side, h),
    end: a.clone().addScaledVector(d, l),
    side
  }
}

function aim(from, to, front) {
  const y = from.clone().sub(to).normalize(),
    z = front.clone().negate()
  z.addScaledVector(y, -z.dot(y)).normalize()
  const x = y.clone().cross(z)
  return new T.Quaternion().setFromRotationMatrix(m.makeBasis(x, y, z))
}

const wq = new T.Quaternion(),
  wh = new T.Quaternion(),
  wt = new T.Quaternion()

function wristTurn(out, farm, hand, side, twist) {
  wq.setFromRotationMatrix(farm).invert()
  wh.setFromRotationMatrix(hand)
  wq.multiply(wh).multiply(wt.setFromAxisAngle(Y, (-side * Math.PI) / 2 - twist))
  if (wq.w < 0) wq.set(-wq.x, -wq.y, -wq.z, -wq.w)
  const l = Math.hypot(wq.x, wq.y, wq.z)
  return l > 1e-5 ? out.set(wq.x / l, wq.y / l, wq.z / l, 2 * Math.atan2(l, wq.w)) : out.set(1, 0, 0, 0)
}

const CURL = [
  [0.1, 0.18, 0.22],
  [0.34, 0.46, 0.26],
  [0.42, 0.54, 0.3],
  [0.48, 0.58, 0.32],
  [0.52, 0.56, 0.32]
]

const newPose = () => BONES.map(() => new T.Matrix4())

function pose(out, o = {}) {
  const w = o.walk || 0,
    r = o.run || 0,
    idle = Math.max(0, 1 - w - r),
    ph = o.phase || 0,
    raise = o.raise || 0,
    breath = o.breath || 0,
    set = (n, p, rot) => out[B[n]].compose(p, rot, one)
  const mix = (a, b, c) => a * idle + b * w + c * r,
    W = GAIT.walk,
    R = GAIT.run,
    osc = Math.cos(TAU * ph),
    two = Math.cos(TAU * 2 * ph)
  const sway = o.sway || 0,
    hip = V(
      mix(0.01 * sway, 0.017, 8e-3) * (idle > 0.99 ? 1 : Math.sin(TAU * ph)),
      -mix(4e-3, W.drop, R.drop) - mix(0, W.bob, -R.bob) * two,
      0
    )
  const yaw = mix(0, -0.085, -0.12) * osc,
    lean = mix(0, W.lean, R.lean)
  const hq = eul(-lean * 0.35, yaw, mix(0.012 * sway, 0.03, 0.035) * Math.sin(TAU * ph))
  const act = o.act
  const pc = V(0, 0.985, 0).add(hip)
  if (act?.hip) pc.add(V(...act.hip))
  if (act?.tilt || act?.roll) hq.premultiply(eul(act.tilt || 0, 0, act.roll || 0))
  set('pelvis', pc, hq)
  const at = (p, c = V(0, 0.985, 0)) =>
    V(...p)
      .sub(c)
      .applyQuaternion(hq)
      .add(pc)
  const tw = o.twist || 0,
    cq = eul(-lean - 0.012 * breath - (act?.lean || 0), -yaw * 1.15 + tw + (act?.turn || 0), act?.side || 0),
    cp = at(CHEST)
  set('chest', cp, cq)
  const up = p =>
    V(...p)
      .sub(V(...CHEST))
      .applyQuaternion(cq)
      .add(cp)
  set(
    'head',
    up(NAPE),
    eul(
      (o.pitch || 0) * 0.78 - lean * 0.25 - 0.01 * breath,
      tw + 0.05 * Math.sin(TAU * ph) * (w + r) * 0,
      mix(0.012 * sway, 0.01, 0.014) * Math.sin(TAU * ph)
    )
  )
  for (const [s, e, off] of [
    ['L', -1, 0],
    ['R', 1, 0.5]
  ]) {
    const h = at([e * HIP[0], HIP[1], HIP[2]]),
      a = foot(W, ph + off),
      b = foot(R, ph + off),
      i = { z: e < 0 ? -0.15 : -0.098, y: 0, pitch: 0, toe: 0 }
    const f = {}
    for (const k2 in i) f[k2] = mix(i[k2], a[k2], b[k2])
    const out0 = mix(e < 0 ? 0.15 : 0.21, 0.1, 0.05),
      fy = -e * out0,
      wide = mix(e < 0 ? 0.108 : 0.122, 0.075, 0.045),
      fq = eul(f.pitch, fy, 0),
      lift = o.lift?.[e < 0 ? 0 : 1] || 0
    if (o.shuffle) {
      const t = o.shuffle * 2 - (e < 0 ? 0 : 1)
      if (t > 0 && t < 1) f.y += 0.045 * Math.sin(Math.PI * t)
    }
    const plant = act?.feet?.[s],
      ball = V(e * wide, f.y + lift, f.z)
    if (plant) {
      ball.lerp(V(...plant.at), plant.w ?? 1)
      fq.slerp(eul(plant.pitch || 0, plant.yaw || 0, plant.roll || 0), plant.w ?? 1)
    }
    const ank = V(-BALL[0], -BALL[1], -BALL[2]).applyQuaternion(fq).add(ball)
    const k = reach(
      h,
      ank,
      THIGH,
      SHIN,
      plant?.pole ? V(...plant.pole) : V(e * 0.1 * idle + e * 0.05, 0, -1).applyQuaternion(hq)
    )
    const front = k.side
    set('thigh' + s, h, aim(h, k.mid, front))
    set('shin' + s, k.mid, aim(k.mid, k.end, front.clone().lerp(V(0, 0, -1).applyAxisAngle(Y, fy), 0.5)))
    set('foot' + s, k.end, fq)
    set(
      'toe' + s,
      V(...BALL)
        .applyQuaternion(fq)
        .add(k.end),
      fq.clone().multiply(eul(f.toe, 0, 0))
    )
    const sh = up([e * SHOULDER[0], SHOULDER[1], SHOULDER[2]]),
      c = -e * osc
    const swing = mix(0.02, W.arm * c * 0.8 + 0.02, R.arm * c - 0.1),
      bend = mix(e < 0 ? 0.2 : 0.24, W.elbow[0] + W.elbow[1] * Math.max(0, c), R.elbow[0] + R.elbow[1] * c),
      wing = mix(0.13, 0.145, 0.3)
    const uq = eul(swing, 0, e * wing).multiply(q.setFromAxisAngle(Y, e * mix(0.1, 0.12, 0.22 + 0.24 * c)))
    const el = V(0, -UARM, 0).applyQuaternion(uq).add(sh)
    const fa = uq.clone().multiply(eul(bend, 0, 0))
    const wr = V(0, -FARM, 0).applyQuaternion(fa).add(el)
    const hand = fa
      .clone()
      .multiply(q.setFromAxisAngle(Y, e * mix(0.44, 0.42, 0.15)))
      .multiply(q2.setFromEuler(new T.Euler(mix(0.05, 0.06, 0), 0, -e * mix(0.1, 0.1, 0.02))))
    if (raise > 0) {
      const over = o.palm ?? 0,
        want = V(e * lerp(0.118, 0.112, over), 1.405 + 0.01 * breath, lerp(-0.475, -0.49, over))
          .sub(V(...CHEST))
          .applyQuaternion(cq)
          .add(cp),
        k2 = reach(sh, want, UARM, FARM, V(e * 0.75, -1, 0.25).applyQuaternion(cq))
      const inner = k2.side.clone().negate(),
        ua = aim(sh, k2.mid, inner),
        thumb = V(e * Math.cos(Math.PI * over), 0, -0.35 * Math.sin(Math.PI * over) - 0.12).applyQuaternion(
          cq
        ),
        fb = aim(k2.mid, k2.end, thumb)
      uq.slerp(ua, raise)
      el.copy(V(0, -UARM, 0).applyQuaternion(uq).add(sh))
      fa.slerp(aim(k2.mid, k2.end, inner), raise)
      wr.copy(V(0, -FARM, 0).applyQuaternion(fa).add(el))
      hand.slerp(fb.clone().multiply(eul(0, 0, e * lerp(0.16, 0.46, over))), raise)
    }
    const hold = act?.hands?.[s]
    if (hold?.w > 1e-3) {
      const want = V(...hold.at),
        k3 = reach(sh, want, UARM, FARM, V(...(hold.pole || [e * 0.8, -1, 0.35]))),
        g = Math.min(1, hold.w),
        inner = k3.side.clone().negate(),
        ua = aim(sh, k3.mid, inner),
        palm = aim(V(0, 0, 0), V(...hold.tip), V(...hold.thumb)),
        fb = aim(k3.mid, k3.end, inner)
      uq.slerp(ua, g)
      el.copy(V(0, -UARM, 0).applyQuaternion(uq).add(sh))
      fa.slerp(fb, g)
      wr.copy(V(0, -FARM, 0).applyQuaternion(fa).add(el))
      hand.slerp(palm, g)
    }
    set('uarm' + s, sh, uq)
    set('farm' + s, el, fa)
    set('hand' + s, wr, hand)
  }
  return out
}

export {
  ANKLE,
  B,
  BALL,
  BONES,
  CHEST,
  CURL,
  EYE,
  FARM,
  GAIT,
  HEEL,
  HIP,
  NAPE,
  SHIN,
  SHOULDER,
  THIGH,
  UARM,
  foot,
  newPose,
  pose,
  wristTurn
}
