import { TUNNEL, FAR } from './layout.js'

export const GRIDS = [
  { name: 'hall', lo: [-10.4, -0.3, -22.6], hi: [2.3, 3.7, 12.6], n: [15, 5, 37], at: [0, 0, 0] },
  { name: 'tunnel', lo: [-0.9, -0.3, -44.5], hi: [1.75, 2.3, -23.7], n: [4, 4, 14], at: [0, 0, 37] },
  { name: 'cars', lo: [-9.95, 0.3, -19.6], hi: [-7.75, 2.1, 10.3], n: [4, 4, 27], at: [5, 0, 37] }
]

export const ROOMS = [
  [
    [TUNNEL.x - TUNNEL.r - 0.2, -1.5, TUNNEL.end - 0.5],
    [TUNNEL.x + TUNNEL.r + 0.2, 3.2, FAR - 0.02]
  ],
  [
    [-10.16, -0.05, -20.0],
    [-7.54, 2.5, 10.62]
  ]
]

export const CABIN = [
  [-10.14, -0.06, -28],
  [-7.56, 2.5, 10.62]
]

export const BORROW = [
  ROOMS[0].map((v, i) => v.map(q => q + (i ? 0.25 : -0.25))),
  [
    [-10.25, -0.45, -28],
    [-7.45, 2.66, 10.75]
  ]
]

export const BLASTS = [
  [-0.6, 0.9, 7.5],
  [-3.0, 0.9, -0.5],
  [-0.6, 0.9, -9.5],
  [-2.2, 0.9, -18.5]
]

export const GROUPS = [
  'near',
  'middle',
  'far',
  'fire',
  'car1',
  'car2',
  'car3',
  'blast0',
  'blast1',
  'blast2',
  'blast3'
]
