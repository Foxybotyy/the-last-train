import * as T from 'three'
import { startBakes } from '../engine/surfaces.js'
import { std } from '../engine/model.js'
import { wetFloor } from '../engine/wet.js'
import { patch } from '../engine/surfaces.js'
import { motes } from '../engine/motes.js'
import { finishes } from './finishes.js'
import { masonry } from './masonry.js'
import { oldWall } from './oldwall.js'
import { metals } from './metals.js'
import { pavement, soffit, paintCurl } from './concrete.js'
import { hall, BEAM, GIRDER } from './hall.js'
import { train } from './train.js'
import { lamps } from './lamps.js'
import { straps } from './straps.js'
import { FINE } from '../engine/pipeline.js'
import { platformRubble, carriageRubble, trackRubble, driftGLSL } from './rubble.js'
import { BLASTS } from './light.js'
import {
  BACK,
  BED,
  CEIL,
  COLX,
  EDGE,
  FAR,
  LEFT,
  NEAR,
  PLATFORM,
  SPRING,
  TRAINX,
  TUNNEL,
  WALL,
  WATER,
  solids
} from './layout.js'

export const places = [
  ['Down the tracks', -1.05, 1.05, -8.6, -1.95, 1.42, -20, 64],
  ['On the platform', -2.7, 1.6, 9.4, -1.6, 1.15, -10, 60],
  ['Beside the train', -5.0, 1.6, 10.2, -7.0, 1.2, -4, 58],
  ['Inside the train', -8.85, 1.6, 8.4, -8.75, 1.35, -4, 64],
  ['Tiles and ribs', -1.7, 1.55, 0.4, 2.4, 1.5, -3.2, 52],
  ['A column up close', -2.5, 1.45, 8.0, -3.7, 1.35, 5.8, 48],
  ['The tunnel mouth', -1.2, 1.5, -16.2, 0.4, 0.8, -24, 60],
  ['Under the lights', -2.5, 1.2, 5.6, -0.6, 3.7, -2.2, 58],
  ['Back up the station', -2.5, 1.6, -20.6, -1.8, 1.2, 0, 60],
  ['In the water', 0.6, 0.18, 3.4, 0.2, 0.55, -10, 62]
]

const smooth = T.MathUtils.smoothstep

export function subway(A) {
  const { renderer, scene } = A
  A.mat = finishes(renderer, A.small)
  A.masonry = masonry(renderer, A.small)
  A.glance = A.masonry.uniforms.aeGlance
  A.mat.plaster = oldWall(A, { loss: -0.03, dado: 0 })
  A.mat.endwall = oldWall(A, { loss: -0.045 })
  metals(A)
  A.mat.slab = pavement(A)
  A.mat.curb = pavement(A, { curb: true })
  A.mat.ceiling = soffit(A)
  A.mat.beam = soffit(A, { beam: BEAM })
  A.mat.girder = soffit(A, { beam: GIRDER, loss: 0.01 })
  A.mat.curl = paintCurl(A)
  A.nearby = []
  hall(A)
  train(A)
  lamps(A)
  platformRubble(A)
  carriageRubble(A)
  trackRubble(A)
  startBakes(renderer)
  A.indoors = () => false
  const paint = A.platformTop.material
  A.floorMaterial = paint
  wetFloor(A, paint, {
    height: PLATFORM,
    mask: `
  ${driftGLSL}
  vec2 poolMask(vec2 p){
    float a=fb(p*vec2(.55,.38)+3.7,4096.,5),b=fb(p*2.3+9.,4096.,4);
    float edge=min(${EDGE.toFixed(2)}-p.x,p.x-(${BACK.toFixed(2)}));
    float run=.10*exp(-pow((p.x+2.6)/.55,2.))+.07*exp(-pow((p.x+5.2)/.8,2.));
    float level=a*.80+b*.20+.030*(vn(p*17.,4096.)-.5)+.020*(vn(p*43.,4096.)-.5)+run-.16*smoothstep(.22,.03,edge);
    float t=mix(.80,.42,puddles);
    level-=.30*smoothstep(.12,.75,driftAt(p));
    float pool=smoothstep(t,t+.060,level)*step(.001,puddles);
    float damp=wetness*clamp(.50+.30*smoothstep(t-.26,t,level)+.35*smoothstep(t-.055,t,level),0.,1.);
    return vec2(pool,damp);
  }`
  })
  A.wetMore(
    A.mat.lino,
    `
  vec2 poolMask(vec2 p){
    float x=p.x+8.85,a=fb(p*vec2(1.1,.62)+1.3,4096.,5),b=fb(p*4.1+5.,4096.,3);
    float level=a*.82+b*.18-.20*smoothstep(.40,.62,abs(x));
    float t=mix(.74,.40,puddles),pool=smoothstep(t,t+.035,level)*step(.001,puddles);
    return vec2(pool,wetness*clamp(.34+1.*smoothstep(t-.12,t,level),0.,1.));
  }`,
    'train'
  )
  A.mirrorSkip(A.platformTop)
  const cabin = []
  for (const c of A.carriages)
    (c.root || c).traverse(
      o => o.isMesh && o.material !== A.mat.enamel && o.material !== A.mat.seat && cabin.push(o)
    )
  A.nearby.push(p => {
    const inside = p.x < BACK + 0.4
    for (const o of cabin) o.layers.set(inside ? 0 : FINE)
  })
  for (const c of A.carriages)
    (c.root || c).traverse(o => o.isMesh && o.material === A.mat.lino && A.mirrorSkip(o))
  motes(A, { box: [13, 4.0, 13] })

  const mean = [0.01, 0.0135, 0.0112]
  A.skyMean = mean
  A.sunset = { value: new T.Vector3(0.1, 1, 0.1).normalize() }
  A.blastGI = [0, 0, 0, 0]
  A.fireLevel = 0
  for (const [i, p] of BLASTS.entries())
    for (const s of [-1, 1])
      A.lamp(scene, 'blast' + i, ...p, {
        dir: [0, 0, s],
        rgb: [1, 0.46, 0.17],
        power: 10,
        reach: 34,
        near: 0.1,
        wide: 80,
        level: () => (A.tracing ? 1 : 0)
      })
  for (const [x, y, z, k, dir] of [
    [-0.75, 0.15, -1.5, 0.3, [-0.06, 0.02, 1]],
    [0.85, 0.35, -1.1, 0.34, [-0.1, 0.05, 1]],
    [-0.35, 1.0, 0.75, 0.62, [-0.42, 0.16, 1]]
  ])
    A.lamp(scene, 'fire', TUNNEL.x + x, y, FAR + z, {
      dir,
      rgb: [1, 0.36, 0.085],
      power: 130 * k,
      reach: 46,
      near: 0.15,
      wide: 81,
      big: 0.6,
      level: () => (A.tracing ? 1 : A.fireLevel)
    })
  A.settings.push([
    'Station lights',
    ['tubeLight', 'Tube lights', 0, 3, 0.02, 1],
    ['flicker', 'Failing tubes', 0, 1, 0.02, 0.8],
    ['firePower', 'Firelight', 0, 3, 0.02, 1],
    ['trainPower', 'Extra train lights', 0, 1, 0.02, 0]
  ])
  A.settings.push(['Train', ['trainDoors', 'Doors open', 0, 1, 0.01, 1]])
  straps(A)
  A.setSky = c => {
    A.skyGain = 1
    void c
  }
  const pool = [],
    COOL = new T.Color(0.74, 1, 0.86),
    WARM = new T.Color(1, 0.42, 0.13)
  const share = z => {
    const w = BLASTS.map(p => Math.exp(-((z - p[2]) ** 2) / 34)),
      t = w.reduce((a, b) => a + b, 1e-6)
    return w.map(v => v / t)
  }
  A.blastShare = share
  A.lamps = c => {
    A.glows.length = 0
    let n = 0
    const glow = (p, color, power, size, down = 0) => {
      if (power < 0.0005) return
      const g = (pool[n] ??= { at: new T.Vector3(), color: new T.Color() })
      n++
      g.at.copy(p)
      g.color.copy(color)
      g.power = power
      g.size = size
      g.down = down
      A.glows.push(g)
    }
    const zone = { near: [0, 0], middle: [0, 0], far: [0, 0], car1: [0, 0], car2: [0, 0], car3: [0, 0] }
    for (const l of A.tubesAll) {
      zone[l.zone][0] += l.base * (l.level / (l.base || 1))
      zone[l.zone][1] += l.base
      if (l.g.visible) glow(l.at, COOL, 0.3 * l.level * c.tubeLight, 0.34, 1)
    }
    if (A.fireLevel > 0.001) glow(A.fireAt, WARM, 1.5 * A.fireLevel * c.firePower, 1.7)
    for (const b of A.blastGlow || []) glow(b.at, b.color, b.power, b.size)
    const gain = {
      fire: A.tracing ? 1 : A.fireLevel * c.firePower,
      blast0: A.blastGI[0],
      blast1: A.blastGI[1],
      blast2: A.blastGI[2],
      blast3: A.blastGI[3]
    }
    const live = { fire: c.firePower, blast0: 1, blast1: 1, blast2: 1, blast3: 1 }
    for (const k in zone) {
      gain[k] = (zone[k][0] / zone[k][1]) * c.tubeLight * (/car/.test(k) ? 1 : (A.lift ?? 1))
      live[k] = c.tubeLight
    }
    A.stepField(live, 8)
    A.mixField(gain)
  }
  A.fireAt = new T.Vector3(TUNNEL.x, 0.7, FAR - 0.6)
}

const inWater = (x, z) => (x > EDGE - 0.02 && z > TUNNEL.end) || x < BACK

export const ground = {
  get solids() {
    return solids.filter(s => s.tag !== 'step')
  },
  inside: p => p.x > LEFT && p.x < WALL && p.z < NEAR && p.z > TUNNEL.end,
  floorAt(x, z, foot) {
    if (x > EDGE) {
      const steps = z - 10.4
      if (steps > 0 && x < EDGE + 1.05)
        return Math.max(BED, Math.min(0, BED + Math.ceil(steps / 0.29) * 0.18))
      return BED
    }
    if (x > BACK - 0.02) return 0
    if (Math.abs(x - TRAINX) < 1.4 && foot > -0.5) return 0
    return foot > -0.4 && x > BACK - 0.25 ? 0 : BED
  },
  wade: foot => T.MathUtils.clamp((WATER - foot) / 0.9, 0, 1),
  inWater
}

export function keepInside(p, r) {
  p.x = T.MathUtils.clamp(p.x, LEFT + r, WALL - r)
  if (p.z < FAR + r) {
    const w = 1.45 - r
    if (Math.abs(p.x - TUNNEL.x) < w + 0.6) {
      p.x = T.MathUtils.clamp(p.x, TUNNEL.x - w, TUNNEL.x + w)
      p.z = Math.max(TUNNEL.end + 2, p.z)
    } else p.z = FAR + r
  }
  p.z = Math.min(p.z, NEAR - r)
}
