import * as T from 'three'
import { FIRE } from '../engine/layers.js'
import { takeNoise, takeCells } from '../effects/volumes/noise.js'
import { TRAINX } from './layout.js'
import { blaze } from './blaze.js'

const smooth = T.MathUtils.smoothstep,
  { min, max, exp, sin, abs } = Math

export const DOOR = { x: TRAINX + 1.36, z: 3.2 }

const LO = [TRAINX - 1.4, -0.05, -3.4],
  HI = [TRAINX + 1.4, 2.35, 11],
  WINDOWS = [-6.55, -3.35, -1.68, 1.68, 3.35, 6.55].map(z => z + 3.2),
  BINS = 12

const solid = (x, y, z) => {
  const a = abs(x - TRAINX),
    roof = 2.24 - 0.55 * max(0, a - 0.75) ** 2 * 2.2
  if (a > 1.3 || y > roof || y < 0) return true
  for (const [p, q] of [
    [-3.1, -2.5],
    [-1.1, 2.45],
    [3.95, 7.45],
    [8.95, 10.2]
  ])
    if (z > p && z < q) return (a > 0.8 && y < 0.46) || (a > 1.12 && y < 0.95)
  return false
}

const open = (x, y, z) => {
  if (z < LO[2] + 0.2 || z > HI[2] - 0.3) return y > 0.2 && y < 2.1 && abs(x - TRAINX) < 0.95
  return x > TRAINX && y > 1.05 && y < 1.8 && WINDOWS.some(w => abs(z - w) < 0.48)
}

const mouth = (x, y, z) => x > DOOR.x - 0.34 && y < 2.0 && abs(z - DOOR.z) < 0.56

const look = `
  precision highp float;precision highp sampler2D;precision highp sampler3D;
  uniform sampler3D flow,cells;uniform sampler2D depth,vel,stuff;uniform bool useDepth;uniform vec2 range,dice;
  uniform ivec4 grid;uniform vec3 lo,hi;uniform float h,clock,steps,extra,gain;
  varying vec3 at;varying vec4 clip;
  vec4 tri(sampler2D s,vec3 p){
    vec3 n=vec3(grid.xyz);p=clamp(p,vec3(.5),n-.5);
    float x=p.x-.5,i=floor(x),f=x-i,w=float(grid.w),j=min(i+1.,n.x-1.);vec2 size=vec2(textureSize(s,0)),q=vec2(p.z,p.y);
    return mix(textureLod(s,(vec2(mod(i,w)*n.z,floor(i/w)*n.y)+q)/size,0.),textureLod(s,(vec2(mod(j,w)*n.z,floor(j/w)*n.y)+q)/size,0.),f);
  }
  vec3 heat(float t){
    vec3 c=vec3(.10,.008,.0006)*smoothstep(.16,.34,t);
    c=mix(c,vec3(.62,.085,.004),smoothstep(.30,.48,t));
    c=mix(c,vec3(2.1,.46,.022),smoothstep(.44,.68,t));
    c=mix(c,vec3(5.2,1.85,.16),smoothstep(.66,.92,t));
    return mix(c,vec3(11.,5.6,1.3),smoothstep(.94,1.35,t));
  }
  void main(){
    vec3 o=cameraPosition,d=normalize(at-o),inv=1./(sign(d)*max(abs(d),vec3(1e-6))+vec3(equal(d,vec3(0.)))*1e-6);
    vec3 a=(lo-o)*inv,b=(hi-o)*inv,mn=min(a,b),mx=max(a,b);
    float t0=max(0.,max(mn.x,max(mn.y,mn.z))),t1=min(mx.x,min(mx.y,mx.z));
    if(useDepth){
      float z=texelFetch(depth,ivec2(gl_FragCoord.xy),0).x;
      z=(range.x*range.y)/(range.y-z*(range.y-range.x));
      t1=min(t1,z*length(at-o)/clip.w);
    }
    if(t1<=t0)discard;
    float jit=fract(52.982*fract(dot(gl_FragCoord.xy+dice+floor(clock*60.)*vec2(5.588,3.17),vec2(.06711056,.00583715))));
    float span=t1-t0,trans=1.,p1=fract(clock*2.9),p2=fract(clock*2.9+.5),k1=1.-abs(2.*p1-1.);
    vec3 color=vec3(0.);
    for(int i=0;i<220;i++){
      if(float(i)>=steps||trans<.008)break;
      float s0=pow(float(i)/steps,1.25),s1=pow((float(i)+1.)/steps,1.25),ds=span*(s1-s0);
      vec3 p=o+d*(t0+span*mix(s0,s1,jit)),g=(p-lo)/h;
      vec4 v=tri(vel,g),s=tri(stuff,g);
      if(s.y+s.z+v.w<.02)continue;
      vec3 w=v.xyz*.345;w*=min(1.,.42/(length(w)+1e-4));vec3 b1=p-w*(p1-.5),b2=p-w*(p2-.5)+.37;
      vec4 n=mix(texture(cells,b2*.52),texture(cells,b1*.52),k1)-.5;
      vec4 m=mix(texture(cells,b2*1.37+.3*n.xyz),texture(cells,b1*1.37+.3*n.xyz),k1)-.5;
      vec4 e=extra>.5?mix(texture(cells,b2*3.3+.3*m.xyz),texture(cells,b1*3.3+.3*m.xyz),k1)-.5:vec4(0.);
      s=tri(stuff,g+(.055*n.xyz+.030*m.xyz+.014*e.xyz)/h);
      float close=exp(-1.1*(t0+span*s0)),fine=n.w*.9+m.w*.75+e.w*.6;if(close>.2){vec4 q=mix(texture(cells,b2*7.1+.25*m.xyz),texture(cells,b1*7.1+.25*m.xyz),k1)-.5;fine=fine*(1.+1.5*close)+close*(.9*q.w-.16);}
      float t=s.y*(.92+1.15*fine)+.045*min(v.w,5.);
      float lit=smoothstep(.24,.40,t);
      float edge=smoothstep(.02,.16,s.z+.4*s.x+.05*v.w+.12*fine*step(.03,s.y));
      float body=edge*(1.5+7.*min(s.z,1.6)+5.*lit);
      vec3 glow=heat(t)*lit*body*gain;
      float k=body+1e-4,pass=exp(-k*ds);
      vec3 grey=body*vec3(.0035,.0031,.0028);
      color+=trans*(glow+grey)/k*(1.-pass);
      trans*=pass;
    }
    if(trans>.999)discard;
    gl_FragColor=vec4(min(color,vec3(60.)),1.-trans);
  }`

const sense = `
  precision highp float;precision highp int;precision highp sampler2D;
  uniform sampler2D stuff;uniform ivec4 grid;
  ivec2 cell(ivec3 c){return ivec2((c.x%grid.w)*grid.z+c.z,(c.x/grid.w)*grid.y+c.y);}
  void main(){
    float z=floor(gl_FragCoord.x)*float(grid.z)/${BINS}.,sum=0.,high=0.,all=0.;
    for(int i=0;i<9;i++)for(int j=0;j<9;j++)for(int k=0;k<8;k++){
      vec4 s=texelFetch(stuff,cell(ivec3((vec3(float(i)+.5,float(j)+.5,0.)/9.)*vec3(grid.xyz)+vec3(0.,0.,z+(float(k)+.5)*float(grid.z)/${BINS * 8}.))),0);
      float e=s.y*s.y*s.y*s.y*min(1.,.2+2.*s.z);sum+=e;high+=e*(float(j)+.5)/9.;all+=s.y;
    }
    gl_FragColor=vec4(sum/648.,high/max(sum,1e-4),all/648.,1.);
  }`

const PLAN = { suck: 4.6, blast: 5.5, stop: 9 }

export function flashover(A) {
  let sim = null
  const u = {
    flow: { value: takeNoise() },
    cells: { value: takeCells() },
    depth: { value: null },
    vel: { value: null },
    stuff: { value: null },
    useDepth: { value: false },
    range: { value: new T.Vector2(0.06, 400) },
    grid: { value: new T.Vector4(1, 1, 1, 1) },
    lo: { value: new T.Vector3(...LO) },
    hi: { value: new T.Vector3(...HI) },
    h: { value: 0.1 },
    dice: A.dice?.pixel ?? { value: new T.Vector2() },
    extra: { value: 0 },
    clock: { value: 0 },
    gain: { value: 1 },
    steps: { value: 64 }
  }
  const mesh = new T.Mesh(
    new T.BoxGeometry(1, 1, 1),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
      vertexShader: `varying vec3 at;varying vec4 clip;
  void main(){at=(modelMatrix*vec4(position,1.)).xyz;clip=gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}`,
      fragmentShader: look
    })
  )
  mesh.name = 'Fire in the car'
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.layers.set(FIRE)
  mesh.renderOrder = -1
  mesh.scale.subVectors(u.hi.value, u.lo.value)
  mesh.position.addVectors(u.hi.value, u.lo.value).multiplyScalar(0.5)
  mesh.visible = false
  A.scene.add(mesh)
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    gauge = new T.WebGLRenderTarget(BINS, 1, {
      type: T.FloatType,
      depthBuffer: false,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter
    }),
    reader = new T.Scene(),
    bins = new Float32Array(BINS * 4)
  const probe = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: sense,
      uniforms: { stuff: u.stuff, grid: u.grid },
      depthTest: false,
      depthWrite: false
    })
  )
  probe.frustumCulled = false
  reader.add(probe)
  const build = h => {
    if (sim && abs(sim.h - h) < 1e-6) return sim
    sim?.dispose()
    sim = blaze({ renderer: A.renderer, lo: LO, hi: HI, h, solid, open, mouth })
    u.grid.value.copy(sim.grid)
    u.h.value = h
    u.hi.value.copy(sim.hi)
    mesh.scale.subVectors(u.hi.value, u.lo.value)
    mesh.position.addVectors(u.hi.value, u.lo.value).multiplyScalar(0.5)
    return sim
  }
  let age = -1,
    left = 0,
    plan = PLAN
  const glow = new T.Vector3(),
    state = { reach: 0, heat: 0, fill: 0, bins }
  const drive = t => {
    const d = sim.dials,
      puff = 0.5 + 0.5 * sin(t * 7.3) * sin(t * 3.1 + 1),
      suck = smooth(t, plan.suck, plan.suck + 0.12) * (1 - smooth(t, plan.blast - 0.12, plan.blast)),
      blast = t >= plan.blast ? 1 : 0,
      b = t - plan.blast
    const pour = t < plan.suck ? 1 : 0
    d.jet.value =
      pour * (1.7 + 2.1 * puff + 6.5 * exp(-t * 3.2)) - 7 * suck + blast * (8 + 13 * exp(-max(0, b) * 1.4))
    d.feed.value = pour * (0.8 + 0.5 * puff + 0.6 * exp(-t * 2)) + blast * (1.7 - 0.8 * smooth(b, 0.25, 0.6))
    d.air.value = blast ? 0.62 : 0.42
    d.heat.value = blast ? 0.86 : 0.8
    d.aim.value.set(-1, 0.16 + 0.1 * sin(t * 2.1), 0.22 * sin(t * 4.3))
    d.wide.value = blast ? 1.5 : 0.9
    d.swell.value = blast ? 3.4 : 1.1
    d.cool.value = (blast ? 2 : 1.9 - 0.7 * smooth(t, 0.5, 2)) + 5 * suck
    d.fade.value = 0.75 + 5 * suck
    d.fresh.value = 6 * suck
  }
  return {
    mesh,
    state,
    glow,
    warmth: 0,
    cell: 0,
    start(when) {
      plan = typeof when === 'object' ? { ...PLAN, ...when } : PLAN
      build(this.cell || (A.shootCell ?? 0.075))
      sim.clear()
      age = 0
      left = 0
      bins.fill(0)
      u.vel.value = sim.vel
      u.stuff.value = sim.stuff
    },
    stop() {
      age = -1
      mesh.visible = false
      state.heat = state.reach = state.fill = 0
    },
    get age() {
      return age
    },
    get hold() {
      return plan.suck
    },
    get plan() {
      return plan
    },
    active: () => age >= 0,
    step(dt) {
      if (age < 0) return
      if (age > plan.stop) return this.stop()
      const beat = sim.h < 0.045 ? 1 / 144 : 1 / 90
      left = min(left + dt, beat * 4)
      let went = false
      while (left >= beat) {
        left -= beat
        age += beat
        drive(age)
        sim.step(beat)
        went = true
      }
      u.clock.value = A.time
      mesh.visible = true
      if (!went) return
      u.vel.value = sim.vel
      u.stuff.value = sim.stuff
      const was = A.renderer.getRenderTarget()
      A.renderer.setRenderTarget(gauge)
      A.renderer.render(reader, eye)
      A.renderer.readRenderTargetPixels(gauge, 0, 0, BINS, 1, bins)
      A.renderer.setRenderTarget(was)
      let sum = 0,
        far = 0
      for (let i = 0; i < BINS; i++) {
        const z = LO[2] + ((i + 0.5) / BINS) * (sim.hi.z - LO[2])
        sum += bins[i * 4]
        if (bins[i * 4 + 2] > 0.05) far = max(far, z - DOOR.z)
      }
      state.heat = sum
      state.reach = far
      state.fill = min(1, sum * 2)
    },
    light(list, rgb, power) {
      if (age < 0) return 0
      const near = [0, 0, 0, 0, 0],
        rest = [0, 0, 0, 0, 0]
      for (let i = 0; i < BINS; i++) {
        const z = LO[2] + ((i + 0.5) / BINS) * (sim.hi.z - LO[2]),
          e = bins[i * 4],
          y = bins[i * 4 + 1] * 2.35,
          into = z > 6.2 ? near : rest
        into[0] += e
        into[1] += e * z
        into[2] += e * y
      }
      const put = (q, first) => {
        const p = 24 * q[0] ** 0.72 * power
        if (p > 0.02)
          list.push({
            at: new T.Vector3(
              TRAINX + 0.1,
              T.MathUtils.clamp(q[2] / q[0], 0.7, 1.75),
              min(q[1] / q[0], A.cam.position.z - 0.6)
            ),
            power: p,
            rgb,
            first
          })
        return p
      }
      const p = put(rest, 1) + put(near, 0)
      glow.set(TRAINX - 0.35, 1.7, 8.6)
      this.warmth = min(12, p * 0.2)
      return p
    },
    view(depth, camera = A.cam) {
      u.depth.value = depth
      u.useDepth.value = !!depth
      u.range.value.set(camera.near, camera.far)
      u.steps.value = depth ? (A.shoots ? 110 : A.cfg.detail * 1.2) : 24
      u.extra.value = depth ? 1 : 0
      mesh.material.depthTest = !depth
    }
  }
}
