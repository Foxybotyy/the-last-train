import * as T from 'three'
import { rng } from '../engine/model.js'
import { FIRE } from '../engine/pipeline.js'
import { stock } from './rubble.js'
import { BED, WATER, EDGE, BACK, TUNNEL, push } from './layout.js'

const rand = rng(9001),
  wet = p => (p.x > EDGE && p.z > TUNNEL.end) || p.x < BACK

export const inWater = wet

function shape(A, kind) {
  if (kind === 'tile') return new T.BoxGeometry(0.146, 0.146, 0.012)
  if (kind === 'glass') {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.2, 0, -0.1, 0.7, 0], 3))
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    return g
  }
  const from = stock(A)[kind === 'chunk' ? 'crumb' : 'flake'].shapes[1]
  return from.clone().scale(1.8, 1.8, 1.8)
}

export function bits(A) {
  const { scene } = A,
    pools = {},
    m4 = new T.Matrix4(),
    size = new T.Vector3(),
    turn = new T.Quaternion(),
    axis = new T.Vector3(),
    tint = new T.Color(),
    none = new T.Matrix4().makeScale(0, 0, 0)
  const holder = new T.Group()
  holder.name = 'Debris'
  scene.add(holder)
  const make = (kind, count, material) => {
    const mesh = new T.InstancedMesh(shape(A, kind), material, count)
    mesh.name = 'Debris ' + kind
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = true
    mesh.raycast = () => {}
    const list = Array.from({ length: count }, (_, i) => {
      mesh.setMatrixAt(i, none)
      mesh.setColorAt(i, tint.setRGB(1, 1, 1))
      return {
        p: new T.Vector3(),
        v: new T.Vector3(),
        q: new T.Quaternion(),
        a: new T.Vector3(1, 0, 0),
        w: 0,
        s: 1,
        r: 0.02,
        on: false,
        wait: 0,
        still: 0,
        under: false
      }
    })
    mesh.count = 0
    holder.add(mesh)
    return (pools[kind] = { mesh, list, next: 0, live: 0, kind })
  }
  const std = o => new T.MeshStandardMaterial({ roughness: 0.85, ...o })
  const few = A.small ? 0.4 : 1
  make('tile', Math.round(520 * few), std({ roughness: 0.2 }))
  make('chunk', Math.round(420 * few), stock(A).crumb.mat)
  make('flake', Math.round(420 * few), stock(A).flake.mat)
  make(
    'glass',
    Math.round(320 * few),
    std({ roughness: 0.06, side: T.DoubleSide, transparent: true, opacity: 0.55 })
  )
  const add = (kind, p, v, s, rgb, wait = 0) => {
    const k = pools[kind],
      i = k.next++ % k.list.length,
      b = k.list[i]
    b.p.copy(p)
    b.v.copy(v)
    b.s = s
    b.r = kind === 'tile' ? 0.012 : Math.max(0.006, s * (kind === 'chunk' ? 0.6 : 0.12))
    b.a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    b.q.setFromAxisAngle(b.a, rand() * 6)
    b.w = (4 + 16 * rand()) * (rand() < 0.5 ? -1 : 1)
    b.on = true
    b.wait = wait
    b.still = 0
    b.under = p.y < WATER
    k.mesh.count = Math.max(k.mesh.count, i + 1)
    k.mesh.setColorAt(i, kind === 'chunk' ? tint.setRGB(...rgb).multiplyScalar(4.4) : tint.setRGB(...rgb))
    k.mesh.instanceColor.needsUpdate = true
    k.mesh.setMatrixAt(i, wait ? none : m4.compose(b.p, b.q, size.setScalar(s)))
    k.live++
    return b
  }
  let budget = 0
  const step = dt => {
    budget = Math.min(5, budget + dt * 90)
    for (const kind in pools) {
      const k = pools[kind]
      if (!k.live) continue
      k.live = 0
      for (let i = 0; i < k.mesh.count; i++) {
        const b = k.list[i]
        if (!b.on) continue
        k.live++
        if (b.wait > 0) {
          b.wait -= dt
          continue
        }
        const n = Math.min(3, Math.ceil((b.v.length() * dt) / 0.16) || 1),
          h = dt / n
        for (let j = 0; j < n; j++) {
          if (b.under) {
            b.v.multiplyScalar(Math.exp(-3.4 * h))
            b.v.y -= 4.2 * h
          } else {
            b.v.y -= 9.8 * h
            if (kind === 'flake') b.v.multiplyScalar(Math.exp(-2.6 * h))
            else b.v.multiplyScalar(Math.exp(-0.12 * h))
          }
          b.p.addScaledVector(b.v, h)
          const hit = push(b.p, b.r)
          if (hit) {
            const into = b.v.x * hit.x + b.v.y * hit.y + b.v.z * hit.z
            if (into < 0) {
              const bounce = kind === 'flake' ? 1.05 : 1.28
              b.v.x -= hit.x * into * bounce
              b.v.y -= hit.y * into * bounce
              b.v.z -= hit.z * into * bounce
              if (into < -2.2) A.onClink?.(kind, b.p, -into)
              const rub = hit.y > 0.5 ? 0.62 : 0.86
              b.v.x *= rub
              b.v.z *= rub
              b.w *= 0.55
            }
            if (hit.y > 0.5 && b.v.length() < 0.35) b.still += h
          }
        }
        if (!b.under && b.p.y < WATER && wet(b.p)) {
          b.under = true
          if (budget > 1) {
            budget--
            A.water?.splash(
              b.p,
              Math.min(0.9, 0.05 + b.s * (kind === 'chunk' ? 5 : 1.1) * (0.4 + 0.1 * Math.abs(b.v.y))),
              0.06 + b.s * 0.7
            )
            if (b.s > 0.09 && kind !== 'flake') A.spray?.burst(b.p, 0.3 + b.s * 1.6)
          }
        }
        if (b.still > 0.12) {
          b.w *= Math.exp(-14 * dt)
          axis
            .set(0, kind === 'tile' || kind === 'glass' ? 0 : 1, kind === 'tile' || kind === 'glass' ? 1 : 0)
            .applyQuaternion(b.q)
          turn.setFromUnitVectors(axis, axis.clone().set(0, axis.y < 0 ? -1 : 1, 0))
          if (kind !== 'chunk') b.q.slerp(turn.multiply(b.q), 1 - Math.exp(-16 * dt))
          if (b.still > 0.6) b.on = false
        } else if (b.w) {
          turn.setFromAxisAngle(b.a, b.w * dt)
          b.q.premultiply(turn).normalize()
        }
        if (b.p.y < BED - 0.5) b.on = false
        k.mesh.setMatrixAt(i, m4.compose(b.p, b.q, size.setScalar(b.s)))
      }
      k.mesh.instanceMatrix.needsUpdate = true
    }
  }
  const clear = () => {
    for (const kind in pools) {
      const k = pools[kind]
      for (let i = 0; i < k.mesh.count; i++) k.mesh.setMatrixAt(i, none)
      k.mesh.instanceMatrix.needsUpdate = true
      for (const b of k.list) b.on = false
      k.mesh.count = k.next = k.live = 0
    }
  }

  const COUNT = A.small ? 900 : 2600,
    geo = new T.InstancedBufferGeometry(),
    attr = (name, n) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(COUNT * n), n)
      a.setUsage(T.DynamicDrawUsage)
      geo.setAttribute(name, a)
      return a
    }
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.instanceCount = COUNT
  const from = attr('from', 4),
    going = attr('going', 4),
    look = attr('look', 4)
  for (let i = 0; i < COUNT; i++) from.setW(i, -1e4)
  const u = {
    clock: { value: 0 },
    depth: { value: null },
    useDepth: { value: false },
    range: { value: new T.Vector2(0.06, 400) },
    high: { value: 720 },
    brief: { value: 1 },
    gap: { value: 0 },
    was: { value: new T.Matrix4() }
  }
  const sparks = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      vertexShader: `
  attribute vec4 from,going,look;
  uniform float clock,high,brief,gap;uniform mat4 was;
  varying vec3 glow;varying vec2 at;varying float deep;
  vec3 path(float t){
    float d=look.x,e=(1.-exp(-d*t))/d;
    vec3 p=from.xyz+going.xyz*e;p.y-=9.8*(t-e)/d;
    float floor_=from.x>${EDGE.toFixed(2)}||from.x<${BACK.toFixed(2)}?${WATER.toFixed(2)}:.012;
    if(p.y<floor_&&from.y>floor_-.01){float under=floor_-p.y;p.y=floor_+min(.35*under,.10*exp(-under*1.4));}
    return min(p,vec3(9.,4.0,99.));
  }
  void main(){
    float t=clock-from.w;gl_Position=vec4(2.,2.,2.,1.);glow=vec3(0.);at=vec2(0.);deep=0.;
    if(t<0.||t>going.w)return;
    vec3 a=path(t),b=path(max(0.,t-(gap>0.?gap:look.y*brief)));
    vec4 va=viewMatrix*vec4(a,1.),vb=(gap>0.?was:viewMatrix)*vec4(b,1.);
    vec3 along=va.xyz-vb.xyz;vec3 side=normalize(cross(along+vec3(0.,1e-4,0.),va.xyz));
    float own=fract(sin(from.x*317.1+from.z*91.7)*4371.),px=-va.z*2./(high*projectionMatrix[1][1]),w=max(look.z*(.13+.34*own*own),px*.62),age=t/going.w;
    vec4 v=mix(vb,va,position.y);v.xyz+=side*position.x*w;
    v.xyz+=normalize(along+vec3(1e-5))*(position.y-.5)*w*(gap>0.?.8:1.5);
    gl_Position=projectionMatrix*v;at=vec2(position.x,position.y);deep=-v.z;
    float hot=pow(1.-age,1.5),flick=.6+.8*fract(sin(from.x*91.7+floor(clock*31.)*7.3)*4371.);
    glow=mix(vec3(1.,.13,.015),vec3(1.,.62,.24),hot)*look.w*hot*flick*mix(2.4,1.,brief)*(.25+2.6*own*own*own)*min(1.,look.z*(.13+.34*own*own)/w);
  }`,
      fragmentShader: `
  uniform sampler2D depth;uniform bool useDepth;uniform vec2 range;uniform float gap;
  varying vec3 glow;varying vec2 at;varying float deep;
  void main(){
    if(useDepth){
      float z=texelFetch(depth,ivec2(gl_FragCoord.xy),0).x;
      if((range.x*range.y)/(range.y-z*(range.y-range.x))<deep)discard;
    }
    float a=(1.-at.x*at.x)*(gap>0.?.34:pow(clamp(at.y,0.,1.),1.8)*smoothstep(1.,.93,at.y));
    gl_FragColor=vec4(min(glow*a,vec3(60.)),0.);
  }`
    })
  )
  sparks.frustumCulled = false
  sparks.name = 'Sparks'
  sparks.raycast = () => {}
  sparks.layers.set(FIRE)
  sparks.renderOrder = 9
  scene.add(sparks)
  let next = 0,
    last = -1e4,
    then = -1
  const seen = new T.Matrix4()
  const spark = (p, v, life, { drag = 1.4, trail = 0.022, wide = 0.0035, bright = 14, late = 0 } = {}) => {
    const i = next++ % COUNT
    from.setXYZW(i, p.x, p.y, p.z, A.time + late)
    going.setXYZW(i, v.x, v.y, v.z, life)
    look.setXYZW(i, drag, trail, wide, bright)
    from.needsUpdate = going.needsUpdate = look.needsUpdate = true
    last = Math.max(last, A.time + life + late)
  }
  return {
    add,
    step,
    clear,
    spark,
    rand,
    pools,
    glowing: () => A.time < last,
    view(depth) {
      u.clock.value = A.time
      u.depth.value = depth
      u.useDepth.value = !!depth
      sparks.material.depthTest = !depth
      u.range.value.set(A.cam.near, A.cam.far)
      u.high.value = A.renderer.domElement.height
      u.brief.value = A.shoots ? 0.12 : 1
      if (A.time !== then) {
        A.cam.updateMatrixWorld()
        const pass = A.time - then,
          near = A.shoots && pass > 0 && pass < 0.008
        u.was.value.copy(near ? seen : A.cam.matrixWorldInverse)
        u.gap.value = A.shoots ? (near ? pass : 0.003) : 0
        seen.copy(A.cam.matrixWorldInverse)
        then = A.time
      }
    }
  }
}
