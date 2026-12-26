import * as T from 'three'
import { flashover } from '../subway/flashover.js'
import { FIRE } from '../engine/layers.js'

const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
document.body.append(renderer.domElement)
renderer.extensions.has('EXT_color_buffer_float')
renderer.extensions.has('OES_texture_float_linear')
renderer.toneMapping = T.ACESFilmicToneMapping

const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(68, 16 / 9, 0.06, 400),
  A = { scene, cam, renderer, time: 0, cfg: { detail: 90 } },
  x0 = -8.85

const mat = (c, r = 0.7) => new T.MeshStandardMaterial({ color: c, roughness: r })

const box = (m, x, y, z, w, h, d) => {
  const b = new T.Mesh(new T.BoxGeometry(w, h, d), m)
  b.position.set(x, y, z)
  scene.add(b)
}

const wall = mat('#b9b39c'),
  floor = mat('#4a4438', 0.45),
  seat = mat('#c8502c', 0.4),
  dark = mat('#26241f')

box(floor, x0, -0.05, 3.5, 2.8, 0.1, 16)
box(wall, x0, 2.42, 3.5, 2.8, 0.1, 16)

for (const s of [-1, 1]) {
  box(wall, x0 + s * 1.36, 0.5, 3.5, 0.05, 1.05, 16)
  box(wall, x0 + s * 1.36, 2.1, 3.5, 0.05, 0.6, 16)
  for (let z = -2.4; z < 11; z += 1.6) box(wall, x0 + s * 1.36, 1.4, z + (z > 3 ? 0.6 : 0), 0.05, 0.9, 0.55)
  for (const [p, q] of [
    [-3.1, -2.5],
    [-1.1, 2.45],
    [3.95, 7.45],
    [8.95, 10.2]
  ]) {
    box(seat, x0 + s * 1.0, 0.44, (p + q) / 2, 0.42, 0.05, q - p)
    box(seat, x0 + s * 1.22, 0.7, (p + q) / 2, 0.05, 0.5, q - p)
    box(dark, x0 + s * 1.05, 0.2, (p + q) / 2, 0.36, 0.4, q - p)
  }
  for (const z of [1, 4.6, 7]) box(mat('#999', 0.3), x0 + s * 0.6, 1.2, z, 0.035, 2.4, 0.035)
}

scene.add(new T.AmbientLight('#8fb0a8', 0.12))

const lamps = [0, 1, 2].map(() => {
  const l = new T.PointLight('#ff8a35', 0, 0, 2)
  scene.add(l)
  return l
})

const fire = flashover(A)
window.fire = fire

window.shoot = async (times, w, h, cell, view) => {
  renderer.setPixelRatio(1)
  renderer.setSize(w, h, false)
  cam.aspect = w / h
  const rt = new T.WebGLRenderTarget(w, h, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType)
  })
  const sum = new T.WebGLRenderTarget(w, h, { type: T.FloatType, depthBuffer: false })
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    screen = (fs, uniforms, extra) => {
      const s = new T.Scene(),
        m = new T.Mesh(
          new T.PlaneGeometry(2, 2),
          new T.ShaderMaterial({
            uniforms,
            vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
            fragmentShader: 'varying vec2 st;uniform sampler2D f;uniform float k;' + fs,
            depthTest: false,
            depthWrite: false,
            ...extra
          })
        )
      s.add(m)
      return s
    }
  const add = screen(
    'void main(){gl_FragColor=vec4(texture2D(f,st).rgb*k,1.);}',
    { f: { value: rt.texture }, k: { value: 1 } },
    { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true }
  )
  const show = screen(
    'void main(){vec3 c=texture2D(f,st).rgb,b=vec3(0.);for(int i=0;i<40;i++){float a=float(i)*2.4,r=.004*float(i)*.6;b+=max(texture2D(f,st+r*vec2(cos(a)*.56,sin(a))).rgb-1.,0.)/40.;}gl_FragColor=vec4((c+.16*b)*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    { f: { value: sum.texture }, k: { value: 0.8 } }
  )
  show.children[0].material.toneMapped = true
  const cols = Math.min(times.length, 3),
    sheet = document.createElement('canvas')
  sheet.width = w * cols
  sheet.height = h * Math.ceil(times.length / cols)
  const g = sheet.getContext('2d')
  const [ex = -9.17, ey = 0.74, ez = 9.35, lx = -8.55, ly = 1.15, lz = 3.2, fov = 68] = view
  cam.position.set(ex, ey, ez)
  cam.lookAt(lx, ly, lz)
  cam.fov = fov
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  fire.cell = cell
  const began = performance.now()
  fire.start({ suck: 3.9, blast: 4.75 })
  const says = []
  let t = 0
  for (const [n, goal] of times.entries()) {
    const list = [],
      go = dt => {
        A.time += dt
        fire.step(dt)
        t += dt
      }
    while (t < goal - 1e-4) go(1 / 144)
    const N = 6
    renderer.setRenderTarget(sum)
    renderer.setClearColor(0, 1)
    renderer.clear()
    A.shoots = true
    for (let i = 0; i < N; i++) {
      go(1 / 48 / N)
      list.length = 0
      fire.light(list, new T.Color(1, 0.47, 0.16), 1)
      lamps.forEach((l, k) => {
        const s = list[k]
        l.intensity = s ? s.power : 0
        if (s) l.position.copy(s.at)
      })
      lamps[2].intensity = fire.warmth
      lamps[2].position.copy(fire.glow)
      cam.layers.set(0)
      renderer.setRenderTarget(rt)
      renderer.setClearColor(0x05080a, 1)
      renderer.clear()
      renderer.toneMapping = T.NoToneMapping
      renderer.render(scene, cam)
      cam.layers.set(FIRE)
      fire.view(null)
      fire.mesh.material.depthTest = true
      const dep = rt.depthTexture
      renderer.autoClear = false
      fire.view(dep)
      const lit = (window.flame ??= new T.WebGLRenderTarget(w, h, {
        type: T.HalfFloatType,
        depthBuffer: false
      }))
      renderer.setRenderTarget(lit)
      renderer.setClearColor(0, 0)
      renderer.clear()
      renderer.render(scene, cam)
      window.mixer ??= screen(
        'void main(){gl_FragColor=texture2D(f,st);}',
        { f: { value: lit.texture }, k: { value: 1 } },
        {
          blending: T.CustomBlending,
          blendSrc: T.OneFactor,
          blendDst: T.OneMinusSrcAlphaFactor,
          transparent: true,
          premultipliedAlpha: true
        }
      )
      renderer.setRenderTarget(rt)
      renderer.render(window.mixer, ortho)
      add.children[0].material.uniforms.k.value = 1 / N
      renderer.setRenderTarget(sum)
      renderer.render(add, ortho)
      renderer.autoClear = true
    }
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.setRenderTarget(null)
    renderer.render(show, ortho)
    g.drawImage(renderer.domElement, (n % cols) * w, Math.floor(n / cols) * h)
    g.fillStyle = '#fff'
    g.font = '16px Arial'
    g.fillText(goal.toFixed(2), (n % cols) * w + 8, Math.floor(n / cols) * h + 20)
    says.push(
      [
        goal,
        'heat',
        fire.state.heat.toFixed(3),
        'reach',
        fire.state.reach.toFixed(1),
        Math.round(performance.now() - began) + 'ms'
      ].join(' ')
    )
  }
  return says.join('\n') + '@@' + sheet.toDataURL('image/png')
}
