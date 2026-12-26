import * as T from 'three'
import { installUmbra } from '../engine/umbra.js'
import { field, trace } from '../engine/field.js'
import stored from '../assets/light.json'
import { group } from '../engine/model.js'
import { pipeline } from '../engine/pipeline.js'
import { finishBakes } from '../engine/surfaces.js'
import { probes } from '../engine/probes.js'
import { walking } from '../engine/walk.js'
import { studio } from '../engine/studio.js'
import { subway, places, ground, keepInside } from '../subway/index.js'
import { flood } from '../subway/flood.js'
import { havoc } from '../subway/havoc.js'
import { film } from '../subway/film.js'
import { CABIN } from '../subway/light.js'
import { WALL, LEFT, NEAR, FAR, CEIL, WATER, TUNNEL, TRAINX } from '../subway/layout.js'
import { person, warmPerson } from '../body/man.js'

const page = '<!doctype html>\n' + document.documentElement.outerHTML
installUmbra(CABIN)
const query = new URLSearchParams(location.search)
const canvas = document.getElementById('view')

const sorry = t => {
  document.getElementById('phase').textContent = t
  document.body.classList.add('failed')
}

let renderer

try {
  renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
} catch (e) {
  sorry('This scene needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari.')
  throw e
}

canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault()
  const b = document.getElementById('hint')
  b.textContent = 'The graphics were interrupted. Reload the page to carry on.'
  b.classList.add('stay')
})

renderer.outputColorSpace = T.SRGBColorSpace
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.info.autoReset = false
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(45, 1.6, 0.06, 400)
cam.rotation.order = 'YXZ'
const small = matchMedia('(pointer:coarse)').matches || query.has('small')

const A = (window.Aether = {
  small,
  version: BUILD,
  page,
  canvas,
  renderer,
  scene,
  cam,
  cfg: {},
  settings: [],
  props: new Map(),
  places,
  gpuTargets: new Set(),
  time: 0,
  playing: false,
  sunDirty: false
})

A.object = (name, type, x, y, z, ry = 0) => {
  const g = group(scene, name, x, y, z, ry)
  g.body = group(g, name)
  g.userData = { class: type }
  A.props.set(name, g)
  return g
}

const began = performance.now()
A.marks = []

const phase = async t => {
  A.marks.push([t, Math.round(performance.now() - began)])
  document.getElementById('phase').textContent = t
  await new Promise(r => setTimeout(r, 20))
}

const dark = () => {
  const px = new Float32Array(32)
  for (let i = 0; i < 8; i++) px.set([0.0055, 0.0075, 0.0062, 1], i * 4)
  const t = new T.DataTexture(px, 4, 2, T.RGBAFormat, T.FloatType)
  t.mapping = T.EquirectangularReflectionMapping
  t.needsUpdate = true
  return t
}

const zones = () => {
  const box = [
    [LEFT, WATER, FAR],
    [WALL, CEIL, NEAR]
  ]
  return [
    {
      name: 'near',
      at: [-0.6, 1.5, 7.6],
      own: /^(Tiled vault 1|Column [12]|Bench 1|Entrance wall|Station sign 1|Tube light (1|6|7))$/,
      box: [box[0], [box[1][0], box[1][1], NEAR]]
    },
    {
      name: 'middle',
      at: [-0.6, 1.5, -3.6],
      own: /^(Tiled vault 2|Column [345]|Bench 2|Platform|Ceiling|Vault ribs|Ceiling pipes|Station sign 2|Rubble|Back vault|Tube light (2|3|8|9)|Flooded track)$/,
      box
    },
    {
      name: 'far',
      at: [-0.6, 1.5, -16.6],
      own: /^(Tiled vault 3|Column [67]|Bench 3|Tunnel wall|Dark portal|Fire tunnel|Tube light (4|5|10))$/,
      box
    },
    { name: 'train', at: [-6.0, 1.45, -2.4], own: /^Train/, box: [[TRAINX, WATER, FAR], box[1]] },
    {
      name: 'inside 1',
      at: [TRAINX + 0.2, 1.45, 3.6],
      own: /^Carriage 1/,
      box: [
        [TRAINX - 1.21, 0, -4.1],
        [TRAINX + 1.21, 2.4, 10.5]
      ]
    },
    {
      name: 'inside 2',
      at: [TRAINX + 0.2, 1.45, -11.4],
      own: /^Carriage [23]/,
      box: [
        [TRAINX - 1.21, 0, -19.8],
        [TRAINX + 1.21, 2.4, -5.2]
      ]
    }
  ].map(z => ({ ...z, size: 256 }))
}

async function open() {
  await phase('Draining the tunnels')
  A.sky = dark()
  A.skyGain = 1
  pipeline(A)
  field(A)
  warmPerson(renderer)
  await phase('Building the station')
  subway(A)
  flood(A)
  havoc(A)
  film(A)
  const wetten = A.floorWater
  A.floorWater = on => {
    wetten(on)
    A.water.plain(!on)
  }
  A.settings.push(['You', ['person', 'Show your body in Play', 0, 1, 1, 1]])
  await finishBakes(renderer)
  for (const [, ...rows] of A.settings) for (const [key, , , , , value] of rows) A.cfg[key] = value
  A.defaults = { ...A.cfg }
  for (const g of A.props.values())
    g.userData.home = [...g.position.toArray(), ...g.rotation.toArray().slice(0, 3), ...g.scale.toArray()]
  A.light = () => A.probeSoon?.()
  A.beforeDraw = () => {
    if (A.sunDirty) {
      A.sunDirty = false
      A.shadeSoon()
    }
    A.lamps(A.cfg)
    for (const f of A.nearby) f(cam.position)
    A.mirrorPass()
    A.likenessPass()
    A.water?.pass()
  }
  A.stepScene = dt => {
    A.stepDoors(dt)
    A.stepTubes(dt)
    A.stepHavoc(dt)
    A.stepStraps(dt)
    A.stepFlood(dt)
  }
  A.keepInside = keepInside
  walking(A, ground)
  await phase('Getting dressed')
  await person(A)
  await phase('Setting up reflections')
  A.stepTubes(0)
  probes(A, zones())
  A.joinField()
  if (stored) A.loadField(stored.light)
  A.lamps(A.cfg)
  A.water.refresh()
  A.traceLight = o => {
    A.tracing = true
    A.water.mesh.visible = false
    try {
      return JSON.stringify({ light: trace(A, o) })
    } finally {
      A.tracing = false
      A.water.mesh.visible = true
      A.shadeSoon()
    }
  }
  await studio(A, phase)
}

open().catch(e => {
  console.error('FAIL', e)
  document.getElementById('phase').textContent = 'Aether could not start: ' + e.message
  document.body.classList.add('failed')
})
