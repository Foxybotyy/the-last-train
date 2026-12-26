import * as T from 'three'
import { FIRE } from '../engine/pipeline.js'
import { batch, box, soft, cyl, curve, rng, canvas } from '../engine/model.js'
import { FireEffect } from '../effects/volumes/fire.js'
import { bits, inWater } from './bits.js'
import { inferno } from './inferno.js'
import { flashover } from './flashover.js'
import { sound } from './sound.js'
import { NEAR, CEIL, WATER, EDGE, FAR, TUNNEL, push } from './layout.js'

const { exp, max, min } = Math
const smooth = T.MathUtils.smoothstep

export const KINDS = [
  { name: 'Charge', size: 0.8, fuse: 1.7, radius: 0.075, bounce: 0.36 },
  { name: 'Fuel can', size: 0.86, fuse: 6, radius: 0.15, bounce: 0.2, fuel: true },
  { name: 'Big charge', size: 1.18, fuse: 2.6, radius: 0.17, bounce: 0.16 }
]

function models(A) {
  const s = o => new T.MeshStandardMaterial({ roughness: 0.6, ...o })
  const tape = s({ color: 0x191a18, roughness: 0.42 }),
    clay = s({ color: 0x8d7f5c, roughness: 0.78 }),
    wrap = s({ color: 0x4b5139, roughness: 0.7 }),
    red = s({ color: 0x7e120a, roughness: 0.34, metalness: 0.2 }),
    steel = s({ color: 0x84837c, roughness: 0.36, metalness: 0.9 }),
    wire = s({ color: 0xa31c10, roughness: 0.5 }),
    blue = s({ color: 0x173a78, roughness: 0.5 }),
    led = new T.MeshBasicMaterial({ color: 0x000000 })
  const label = s({
    roughness: 0.6,
    map: canvas(256, 128, (c, w, h) => {
      c.fillStyle = '#c9c1a4'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#25231d'
      c.font = 'bold 40px Helvetica,Arial,sans-serif'
      c.fillText('CHARGE', 18, 50)
      c.font = '20px Helvetica,Arial,sans-serif'
      c.fillText('DEMOLITION BLOCK', 18, 80)
      c.fillText('KEEP DRY', 18, 106)
    })
  })
  return KINDS.map((k, i) => () => {
    const g = new T.Group()
    if (i !== 1) {
      const n = i ? 3 : 1,
        w = i ? 0.075 : 0.07
      for (let a = 0; a < n; a++)
        for (let b = 0; b < (i ? 2 : 1); b++) {
          const x = (a - (n - 1) / 2) * w * 1.04,
            y = i ? (b - 0.5) * 0.058 : 0
          soft(g, a % 2 ? clay : wrap, x, y, 0, w, 0.054, i ? 0.27 : 0.2, 0.007)
        }
      const W = n * w * 1.05,
        H = i ? 0.115 : 0.056
      for (const z of i ? [-0.085, 0.085] : [-0.055, 0.055])
        soft(g, tape, 0, 0, z, W + 0.005, H + 0.005, 0.034, 0.006)
      soft(g, tape, 0, H / 2 + 0.012, 0, 0.052, 0.024, 0.078, 0.005)
      box(g, steel, 0, H / 2 + 0.0255, -0.02, 0.036, 0.002, 0.022)
      const l = box(g, label, 0, H / 2 + 0.0005, i ? 0.045 : 0.05, 0.05, 0.001, 0.028)
      l.castShadow = false
      for (const [m, q] of [
        [wire, -0.014],
        [blue, 0.006],
        [wire, 0.017]
      ])
        curve(
          g,
          m,
          [
            [q, H / 2 + 0.022, 0.03],
            [q * 1.8, H / 2 + 0.05, 0.062],
            [q * 2.4 + 0.012, H / 2 + 0.016, 0.092],
            [q, 0.004, 0.1 + (i ? 0.036 : 0)]
          ],
          0.0021,
          24,
          6
        )
      batch(g, 3)
      const b = new T.Mesh(new T.SphereGeometry(0.0062, 10, 8), led.clone())
      b.position.set(0.013, H / 2 + 0.027, 0.016)
      g.add(b)
      g.led = b
    } else {
      soft(g, red, 0, 0, 0, 0.27, 0.34, 0.13, 0.026)
      for (const z of [-1, 1]) {
        for (const a of [-0.72, 0.72]) {
          const b = soft(g, red, 0, 0, z * 0.067, 0.3, 0.02, 0.012, 0.005)
          b.rotation.z = a
        }
      }
      for (const x of [-0.045, 0, 0.045])
        curve(
          g,
          red,
          [
            [x - 0.05, 0.165, 0],
            [x - 0.05, 0.205, 0],
            [x + 0.05, 0.205, 0],
            [x + 0.05, 0.165, 0]
          ],
          0.0075,
          24,
          8
        )
      const c = cyl(g, steel, 0.1, 0.19, 0, 0.026, 0.05, 0.026, 18)
      c.rotation.z = -0.35
      soft(g, clay, 0.115, 0.235, 0, 0.034, 0.075, 0.03, 0.008).rotation.z = -0.35
      batch(g, 5)
    }
    g.traverse(o => o.isMesh && ((o.castShadow = false), (o.receiveShadow = true)))
    return g
  })
}

export function havoc(A) {
  const { scene, cam } = A,
    r = rng(4242)
  A.settings.push([
    'Explosions',
    ['tunnelFire', 'Tunnel fire', 0, 1, 0.01, 0.8],
    ['blastPower', 'Blast size', 0.5, 1.6, 0.02, 1],
    ['blastSmoke', 'Smoke', 0, 2, 0.02, 1],
    ['fireLight', 'Blast light', 0, 3, 0.02, 1],
    ['damage', 'Damage', 0, 2, 0.02, 1],
    ['fuse', 'Fuse length', 0.3, 3, 0.05, 1],
    ['detail', 'Fire detail', 24, 110, 2, 72]
  ])
  const debris = (A.debris = bits(A)),
    tunnel = (A.inferno = inferno(A)),
    inside = (A.flashover = flashover(A)),
    ears = (A.sound = sound(A))
  A.onClink = ears.clink
  A.spray.onDrip = d =>
    r() < 0.7
    && ears.play('drop', new T.Vector3(d.x, d.y, d.z), {
      gain: 0.1,
      rate: 0.7 + 0.8 * r(),
      echo: 1.4,
      soft: 2.4
    })
  A.smog = 0

  const make = (style, n) =>
    Array.from({ length: n }, () => {
      const f = new FireEffect({
        preset: 'Explosion',
        style,
        half: [2.55, 1.12, 2.3],
        light: false,
        shadow: false,
        sparks: 0,
        wind: 0,
        color: '#ff7a1c'
      })
      f.visible = false
      for (const o of [f.volume, f.particles, f.ring, f.wave]) o.layers.set(FIRE)
      f.volume.material.uniforms.indoor.value.set(1, 0.35, 0)
      scene.add(f)
      return { f, on: false, t: 0 }
    })
  const pool = { charge: make('charge', A.small ? 1 : 3), tank: make('tank', A.small ? 1 : 2) },
    all = [...pool.charge, ...pool.tank]
  const flames = Array.from({ length: A.small ? 2 : 5 }, () => {
    const f = new FireEffect({
      preset: 'Campfire',
      light: false,
      sparks: 0,
      smoke: 0.7,
      haze: 0,
      color: '#ff5b09'
    })
    f.visible = false
    f.volume.layers.set(FIRE)
    f.particles.layers.set(FIRE)
    scene.add(f)
    return { f, on: false, t: 0, at: new T.Vector3(), power: 0, life: 14, size: 1 }
  })

  const key = (A.fireKey = new T.PointLight(0xff8a3c, 0, 0, 2)),
    low = (A.fireLow = new T.PointLight(0xff6a22, 0, 0, 2))
  key.castShadow = true
  A.fineShadows = on => {
    const n = on && !A.small ? 1024 : 512
    if (key.shadow.mapSize.x === n) return
    key.shadow.mapSize.setScalar(n)
    key.shadow.map?.dispose()
    key.shadow.map = null
    key.shadow.needsUpdate = true
  }
  key.shadow.mapSize.setScalar(512)
  key.shadow.autoUpdate = false
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.012
  key.shadow.radius = 3
  key.shadow.camera.near = 0.12
  key.shadow.camera.far = 60
  scene.add(key, low)

  const burns = []
  const scorch = (p, radius) => {
    if (A.cfg.damage <= 0) return
    if (burns.length >= A.field.u.aeBurn.value.length) burns.shift()
    burns.push(new T.Vector4(p.x, p.y, p.z, radius))
    burns.forEach((b, i) => A.field.u.aeBurn.value[i].copy(b))
    A.field.u.aeBurns.value = burns.length
  }

  const thrown = [],
    build = models(A),
    shelf = build.map(f => {
      const g = f()
      g.visible = false
      scene.add(g)
      return [g]
    })
  A.weapon = 0
  A.kinds = KINDS
  const v = new T.Vector3(),
    w = new T.Vector3(),
    q = new T.Quaternion(),
    side = new T.Vector3()
  A.toss = (dir, held = 0) => {
    const kind = KINDS[A.weapon]
    ears.open()
    while (thrown.length >= 8) {
      const o = thrown.shift()
      o.g.visible = false
      shelf[o.i].push(o.g)
    }
    let g = shelf[A.weapon].pop()
    if (!g) {
      g = build[A.weapon]()
      scene.add(g)
    }
    g.visible = true
    side.set(1, 0, 0).applyQuaternion(cam.quaternion)
    const p = cam.position.clone().addScaledVector(side, 0.2).addScaledVector(dir, 0.32)
    p.y -= 0.14
    push(p, kind.radius)
    const speed = 7.5 + 10 * min(1, held / 0.9),
      vel = dir.clone().multiplyScalar(speed)
    vel.y += 1.5
    const o = {
      i: A.weapon,
      kind,
      g,
      p,
      vel,
      spin: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      rate: 5 + 6 * r(),
      fuse: kind.fuel ? kind.fuse : kind.fuse * A.cfg.fuse,
      age: 0,
      under: p.y < WATER && inWater(p)
    }
    g.quaternion.setFromEuler(new T.Euler(r() * 6, r() * 6, r() * 6))
    g.position.copy(p)
    thrown.push(o)
    return o
  }
  const fly = dt => {
    for (let i = thrown.length - 1; i >= 0; i--) {
      const o = thrown[i],
        n = max(1, Math.ceil((o.vel.length() * dt) / 0.06)),
        h = dt / n
      let blown = false
      o.age += dt
      for (let k = 0; k < n && !blown; k++) {
        if (o.under) {
          o.vel.multiplyScalar(exp(-3.2 * h))
          if (o.kind.fuel) o.vel.y += (A.water.heightAt(o.p.x, o.p.z) - o.p.y) * 26 * h
          else o.vel.y -= 2.6 * h
        } else o.vel.y -= 9.8 * h
        o.p.addScaledVector(o.vel, h)
        const hit = push(o.p, o.kind.radius)
        if (hit) {
          const into = o.vel.x * hit.x + o.vel.y * hit.y + o.vel.z * hit.z
          if (into < 0) {
            if (o.kind.fuel && into < -3.2 && o.age > 0.05) blown = true
            const b = 1 + o.kind.bounce
            o.vel.x -= hit.x * into * b
            o.vel.y -= hit.y * into * b
            o.vel.z -= hit.z * into * b
            const rub = hit.y > 0.5 ? 0.8 : 0.9
            o.vel.x *= rub
            o.vel.z *= rub
            o.rate *= 0.6
            if (into < -0.7 && !blown)
              ears.play('thud', o.p, { gain: min(0.7, -into * 0.1), rate: 1.2 + 0.5 * r(), soft: 3 })
          }
          if (hit.y > 0.5) o.rate *= exp(-12 * h)
        }
        if (!o.under && o.p.y < WATER && inWater(o.p)) {
          o.under = true
          if (o.kind.fuel) o.fuse = min(o.fuse, o.age + 0.7)
          A.spray.burst(o.p, 0.55 + o.kind.radius * 5)
          ears.play('splash', o.p, { gain: 0.4, rate: 1.2, soft: 4 })
        }
      }
      q.setFromAxisAngle(o.spin, o.rate * dt)
      o.g.quaternion.premultiply(q)
      o.g.position.copy(o.p)
      if (o.g.led) {
        const left = max(0, o.fuse - o.age),
          beat = (o.age * (left < 0.6 ? 14 : 4)) % 1 < 0.45
        o.g.led.material.color.setRGB(beat ? 26 : 0.3, beat ? 1.1 : 0.01, beat ? 0.4 : 0.01)
      }
      if (blown || o.age > o.fuse) {
        o.g.visible = false
        shelf[o.i].push(o.g)
        thrown.splice(i, 1)
        A.detonate(o.i, o.p)
        for (const x of thrown) {
          v.subVectors(x.p, o.p)
          const d = max(0.4, v.length())
          if (d < 6) {
            x.vel.addScaledVector(v.normalize(), (14 * o.kind.size) / d)
            x.vel.y += 3 / d
            if (d < 2.6 * o.kind.size) x.fuse = min(x.fuse, x.age + 0.08 + 0.12 * r())
          }
        }
      }
    }
  }

  const blow = (p, k, s, wet) => {
    const D = A.cfg.damage
    if (D <= 0) return
    const away = new T.Vector3(),
      at = new T.Vector3()
    const gone = A.tiles.smash(p, 1.55 * s * D + 0.35)
    const every = max(1, gone.length / (A.small ? 60 : 210))
    for (let i = 0; i < gone.length; i += every) {
      const e = gone[Math.floor(i)]
      at.set(e.x + e.nx * 0.05, e.y + e.ny * 0.05, e.z)
      const f = (1.4 - e.d) * s
      away.set(
        e.nx * (1.2 + 4 * r()) * f,
        e.ny * (1.2 + 4 * r()) * f + 2.2 * r() * f,
        (e.z - p.z) * 2.4 * f + (r() - 0.5) * 3.2
      )
      away.y += (e.y - p.y) * 1.2 * f
      const c = 0.75 + 0.4 * r()
      debris.add(
        'tile',
        at,
        away,
        r() < 0.45 ? 1 : 0.35 + 0.5 * r(),
        e.green ? [0.02 * c, 0.09 * c, 0.055 * c] : [0.52 * c, 0.475 * c, 0.35 * c],
        0.02 * r()
      )
      if (r() < 0.5)
        debris.add(
          'chunk',
          at,
          away.multiplyScalar(0.8),
          0.012 + 0.03 * r() ** 2,
          [0.2 * c, 0.17 * c, 0.13 * c],
          0.05 * r()
        )
    }
    if (gone.length > 3) ears.play('glass', p, { gain: 0.3, rate: 0.55, soft: 6 })
    const n = Math.round((wet ? 26 : 90) * s * D * (A.small ? 0.4 : 1))
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283,
        up = 0.25 + 1.15 * r(),
        speed = (3 + 9.5 * r() ** 1.5) * s,
        c = 0.6 + 0.7 * r()
      away.set(Math.cos(a) * Math.cos(up) * speed, Math.sin(up) * speed, Math.sin(a) * Math.cos(up) * speed)
      at.set(p.x + Math.cos(a) * 0.12, max(p.y, wet ? WATER : 0) + 0.05, p.z + Math.sin(a) * 0.12)
      debris.add('chunk', at, away, 0.008 + 0.055 * r() ** 4 * s, [0.19 * c, 0.175 * c, 0.14 * c])
    }
    const drop = Math.round((k.fuel ? 30 : 84) * s * D * (A.small ? 0.4 : 1))
    for (let i = 0; i < drop; i++) {
      const a = r() * 6.283,
        d = 3.6 * s * Math.sqrt(r()),
        x = p.x + Math.cos(a) * d
      if (x > 0.72 || x < -8.9) continue
      at.set(x, CEIL - 0.03, p.z + Math.sin(a) * d)
      if (at.z < FAR + 0.2) continue
      const c = 0.7 + 0.5 * r()
      debris.add(
        'flake',
        at,
        away.set((r() - 0.5) * 1.2, -r(), (r() - 0.5) * 1.2),
        0.012 + 0.07 * r() ** 2.6,
        [0.34 * c, 0.33 * c, 0.26 * c],
        0.08 + 1.9 * r() ** 2
      )
    }
    const panes = A.trainGlass.smash(p, 5.4 * s)
    for (const pane of panes) {
      const m = Math.round(9 + 16 * pane.w * pane.h * 2)
      for (let i = 0; i < m; i++) {
        at.set(pane.at.x + pane.s * 0.02, pane.at.y + (r() - 0.5) * pane.h, pane.at.z + (r() - 0.5) * pane.w)
        const from = p.x > pane.at.x ? -1 : 1
        away.set(from * (0.6 + 3 * r()), 0.6 * (r() - 0.3), (at.z - p.z) * 0.35 + (r() - 0.5) * 2)
        debris.add('glass', at, away, 0.02 + 0.09 * r() ** 2, [0.42, 0.52, 0.47])
      }
    }
    if (panes.length) ears.play('glass', panes[0].at, { gain: 0.8, soft: 6 })
    scorch(new T.Vector3(p.x, wet ? WATER + 0.3 : p.y, p.z), (k.fuel ? 1.5 : 1.3) * s * (wet ? 0.7 : 1))
  }

  let shadowAge = 9
  const recent = []
  A.detonate = (i, point) => {
    const k = KINDS[i],
      s = k.size * A.cfg.blastPower,
      wet = inWater(point) && point.y < WATER + 0.35,
      deep = wet && point.y < WATER - 0.25 && !k.fuel,
      list = k.fuel ? pool.tank : pool.charge
    const b = list.find(x => !x.on) || list.reduce((a, x) => (x.t > a.t ? x : a)),
      base = wet
        ? WATER
        : point.y > 0.9
          ? point.y - 0.5
          : inWater(point)
            ? max(WATER, point.y - 0.4)
            : max(0, point.y - 0.25)
    Object.assign(b, {
      on: true,
      t: 0,
      s,
      fuel: !!k.fuel,
      wet,
      deep,
      p: new T.Vector3(point.x, max(point.y, base + 0.12), point.z)
    })
    const W = (k.fuel ? 5.0 : 5.6) * s,
      H = (k.fuel ? 3.5 : 3.7) * s
    b.f.configure({
      width: W,
      height: H,
      life: k.fuel ? 8.5 : 7.4,
      smoke: A.cfg.blastSmoke * (deep ? 0.1 : wet ? 0.6 : k.fuel ? 0.85 : 1),
      dust: wet ? 0 : 1,
      power: deep ? 0.25 : 1,
      seed: Math.floor(r() * 900),
      sparks: k.fuel ? 160 : 0,
      steps: A.cfg.detail,
      shockwave: !wet
    })
    b.f.position.set(point.x, base, point.z)
    b.f.uniforms.indoor.value.set((CEIL + 0.03 - base) / H, k.fuel ? 0.5 : 0.38, 0)
    b.f.updateMatrixWorld(true)
    const edge = Math.abs(point.x - EDGE) < 2.2
    b.ring = !wet && !edge
    b.f.seek(0)
    b.f.visible = true

    if (wet) {
      A.spray.burst(point, (k.fuel ? 3.2 : 8) * s, { column: !k.fuel })
      ears.play('splash', point, { gain: 1, rate: 0.62, soft: 9 })
    } else if (inWater(point)) A.water.splash(point, 3.4 * s, 0.9 * s)
    else {
      const near = point.x - EDGE
      if (near > -2.6) A.water.splash({ x: EDGE + 0.35, z: point.z }, 1.7 * s, 0.6)
    }
    const m = Math.round((k.fuel ? 160 : 420) * s * (A.small ? 0.35 : 1) * (deep ? 0.12 : 1)),
      at = b.p
    for (let j = 0; j < m; j++) {
      const a = r() * 6.283,
        up = -0.12 + 1.5 * r() ** 1.3,
        fast = k.fuel ? 3 + 7 * r() : 6 + 26 * r() ** 1.4
      v.set(Math.cos(a) * Math.cos(up) * fast, Math.sin(up) * fast, Math.sin(a) * Math.cos(up) * fast)
      debris.spark(at, v, k.fuel ? 0.7 + 1.6 * r() : 0.22 + 1.1 * r() ** 2.2, {
        drag: 1.3 + 2 * r(),
        trail: 0.012 + 0.02 * r(),
        wide: 0.0016 + 0.0036 * r() ** 2,
        bright: 10 + 26 * r()
      })
    }
    blow(b.p, k, s * (deep ? 0.72 : 1), wet)
    A.swingStraps(b.p, s * (k.fuel ? 0.6 : 1))
    A.hitTubes(b.p, s * (k.fuel ? 0.75 : 1) * (deep ? 0.6 : 1))
    if (k.fuel) {
      const n = A.small ? 1 : 3
      for (let j = 0; j < n; j++) {
        const x = flames.find(e => !e.on) || flames.reduce((c, e) => (e.t > c.t ? e : c)),
          a = r() * 6.283,
          d = j ? 0.5 + 1.2 * r() : 0.1
        x.at.set(point.x + Math.cos(a) * d, 0, point.z + Math.sin(a) * d)
        push(x.at, 0.4)
        x.at.y = inWater(x.at) ? WATER : 0
        Object.assign(x, {
          on: true,
          t: -0.5 - 0.5 * r(),
          life: 9 + 9 * r(),
          size: j ? 0.55 + 0.35 * r() : 1
        })
      }
    }
    const far = cam.position.distanceTo(b.p),
      near = T.MathUtils.clamp((7.5 * s) / max(1.5, far), 0.1, 2)
    recent.push({ t: 0, near, at: b.p, k: k.fuel ? 0.6 : 1 })
    if (recent.length > 3) recent.shift()
    ears.play(k.fuel ? 'fuel' : 'boom', b.p, {
      gain: k.fuel ? 1.3 : 1.7 * s,
      rate: (deep ? 0.6 : 0.94) / Math.sqrt(s) + 0.06 * r(),
      echo: 0.8,
      soft: 12
    })
    ears.deafen(T.MathUtils.clamp((near - 0.55) * 0.9, 0, 1) * (deep ? 0.4 : 1))
    A.smog = min(0.05, A.smog + 0.012 * s * A.cfg.blastSmoke)
    shadowAge = 9
    A.wake?.()
    return b
  }

  const kindle = (x, z, size, life, wait = 0) => {
    const f = flames.find(e => !e.on) || flames.reduce((c, e) => (e.t > c.t ? e : c))
    f.at.set(x, inWater({ x, z }) ? WATER : 0, z)
    Object.assign(f, { on: true, t: -wait, life, size })
  }
  const shatter = panes => {
    const at = new T.Vector3(),
      away = new T.Vector3()
    for (const pane of panes) {
      const m = Math.round(9 + 16 * pane.w * pane.h * 2)
      for (let i = 0; i < m; i++) {
        at.set(pane.at.x + pane.s * 0.02, pane.at.y + (r() - 0.5) * pane.h, pane.at.z + (r() - 0.5) * pane.w)
        away.set(-(0.6 + 3 * r()), 0.6 * (r() - 0.3), 1.5 + 3 * r())
        debris.add('glass', at, away, 0.02 + 0.09 * r() ** 2, [0.42, 0.52, 0.47])
      }
    }
    if (panes.length) ears.play('glass', panes[0].at, { gain: 0.8, soft: 6 })
  }
  let marks = 0
  const sweep = dt => {
    const z = tunnel.front,
      age = tunnel.age
    if (z > NEAR + 6 && age > 6) return
    for (const l of A.tubesAll) {
      if (l.ran || l.at.z > z - 0.4) continue
      l.ran = true
      if (l.fixed) l.shock = 0.8
      else {
        l.vx += 3.5 + 2 * r()
        l.vz += (r() - 0.5) * 4
        if (r() < 0.8) l.health = 0
        else l.shock = 1.4
      }
    }
    if (z < 11) shatter(A.trainGlass.smash(at0.set(-7.45, 1.4, z), 1.9, p => p.s > 0 && !p.door))
    for (let i = 0; i < (A.small ? 3 : 12); i++) {
      if (z > NEAR) break
      w.set(-7 + 8.6 * r(), 0.2 + 3.2 * r(), z - 0.6 - 1.5 * r())
      v.set((r() - 0.5) * 5, (r() - 0.2) * 4, 7 + 9 * r())
      debris.spark(w, v, 0.6 + 1.6 * r(), {
        drag: 0.8 + r(),
        trail: 0.03,
        wide: 0.002 + 0.004 * r() ** 2,
        bright: 10 + 18 * r()
      })
    }
    if (z > marks) {
      marks += 3.4
      if (z < NEAR) A.water.splash({ x: 0.4, z }, 1.7, 0.8)
      if (z < NEAR - 2) scorch(at0.set(-3.6 + 2.4 * (r() - 0.5), 0.1, z - 1), 1.5)
    }
  }
  const at0 = new T.Vector3()

  A.fireball = (run = false) => {
    ears.open()
    tunnel.surge(run)
    if (run) {
      marks = FAR + 1
      for (const l of A.tubesAll) l.ran = false
      kindle(-4.9, -15.6, 0.8, 16, 2.0)
      kindle(-2.9, -9.8, 0.65, 14, 2.9)
      kindle(-5.6, -3.0, 0.75, 15, 3.5)
      kindle(-3.0, 3.6, 0.6, 13, 4.2)
    }
    const at = new T.Vector3(TUNNEL.x, 0.8, FAR)
    ears.play('fuel', at, { gain: 1.7, rate: 0.72, echo: 0.9, soft: 16 })
    recent.push({
      t: 0,
      near: T.MathUtils.clamp(13 / max(3, cam.position.distanceTo(at)), 0.2, 1.5),
      at,
      k: 0.8,
      slow: true
    })
    A.smog = min(0.05, A.smog + 0.014)
    for (let i = 0; i < (A.small ? 120 : 420); i++) {
      const a = r() * 6.283,
        d = 1.8 * Math.sqrt(r())
      w.set(TUNNEL.x + Math.cos(a) * d, max(WATER + 0.1, TUNNEL.y + Math.sin(a) * d), FAR - 0.4)
      v.set((r() - 0.5) * 5, (r() - 0.25) * 4, 5 + 15 * r())
      debris.spark(w, v, 0.8 + 2.2 * r(), {
        drag: 0.9 + r(),
        trail: 0.03,
        wide: 0.002 + 0.005 * r() ** 2,
        bright: 10 + 18 * r(),
        late: 0.05 + 0.7 * r()
      })
    }
    A.surgeHit = 0.22
  }

  A.scorch = scorch
  A.kindle = kindle
  A.shatter = shatter

  A.repair = () => {
    for (const b of all) {
      b.on = false
      b.f.visible = false
    }
    for (const f of flames) {
      f.on = false
      f.f.visible = false
    }
    for (const o of thrown.splice(0)) {
      o.g.visible = false
      shelf[o.i].push(o.g)
    }
    tunnel.stop()
    inside.stop()
    debris.clear()
    A.tiles.fresh()
    A.trainGlass.reset()
    A.resetTubes()
    A.stillStraps()
    burns.length = 0
    A.field.u.aeBurns.value = 0
    recent.length = 0
    A.kick = A.glare = A.warp = A.smog = A.surgeHit = 0
    A.blastPoint = null
  }

  A.onKey = code => {
    if (!A.playing) return
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(code)
    if (n >= 0) A.arm(n)
    else if (code === 'KeyF') A.fireball()
    else if (code === 'KeyG') A.fireball(true)
    else if (code === 'KeyR') {
      A.repair()
      A.note('Everything is back in place')
    }
  }
  A.arm = n => {
    A.weapon = n
    document
      .querySelectorAll('#arms [data-arm]')
      .forEach(b => b.setAttribute('aria-pressed', +b.dataset.arm === n))
  }
  document.querySelectorAll('#arms [data-arm]').forEach(b => {
    b.onclick = () => {
      A.arm(+b.dataset.arm)
      b.blur()
    }
  })
  const wire = (id, f) => {
    const b = document.getElementById(id)
    if (b)
      b.onclick = () => {
        f()
        b.blur()
      }
  }
  wire('armFire', () => A.fireball())
  wire('armRun', () => A.fireball(true))
  wire('armReset', () => A.repair())
  A.arm(0)
  A.onLand = () => {
    if (inWater(cam.position)) {
      A.spray.burst(cam.position, 1.3)
      ears.play('splash', cam.position, { gain: 0.5, rate: 0.9 })
    }
  }

  A.onStep = () => {
    if (!inWater(cam.position)) ears.play('thud', null, { gain: 0.09, rate: 1.7 + 0.5 * r(), echo: 0.9 })
  }
  A.onWade = () => r() < 0.3 && ears.play('splash', null, { gain: 0.1, rate: 1.5 + 0.7 * r(), echo: 0.8 })

  const lights = [],
    warm = new T.Color(1, 0.47, 0.16),
    white = new T.Color(1, 0.86, 0.62),
    tint = new T.Color()
  A.blastGlow = []
  A.stepHavoc = dt => {
    fly(dt)
    debris.step(dt)
    tunnel.step(dt)
    inside.step(dt)
    if (A.surgeHit > 0) {
      A.surgeHit -= dt
      if (A.surgeHit <= 0) {
        A.hitTubes(new T.Vector3(TUNNEL.x - 0.8, 1.2, FAR + 2.5), 0.72)
        A.swingStraps(new T.Vector3(-6, 1.4, FAR), tunnel.run ? 1.6 : 0.8)
        A.water.splash({ x: TUNNEL.x, z: FAR + 1.6 }, 3.2, 1.7)
      }
    }
    lights.length = 0
    A.blastGlow.length = 0
    A.blastGI.fill(0)
    if (tunnel.run) {
      sweep(dt)
      const age = tunnel.age,
        z = tunnel.front,
        f = 1 + 0.1 * Math.sin(age * 29) + 0.07 * Math.sin(age * 47),
        body = min(1, age * 5) * (1 - smooth(age, 4.6, 7.5)) * f * A.cfg.fireLight
      for (const [back, power] of [
        [1.6, 270],
        [8.5, 130]
      ]) {
        const at = new T.Vector3(back < 3 ? -3.2 : -2.6, 1.9, min(z - back, back < 3 ? NEAR - 3.5 : 2)),
          within = cam.position.x < -7.6 && cam.position.y < 2.4
        if (within && back < 3) {
          at.x = -5.2
          at.z = min(at.z, cam.position.z + 0.9 + 0.5 * Math.sin(age * 5.3))
          at.y = 1.55 + 0.25 * Math.sin(age * 7.1)
        }
        if (at.z < FAR + 1) continue
        const p = (within ? 0.62 : 1) * power * body * (back < 3 ? 1 - 0.75 * smooth(z, NEAR, NEAR + 14) : 1)
        if (p < 0.5) continue
        lights.push({ at, power: p, rgb: warm })
        const share = A.blastShare(at.z)
        for (let i = 0; i < 4; i++) A.blastGI[i] += (share[i] * p * (within ? 3.4 : 1)) / 10
      }
    }
    const roar = inside.light(lights, warm, A.cfg.fireLight)
    if (roar) {
      const share = A.blastShare(4.5)
      for (let i = 0; i < 4; i++) A.blastGI[i] += share[i] * roar * 0.5
      if (inside.age < inside.hold)
        for (let i = 0; i < 2; i++) {
          w.set(-7.7 - 0.6 * r(), 0.5 + 1.3 * r(), 3.2 + 0.8 * (r() - 0.5))
          v.set(-1.5 - 2.5 * r(), 0.4 + 1.6 * r(), 1 + 5 * r())
          debris.spark(w, v, 0.5 + 1.4 * r(), {
            drag: 1 + r(),
            trail: 0.02,
            wide: 0.0016 + 0.002 * r(),
            bright: 10 + 14 * r()
          })
        }
    }
    for (const b of all) {
      if (!b.on) continue
      b.t += dt
      const t = b.t
      if (t > b.f.duration - 0.03) {
        b.on = b.f.visible = false
        continue
      }
      b.f.seek(t)
      b.f.visible = true
      b.f.ring.visible = b.f.ring.visible && b.ring
      const f = 1 + 0.12 * Math.sin(t * 31 + b.s) + 0.08 * Math.sin(t * 53)
      let power, hot
      if (b.fuel) {
        power = (900 * exp(-16 * t) + 210 * min(1, t * 9) * exp(-0.62 * t) * (1 - smooth(t, 2.3, 4.2))) * f
        hot = exp(-12 * t)
      } else {
        power = 2600 * exp(-30 * t) + 330 * exp(-6.8 * t) * f
        hot = exp(-24 * t)
      }
      power *= b.s * b.s * A.cfg.fireLight * (b.deep ? 0.12 : 1)
      if (power < 0.05) continue
      const lift = b.fuel ? 0.6 + 0.7 * min(1, t * 0.7) : 0.35 + min(0.7, 3 * t)
      lights.push({
        at: v
          .copy(b.f.position)
          .add(w.set(0, lift * b.s, 0))
          .clone(),
        power,
        rgb: tint.copy(warm).lerp(white, hot).clone(),
        blast: true
      })
      const share = A.blastShare(b.p.z)
      for (let i = 0; i < 4; i++) A.blastGI[i] += (share[i] * power) / 10
      if (t < 0.5)
        A.blastGlow.push({
          at: lights.at(-1).at,
          color: lights.at(-1).rgb,
          power: min(26, power * 0.02),
          size: 0.8 * b.s
        })
    }
    for (const x of flames) {
      if (!x.on) continue
      x.t += dt
      const t = x.t,
        k = smooth(t, 0, 0.7) * (1 - smooth(t, x.life - 4, x.life))
      if (t > x.life) {
        x.on = x.f.visible = false
        x.power = 0
        continue
      }
      x.power = k * x.size
      x.f.visible = k > 0.01
      if (!x.f.visible) continue
      x.f.configure({
        width: 2.1 * x.size * (0.55 + 0.45 * k),
        height: 2.3 * x.size * (0.35 + 0.65 * k),
        power: min(1.5, 0.5 + k),
        steps: max(24, A.cfg.detail * 0.6),
        wind: 0.05 * Math.sin(A.time + x.life),
        seed: Math.floor(x.life * 40)
      })
      x.f.seek(A.time + x.life)
      x.f.position.copy(x.at)
      x.f.visible = true
      const f = 1 + 0.14 * Math.sin(A.time * 12.7 + x.life) + 0.11 * Math.sin(A.time * 21 + x.life * 3)
      lights.push({
        at: v
          .copy(x.at)
          .add(w.set(0, 0.55 * x.size, 0))
          .clone(),
        power: 15 * k * x.size * f * A.cfg.fireLight,
        rgb: warm
      })
      const share = A.blastShare(x.at.z)
      for (let i = 0; i < 4; i++) A.blastGI[i] += (share[i] * 15 * k * x.size) / 10
    }
    lights.sort((a, b) => (b.first || 0) - (a.first || 0) || b.power - a.power)
    const [a] = lights
    if (a) {
      if (key.position.distanceTo(a.at) > 0.3 || shadowAge > 0.4) {
        key.shadow.needsUpdate = true
        shadowAge = 0
      }
      shadowAge += dt
      key.position.copy(a.at)
      key.color.copy(a.rgb)
      key.intensity = a.power
    } else key.intensity = 0
    let sum = 0
    w.set(0, 0, 0)
    for (const l of lights.slice(1)) {
      sum += l.power
      w.addScaledVector(l.at, l.power)
    }
    low.intensity = sum
    if (sum > 0) {
      low.position.copy(w.multiplyScalar(1 / sum))
      low.color.copy(lights[1].rgb)
    }
    if (A.footlight > 0) {
      low.position.set(-7.22, 1.98, 7.5)
      low.color.setRGB(1, 0.72, 0.46)
      low.intensity = A.footlight
    } else if (A.spill > 0) {
      A.cam.position.z > 5.5 ? low.position.set(-7.38, 1.78, 7.2) : low.position.set(-7.3, 2.25, 3.3)
      low.color.setRGB(0.93, 1, 0.9)
      low.intensity = A.spill
    } else if (inside.active() && sum > 0) {
      low.position.copy(inside.glow)
      low.color.setRGB(1, 0.42, 0.13)
      low.intensity = inside.warmth
    }
    if (tunnel.run && a && !inside.active() && cam.position.x < -7.6 && cam.position.y < 2.4) {
      low.position.set(-9.6, 1.75, cam.position.z + 0.6)
      low.color.setRGB(1, 0.42, 0.13)
      low.intensity = min(5.5, a.power * 0.045) * (A.film?.on ? 1 - 0.6 * smooth(A.film.t, 18.1, 18.9) : 1)
    }

    let kick = 0,
      glare = 0,
      warp = 0
    for (let i = recent.length - 1; i >= 0; i--) {
      const e = recent[i]
      e.t += dt
      if (e.t > 3) {
        recent.splice(i, 1)
        continue
      }
      kick += e.near * e.k * (e.slow ? 0.7 * exp(-1.5 * e.t) * min(1, e.t * 6) : exp(-4.2 * e.t))
      if (!e.slow) {
        glare = max(glare, 0.8 * e.near * exp(-16 * e.t))
        warp = max(warp, 0.8 * e.near * e.k * exp(-9 * e.t))
      }
      A.blastPoint = e.at
    }
    if (tunnel.run)
      kick += 1.15 * exp(-(((cam.position.z - tunnel.front) / 9) ** 2)) * exp(-0.12 * tunnel.age)
    A.kick = min(2.6, kick)
    A.glare = min(1, glare)
    A.warp = warp
    if (!recent.length) A.blastPoint = null
    A.smog *= exp(-dt * 0.055)
    ears.step(A.tubesAll, [
      { at: A.fireAt, power: 1.5 * A.fireLevel },
      ...flames.filter(x => x.on).map(x => ({ at: x.at, power: 1.1 * x.power }))
    ])
    const busy = inside.active() || all.some(b => b.on) || flames.some(f => f.on)
    A.fire.active = busy || tunnel.active() || debris.glowing()
  }

  const lighting = b => {
    const L = (b.light ??= {
        direction: new T.Vector3(),
        sun: new T.Color(),
        sky: new T.Color(),
        ground: new T.Color()
      }),
      c = v.copy(b.f.position)
    c.y += 1.4
    let best = 0,
      sum = 0
    for (const l of A.tubesAll) {
      const e = (22 * l.level * A.cfg.tubeLight) / (1.2 + l.at.distanceToSquared(c)) / 3.14
      sum += e
      if (e > best) {
        best = e
        L.direction.subVectors(l.at, c).normalize()
      }
    }
    if (!best) L.direction.set(0, 1, 0)
    L.sun.setRGB(0.8, 1, 0.86).multiplyScalar(best)
    L.sky.setRGB(0.75, 1, 0.84).multiplyScalar(0.02 + 0.22 * (sum - best) + 0.05 * best)
    const glow =
      (A.fireLevel * 26) / (6 + A.fireAt.distanceToSquared(c))
      + (low.intensity * 0.1) / (1 + low.position.distanceToSquared(c))
    L.sky.r += 0.5 * glow
    L.sky.g += 0.19 * glow
    L.sky.b += 0.05 * glow
    L.ground.copy(L.sky).multiplyScalar(0.4)
    return L
  }
  A.fire = {
    active: true,
    effects: new Set(),
    view(depth, color) {
      const n = all.reduce((k, b) => k + (b.on ? 1 : 0), 0),
        ease = n > 1 ? 1 / Math.sqrt(n) : 1
      for (const b of all)
        if (b.on) {
          b.f.stageLighting = lighting(b)
          b.f.uniforms.steps.value = max(26, b.f.settings.steps * ease * (b.t > 3 ? 0.8 : 1))
          b.f.setSceneTextures(depth, color)
        }
      for (const x of flames)
        if (x.on) {
          x.f.uniforms.steps.value = x.f.settings.steps
          x.f.setSceneTextures(depth, color)
        }
      tunnel.view(depth)
      inside.view(depth)
      debris.view(depth)
    },
    mirror() {
      for (const b of [...all, ...flames])
        if (b.on) {
          b.f.stageLighting = b.light
          b.f.setSceneTextures()
          b.f.uniforms.steps.value = 16
        }
      tunnel.view(null)
      inside.view(null)
      debris.view(null)
    }
  }
  A.warmBlasts = async () => {
    const show = [...all, ...flames].map(b => [b.f, b.f.visible]),
      mask = cam.layers.mask
    show.forEach(([f]) => (f.visible = true))
    tunnel.mesh.visible = inside.mesh.visible = true
    cam.layers.enable(FIRE)
    A.renderer.setRenderTarget(A.hdr)
    const job = A.renderer.compileAsync(scene, cam)
    A.renderer.setRenderTarget(null)
    cam.layers.mask = mask
    show.forEach(([f, v]) => (f.visible = v))
    await job
    const was = ears.play,
      at = new T.Vector3(-3, 0.1, -3)
    ears.play = () => {}
    for (const i of [0, 1]) {
      A.detonate(i, at)
      A.stepScene(1 / 60)
      A.draw(1 / 60)
    }
    tunnel.surge()
    inside.start()
    for (const x of [...all, ...flames]) {
      if (!x.at) Object.assign(x, { p: x.p || at.clone(), s: x.s || 1, fuel: x.f.options?.style === 'tank' })
      x.on = true
      x.t = 0.4
    }
    A.stepScene(1 / 60)
    A.draw(1 / 60)
    ears.play = was
    A.repair()
    A.water.clear()
    A.spray.clear()
  }
}
