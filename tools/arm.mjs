import fs from 'fs'
import zlib from 'zlib'
import { arm } from '../body/flesh.js'

const file = 'assets/body.bin',
  raw = zlib.inflateRawSync(fs.readFileSync(file)),
  n = raw.readUInt32LE(0),
  head = JSON.parse(raw.subarray(4, 4 + n).toString()),
  { round, min, max } = Math

let at = 4 + n
const keep = {}

for (const [name, part] of Object.entries(head))
  for (const k in part) {
    const d = part[k]
    if (!Array.isArray(d)) continue
    const size = d[0] === 'delta' ? d[1] * 2 : ['Uint8Array', 'Int8Array'].includes(d[0]) ? d[1] : 0
    if (!size) continue
    keep[name + ' ' + k] = raw.subarray(at, at + size)
    at += size
  }

if (at !== raw.length) throw Error('The body file is not laid out as expected: ' + at + ' of ' + raw.length)
const a = arm(+process.argv[2] || 0.86),
  o = (head.arm = {}),
  own = {}

const put = (k, b) => {
  o[k] = ['Uint8Array', b.length]
  own[k] = Buffer.from(b)
}

const small = (k, list, unit, stride = 3) => {
  const q = Int16Array.from(list, v => max(-32000, min(32000, round(v / unit)))),
    m = q.length,
    b = new Uint8Array(m * 2)
  for (let c = 0; c < stride; c++) {
    let last = 0
    for (let i = c, j = 0; i < m; i += stride, j++) {
      const d = ((q[i] - last) << 16) >> 16,
        z = ((d << 1) ^ (d >> 31)) & 65535,
        t = (c * m) / stride + j
      last = q[i]
      b[t] = z & 255
      b[m + t] = z >> 8
    }
  }
  o[k] = ['delta', m, unit, stride]
  own[k] = Buffer.from(b)
}

small('pos', a.pos, 0.02)
small('nor', a.nor, 1 / 16000)
const len = a.idx.length,
  hi = new Uint8Array(len * 3)
let last = 0

a.idx.forEach((v, i) => {
  const d = v - last,
    z = ((d << 1) ^ (d >> 31)) >>> 0
  last = v
  hi[i] = z & 255
  hi[i + len] = (z >> 8) & 255
  hi[i + 2 * len] = (z >> 16) & 255
})

put('idx3', hi)
put('si', Uint8Array.from(a.si))
const sw = new Uint8Array(a.sw.length)

for (let i = 0; i < sw.length; i += 4) {
  let left = 255
  for (let k = 0; k < 4; k++) {
    const u = k === 3 ? left : min(left, round(a.sw[i + k] * 255))
    sw[i + k] = u
    left -= u
  }
  sw[i] += sw[i + 3]
  sw[i + 3] = 0
}

put('sw', sw)
put('on', a.on)
put('own', a.own)
const parts = []

for (const [name, part] of Object.entries(head))
  for (const k in part)
    if (Array.isArray(part[k])) {
      const b = name === 'arm' ? own[k] : keep[name + ' ' + k]
      if (b) parts.push(b)
    }

const h = Buffer.from(JSON.stringify(head)),
  l = Buffer.alloc(4)
l.writeUInt32LE(h.length)
const z = zlib.deflateRawSync(Buffer.concat([l, h, ...parts]), { level: 9 })
fs.writeFileSync(file, z)

console.log(
  'arm',
  a.pos.length / 3,
  'points,',
  len / 3,
  'triangles, file',
  (z.length / 1048576).toFixed(2),
  'MB'
)
