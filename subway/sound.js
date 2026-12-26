import { synthesize } from '../effects/core/audio.js'
import { rng } from '../engine/model.js'

export function sound(A) {
  let ac = null,
    out,
    dull,
    dry,
    hall,
    fire,
    hum,
    room,
    on = true,
    ringing = null,
    clinks = 0
  const bank = new Map(),
    r = rng(733),
    RATE = 24000
  const keep = (name, seconds, make) => {
    if (bank.has(name)) return bank.get(name)
    const n = Math.ceil(seconds * RATE),
      b = ac.createBuffer(1, n, RATE),
      d = b.getChannelData(0)
    make(d, n)
    bank.set(name, b)
    return b
  }
  const loop = (d, n, over) => {
    for (let i = 0; i < over; i++) {
      const k = i / over
      d[i] = d[i] * k + d[n - over + i] * (1 - k)
    }
  }
  const make = {
    clink: () =>
      keep('clink', 0.5, (d, n) => {
        const tones = [2310, 3470, 5120, 6890, 8210]
        for (let i = 0; i < n; i++) {
          const t = i / RATE
          let s = (r() * 2 - 1) * Math.exp(-t * 260) * 0.7
          tones.forEach(
            (f, k) => (s += Math.sin(6.283 * f * t) * Math.exp(-t * (34 + 16 * k)) * (0.3 / (1 + k * 0.5)))
          )
          d[i] = s * 0.6
        }
      }),
    glass: () =>
      keep('glass', 1.5, (d, n) => {
        for (let k = 0; k < 46; k++) {
          const at = Math.floor(RATE * (k < 12 ? r() * 0.05 : r() ** 1.6 * 1.1)),
            f = 2600 + 6800 * r(),
            g = 0.12 + 0.3 * r(),
            q = 40 + 70 * r()
          for (let i = 0; i < 4000 && at + i < n; i++)
            d[at + i] += g * Math.sin((6.283 * f * i) / RATE) * Math.exp((-i / RATE) * q)
        }
        for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] + (r() * 2 - 1) * 0.5 * Math.exp((-i / RATE) * 22))
      }),
    thud: () =>
      keep('thud', 0.45, (d, n) => {
        let a = 0
        for (let i = 0; i < n; i++) {
          const t = i / RATE
          a += 0.09 * (r() * 2 - 1 - a)
          d[i] =
            (Math.sin(6.283 * (88 * t + 1.1 * (1 - Math.exp(-40 * t)))) * 0.6 + a * 1.9)
            * Math.exp(-t * 19)
            * Math.min(1, t * 900)
        }
      }),
    splash: () =>
      keep('splash', 2.2, (d, n) => {
        let a = 0,
          b = 0
        for (let i = 0; i < n; i++) {
          const t = i / RATE,
            w = r() * 2 - 1
          a += 0.16 * (w - a)
          b += 0.02 * (w - b)
          const patter = r() < 0.006 * Math.exp(-t * 1.2) ? r() * 0.9 : 0
          d[i] = Math.tanh(
            (a * 1.5 * Math.exp(-t * 3.4) + b * 5 * Math.exp(-t * 6) + patter * w) * Math.min(1, t * 130)
          )
        }
      }),
    drop: () =>
      keep('drop', 0.22, (d, n) => {
        for (let i = 0; i < n; i++) {
          const t = i / RATE
          d[i] = Math.sin(6.283 * (640 * t + 2600 * t * t)) * Math.exp(-t * 30) * Math.min(1, t * 700) * 0.6
        }
      }),
    boom: () => keep('boom', 7, (d, n) => d.set(synthesize('HighExplosive', 7, 0.004, RATE).subarray(0, n))),
    fuel: () =>
      keep('fuel', 7, (d, n) => d.set(synthesize('VehicleExplosion', 7, 0.004, RATE).subarray(0, n)))
  }
  function open() {
    if (ac) return
    ac = new (window.AudioContext || window.webkitAudioContext)()
    out = ac.createGain()
    out.gain.value = on ? 0.9 : 0
    dull = ac.createBiquadFilter()
    dull.type = 'lowpass'
    dull.frequency.value = 20000
    const limit = ac.createDynamicsCompressor()
    limit.threshold.value = -9
    limit.ratio.value = 9
    limit.attack.value = 0.002
    limit.release.value = 0.24
    dull.connect(limit).connect(out).connect(ac.destination)
    dry = ac.createGain()
    dry.connect(dull)
    hall = ac.createConvolver()
    {
      const n = Math.ceil(3.4 * ac.sampleRate),
        b = ac.createBuffer(2, n, ac.sampleRate)
      for (let c = 0; c < 2; c++) {
        const d = b.getChannelData(c)
        let a = 0
        for (let i = 0; i < n; i++) {
          const t = i / ac.sampleRate,
            k = Math.min(0.9, 0.55 * Math.exp(-t * 1.9) + 0.05)
          a += k * (r() * 2 - 1 - a)
          d[i] = a * Math.exp(-t * 1.75) * Math.min(1, t * 90)
        }
        for (const [t, g] of [
          [0.013 + c * 0.004, 0.8],
          [0.027, 0.55],
          [0.071 + c * 0.006, 0.5],
          [0.128, 0.4],
          [0.21 + c * 0.01, 0.28]
        ])
          d[Math.floor(t * ac.sampleRate)] += g
      }
      hall.buffer = b
    }
    const wet = ac.createGain()
    wet.gain.value = 0.42
    hall.connect(wet).connect(dull)
    const noise = keep('noise', 6, (d, n) => {
      let a = 0
      for (let i = 0; i < n; i++) d[i] = (a = a * 0.982 + (r() * 2 - 1) * 0.018) * 6
      loop(d, n, 4000)
    })
    const roar = keep('roar', 6, (d, n) => {
      let a = 0,
        b = 0,
        g = 0
      for (let i = 0; i < n; i++) {
        const w = r() * 2 - 1,
          t = i / RATE
        a += 0.02 * (w - a)
        b += 0.16 * (w - b)
        if (r() < 0.0005) g = r()
        g *= 0.988
        d[i] =
          a * 3.2 * (0.75 + 0.25 * Math.sin(t * 6.283 * 2.17) * Math.sin(t * 6.283 * 0.5))
          + b * 0.25
          + g * (w - b) * 0.3
      }
      loop(d, n, 4000)
    })
    const run = (b, freq, type = 'lowpass') => {
      const s = ac.createBufferSource(),
        g = ac.createGain(),
        q = ac.createBiquadFilter()
      s.buffer = b
      s.loop = true
      s.loopEnd = b.duration - 4000 / RATE
      q.type = type
      q.frequency.value = freq
      g.gain.value = 0
      s.connect(q).connect(g).connect(dry)
      g.connect(hall)
      s.start()
      return { gain: g.gain, filter: q }
    }
    room = run(noise, 240)
    fire = run(roar, 1500)
    hum = ac.createGain()
    hum.gain.value = 0
    hum.connect(dry)
    for (const [f, g] of [
      [120, 0.5],
      [240, 0.26],
      [360, 0.12],
      [600, 0.05]
    ]) {
      const o = ac.createOscillator(),
        q = ac.createGain()
      o.frequency.value = f
      q.gain.value = g
      o.connect(q).connect(hum)
      o.start()
    }
  }
  const play = (name, at, { gain = 1, rate = 1, echo = 0.6, soft = 3 } = {}) => {
    if (!ac || !on || ac.state !== 'running') return
    const s = ac.createBufferSource(),
      g = ac.createGain(),
      e = ac.createGain(),
      far = at ? at.distanceTo(A.cam.position) : 0.5
    s.buffer = make[name]()
    s.playbackRate.value = rate
    g.gain.value = gain / (1 + (far / soft) ** 1.4)
    e.gain.value = (gain * echo) / (1 + far / (soft * 5))
    let last = s
    if (at) {
      const p = ac.createStereoPanner(),
        v = at.clone().applyMatrix4(A.cam.matrixWorldInverse)
      p.pan.value = Math.max(-0.85, Math.min(0.85, v.x / Math.max(1, v.length())))
      s.connect(p)
      last = p
    }
    last.connect(g).connect(dry)
    last.connect(e).connect(hall)
    s.start()
  }
  return {
    open() {
      open()
      ac.resume()
    },
    set(v) {
      on = v
      if (v) {
        open()
        ac.resume()
      }
      if (ac) out.gain.setTargetAtTime(v ? 0.9 : 0, ac.currentTime, 0.1)
    },
    get on() {
      return on && !!ac
    },
    play,
    deafen(k) {
      if (!ac || k < 0.05 || !on) return
      const t = ac.currentTime
      dull.frequency.cancelScheduledValues(t)
      dull.frequency.setValueAtTime(20000, t)
      dull.frequency.setValueAtTime(20000, t + 0.12)
      dull.frequency.exponentialRampToValueAtTime(Math.max(420, 6000 * (1 - k)), t + 0.3)
      dull.frequency.exponentialRampToValueAtTime(20000, t + 2 + 4 * k)
      ringing?.stop()
      const o = (ringing = ac.createOscillator()),
        g = ac.createGain()
      o.frequency.value = 3750
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.022 * k, t + 0.35)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3 + 3 * k)
      o.connect(g).connect(out)
      o.start()
      o.stop(t + 6.2)
    },
    clink(kind, p, v) {
      if (clinks > 5) return
      clinks++
      play(kind === 'chunk' ? 'thud' : 'clink', p, {
        gain: Math.min(0.5, 0.05 * v) * (kind === 'chunk' ? 1.2 : 0.7),
        rate: kind === 'glass' ? 1.4 + 0.6 * r() : 0.6 + 0.9 * r(),
        soft: 2
      })
    },
    step(tubes, flames) {
      clinks = Math.max(0, clinks - 0.5)
      if (!ac || ac.state !== 'running') return
      const t = ac.currentTime,
        p = A.cam.position
      let h = 0
      for (const l of tubes) h += l.level / (1 + l.at.distanceToSquared(p) / 3)
      hum.gain.setTargetAtTime(0.045 * Math.min(1.2, h), t, 0.03)
      room.gain.setTargetAtTime(0.5, t, 0.5)
      let k = 0
      for (const q of flames) k += q.power / (1 + q.at.distanceToSquared(p) / 60)
      fire.gain.setTargetAtTime(Math.min(1.3, 0.55 * k), t, 0.12)
      fire.filter.frequency.setTargetAtTime(500 + 1500 * Math.min(1, k), t, 0.2)
    }
  }
}
