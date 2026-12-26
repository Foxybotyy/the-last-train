import * as T from 'three'
import { B } from './pose.js'

const LEAN = [
  [0.13, -0.99, -0.02],
  [0.25, -0.45, -0.86],
  [0.3, 0.08, -0.95],
  [-0.25, -0.55, -0.8],
  [0.42, -0.83, -0.37],
  [0.45, -0.53, 0.72]
].map(v => new T.Vector3(...v).normalize())

const DRAPES = ['idle', 'ahead', 'high', 'across', 'palms', 'behind']

const turn = new T.Quaternion(),
  hold = new T.Quaternion(),
  rest = new T.Vector3(),
  way = new T.Vector3(),
  at = new T.Vector3(),
  one = new T.Vector3(1, 1, 1),
  size = new T.Vector3(),
  front = new T.Vector3(0, 0, 1)

const swing = (live, s, wing, out) => {
  const e = s === 'L' ? -1 : 1,
    arm = live[B['uarm' + s]]
  live[B.chest].decompose(size, turn, size)
  rest.set(e * Math.sin(wing), -Math.cos(wing), 0)
  way.set(0, -1, 0).transformDirection(arm)
  hold.copy(turn).invert()
  way.applyQuaternion(hold)
  hold
    .setFromUnitVectors(rest, way)
    .premultiply(turn)
    .multiply(turn.setFromAxisAngle(front, e * wing))
  out.compose(at.setFromMatrixPosition(arm), hold, one)
  way.x *= e
  return way
}

const shares = d => {
  const w = LEAN.map(k => Math.exp(-(1 - k.dot(d)) / 0.055) + 1e-9),
    s = w.reduce((a, b) => a + b, 0)
  return w.map(v => v / s)
}

export { DRAPES, LEAN, shares, swing }
