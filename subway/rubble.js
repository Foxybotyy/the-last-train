import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch, bake } from '../engine/surfaces.js'
import { std, canvas, rng, mesh } from '../engine/model.js'
import { sculpt, smax, slab, grain3 } from '../engine/sculpt.js'
import { FINE } from '../engine/layers.js'
import { wallHead, wallNormal, wallRough, wallVertex } from './masonry.js'
import { Sheet, bend, gather, level, stack } from './drape.js'
import { IN, bench, seatLine, seatTop } from './carriage.js'
import { SEAT } from './linings.js'
import { BED, WALL, COLX, COLUMNS, EDGE, BACK, NEAR, FAR, TRAINX } from './layout.js'

const { abs, min, max, hypot, sin, cos, floor, exp, round, sign, sqrt, PI } = Math

const AMOUNT = [0.62, 1, 0.7, 0.95, 0.8, 1, 0.75]

export const driftGLSL = `
  float driftAt(vec2 p){
    float i=clamp(floor((${COLUMNS[0].toFixed(2)}-p.y)/4.8+.5),0.,6.),z=${COLUMNS[0].toFixed(2)}-4.8*i;
    vec2 q=max(abs(p-vec2(${COLX.toFixed(2)},z))-vec2(.30,.30),0.);
    float d=(.72+.28*fract(i*.37+.3))*exp(-dot(q,q)*2.6);
    d=max(d,.80*exp(-max(0.,${NEAR.toFixed(1)}-p.y)*2.3));
    return max(d,.55*exp(-max(0.,p.x-(${BACK.toFixed(2)}))*5.5));
  }`

export const driftAt = (x, z) => {
  const i = min(6, max(0, floor((COLUMNS[0] - z) / 4.8 + 0.5))),
    a = max(abs(x - COLX) - 0.3, 0),
    b = max(abs(z - COLUMNS[0] + 4.8 * i) - 0.3, 0)
  return max(
    (0.72 + 0.28 * ((i * 0.37 + 0.3) % 1)) * exp(-(a * a + b * b) * 2.6),
    0.8 * exp(-max(0, NEAR - z) * 2.3),
    0.55 * exp(-max(0, x - BACK) * 5.5)
  )
}

export const mound = (x, z) => {
  const i = min(6, max(0, floor((COLUMNS[0] - z) / 4.8 + 0.5))),
    a = max(abs(x - COLX) - 0.3, 0),
    b = max(abs(z - COLUMNS[0] + 4.8 * i) - 0.3, 0),
    n = grain3(x * 3.1, 1, z * 3.1),
    m = grain3(x * 13, 5, z * 13),
    f = grain3(x * 41, 9, z * 41)
  const h = max(
    AMOUNT[i] * 0.105 * exp(-(a * a + b * b) * (3.4 + 5 * n)),
    0.085 * exp(-max(0, NEAR - z) * (2.6 + 3 * n)),
    0.026 * exp(-max(0, x - BACK) * 9) * n
  )
  return (h - 0.022) * (0.75 + 0.5 * m) + 0.006 * (f - 0.5)
}

function chunk(seed, step) {
  const r = rng(seed),
    thick = 0.2 + 0.1 * r(),
    lean = (r() - 0.5) * 0.3,
    sides = 5 + floor(r() * 3),
    cuts = Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.75 * (r() - 0.5)) / sides) * 2 * PI,
        y = (r() - 0.5) * 0.75,
        q = sqrt(1 - y * y)
      return [q * cos(a), y, q * sin(a), 0.33 + 0.19 * r()]
    }),
    snaps = Array.from({ length: 3 }, () => {
      const a = r() * 2 * PI,
        y = (r() < 0.5 ? -1 : 1) * (0.45 + 0.35 * r()),
        q = sqrt(1 - y * y)
      return [q * cos(a), y, q * sin(a), 0.33 + 0.1 * r()]
    }),
    stones = Array.from({ length: 70 }, () => [
      (r() - 0.5) * 1.05,
      (r() - 0.5) * 0.66,
      (r() - 0.5) * 1.05,
      0.018 + 0.036 * r() ** 1.6
    ])
  const f = (x, y, z) => {
    const bow =
      0.085 * (grain3(x * 3.1 + seed, y * 3.1, z * 3.1) - 0.5)
      + 0.05 * (grain3(x * 9, y * 9 + seed, z * 9) - 0.5)
      + 0.026 * (grain3(x * 23, y * 23, z * 23 + seed) - 0.5)
    let d = -9
    for (const [a, b, c, k] of cuts) d = max(d, x * a + y * b + z * c - k)
    for (const [a, b, c, k] of snaps) d = max(d, x * a + y * b + z * c - k)
    d += bow
    for (const [a, b, c, k] of stones) {
      const q = hypot(x - a, (y - b) * 1.25, z - c) - k
      if (q < 0.03) d = min(d, max(q, d - k * 0.62))
    }
    const top = y + lean * x - thick,
      low = -y - thick * 0.96
    return max(
      d,
      top + 0.006 * (grain3(x * 14, seed, z * 14) - 0.5),
      low + 0.012 * (grain3(x * 20, seed + 5, z * 20) - 0.5)
    )
  }
  return sculpt(f, [-0.62, -0.42, -0.62], [0.62, 0.42, 0.62], step)
}

function splinter(seed, detail, faces = 8) {
  const r = rng(seed),
    planes = Array.from({ length: faces }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / faces + (r() - 0.5) * 0.7,
        a = i * 2.4 + 1.6 * r(),
        q = sqrt(max(0, 1 - y * y))
      return [q * cos(a), y, q * sin(a), 0.2 + 0.24 * r()]
    }),
    g = new T.IcosahedronGeometry(1, detail),
    p = g.attributes.position,
    v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let k = 0.62
    for (const [a, b, c, d] of planes) {
      const o = v.x * a + v.y * b + v.z * c
      if (o > 0.05) k = min(k, d / o)
    }
    k *= 1 + 0.13 * (grain3(v.x * 3 + seed, v.y * 3 + 4, v.z * 3) - 0.5)
    p.setXYZ(i, v.x * k * 1.1, v.y * k * 0.78, v.z * k)
  }
  g.computeVertexNormals()
  return g
}

function lump(seed, step, { flat = 0.75, rough = 0.05, faces = 11 } = {}) {
  const r = rng(seed),
    planes = Array.from({ length: faces }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / faces + (r() - 0.5) * 0.3,
        a = i * 2.4 + r(),
        q = sqrt(max(0, 1 - y * y))
      return [q * cos(a), y, q * sin(a), 0.34 + 0.16 * r()]
    })
  const f = (x, y, z) => {
    let d = -9
    for (const [a, b, c, k] of planes) d = smax(d, x * a + (y / flat) * b + z * c - k, 0.05)
    d *= flat
    return (
      d
      + rough * (grain3(x * 7 + seed, y * 7, z * 7) - 0.5)
      + rough * 0.55 * (grain3(x * 17, y * 17 + seed, z * 17) - 0.5)
    )
  }
  return sculpt(f, [-0.62, -0.55, -0.62], [0.62, 0.55, 0.62], step)
}

function brick(seed, half, step = 0.0066) {
  const r = rng(seed),
    chips = Array.from({ length: 6 }, () => [
      (r() < 0.5 ? -1 : 1) * 0.1,
      (r() < 0.5 ? -1 : 1) * 0.031,
      (r() < 0.5 ? -1 : 1) * 0.047,
      0.012 + 0.02 * r()
    ]),
    cut = r() * 0.06
  return sculpt(
    (x, y, z) => {
      let d = slab(x, y, z, 0.1, 0.031, 0.047, 0.002) + 0.0024 * (grain3(x * 90, y * 90, z * 90 + seed) - 0.5)
      for (const [a, b, c, q] of chips)
        d = smax(
          d,
          q - hypot(x - a, y - b, z - c) + 0.018 * (grain3(x * 60 + a, y * 60, z * 60) - 0.5),
          0.004
        )
      if (half)
        d = smax(
          d,
          x * 0.93
            + z * 0.35 * (seed % 2 ? 1 : -1)
            - 0.02
            + cut * 0.3
            + 0.022 * (grain3(x * 34, y * 34, z * 34 + seed) - 0.5),
          0.003
        )
      return d
    },
    [-0.112, -0.042, -0.058],
    [0.112, 0.042, 0.058],
    step
  )
}

function outline(r, n, { corners = 0, w = 1, h = 1 } = {}) {
  const pts = []
  let a = r() * 6
  const turn = Array.from({ length: n }, () => 0.5 + r()),
    sum = turn.reduce((p, q) => p + q, 0)
  for (let i = 0; i < n; i++) {
    a += (turn[i] / sum) * PI * 2
    const c = cos(a),
      s = sin(a),
      k = min(0.5 / max(0.001, abs(c)), 0.5 / max(0.001, abs(s)))
    const q = i < corners ? k : min(k, 0.56) * (0.72 + 0.28 * r())
    pts.push([c * q * w, s * q * h])
  }
  return pts
}

function jag(pts, r, amount, cuts = 4) {
  const out = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length],
      l = hypot(q[0] - p[0], q[1] - p[1])
    for (let k = 0; k < cuts; k++) {
      const t = k / cuts,
        o = k ? (r() - 0.5) * amount * l : 0
      out.push([
        p[0] + (q[0] - p[0]) * t - ((q[1] - p[1]) / (l || 1)) * o,
        p[1] + (q[1] - p[1]) * t + ((q[0] - p[0]) / (l || 1)) * o
      ])
    }
  })
  return out
}

function slice(pts, thick, { under = 0.86, r }) {
  const rings = [
      [0.0, 1, 1],
      [0.9, 1, 1],
      [1.0, 0.86, 0.96],
      [0.98, 0.5, 0.92],
      [under, 0.0, 0.9],
      [0.0, 0, 0.9]
    ],
    n = pts.length,
    pos = [],
    idx = []
  const wob = pts.map(() => 0.9 + 0.2 * r())
  rings.forEach(([k, y], j) =>
    pts.forEach(([x, z], i) =>
      pos.push(x * k * (j > 2 && k ? wob[i] : 1), (y - 0.5) * thick, z * k * (j > 2 && k ? wob[i] : 1))
    )
  )
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i,
        b = j * n + ((i + 1) % n)
      idx.push(a, b, a + n, b, b + n, a + n)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  const p = flat.attributes.position,
    N = flat.attributes.normal
  let up = 0
  for (let i = 0; i < p.count; i++) up += p.getY(i) > thick * 0.45 ? N.getY(i) : 0
  if (up < 0) {
    for (let i = 0; i < p.count; i += 3)
      for (const v of [p, N])
        for (let q = 0; q < 3; q++) {
          const t = v.array[(i + 1) * 3 + q]
          v.array[(i + 1) * 3 + q] = v.array[(i + 2) * 3 + q]
          v.array[(i + 2) * 3 + q] = t
        }
    for (let i = 0; i < N.array.length; i++) N.array[i] *= -1
  }
  return flat
}

function fan(pts, lift, { rings = 3, tone } = {}) {
  const pos = [0, lift(0, 0), 0],
    col = [...tone(0, 0)],
    idx = [],
    n = pts.length
  for (let j = 1; j <= rings; j++)
    for (const [x, z] of pts) {
      const k = j / rings
      pos.push(x * k, lift(x * k, z * k), z * k)
      col.push(...tone(x * k, z * k, k))
    }
  for (let i = 0; i < n; i++) {
    idx.push(0, 1 + ((i + 1) % n), 1 + i)
    for (let j = 0; j < rings - 1; j++) {
      const a = 1 + j * n + i,
        b = 1 + j * n + ((i + 1) % n)
      idx.push(a, b, a + n, b, b + n, a + n)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function leaf(seed) {
  const r = rng(seed),
    tips = [
      [0, 1],
      [0.62, 0.86],
      [-0.62, 0.86],
      [1.35, 0.62],
      [-1.35, 0.62]
    ],
    pts = []
  for (let i = 0; i < 64; i++) {
    const a = -PI + (i / 64) * 2 * PI
    let q = 0.24
    for (const [t, l] of tips)
      q = max(
        q,
        l * (1 - (abs(a - t) / (0.36 + 0.1 * l)) ** 0.75) + (abs(a - t) < 0.32 ? 0.05 * sin(a * 34) : 0)
      )
    pts.push([sin(a) * q * (0.96 + 0.08 * r()), cos(a) * q])
  }
  const c1 = 0.3 + 0.5 * r(),
    c2 = (r() - 0.5) * 0.7
  return fan(
    pts,
    (x, z) => 0.36 * c1 * x * x + 0.3 * c2 * z * z + 0.14 * sin(x * 5 + seed) * z + 0.07 * sin(z * 9),
    {
      rings: 5,
      tone: (x, z, k = 0) => {
        const a = Math.atan2(x, z)
        let v = 1
        for (const [t] of tips) v = min(v, abs(a - t) * k * 6)
        const q = 0.55 + 0.45 * min(1, v)
        return [1.1 * q, 0.96 * q, 0.9 * q - 0.12 * k]
      }
    }
  )
}

export function rubbleMaterial(A, kind) {
  A.gravel ??= bake(A.renderer, {
    size: 1024,
    metres: 0.4,
    relief: 0.007,
    glsl: `
  float wide=fb(uv*4.,4.,5),mid=fb(uv*22.,22.,5),fine=fb(uv*150.,150.,3);
  vec2 w=.55*wob(uv,38.,4);vec3 a=cells(uv*15.+w,15.),b=cells(uv*31.+w+7.,31.),c=cells(uv*78.+3.,78.);
  float A1=smoothstep(.47,.34,a.x+.34*(mid-.5))*step(.46,a.z),B1=smoothstep(.45,.32,b.x+.34*(fine-.5))*step(.52,b.z)*(1.-A1),C1=smoothstep(.45,.25,c.x)*step(.4,c.z)*(1.-A1)*(1.-B1);
  height=.34+.24*(mid-.5)+.14*(fine-.5)+.34*A1*(1.-1.1*a.x)+.22*B1*(1.-a.x)+.08*C1;
  vec3 k=mix(vec3(.205,.180,.142),vec3(.330,.300,.245),wide*.5+fine*.5);
  float t=fract(a.z*17.3),u=fract(b.z*23.1);
  vec3 s1=mix(mix(vec3(.130,.128,.120),vec3(.270,.245,.205),t),vec3(.215,.155,.110),step(.88,t)),s2=mix(mix(vec3(.140,.136,.126),vec3(.310,.285,.240),u),vec3(.205,.145,.105),step(.90,u));
  k=mix(k,s1*(.7+.6*fine),A1*.62);k=mix(k,s2*(.7+.6*fine),B1*.55);k*=.72+.56*mid;k*=1.+.25*(C1*(c.z-.6));
  colour=k;rough=.92-.22*A1-.15*B1;`
  })
  const m = std(0xffffff, 1, 0)
  m.defines = { ...m.defines, USE_UV: '' }
  return patch(m, 'rubble', s => {
    Object.assign(s.uniforms, A.metal, {
      peelMap: { value: A.peelField.maps.map },
      gravelMap: { value: A.gravel.maps.map },
      gravelN: { value: A.gravel.maps.normalMap },
      rubbleKind: { value: kind }
    })
    s.vertexShader =
      'varying vec3 wlAt,wlN,oP,oN;varying vec2 wlQ;varying float oId;\n'
      + s.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  {vec4 p4=vec4(transformed,1.);vec3 n3=normal;float k=1.;oId=0.;
   #ifdef USE_INSTANCING
    p4=instanceMatrix*p4;n3=mat3(instanceMatrix)*n3;k=length(instanceMatrix[0].xyz);oId=float(gl_InstanceID);
   #endif
   wlAt=(modelMatrix*p4).xyz;wlN=mat3(modelMatrix)*n3;oP=transformed*k;oN=normal;wlQ=uv;}`
      )
    s.fragmentShader =
      wallHead
      + `
  varying vec3 oP,oN;varying float oId;uniform float rubbleKind;uniform sampler2D peelMap,gravelMap,gravelN,rustMap,rustN;
  vec4 peelAt(vec2 q,float s){return textureGrad(peelMap,q*s,gx*s,gy*s);}
  `
      + s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  vec3 an=abs(oN);float id=floor(oId+.5),h1=th(vec2(id*.731,3.)),h2=th(vec2(id*1.37,8.));
  vec2 q=an.y>max(an.x,an.z)?oP.xz:an.x>an.z?oP.zy:oP.xy;
  gx=dFdx(q);gy=dFdy(q);wallFrame();vec2 s=q+vec2(h1,h2)*7.;
  float fw=max(length(gx),length(gy)),rr=.9;vec2 lean=vec2(0.);vec3 nt,col;
  vec4 C=cementAt(s*1.9),K=crackAt(s*2.7),P=peelAt(s,1.3),P2=peelAt(s+.3,3.1),G=textureGrad(gravelMap,s*2.5,gx*2.5,gy*2.5);
  vec3 cn=textureGrad(cementN,s*.7917,gx*.7917,gy*.7917).xyz*2.-1.,gn=textureGrad(gravelN,s*2.5,gx*2.5,gy*2.5).xyz*2.-1.;
  float dampK=.45;
  if(rubbleKind<.5){
    float cast_=smoothstep(.90,.975,an.y),coat=cast_*step(.52,h2)*smoothstep(.565,.550,P.r*.55+P2.r*.45);
    vec4 G2=textureGrad(gravelMap,s*5.3+.4,gx*5.3,gy*5.3);vec3 g2=textureGrad(gravelN,s*5.3+.4,gx*5.3,gy*5.3).xyz*2.-1.;
    vec3 snap=mix(G.rgb,G2.rgb,.42)*(.50+.95*C.a)*mix(vec3(1.),vec3(1.08,1.,.88),h1);
    vec3 paint=mix(vec3(.300,.318,.262),vec3(.390,.368,.285),step(.76,h2))*(.70+.5*P2.r);
    col=mix(snap,C.rgb*(.72+.3*P.r),cast_);col=mix(col,paint,coat);
    col=mix(col,vec3(.022,.019,.015),hair(K.r/2.7,fw)*cast_*.9);
    nt=mix(vec3(gn.xy*1.25+g2.xy*.9+cn.xy*.5,1.),vec3(cn.xy*1.1,1.),cast_);nt.xy*=1.-.6*coat;rr=mix(.95,.62,coat);
  }else if(rubbleKind<1.5){
    col=mix(vec3(.225,.078,.045),vec3(.320,.130,.072),h1)*(.60+.75*C.a);
    col=mix(col,vec3(.115,.045,.032),smoothstep(.52,.68,P2.r)*.6);
    float mort=smoothstep(.62,.67,P.r*.62+P2.g*.38+.08*(an.y-.5));col=mix(col,vec3(.300,.272,.220)*(.55+.75*C.a),mort*.92);
    nt=vec3(cn.xy*1.2,1.);rr=.92;
  }else if(rubbleKind<2.5){
    float face=smoothstep(.80,.95,oN.y);
    vec3 paint=mix(vec3(.330,.345,.280),vec3(.430,.405,.310),step(.45,h1))*(.72+.45*P2.r);
    float off=smoothstep(.500,.512,P.r*.6+P2.r*.4+.12*(h2-.5));
    vec4 G3=textureGrad(gravelMap,s*6.1+.2,gx*6.1,gy*6.1);
    vec3 body=mix(vec3(.170,.150,.116),vec3(.350,.318,.255),C.a)*(.62+.9*G3.g/.30*.5);
    float lipE=smoothstep(.475,.500,P.r*.6+P2.r*.4+.12*(h2-.5))*(1.-off),dirt=smoothstep(.40,.66,.55*P2.g+.45*C.a);
    paint=mix(paint,vec3(.120,.098,.068),.20+.45*dirt);paint*=1.-.30*lipE;
    col=mix(body,paint,face*(1.-off));col*=1.-.85*hair(K.b/2.7,fw)*face;
    float rake=smoothstep(.80,.95,-oN.y);col=mix(col,vec3(.215,.190,.150)*(.55+.8*C.a),rake);
    nt=mix(vec3(cn.xy*1.3+gn.xy*.9,1.),vec3(cn.xy*.55,1.),face*(1.-off));nt.x+=rake*.55*sin(oP.x*520.);rr=mix(.93,.55,face*(1.-off));
  }else{
    float face=smoothstep(.80,.95,oN.y),back=smoothstep(.80,.95,-oN.y);
    vec3 glaze=(h1>.80?vec3(.020,.085,.052):vec3(.545,.500,.375))*(.86+.24*P.r);
    vec3 clay=mix(vec3(.385,.330,.240),vec3(.500,.445,.345),C.a)*(.8+.3*P2.r);
    float rib=.5+.5*sin(oP.x*640.),px=fw*640.;rib=mix(rib,.5,smoothstep(1.,3.,px));
    float mort=back*smoothstep(.47,.50,P.r*.75+P2.r*.25+.10*(h2-.4));
    col=mix(clay*(1.-.45*back*(1.-rib)),glaze,face);
    col=mix(col,vec3(.24,.215,.170)*(.55+.8*C.a),mort);col*=1.-.8*hair(K.b/2.7+.0002,fw)*face;
    nt=mix(vec3(cn.xy*.7,1.),vec3(cn.xy*.05,1.),face);nt.x+=back*(1.-mort)*.8*cos(oP.x*640.)*smoothstep(3.,1.,px);
    rr=mix(.9,.13+.2*P2.g,face);dampK=.25;
  }
  float mud=smoothstep(.42,.66,P.g*.5+P2.r*.5+.25*smoothstep(.05,.0,wlAt.y));
  col=mix(col,vec3(.060,.047,.032)*(.6+.8*C.a),mud*.62);rr=mix(rr,.9,mud*.7);
  float dust=smoothstep(.55,.95,wN.y)*.30*P2.r;col=mix(col,vec3(.150,.130,.098),dust);
  #ifdef USE_INSTANCING_COLOR
   col*=vColor;
  #elif defined(USE_COLOR)
   col*=vColor;
  #endif
  col*=1.12;col=mix(col,col*vec3(1.08,1.,.86),.7);
  float rest=mix(.34,1.,smoothstep(-.75,.30,wN.y));
  diffuseColor.rgb=col*rest;`
        )
        .replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <normal_fragment_maps>', wallNormal)
  })
}

const news = () => {
  const r = rng(616)
  return canvas(1024, 1024, (c, W, H) => {
    c.fillStyle = '#cbbf9f'
    c.fillRect(0, 0, W, H)
    c.fillStyle = '#26231d'
    c.font = 'bold 92px Georgia'
    c.fillText('The Evening Ledger', 34, 108, 950)
    c.fillRect(34, 128, 950, 5)
    c.font = 'bold 66px Georgia'
    c.fillText('LAST TRAIN LEAVES', 34, 214, 640)
    c.fillText('ASH STREET', 34, 282, 480)
    c.fillStyle = '#5b5343'
    c.fillRect(700, 164, 288, 260)
    c.fillStyle = '#7f7560'
    for (let i = 0; i < 26; i++) c.fillRect(700 + r() * 250, 180 + r() * 220, 10 + r() * 50, 4 + r() * 60)
    c.fillStyle = 'rgba(38,35,29,.72)'
    for (let k = 0; k < 5; k++)
      for (let y = k < 3 ? 316 : 446; y < 990; y += 11)
        if (r() > 0.05) c.fillRect(34 + k * 194, y, (r() < 0.12 ? 0.5 : 0.93) * 178, 4.5)
    for (let i = 0; i < 260; i++) {
      const s = r() ** 5 * 150 + 2
      c.fillStyle = `rgba(${70 + r() * 40},${52 + r() * 26},${28 + r() * 14},${0.05 + 0.13 * r()})`
      c.beginPath()
      c.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 6, 0, 7)
      c.fill()
    }
  })
}

function sheetOf(seed, w, h) {
  const r = rng(seed)
  const leaf = (turn, lift, grow, u0) => {
    const g = new T.PlaneGeometry(1, 1, 60, 48).rotateX(-PI / 2),
      p = g.attributes.position,
      uv = g.attributes.uv,
      curls = [0, 1, 2, 3].map(k => [
        k & 1 ? 0.5 : -0.5,
        k & 2 ? 0.5 : -0.5,
        r() ** 2 * 0.075,
        0.2 + 0.2 * r()
      ]),
      folds = Array.from({ length: 6 }, () => [
        r() * 6.28,
        (r() - 0.5) * 0.8,
        (r() - 0.4) * 0.007,
        5 + 12 * r()
      ]),
      c = cos(turn),
      d = sin(turn)
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getZ(i),
        edge = max(abs(u), abs(v)) * 2
      let y = 0.002 + lift + 0.011 * exp(-abs(v + 0.02) * 9) + 0.007 * exp(-abs(u - 0.03) * 11)
      for (const [t, o, k, q] of folds) y += k * max(0, 1 - abs(u * cos(t) + v * sin(t) - o) * q)
      for (const [x, z, k, q] of curls) y += k * max(0, 1 - hypot(u - x, v - z) / q) ** 2
      y += 0.006 * (grain3(u * 4 + seed, 1, v * 4) - 0.3) * edge
      const tear = edge > 0.9 ? 0.035 * grain3(u * 26, seed + lift * 90, v * 26) * (edge - 0.9) * 10 : 0,
        x = u * w * grow * (1 - tear),
        z = v * h * grow * (1 - tear)
      p.setXYZ(i, x * c + z * d, max(0.0012 + lift, y), z * c - x * d)
      uv.setXY(i, u0 + uv.getX(i) * (1 - u0), uv.getY(i) * (u0 ? 0.6 : 1))
    }
    g.computeVertexNormals()
    return g
  }
  const g = mergeGeometries(stack(leaf(0.1 + 0.25 * r(), 0, 1.03, 0.3), leaf(0, 0.0035, 1, 0)))
  g.computeBoundingBox()
  const { min: a, max: b } = g.boundingBox
  g.userData.size = [2 * max(b.x, -a.x), 2 * max(b.z, -a.z)]
  return g
}

function can(seed) {
  const r = rng(seed),
    pts = [
      [0, -0.056],
      [0.022, -0.06],
      [0.026, -0.0615],
      [0.0325, -0.054],
      [0.033, -0.045],
      [0.033, -0.022],
      [0.033, 0],
      [0.033, 0.022],
      [0.033, 0.045],
      [0.0275, 0.056],
      [0.0265, 0.0605],
      [0.0245, 0.0575],
      [0, 0.0565]
    ],
    g = new T.LatheGeometry(
      pts.map(q => new T.Vector2(...q)),
      30
    ),
    p = g.attributes.position,
    dents = Array.from({ length: 5 }, () => [
      r() * 6.28,
      (r() - 0.5) * 0.08,
      0.008 + 0.014 * r(),
      0.016 + 0.018 * r()
    ])
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    for (const [a, b, d, w] of dents) {
      const q = hypot(x - 0.033 * cos(a), y - b, z - 0.033 * sin(a)),
        k = d * exp(-((q / w) ** 2))
      x -= cos(a) * k
      z -= sin(a) * k
    }
    p.setXYZ(i, x, y, z)
  }
  g.rotateZ(PI / 2)
  g.computeVertexNormals()
  return g
}

export function soil(A) {
  rubbleMaterial(A, 0)
  const m = std(0xffffff, 1, 0)
  m.defines = { ...m.defines, USE_UV: '' }
  return patch(m, 'soil', s => {
    Object.assign(s.uniforms, A.metal, {
      peelMap: { value: A.peelField.maps.map },
      gravelMap: { value: A.gravel.maps.map },
      gravelN: { value: A.gravel.maps.normalMap }
    })
    s.vertexShader = wallVertex.head + s.vertexShader.replace('#include <project_vertex>', wallVertex.body)
    s.fragmentShader =
      wallHead
      + 'uniform sampler2D peelMap,gravelMap,gravelN,rustMap,rustN;\n'
      + s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  vec2 q=wlAt.xz,lean=vec2(0.);gx=dFdx(q);gy=dFdy(q);wallFrame();
  vec4 P=textureGrad(peelMap,q*.7,gx*.7,gy*.7),R=textureGrad(rustMap,q*1.9,gx*1.9,gy*1.9),R2=textureGrad(rustMap,q.yx*4.7,gx.yx*4.7,gy.yx*4.7),G=textureGrad(gravelMap,q*2.9,gx*2.9,gy*2.9);
  float stones=smoothstep(.47,.56,G.a)*smoothstep(.40,.60,P.g+.45*(R.a-.5)+.2*(P.a-.5));
  vec3 col=mix(vec3(.040,.031,.021),vec3(.120,.098,.070),clamp(R2.a*.7+R.a*.5-.12,0.,1.))*(.72+.5*P.r);
  vec4 G2=textureGrad(gravelMap,q.yx*6.7+.3,gx.yx*6.7,gy.yx*6.7);float small_=smoothstep(.46,.60,G2.a)*smoothstep(.30,.50,P.r+.2*(R.a-.5));
  col=mix(col,G2.rgb*vec3(.80,.70,.55)*smoothstep(.30,.72,G2.a),small_*.75);
  col=mix(col,G.rgb*vec3(.92,.80,.64)*smoothstep(.34,.80,G.a)*1.15,stones*.9);
  float wet=smoothstep(.50,.68,P.r+.2*(.5-R.a)-wlAt.y*2.);col*=1.-.42*wet;
  float rr=mix(.96,.42,wet*.8);
  vec3 n1=textureGrad(rustN,q*1.9,gx*1.9,gy*1.9).xyz*2.-1.,n2=textureGrad(rustN,q.yx*4.7,gx.yx*4.7,gy.yx*4.7).xyz*2.-1.,n3=textureGrad(gravelN,q*2.9,gx*2.9,gy*2.9).xyz*2.-1.;
  vec3 nt=vec3(n1.xy*.9+n2.yx*1.1+n3.xy*stones*2.6+(textureGrad(gravelN,q.yx*6.7+.3,gx.yx*6.7,gy.yx*6.7).yx*2.-1.)*small_*1.6,1.);
  diffuseColor.rgb=col;`
        )
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <normal_fragment_maps>', wallNormal)
  })
}

export function stock(A) {
  if (A.stock) return A.stock
  const M = A.mat,
    r = rng(3907),
    white = () => [1, 1, 1]
  const mats = [0, 1, 2, 3].map(k => rubbleMaterial(A, k))
  const scrap = std(0xffffff, 0.72, 0, { side: T.DoubleSide, vertexColors: true })
  patch(scrap, 'scrap', s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb*=vec3(.42,.38,.32);'
    )
  })
  const paper = std(0xb4ac9c, 0.94, 0, { map: news(), side: T.DoubleSide })
  const label = canvas(512, 256, (c, w, h) => {
    c.fillStyle = '#7d1a12'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#c9b98e'
    c.fillRect(0, 34, w, 16)
    c.fillRect(0, h - 48, w, 16)
    c.font = 'italic bold 84px Georgia'
    for (const x of [18, 274]) c.fillText('Mesa', x, 152)
    for (let i = 0; i < 260; i++) {
      const s = r() ** 4 * 34 + 1
      c.fillStyle = r() < 0.45 ? `rgba(96,52,24,${0.3 + 0.5 * r()})` : `rgba(150,142,126,${0.2 + 0.6 * r()})`
      c.fillRect(r() * w, r() * h, s, s * (0.3 + r()))
    }
  })
  const tin = std(0xb8b2a4, 0.42, 0.55, { map: label }),
    cube = std(0x9fb8ae, 0.06, 0, { transparent: true, opacity: 0.62, envMapIntensity: 2 }),
    bottle = std(0xffffff, 0.05, 0, {
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 2
    })
  const flakeTone = (x, z, k = 0) => [1 - 0.12 * k, 1 - 0.13 * k, 1 - 0.16 * k]
  const flakes = [0, 1, 2, 3].map(i => {
    const q = rng(90 + i),
      a = q() * 3,
      c = 0.5 + 0.9 * q()
    return fan(
      jag(outline(q, 7), q, 0.35, 3),
      (x, z) => c * (x * cos(a) + z * sin(a)) ** 2 + 0.25 * x * z + 0.03,
      { tone: flakeTone }
    )
  })
  const shardOf = (i, col) => {
    const q = rng(140 + i),
      R = 0.034
    const g = fan(outline(q, 6), (x, z) => 0, { rings: 3, tone: () => col }),
      p = g.attributes.position
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k) * 0.06,
        z = p.getZ(k) * 0.07
      p.setXYZ(k, R * sin(x / R), R * cos(x / R) - R + 0.012, z)
    }
    g.computeVertexNormals()
    return g
  }
  const cig = (() => {
    const g = mergeGeometries([
        new T.CylinderGeometry(0.0039, 0.0039, 0.02, 10).translate(0, 0.012, 0),
        new T.CylinderGeometry(0.0036, 0.0041, 0.013, 10).translate(0.0006, -0.0045, 0)
      ]),
      p = g.attributes.position,
      c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++)
      c.set(
        p.getY(i) > 0.0019
          ? [0.55, 0.235, 0.05]
          : p.getY(i) < -0.009
            ? [0.06, 0.055, 0.05]
            : [0.56, 0.53, 0.46],
        i * 3
      )
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    g.deleteAttribute('uv')
    return g.rotateZ(PI / 2)
  })()
  const bar = i => {
    const q = rng(60 + i),
      pts = [
        [-0.24, 0, 0],
        [-0.1, 0.004, 0.02],
        [0.04, 0.012, 0.0],
        [0.14, 0.05 + 0.05 * q(), 0.03],
        [0.22, 0.12 + 0.08 * q(), 0.05]
      ].map(v => new T.Vector3(...v)),
      path = new T.CatmullRomCurve3(pts),
      g = new T.TubeGeometry(path, 150, 0.0062, 10, false),
      p = g.attributes.position,
      n = g.attributes.normal
    for (let k = 0; k < p.count; k++) {
      const ring = floor(k / 11),
        b = max(0, sin(ring * 1.35 + (k % 11) * 0.4)) ** 3 * 0.0016
      p.setXYZ(k, p.getX(k) + n.getX(k) * b, p.getY(k) + n.getY(k) * b, p.getZ(k) + n.getZ(k) * b)
    }
    const uv = g.attributes.uv,
      long = path.getLength()
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k) * 0.04, uv.getX(k) * long)
    return g
  }
  const slabs = (n, from, o) =>
    Array.from({ length: n }, (_, i) => {
      const q = rng(from + i)
      return slice(
        jag(
          outline(q, o.n, { corners: o.corners || 0, h: o.corners ? 1 : 0.6 + 0.4 * q() }),
          q,
          o.rough,
          o.cuts
        ),
        o.thick,
        { r: q }
      )
    })
  const wrapped = g => {
    const n = g.attributes.position.count
    g.setAttribute('mwPart', new T.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('mwHalf', new T.BufferAttribute(new Float32Array(n * 3).fill(99), 3))
    return g
  }
  const nouv = g => (
    g.attributes.uv
      || g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)),
    g
  )
  const plain = c => {
    const m = std(c, 0.94, 0)
    return patch(m, 'grit', s => {
      s.vertexShader =
        'varying float gritUp;\n'
        + s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngritUp=.5+.5*normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal).y;'
        )
      s.fragmentShader =
        'varying float gritUp;\n'
        + s.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb*=mix(.4,1.12,gritUp);'
        )
    })
  }
  const pale = plain(0x7d7567),
    red = plain(0x5e4539)
  return (A.stock = {
    lump: {
      shapes: [11, 12, 13, 14, 15].map(s => nouv(chunk(s, A.small ? 0.06 : 0.036))),
      mat: mats[0],
      tall: 0.33,
      cast: true
    },
    crumb: {
      plain: pale,
      shapes: [21, 22, 23, 24].map(s => nouv(splinter(s, 2, 9))),
      mat: mats[0],
      tall: 0.3
    },
    grit: { plain: pale, shapes: [31, 32, 33].map(s => nouv(splinter(s, 1, 7))), mat: mats[0], tall: 0.28 },
    dust: { plain: pale, shapes: [51, 52].map(s => nouv(splinter(s, 0, 6))), mat: mats[0], tall: 0.28 },
    brick: {
      shapes: [brick(3, false), brick(4, true), brick(7, true)].map(nouv),
      mat: mats[1],
      tall: 0.031,
      metric: true,
      cast: true,
      wide: 0.08
    },
    clay: { plain: red, shapes: [41, 42].map(s => nouv(splinter(s, 2, 8))), mat: mats[1], tall: 0.3 },
    plaster: {
      shapes: slabs(6, 200, { n: 6, rough: 0.09, cuts: 5, thick: 0.17 }).map(nouv),
      mat: mats[2],
      tall: 0.085,
      cast: true
    },
    tile: {
      shapes: [
        ...slabs(2, 230, { n: 6, corners: 3, rough: 0.05, cuts: 4, thick: 0.085 }),
        ...slabs(2, 240, { n: 5, corners: 1, rough: 0.06, cuts: 4, thick: 0.12 })
      ].map(nouv),
      mat: mats[3],
      tall: 0.05,
      cast: true
    },
    flake: { shapes: flakes, mat: scrap, tall: 0.0 },
    leaf: { shapes: [1, 2, 3].map(leaf), mat: scrap, tall: 0.0 },
    cig: { shapes: [cig], mat: scrap, tall: 0.0039, metric: true, wide: 0.012 },
    glass: {
      shapes: [new T.BoxGeometry(1, 0.7, 0.9), lump(77, 0.36, { rough: 0.05, faces: 7 })],
      mat: cube,
      tall: 0.35
    },
    bottle: {
      shapes: [
        shardOf(1, [0.012, 0.1, 0.035]),
        shardOf(2, [0.13, 0.05, 0.008]),
        shardOf(3, [0.02, 0.12, 0.05])
      ],
      mat: bottle,
      tall: 0,
      metric: true,
      wide: 0.03
    },
    can: { shapes: [can(1), can(2)], mat: tin, tall: 0.028, metric: true, wide: 0.05, cast: true },
    news: {
      shapes: [sheetOf(1, 0.36, 0.46), sheetOf(2, 0.56, 0.4), sheetOf(3, 0.3, 0.38)],
      mat: paper,
      tall: 0,
      metric: true,
      wide: 0.2
    },
    bar: {
      shapes: [bar(1), bar(2)].map(wrapped),
      mat: M.rust,
      tall: 0.006,
      metric: true,
      wide: 0.1,
      cast: true
    }
  })
}

export function heap(
  A,
  seed,
  base = () => 0,
  solid = () => false,
  { real, frame = () => level(base, solid) } = {}
) {
  const S = stock(A),
    r = rng(seed),
    bags = new Map(),
    ground = new Map(),
    CELL = 0.03,
    key = (x, z) => round(x / CELL) * 73856 + round(z / CELL),
    top = (x, z) => max(base(x, z), ground.get(key(x, z)) ?? -9),
    m4 = new T.Matrix4(),
    q = new T.Quaternion(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    n = new T.Vector3(),
    colour = new T.Color(),
    papers = [],
    piled = new Map()
  let turns = 0
  const add = (kind, x, z, size = 1, { rgb, flip = 0, lay = true, tilt = 0.1, turn: ry } = {}) => {
    if (/crumb|clay|grit|dust|cig|bottle/.test(kind) && top(x, z) - max(base(x, z), 0) > 0.045 && r() < 0.86)
      return
    const s = S[kind],
      k = floor(r() * (size < 0.024 && !s.metric ? 1 : s.shapes.length)),
      R = s.metric ? s.wide : size * 0.42,
      h = s.metric ? s.tall : s.tall * size,
      over = (u, v) => top(u, v) - max(base(u, v), 0)
    const flat = /news|can/.test(kind),
      allow = flat ? 0.02 : 0.05 + 0.25 * R
    if (flat || /lump|brick|plaster|tile|bar/.test(kind)) {
      for (
        let i = 0;
        i < 9
        && max(over(x, z), flat ? max(over(x - R, z), over(x + R, z), over(x, z - R), over(x, z + R)) : 0)
          > allow;
        i++
      ) {
        let low = 9,
          to = [x, z]
        for (let k = 0; k < 8; k++) {
          const u = x + cos(k * 0.7854 + seed) * R * 0.9,
            v = z + sin(k * 0.7854 + seed) * R * 0.9
          if (!solid(u, v) && top(u, v) < low) {
            low = top(u, v)
            to = [u, v]
          }
        }
        ;[x, z] = to
      }
      if (over(x, z) > (flat ? 0.03 : 0.2)) return
    }
    const a = top(x - R, z),
      b = top(x + R, z),
      c = top(x, z - R),
      d = top(x, z + R),
      e = top(x, z)
    const y = max(e, (a + b) / 2, (c + d) / 2)
    let rest = y,
      px = x
    n.set((a - b) / (2 * R), 1, (c - d) / (2 * R))
    const seat = base(x, z) > 0.3
    if (real) {
      const deep = IN - abs(x - TRAINX)
      if (seat && deep < 0.15) px += sign(TRAINX - x) * (0.15 - deep) * 1.4
      const high = (u, v) => (seat ? real(u, v) : 0) + (piled.get(key(u, v)) ?? 0),
        near = high(px, z),
        [i, j, k, l] = [
          [px - R, z],
          [px + R, z],
          [px, z - R],
          [px, z + R]
        ].map(q => {
          const h = high(...q)
          return abs(h - near) > 0.12 ? near : h
        })
      rest = max(near, (i + j) / 2, (k + l) / 2)
      n.set((i - j) / (2 * R), 1, (k - l) / (2 * R))
    }
    n.x = max(-0.75, min(0.75, n.x)) + (r() - 0.5) * tilt
    n.z = max(-0.75, min(0.75, n.z)) + (r() - 0.5) * tilt
    n.normalize()
    const spin = ry ?? r() * 6.283
    q.setFromUnitVectors(up, n).multiply(turn.setFromAxisAngle(up, spin))
    if (r() < flip) q.multiply(turn.setFromAxisAngle(new T.Vector3(1, 0, 0), PI))
    m4.compose(
      new T.Vector3(px, rest + h * (s.metric || kind === 'plaster' || kind === 'tile' ? 1 : 0.72), z),
      q,
      new T.Vector3().setScalar(s.metric ? 1 : size)
    )
    if (real && seat && /flake|leaf|plaster|tile/.test(kind)) {
      const p = s.shapes[k].attributes.position,
        v = new T.Vector3()
      let sunk = 0
      for (let i = 0; i < p.count; i += 3) {
        v.fromBufferAttribute(p, i).applyMatrix4(m4)
        const h = real(v.x, v.z)
        if (abs(h - rest) < 0.12) sunk = max(sunk, h - v.y)
      }
      m4.elements[13] += max(0, sunk - 0.003)
    }
    turns++
    if (kind === 'news') {
      papers.push({ shape: s.shapes[k], x: px, y: rest, z, spin, turn: turns })
      return
    }
    const near =
        size < 0.012 && !s.metric
          ? 6.5
          : size < 0.024 && !s.metric
            ? 12
            : /flake|leaf|cig|glass|bottle|tile|crumb|clay|grit/.test(kind)
              ? 26
              : 0,
      id = [kind, k, near, floor(z / (near === 6.5 ? 4 : near === 12 ? 6 : 12))].join()
    if (!bags.has(id)) bags.set(id, { s, k, near, list: [], tints: [], turns: [] })
    const bag = bags.get(id)
    bag.list.push(m4.clone())
    bag.turns.push(turns)
    bag.tints.push(colour.setRGB(...(rgb || [1, 1, 1])).clone())
    if (lay && h > 0.004) {
      const reach = Math.ceil(R / CELL)
      for (let i = -reach; i <= reach; i++)
        for (let j = -reach; j <= reach; j++) {
          const f = 1 - (hypot(i, j) * CELL) / (R * 1.15)
          if (f <= 0) continue
          const id2 = key(x + i * CELL, z + j * CELL)
          ground.set(id2, max(ground.get(id2) ?? -9, y + 2 * h * min(1, 0.45 + f)))
          if (!real) continue
          const id3 = key(px + i * CELL, z + j * CELL)
          piled.set(id3, max(piled.get(id3) ?? 0, rest - (seat ? real(px, z) : 0) + 2 * h * min(1, 0.45 + f)))
        }
    }
  }
  const spread = g => {
    const sheets = [],
      at = new T.Vector3()
    for (const p of papers) {
      const sheet = new Sheet(p.shape, frame(p.x, p.z), p.x, p.y, p.z, p.spin)
      if (sheet.frame.body) sheet.under(sheet.frame.body)
      for (const { s, k, list, turns } of bags.values()) {
        const shape = s.shapes[k]
        if (s === S.can || s === S.bottle) {
          for (const m of list) sheet.avoid(...at.setFromMatrixPosition(m), 0.07)
          continue
        }
        if (!shape.boundingSphere) shape.computeBoundingSphere()
        list.forEach((m, i) => {
          at.setFromMatrixPosition(m)
          if (
            turns[i] < p.turn
            && abs(at.x - p.x) < 1.2
            && abs(at.z - p.z) < 1.2
            && sheet.over(at.x, at.y, at.z, shape.boundingSphere.radius * m.getMaxScaleOnAxis())
          )
            sheet.under(shape, m)
        })
      }
      for (const o of sheets) if (hypot(o.at.x - p.x, o.at.z - p.z) < 1.4) sheet.under(o.geo)
      sheet.at = p
      sheet.lay()
      sheets.push(sheet)
    }
    for (const { list, turns } of bags.values())
      list.forEach((m, i) => {
        at.setFromMatrixPosition(m)
        let most = 0
        for (const o of sheets)
          if (turns[i] > o.at.turn && abs(at.x - o.at.x) < 1 && abs(at.z - o.at.z) < 1)
            most = max(most, o.rise(at.x, at.y, at.z))
        m.elements[13] += most
      })
    if (!sheets.length) return
    const m = mesh(g, gather(sheets), S.news.mat)
    m.castShadow = false
    m.name = 'paper'
  }
  const fill = g => {
    spread(g)
    for (const { s, k, list, tints, near } of bags.values()) {
      const m = new T.InstancedMesh(s.shapes[k], near && near < 13 && s.plain ? s.plain : s.mat, list.length)
      list.forEach((v, i) => {
        m.setMatrixAt(i, v)
        m.setColorAt(i, tints[i])
      })
      m.castShadow = !!s.cast
      m.receiveShadow = true
      m.name = 'litter'
      g.add(m)
      m.computeBoundingSphere()
      if (near) {
        m.layers.set(FINE)
        ;(A.fineLitter ??= []).push({ m, near })
      }
    }
  }
  return { add, fill, r }
}

export const TINTS = {
  flake: r =>
    (r() < 0.55 ? [0.235, 0.215, 0.165] : r() < 0.75 ? [0.25, 0.215, 0.15] : [0.034, 0.062, 0.043]).map(
      v => v * (0.7 + 0.5 * r())
    ),
  leaf: r => (r() < 0.6 ? [0.2, 0.085, 0.024] : [0.12, 0.06, 0.03]).map(v => v * (0.6 + 0.7 * r())),
  grey: r => {
    const v = 0.7 + 0.55 * r()
    return [v * 1.02, v * 0.97, v * 0.9]
  }
}

export function platformRubble(A) {
  const g = A.object('Rubble', 'Litter', 0, 0, 0).body,
    H = heap(
      A,
      8831,
      (x, z) => max(0, mound(x, z)),
      (x, z) =>
        x > EDGE - 0.06
        || x < BACK + 0.1
        || z > NEAR - 0.08
        || COLUMNS.some(c => max(abs(x - COLX), abs(z - c)) < 0.33)
    ),
    { add, r } = H,
    few = A.small ? 0.35 : 1,
    gauss = () => (r() + r() + r() - 1.5) * 1.3
  const near = (z, spread) => {
    const a = r() * 2 * PI,
      k = 0.34 / max(abs(cos(a)), abs(sin(a))) + abs(gauss()) * spread
    return [COLX + cos(a) * k, z + sin(a) * k]
  }
  const dirt = soil(A),
    bank = (x0, x1, z0, z1, n, m) => {
      const q = new T.PlaneGeometry(1, 1, n, m).rotateX(-PI / 2),
        p = q.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = x0 + (p.getX(i) + 0.5) * (x1 - x0),
          z = z0 + (p.getZ(i) + 0.5) * (z1 - z0)
        p.setXYZ(i, x, max(-0.004, mound(x, z)), z)
      }
      q.computeVertexNormals()
      const o = mesh(g, q, dirt)
      o.castShadow = false
      o.name = 'dirt'
    }
  const fine = A.small ? 34 : 72
  for (const z of COLUMNS) bank(COLX - 1.25, COLX + 1.25, z - 1.25, z + 1.25, fine, fine)
  bank(BACK + 0.02, EDGE - 0.04, NEAR - 0.9, NEAR - 0.01, fine * 2, fine >> 1)
  COLUMNS.forEach((z, i) => {
    const k = AMOUNT[i]
    for (let j = 0; j < 7 * k; j++)
      add('lump', ...near(z, 0.22), 0.16 + 0.3 * r() ** 1.7, { tilt: 0.35, flip: 0.3 })
    for (let j = 0; j < 20 * k; j++)
      add('lump', ...near(z, 0.3), 0.055 + 0.09 * r() ** 1.5, { tilt: 0.7, flip: 0.4 })
    for (let j = 0; j < 7 * k; j++) add('brick', ...near(z, 0.34), 1, { tilt: 0.3 })
    for (let j = 0; j < 9 * k; j++) add('plaster', ...near(z, 0.32), 0.13 + 0.15 * r(), { flip: 0.35 })
    for (let j = 0; j < 16 * k; j++) add('tile', ...near(z, 0.3), 0.09 + 0.06 * r(), { flip: 0.6, tilt: 0.3 })
    for (let j = 0; j < 130 * k * few; j++)
      add(r() < 0.16 ? 'clay' : 'crumb', ...near(z, 0.3), 0.014 + 0.05 * r() ** 2.6, { rgb: TINTS.grey(r) })
    for (let j = 0; j < 1500 * k * few; j++)
      add(r() < 0.09 ? 'clay' : 'grit', ...near(z, 0.38 + 0.3 * r()), 0.0045 + 0.012 * r() ** 3, {
        rgb: TINTS.grey(r),
        lay: false,
        tilt: 1
      })
    for (let j = 0; j < 5200 * k * few; j++)
      add('dust', ...near(z, 0.3 + 0.35 * r()), 0.003 + 0.006 * r() ** 2, {
        rgb: TINTS.grey(r),
        lay: false,
        tilt: 1
      })
    if (r() < 0.7 * k + 0.2) add('bar', ...near(z, 0.24), 1)
    for (let j = 0; j < 10 * k; j++)
      add('leaf', ...near(z, 0.4), 0.05 + 0.04 * r(), { rgb: TINTS.leaf(r), flip: 0.3, tilt: 0.5 })
    for (let j = 0; j < 14 * k; j++)
      add('flake', ...near(z, 0.4), 0.05 + 0.07 * r(), { rgb: TINTS.flake(r), flip: 0.4, tilt: 0.5 })
  })
  for (let j = 0; j < 26; j++)
    add(
      ['lump', 'plaster', 'tile', 'brick'][floor(r() * 4)],
      EDGE - 0.3 - r() * 4.6,
      NEAR - 0.12 - r() ** 2 * 0.7,
      0.1 + 0.12 * r(),
      { flip: 0.4 }
    )
  const spot = () => {
    for (let i = 0; i < 400; i++) {
      const x = BACK + 0.04 + r() * (EDGE - BACK - 0.1),
        z = FAR + 0.4 + r() * (NEAR - FAR - 0.5)
      if (r() ** 1.1 < driftAt(x, z) + 0.006) return [x, z]
    }
    return [COLX + 0.5, 0]
  }
  const pick = (n, f) => {
    for (let i = 0; i < n * few; i++) f(...spot())
  }
  pick(150, (x, z) => add('plaster', x, z, 0.03 + 0.07 * r() ** 2, { flip: 0.4 }))
  pick(130, (x, z) => add('tile', x, z, 0.03 + 0.05 * r(), { flip: 0.5 }))
  pick(1300, (x, z) =>
    add(r() < 0.13 ? 'clay' : 'crumb', x, z, 0.012 + 0.05 * r() ** 3.4, { rgb: TINTS.grey(r) })
  )
  pick(16000, (x, z) =>
    add(r() < 0.72 ? 'dust' : r() < 0.1 ? 'clay' : 'grit', x, z, 0.003 + 0.014 * r() ** 4.5, {
      rgb: TINTS.grey(r),
      lay: false
    })
  )
  pick(150, (x, z) =>
    add('flake', x, z, 0.03 + 0.08 * r() ** 2, { rgb: TINTS.flake(r), flip: 0.4, tilt: 0.4 })
  )
  pick(52, (x, z) => add('leaf', x, z, 0.045 + 0.035 * r(), { rgb: TINTS.leaf(r), flip: 0.3, tilt: 0.4 }))
  pick(46, (x, z) => add('cig', x, z, 1))
  pick(26, (x, z) => add('bottle', x, z, 1, { flip: 0.3 }))
  pick(8, (x, z) => add('can', x, z, 1))
  for (let j = 0; j < 9; j++) add('news', BACK + 0.6 + r() * 4.2, FAR + 1 + r() * (NEAR - FAR - 2), 1)
  for (const w of A.trainGlass?.list || [])
    if (!w.intact && w.s > 0)
      for (let j = 0; j < 26 * few; j++)
        add('glass', BACK + 0.05 + r() ** 2 * 0.9, w.at.z + gauss() * 0.4, 0.004 + 0.005 * r(), {
          lay: false
        })
  H.fill(g)
}

export function carriageRubble(A) {
  A.cars.slice(0, 2).forEach((c, n) => {
    const g = A.object('Carriage ' + (n + 1) + ' litter', 'Litter', 0, 0, 0).body,
      z0 = c.position.z,
      few = A.small ? 0.35 : 1,
      seatAt = (x, z) => {
        const a = 1.215 - abs(x - TRAINX),
          q = abs(((z - z0 + 20) % 5) - 2.5)
        const door = [-5, 0, 5].some(d => abs(z - z0 - d) < 0.8)
        return !door && a < 0.47 && a > 0 ? 0.407 + max(0, 0.16 - a) * 1.4 : 0
      },
      { seats, posts } = A.carriages[n],
      benchAt = (x, z) => seats.find(b => b.s * (x - TRAINX) > 0.6 && z > b.lo && z < b.hi),
      top = seatTop(),
      real = (x, z) => (benchAt(x, z) ? top(IN - abs(x - TRAINX), (z - benchAt(x, z).lo) / SEAT) : 0),
      onPost = (x, z) => posts.some(p => hypot(x - p[0], z - p[1]) < p[2]),
      frame = (x, z) => {
        const b = benchAt(x, z)
        if (!b)
          return level(
            () => 0.0025,
            (u, v) =>
              abs(u - TRAINX) > IN - 0.05 || (abs(u - TRAINX) > IN - 0.41 && !!benchAt(u, v)) || onPost(u, v)
          )
        const f = bend(
          seatLine,
          b.s,
          TRAINX + b.s * IN,
          () => 0,
          (s, t) => t < b.lo + 0.02 || t > b.hi - 0.02 || onPost(f.place(s, t, 0)[0], t)
        )
        f.body = bench(
          new T.Group(),
          A.mat,
          b.s,
          b.s > 0 ? b.lo : b.hi,
          round((b.hi - b.lo) / SEAT),
          0
        ).geometry.translate(TRAINX, 0, 0)
        return f
      },
      H = heap(A, 4410 + n * 77, seatAt, undefined, { real, frame }),
      { add, r } = H,
      gauss = () => (r() + r() + r() - 1.5) * 1.3,
      along = () => z0 + (r() - 0.5) * 14.2,
      floorSpot = (edge = 0.6) => {
        const s = r() < 0.5 ? -1 : 1,
          x = r() < edge ? 0.7 - r() ** 2 * 0.45 : r() * 0.6
        return [TRAINX + s * x, along()]
      },
      onSeat = () => {
        const s = r() < 0.5 ? -1 : 1
        let z = along()
        while ([-5, 0, 5].some(d => abs(z - z0 - d) < 0.95)) z = along()
        return [TRAINX + s * (1.215 - 0.12 - r() * 0.28), z]
      }
    for (let k = 0; k < 9; k++) {
      const x = TRAINX + gauss() * 0.36,
        z = z0 - 6.4 + k * 1.6 + gauss() * 0.4
      for (let j = 0; j < 2 + 6 * r(); j++)
        add('plaster', x + gauss() * 0.16, z + gauss() * 0.2, 0.1 + 0.22 * r() ** 1.4, { flip: 0.35 })
      for (let j = 0; j < 34 * few; j++)
        add('crumb', x + gauss() * 0.3, z + gauss() * 0.34, 0.01 + 0.035 * r() ** 2.4, { rgb: TINTS.grey(r) })
      for (let j = 0; j < 260 * few; j++)
        add('grit', x + gauss() * 0.42, z + gauss() * 0.46, 0.0028 + 0.011 * r() ** 4, {
          rgb: TINTS.grey(r),
          lay: false
        })
    }
    for (let k = 0; k < 34; k++)
      add(k % 4 ? 'plaster' : 'tile', ...floorSpot(0.75), 0.05 + 0.13 * r() ** 1.6, { flip: 0.4 })
    for (let k = 0; k < 700 * few; k++)
      add('crumb', ...floorSpot(0.75), 0.008 + 0.026 * r() ** 2.6, { rgb: TINTS.grey(r) })
    for (let k = 0; k < 15000 * few; k++)
      add(r() < 0.75 ? 'dust' : 'grit', ...floorSpot(0.8), 0.0026 + 0.0095 * r() ** 4.5, {
        rgb: TINTS.grey(r),
        lay: false
      })
    for (let k = 0; k < 1300 * few; k++)
      add('dust', ...onSeat(), 0.003 + 0.006 * r() ** 2, { rgb: TINTS.grey(r), lay: false })
    for (let k = 0; k < 16; k++) add('plaster', ...onSeat(), 0.03 + 0.06 * r(), { flip: 0.4 })
    for (let k = 0; k < 190 * few; k++)
      add('flake', ...(r() < 0.3 ? onSeat() : floorSpot(0.5)), 0.025 + 0.07 * r() ** 2, {
        rgb: TINTS.flake(r).map((v, i) => (i === 1 ? v * 0.94 : v)),
        flip: 0.4,
        tilt: 0.4
      })
    for (let k = 0; k < 34; k++)
      add('leaf', ...(r() < 0.2 ? onSeat() : floorSpot(0.6)), 0.045 + 0.03 * r(), {
        rgb: TINTS.leaf(r),
        flip: 0.3,
        tilt: 0.4
      })
    for (let k = 0; k < 14; k++) add('cig', ...floorSpot(0.7), 1)
    for (let k = 0; k < 4; k++) add('news', TRAINX + (r() - 0.5) * 0.9, along(), 1)
    add('news', TRAINX - 0.9, z0 - 1.9, 1)
    for (let k = 0; k < 5; k++) add('can', ...floorSpot(0.6), 1)
    for (let k = 0; k < 4; k++) add('bottle', ...floorSpot(0.7), 1)
    for (const w of A.trainGlass.list) {
      if (w.intact || w.car !== c) continue
      for (let j = 0; j < (w.w > 0.5 ? 85 : 22) * few; j++) {
        const deep = r()
        add(
          'glass',
          w.at.x - w.s * (0.16 + (deep < 0.4 ? r() * 0.32 : 0.5 + abs(gauss()) * 0.35)),
          w.at.z + gauss() * 0.42,
          0.0045 + 0.0055 * r(),
          { lay: false }
        )
      }
    }
    H.fill(g)
  })
}

export function trackRubble(A) {
  const g = A.object('Track rubble', 'Litter', 0, 0, 0).body,
    H = heap(A, 5127, () => BED + 0.03),
    { add, r } = H,
    few = A.small ? 0.35 : 1,
    spot = () => [
      r() < 0.5 ? WALL - 0.1 - r() * r() * 1.4 : EDGE + 0.15 + r() * 4,
      NEAR - r() * (NEAR - FAR + 5)
    ]
  for (let i = 0; i < 80; i++) add('lump', ...spot(), 0.09 + 0.5 * r() ** 3.4)
  for (let i = 0; i < 170; i++) add('brick', ...spot(), 1, { tilt: 0.5 })
  for (let i = 0; i < 46; i++) add('plaster', ...spot(), 0.12 + 0.25 * r(), { flip: 0.4 })
  for (let i = 0; i < 420 * few; i++)
    add(r() < 0.3 ? 'clay' : 'crumb', ...spot(), 0.03 + 0.06 * r() ** 2, { lay: false, rgb: TINTS.grey(r) })
  H.fill(g)
  g.traverse(o => {
    if (!o.isMesh) return
    o.layers.set(5)
    o.layers.enable(FINE)
    o.castShadow = false
  })
}
