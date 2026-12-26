import * as T from 'three'
import { noise } from './surfaces.js'

const BEADS = 16000,
  PUFFS = 260,
  SHEETS = 6,
  G = 9.81,
  TAU = Math.PI * 2

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function lampGLSL(A) {
  if (!A.field) return ''
  const text = T.ShaderChunk.lights_pars_begin,
    a = text.indexOf('uniform int aeCount'),
    b = text.indexOf('uniform float aeMode', a)
  return a < 0 || b < 0 ? '' : text.slice(a, b)
}

const lightGLSL = lamps => `
  ${lamps}
  uniform vec3 keyAt[2],keyRgb[2],wetFill;
  vec3 sprayLight(vec3 p,float ahead){
    vec3 v=normalize(p-cameraPosition),sum=wetFill;
    for(int i=0;i<2;i++){
      vec3 l=keyAt[i]-p;
      float d2=max(dot(l,l),.12);
      float c=.5+.5*dot(l*inversesqrt(d2),v);
      sum+=keyRgb[i]/d2*(.16+ahead*c*c*c*c);
    }
${
  lamps
    ? `    for(int j=0;j<aeCount;j++){
      int i=aeLive[j];
      vec3 l=aeLampAt[i].xyz-p;
      float d2=dot(l,l);
      if(d2>aeLampAt[i].w)continue;
      l*=inversesqrt(d2);
      float k=aeLampLight(i,p,l,l,d2);
      if(k<=0.)continue;
      float c=.5+.5*dot(l,v);
      sum+=aeLampRgb[i]*k*(.16+ahead*c*c*c*c);
    }
    float w;
    sum+=aeBounce(p,vec3(0.,1.,0.),w)*aeVolume*.12;`
    : ''
}
    return sum/(1.+max(sum.r,max(sum.g,sum.b))*.22);
  }`

const flight = `
  uniform float clock,roof;
  vec3 path(vec3 o,vec3 v,float drag,float t){
    float e=exp(-drag*t),g=${G.toFixed(2)};
    return o+vec3(v.x,v.y+g/drag,v.z)*(1.-e)/drag-vec3(0.,g*t/drag,0.);
  }
  vec3 speed(vec3 v,float drag,float t){
    float e=exp(-drag*t),g=${G.toFixed(2)};
    return vec3(v.x*e,(v.y+g/drag)*e-g/drag,v.z*e);
  }`

export function makeSpray(A, water, { roof = 1e3, ground = (x, z) => water.level + 0.55 } = {}) {
  const { scene, renderer } = A,
    group = new T.Group(),
    lamps = lampGLSL(A)
  group.name = 'Spray'
  scene.add(group)
  water.skip.push(group)
  const key = [new T.Vector3(), new T.Vector3()],
    rgb = [new T.Vector3(), new T.Vector3()]
  const u = {
    ...(A.field?.u || {}),
    clock: { value: 0 },
    roof: { value: roof },
    keyAt: { value: key },
    keyRgb: { value: rgb },
    wetFill: { value: new T.Vector3(0.012, 0.014, 0.012) },
    high: { value: 1080 },
    amount: { value: 1 }
  }
  const ranged = (name, geo, n) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    a.setUsage(T.DynamicDrawUsage)
    geo.setAttribute(name, a)
    return a
  }
  const pool = water.areas[0],
    middle = new T.Vector3((pool.x0 + pool.x1) / 2, water.level, (pool.z0 + pool.z1) / 2)
  const quad = n => {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.instanceCount = n
    return g
  }
  const add = (geo, material, name, order) => {
    const m = new T.Mesh(geo, material)
    m.frustumCulled = false
    geo.boundingBox = new T.Box3(middle, middle)
    geo.boundingSphere = new T.Sphere(middle, 0)
    m.name = name
    m.raycast = () => {}
    m.renderOrder = order
    group.add(m)
    return m
  }
  const blend = {
    uniforms: u,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor
  }

  const beadGeo = quad(BEADS),
    from = ranged('from', beadGeo, BEADS),
    going = ranged('going', beadGeo, BEADS),
    kind = ranged('kind', beadGeo, BEADS)
  for (let i = 0; i < BEADS; i++) from.setW(i, -1e4)
  const beads = add(
    beadGeo,
    new T.ShaderMaterial({
      ...blend,
      vertexShader: `
  attribute vec4 from,going,kind;
  uniform float high,amount;
  varying vec2 at;
  varying vec3 lit;
  varying float solid;
  ${flight}
  ${lightGLSL(lamps)}
  void main(){
    float t=clock-from.w;
    gl_Position=vec4(2.,2.,2.,1.);
    if(t<0.||t>kind.y||amount<=0.)return;
    vec3 p=path(from.xyz,going.xyz,kind.x,t),v=speed(going.xyz,kind.x,t);
    if(p.y>roof)return;
    vec4 a=viewMatrix*vec4(p,1.);
    vec3 vv=(viewMatrix*vec4(v,0.)).xyz;
    if(a.z>-.12)return;
    float px=-a.z/(projectionMatrix[1][1]*.5*high);
    float real=going.w*(1.-.35*smoothstep(.0,1.2,t)),r=max(real,px*.62);
    float shutter=.0042*length(vv.xy)*.5;
    vec2 d=length(vv.xy)>1e-4?normalize(vv.xy):vec2(0.,1.),s=vec2(-d.y,d.x);
    float reach=r+shutter+min(.013,real*3.2)*exp(-t*6.)*kind.w;
    at=position.xy;
    a.xy+=d*position.y*reach+s*position.x*r;
    solid=min(1.,real*real/(r*r)*2.6)*min(1.,(r*2.4)/reach+.35)*smoothstep(kind.y,kind.y-.03,t)*min(1.,amount);
    lit=sprayLight(p,1.5);
    gl_Position=projectionMatrix*a;
  }`,
      fragmentShader: `
  varying vec2 at;
  varying vec3 lit;
  varying float solid;
  void main(){
    float slim=mix(1.,.62+.38*at.y,.6),x=at.x/slim,r2=x*x+at.y*at.y;
    if(r2>1.)discard;
    vec2 k=vec2(x+.28,at.y-.38);
    float rim=smoothstep(.35,.95,r2),core=exp(-dot(k,k)*16.),low=exp(-dot(k+vec2(-.55,.85),k+vec2(-.55,.85))*7.);
    float a=solid*smoothstep(1.,.72,r2);
    gl_FragColor=vec4(lit*(.13+.50*rim+2.6*core+.55*low)*a,a*(.10+.34*rim));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
    }),
    'Droplets',
    6
  )

  const COLS = 112,
    ROWS = 26,
    sheetGeo = new T.InstancedBufferGeometry()
  {
    const p = [],
      idx = []
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) p.push(i / COLS, j / ROWS, 0)
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const a = j * (COLS + 1) + i,
          b = a + COLS + 1
        idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    sheetGeo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    sheetGeo.setIndex(idx)
    sheetGeo.instanceCount = SHEETS
  }
  const base = ranged('base', sheetGeo, SHEETS),
    form = ranged('form', sheetGeo, SHEETS),
    more = ranged('more', sheetGeo, SHEETS)
  for (let i = 0; i < SHEETS; i++) base.setW(i, -1e4)
  const sheets = add(
    sheetGeo,
    new T.ShaderMaterial({
      ...blend,
      vertexShader: `
  attribute vec4 base,form,more;
  uniform float amount;
  varying vec2 at;
  varying vec3 lit,way,turned;
  varying float age,seed,film;
  ${noise}
  ${flight}
  ${lightGLSL(lamps)}
  vec3 place(vec2 q,float t){
    float a=q.x*${TAU.toFixed(6)},s=more.z;
    float lobes=vn(vec2(q.x*13.,s),13.)*.6+vn(vec2(q.x*31.,s+3.),31.)*.4;
    float fast=mix(.18,1.,pow(q.y,.8))*(1.+(lobes-.5)*(.25+.95*q.y));
    float lean=form.y*(1.+.35*(vn(vec2(q.x*7.,s+9.),7.)-.5));
    vec2 out2=vec2(cos(a),sin(a));
    vec3 v=vec3(out2.x*sin(lean),cos(lean),out2.y*sin(lean))*form.x*fast;
    vec3 o=base.xyz+vec3(out2.x,0.,out2.y)*form.z*(.55+.45*q.y)*(1.+.25*(lobes-.5));
    vec3 p=path(o,v,.45,t);
    p.xz+=(vec2(vn(vec2(q.x*19.,q.y*5.+t*1.2+s),19.),vn(vec2(q.x*23.,q.y*6.-t+s+5.),23.))-.5)*.38*t*(.3+q.y);
    return p;
  }
  void main(){
    float t=clock-base.w;
    gl_Position=vec4(2.,2.,2.,1.);
    if(t<0.||t>form.w||amount<=0.)return;
    vec2 q=position.xy;
    vec3 p=place(q,t),e=place(q+vec2(.004,0.),t)-p,f=place(q+vec2(0.,.01),t)-p;
    turned=normalize(cross(f,e)+vec3(0.,1e-5,0.));
    way=normalize(cameraPosition-p);
    p.y=min(p.y,roof);
    at=q;
    age=t/form.w;
    seed=more.z;
    film=more.x*smoothstep(${(water.level - 0.12).toFixed(3)},${(water.level + 0.03).toFixed(3)},p.y);
    lit=sprayLight(p,1.1);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
      fragmentShader: `
  varying vec2 at;
  varying vec3 lit,way,turned;
  varying float age,seed,film;
  ${noise}
  void main(){
    vec2 q=vec2(at.x*36.,at.y*7.);
    float per=36.;
    float warp=fb(q*.5+seed,per*.5,3);
    float web=1.-smoothstep(.0,.55,cells(vec2(at.x*46.+warp*1.7,at.y*9.-age*1.5+seed),46.).y);
    float strings=fb(vec2(at.x*88.+warp*2.4,at.y*3.2-age*2.+seed),88.,4);
    float body=.42*web+.72*strings+.25*(fb(q*1.7+seed,per*1.7,4)-.5);
    float tear=mix(.12,.98,pow(smoothstep(.0,1.,age),.55))+.30*smoothstep(.55,1.,at.y)*smoothstep(.02,.3,age)-.10*(1.-at.y);
    float w=fwidth(body)+.02;
    float a=smoothstep(tear-w*.5,tear+w+.05,body)*film;
    a*=smoothstep(1.,.72,age);
    if(a<.004)discard;
    float edge=smoothstep(tear+.13,tear+.015,body),roll=smoothstep(.80,.97,at.y+.10*(strings-.5));
    float cord=smoothstep(.50,.74,strings)*smoothstep(.05,.4,at.y);
    vec2 crease=vec2(dFdx(body),dFdy(body))/w;
    vec3 n=normalize(normalize(turned)+vec3(crease.x,crease.y,crease.x)*.55);
    float facing=abs(dot(n,normalize(way)));
    float F=.03+.97*pow(1.-facing,3.);
    float glint=smoothstep(.60,.78,fb(vec2(at.x*150.+warp*5.,at.y*22.-age*5.+seed),150.,3));
    float thick=clamp(.13+.60*edge+.65*roll+.45*cord,0.,1.);
    a*=smoothstep(.0,.22,at.y);
    vec3 c=lit*(thick*.55+F*.75+glint*(.25+thick)*1.5);
    gl_FragColor=vec4(c*a,a*clamp(.05+thick*.42+F*.22,0.,.8));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
    }),
    'Water sheets',
    5
  )

  const puffGeo = quad(PUFFS),
    pFrom = ranged('from', puffGeo, PUFFS),
    pGoing = ranged('going', puffGeo, PUFFS),
    pKind = ranged('kind', puffGeo, PUFFS)
  for (let i = 0; i < PUFFS; i++) pFrom.setW(i, -1e4)
  const mist = add(
    puffGeo,
    new T.ShaderMaterial({
      ...blend,
      vertexShader: `
  attribute vec4 from,going,kind;
  uniform float amount;
  varying vec2 at;
  varying vec3 lit;
  varying float solid,seed,age,feet,white;
  ${flight}
  ${lightGLSL(lamps)}
  void main(){
    float t=clock-from.w;
    gl_Position=vec4(2.,2.,2.,1.);
    if(t<0.||t>kind.y||amount<=0.)return;
    age=t/kind.y;
    seed=kind.z;
    white=step(.5,kind.w);
    vec3 p=from.xyz+going.xyz*(1.-exp(-kind.x*t))/kind.x-vec3(0.,.16*t*t/(1.+t*.8),0.),v=going.xyz;
    if(white>.5){
      p=path(from.xyz,going.xyz,kind.x,t);
      v=speed(going.xyz,kind.x,t);
    }
    float r=going.w*mix(.35+1.1*(1.-exp(-2.6*t)),.45+.9*(1.-exp(-3.5*t)),white);
    p.y=min(p.y,roof-.1);
    vec4 a=viewMatrix*vec4(p,1.);
    float turn=seed*40.+t*.3*(seed-.5);
    vec2 vv=(viewMatrix*vec4(v,0.)).xy,d=length(vv)>.05?normalize(vv):vec2(0.,1.);
    if(d.y<0.)d=-d;
    vec2 e=white>.5?vec2(d.y,-d.x):vec2(cos(turn),sin(turn));
    at=position.xy;
    vec2 o=e*position.x*r*mix(1.,.62,white)+vec2(-e.y,e.x)*position.y*r*(1.+white*(.35+.10*length(vv)));
    a.xy+=o;
    a.z+=r*.4;
    solid=kind.w*smoothstep(0.,.06,t)*pow(1.-age,1.6)*smoothstep(.25,1.1,-a.z)*min(1.,amount);
    feet=p.y+o.y-(${water.level.toFixed(3)});
    lit=sprayLight(p,mix(.55,.9,white));
    lit/=1.+(1.-white)*max(lit.r,max(lit.g,lit.b))*.55;
    gl_Position=a.z>-.05?vec4(2.,2.,2.,1.):projectionMatrix*a;
  }`,
      fragmentShader: `
  varying vec2 at;
  varying vec3 lit;
  varying float solid,seed,age,feet,white;
  ${noise}
  void main(){
    float r=length(at);
    if(r>1.)discard;
    vec2 q=at*1.7+seed*31.;
    float n=fb(q+fb(q*1.3+9.,4096.,3)*1.2-age*.4,4096.,5);
    float grain=fb(q*9.,4096.,3);
    float a=solid*smoothstep(1.,.15,r+.75*(.5-n))*smoothstep(.22,.75,n+.14*grain+.12*(1.-r));
    a*=smoothstep(0.,.22,feet)*(1.-r*r)*1.25;
    if(white>.5){
      vec2 k=vec2(at.x*5.+seed*50.,at.y*1.7-age*1.3+seed*17.);
      float curl=fb(k*.7+3.,4096.,3)-.5;
      float streak=fb(k*vec2(2.2,1.)+curl*2.2,4096.,5),drops=fb(k*vec2(7.,3.6)+curl*3.,4096.,3);
      float own=streak*.62+drops*.50+.34*(1.-r)-.12;
      float cut=mix(.40,.80,pow(age,.7));
      a=solid*smoothstep(cut,cut+.16,own)*smoothstep(1.,.62,r)*smoothstep(0.,.10,feet);
      float bright=.34+.75*smoothstep(cut,cut+.34,own)+.9*smoothstep(.60,.78,drops);
      gl_FragColor=vec4(lit*a*bright,a*.72);
    }else gl_FragColor=vec4(lit*a*(.40+.35*grain),a*.55);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
    }),
    'Mist',
    4
  )

  let rand = random(40961)
  const landings = [],
    drips = []
  let bead = 0,
    puff = 0,
    sheet = 0,
    clock = 0
  const fall = (o, v, drag, t) => {
    const e = (1 - Math.exp(-drag * t)) / drag
    return [o[0] + v[0] * e, o[1] + (v[1] + G / drag) * e - (G * t) / drag, o[2] + v[2] * e]
  }
  function land(o, v, drag) {
    if (v[1] > 0) {
      const top = Math.log(1 + (v[1] * drag) / G) / drag
      if (fall(o, v, drag, top)[1] > roof) {
        let a = 0,
          b = top
        for (let i = 0; i < 9; i++) {
          const m = (a + b) / 2
          fall(o, v, drag, m)[1] > roof ? (b = m) : (a = m)
        }
        return { t: a, at: fall(o, v, drag, a), roofed: true }
      }
    }
    let lo = 0.02,
      hi = 0.05
    const over = t => {
      const p = fall(o, v, drag, t),
        floor = water.inside(p[0], p[2]) ? water.level : ground(p[0], p[2])
      return p[1] > floor || (v[1] > 0 && t < v[1] / (G + v[1] * drag))
    }
    while (over(hi) && hi < 6) {
      lo = hi
      hi += 0.12
    }
    for (let i = 0; i < 7; i++) {
      const m = (lo + hi) / 2
      over(m) ? (lo = m) : (hi = m)
    }
    return { t: hi, at: fall(o, v, drag, hi) }
  }
  const drop = (o, v, size, drag, late, tail, mark) => {
    const i = bead++ % BEADS,
      end = land(o, v, drag)
    from.setXYZW(i, ...o, clock + late)
    going.setXYZW(i, ...v, size)
    kind.setXYZW(i, drag, end.t, rand(), tail)
    from.needsUpdate = going.needsUpdate = kind.needsUpdate = true
    if (end.roofed) {
      if (tail && rand() < 0.35)
        drop(
          [end.at[0], roof - 0.01, end.at[2]],
          [v[0] * 0.08, 0, v[2] * 0.08],
          size * 1.1,
          0.2,
          late + end.t + 0.05 + 1.6 * rand() * rand(),
          0,
          mark || 0.03
        )
    } else if (mark && water.inside(end.at[0], end.at[2]))
      landings.push({ t: clock + late + end.t, x: end.at[0], z: end.at[2], s: mark })
    return end
  }

  const burst = (point, strength = 1, { column = strength > 3 } = {}) => {
    const s = Math.min(10, Math.max(0.05, strength)),
      o = [point.x, water.level, point.z],
      wide = 0.1 + 0.13 * s,
      punch = 2.1 + 1.05 * Math.sqrt(s) * (s > 2 ? 1.35 : 1)
    const put = (speed, lean, radius, last, film) => {
      const i = sheet++ % SHEETS
      base.setXYZW(i, o[0], o[1], o[2], clock)
      form.setXYZW(i, speed, lean, radius, last)
      more.setXYZW(i, film, 0, Math.floor(rand() * 90) + 1, 0)
      base.needsUpdate = form.needsUpdate = more.needsUpdate = true
    }
    if (s > 0.25) {
      put(punch, 0.62, wide * 0.8, 0.46 + 0.06 * s, 1)
      if (column) {
        put(punch * 1.35, 0.3, wide * 0.7, 0.45 + 0.06 * s, 0.9)
      }
    }
    const jets = Math.round(Math.min(230, 26 + 30 * s)),
      each = Math.round(Math.min(26, 13 + 2 * s)),
      every = Math.max(1, Math.round((jets * each) / Math.min(220, 24 + 40 * s)))
    for (let j = 0, i = 0; j < jets; j++) {
      const a = rand() * TAU,
        up = column && rand() < 0.5,
        lean = up ? 0.02 + 0.26 * rand() : 0.3 + 0.66 * rand(),
        clump = 0.8 + 0.4 * Math.sin(a * 5 + s) * Math.sin(a * 13 + 2 * s),
        lead = punch * (up ? 0.9 + 1.5 * Math.pow(rand(), 0.8) : 0.6 + 0.75 * rand()) * clump,
        q = wide * (0.45 + 0.55 * rand()),
        late = rand() * rand() * (column ? 0.16 : 0.05),
        fat = 0.5 + 0.9 * rand()
      for (let k = 0; k < each; k++, i++) {
        const along = Math.pow(rand(), 0.6),
          v = lead * (0.35 + 0.65 * along),
          off = 0.035 + 0.13 * (1 - along) * rand(),
          b = a + (rand() - 0.5) * off * 2,
          c = lean + (rand() - 0.5) * off,
          size = (0.0011 + 0.0056 * Math.pow(rand(), 5)) * fat * Math.min(1.7, 0.86 + 0.16 * s),
          drag = 0.25 + 0.0024 / size
        drop(
          [o[0] + Math.cos(b) * q, o[1] + 0.02, o[2] + Math.sin(b) * q],
          [Math.cos(b) * Math.sin(c) * v, Math.cos(c) * v, Math.sin(b) * Math.sin(c) * v],
          size,
          drag,
          late + 0.02 * rand(),
          1,
          i % every ? 0 : 0.022 + 0.09 * Math.min(1, size / 0.006)
        )
      }
    }
    const thick = column ? Math.round(Math.min(70, 16 + 7 * s)) : Math.round(3 + 4 * s)
    if (s > 0.6)
      for (let i = 0; i < thick; i++) {
        const k = puff++ % PUFFS,
          a = rand() * TAU,
          up = column ? Math.pow(rand(), 0.8) : 0.25 * rand(),
          lean = 0.55 * (1 - up) + 0.06,
          v = punch * (0.55 + 1.55 * up) * (0.8 + 0.4 * rand()),
          q = wide * (0.25 + 0.5 * rand()) * (1 - 0.5 * up)
        pFrom.setXYZW(
          k,
          o[0] + Math.cos(a) * q,
          o[1] - 0.02,
          o[2] + Math.sin(a) * q,
          clock + 0.1 * rand() * up
        )
        pGoing.setXYZW(
          k,
          Math.cos(a) * Math.sin(lean) * v,
          Math.cos(lean) * v,
          Math.sin(a) * Math.sin(lean) * v,
          (column ? 0.16 + 0.055 * s : 0.13 + 0.04 * s) * (0.7 + 0.6 * rand())
        )
        pKind.setXYZW(
          k,
          0.5 + 0.6 * rand(),
          Math.min(1.9, (0.32 + 0.21 * v * 0.8) * (0.85 + 0.3 * rand())),
          rand(),
          0.72 + 0.25 * rand()
        )
        pFrom.needsUpdate = pGoing.needsUpdate = pKind.needsUpdate = true
      }
    const m = Math.round(Math.min(46, 3 + 6 * s))
    if (s > 0.6)
      for (let i = 0; i < m; i++) {
        const k = puff++ % PUFFS,
          a = rand() * TAU,
          tall = column ? rand() : 0.4 * rand(),
          out = wide * (0.3 + 1.1 * rand())
        pFrom.setXYZW(
          k,
          o[0] + Math.cos(a) * out * 0.6,
          o[1] + 0.05,
          o[2] + Math.sin(a) * out * 0.6,
          clock + 0.03 * rand()
        )
        pGoing.setXYZW(
          k,
          Math.cos(a) * punch * 0.55 * (1 - 0.6 * tall),
          punch * (0.35 + 2.4 * tall),
          Math.sin(a) * punch * 0.55 * (1 - 0.6 * tall),
          0.22 + 0.13 * s * (0.6 + 0.8 * rand())
        )
        pKind.setXYZW(k, 2.6 + rand(), 1.1 + 0.32 * s * (0.6 + rand()), rand(), 0.2 + 0.16 * rand())
        pFrom.needsUpdate = pGoing.needsUpdate = pKind.needsUpdate = true
      }
    if (column)
      for (let i = 0; i < 6 + 5 * s; i++) {
        const a = rand() * TAU,
          far = wide * (0.3 + 1.9 * Math.sqrt(rand()))
        landings.push({
          t: clock + 0.18 + 0.16 * s * (0.3 + rand()),
          x: o[0] + Math.cos(a) * far,
          z: o[2] + Math.sin(a) * far,
          s: 0.35 + 0.16 * s * rand(),
          r: 0.13 + 0.2 * rand()
        })
      }
    water.splash({ x: point.x, z: point.z }, s, wide * 1.35)
  }

  const drip = (point, size = 0.0028) => {
    const o = [point.x, point.y, point.z],
      e = drop(o, [0, 0, 0], size, 0.12, 0, 0, 0)
    drips.push({ t: clock + e.t, x: e.at[0], y: e.at[1], z: e.at[2], wet: water.inside(e.at[0], e.at[2]) })
    return e.t
  }

  const world = new T.Vector3()
  const step = dt => {
    clock += dt
    for (let i = landings.length - 1; i >= 0; i--)
      if (landings[i].t <= clock) {
        const l = landings[i]
        water.splash(l, l.s, l.r ?? 0.07 + 0.35 * l.s)
        landings[i] = landings.at(-1)
        landings.pop()
      }
    for (let i = drips.length - 1; i >= 0; i--)
      if (drips[i].t <= clock) {
        const d = drips.splice(i, 1)[0]
        if (d.wet) water.splash(d, 0.12, 0.08)
        for (let k = 0; k < 7; k++) {
          const a = rand() * TAU,
            v = 0.5 + 0.9 * rand()
          drop(
            [d.x, d.y + 0.004, d.z],
            [Math.cos(a) * v * 0.45, v, Math.sin(a) * v * 0.45],
            0.0007 + 0.0009 * rand(),
            1.2,
            0,
            0,
            0
          )
        }
        api.onDrip?.(d)
      }
    u.clock.value = clock
    u.amount.value = A.cfg?.waterSpray ?? 1
    u.high.value = renderer.getDrawingBufferSize(size2).y
    ;[A.fireKey, A.fireLow].forEach((l, i) => {
      if (l && l.intensity > 0) {
        l.getWorldPosition(world)
        key[i].copy(world)
        rgb[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity)
      } else rgb[i].set(0, 0, 0)
    })
  }
  const size2 = new T.Vector2()
  const api = {
    burst,
    drip,
    step,
    group,
    uniforms: u,
    landings,
    clear() {
      clock = bead = puff = sheet = 0
      rand = random(40961)
      for (const [a, n] of [
        [from, BEADS],
        [pFrom, PUFFS],
        [base, SHEETS]
      ]) {
        for (let i = 0; i < n; i++) a.setW(i, -1e4)
        a.needsUpdate = true
      }
      landings.length = drips.length = 0
    },
    dispose() {
      group.removeFromParent()
      water.skip.splice(water.skip.indexOf(group), 1)
      for (const m of [beads, sheets, mist]) {
        m.geometry.dispose()
        m.material.dispose()
      }
    }
  }
  return api
}
