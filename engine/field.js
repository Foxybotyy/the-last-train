import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

import { GRIDS, ROOMS, BORROW, GROUPS, CABIN } from '../subway/light.js'

export { GRIDS, ROOMS, GROUPS }

const BURNS = 10

const MAX = 56,
  COLS = 8,
  ROWS = 7,
  [W, H, D] = [0, 1, 2].map(i => Math.max(...GRIDS.map(g => g.at[i] + g.n[i])))

const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join()})`

export const fieldGLSL = `
  uniform int aeCount,aeLive[${MAX}];
  uniform vec4 aeLampAt[${MAX}],aeLampDir[${MAX}];
  uniform vec3 aeLampRgb[${MAX}];uniform float aeLampBig[${MAX}];
  uniform mat4 aeLampMat[${MAX}];
  uniform highp sampler2DShadow aeShade;
  uniform highp sampler3D aeSh0,aeSh1,aeSh2;
  uniform float aeVolume;
  uniform vec2 aeSoft;
  uniform int aeManCount;
  uniform vec4 aeMan,aeManA[10],aeManB[10];
  bool aeManHere=false;
#ifdef AE_MAN
  float aeManShade(vec3 p,vec3 l,float reach){
    vec3 o=p-aeMan.xyz;
    float b=dot(o,l),c=dot(o,o)-1.10;
    if(c>0.&&(b>0.||b*b<c))return 1.;
    float s=1.;
#ifdef AE_SELF
    int cones=min(aeManCount,3);
#else
    int cones=aeManCount;
#endif
    for(int i=0;i<cones;i++){
      vec3 a=aeManA[i].xyz,ba=aeManB[i].xyz-a,oa=p-a;
      float d=dot(l,ba),q=dot(ba,ba),m=dot(oa,ba),n=dot(oa,l),h=clamp((m-n*d)/max(q-d*d,1e-5),0.,1.);
      float t=dot(a+ba*h-p,l);
      if(t<.045||t>reach)continue;
      h=clamp((m+t*d)/q,0.,1.);
      s=min(s,smoothstep(-.5,.5,(length(oa+l*t-ba*h)-mix(aeManA[i].w,aeManB[i].w,h))*4.6/(t+.10)));
    }
    return s;
  }
#endif
  bool aeInside(vec3 p){return all(greaterThan(p,${v3(CABIN[0])}))&&all(lessThan(p,${v3(CABIN[1])}));}
  float aeLampLight(int i,vec3 p,vec3 ng,vec3 l,float d2){
    vec4 dir=aeLampDir[i];
    float c=dot(dir.xyz,-l);
    float e=dir.w<0.?smoothstep(-.34,.12,c)*(.42+.58*max(c,0.)):smoothstep(dir.w,mix(dir.w,1.,.55),c);
    if(e<=.001)return 0.;
    float win=1.-d2*d2/(aeLampAt[i].w*aeLampAt[i].w);
    e*=win*win/max(d2,.03);
    e-=.020/max(aeLampRgb[i].g,.02);
    if(e<=0.)return 0.;
    float reach=sqrt(d2);

    float lift=.004+2.*abs(dir.w)*reach*max(c,.12)*(dir.w<0.?mix(2.1,1.,abs(dot(ng,dir.xyz))):.003);
    if(aeInside(p)&&!aeInside(aeLampAt[i].xyz))lift=min(lift,.02);
    vec4 q=aeLampMat[i]*vec4(p+ng*lift+l*.012,1.);
    vec3 s=q.xyz/q.w;
    s.xy+=aeSoft*vec2(1.7,1.7)/(vec2(textureSize(aeShade,0))/vec2(${COLS}.,${ROWS}.));
    if(q.w<=0.||s.x<.004||s.y<.004||s.x>.996||s.y>.996)return e;
    vec2 cell=vec2(i%${COLS},i/${COLS}),size=vec2(textureSize(aeShade,0)),tx=vec2(${COLS}.,${ROWS}.)/size;
    float lit=0.;
    s.z-=.00004;
#ifdef AE_MAN
    if(aeManHere&&e*aeLampRgb[i].g>.24){
      e*=mix(1.,aeManShade(p,l,reach),smoothstep(.24,.42,e*aeLampRgb[i].g));
      if(e<=.0005)return 0.;
    }
#endif
#ifdef AE_SELF
    float turn=.5*fract(52.98292*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+41.*aeSoft.x+23.*aeSoft.y;
    for(int k=0;k<16;k++){
      float a=float(k)*2.39996+turn;
      vec2 o=vec2(cos(a),sin(a))*sqrt((float(k)+.4)/16.)*(dir.w<0.?13.:9.);
      lit+=textureGrad(aeShade,vec3((clamp(s.xy+o*tx,tx,1.-tx)+cell)/vec2(${COLS}.,${ROWS}.),s.z-.0004),vec2(0.),vec2(0.));
    }
    return e*lit/16.;
#endif
    if(dir.w<0.&&e*aeLampRgb[i].g<.42)return e*textureGrad(aeShade,
      vec3((clamp(s.xy,tx,1.-tx)+cell)/vec2(${COLS}.,${ROWS}.),s.z),vec2(0.),vec2(0.));
    if(dir.w<0.){
      for(int k=0;k<4;k++){
        vec2 o=(vec2(k&1,k>>1)-.5)*1.7;
        lit+=textureGrad(aeShade,vec3((clamp(s.xy+mat2(.8,.6,-.6,.8)*o*tx,tx,1.-tx)+cell)/vec2(${COLS}.,${ROWS}.),s.z),
          vec2(0.),vec2(0.));
      }
      return e*lit*.25;
    }
    for(int k=0;k<13;k++){
      float a=float(k)*2.39996;
      vec2 o=vec2(cos(a),sin(a))*sqrt((float(k)+.3)/13.)*3.1;
      lit+=textureGrad(aeShade,vec3((clamp(s.xy+o*tx,tx,1.-tx)+cell)/vec2(${COLS}.,${ROWS}.),s.z),vec2(0.),vec2(0.));
    }
    return e*lit/13.;
  }
  vec3 aeBounce(vec3 p,vec3 n,out float w){
    vec3 s=p+n*.10,uvw;
    w=1.;
    ${ROOMS.map(
      ([lo, hi], i) => `if(all(greaterThan(s,${v3(lo)}))&&all(lessThan(s,${v3(hi)}))){
      vec3 g=clamp((p+n*.28-${v3(GRIDS[i + 1].lo)})/${v3(GRIDS[i + 1].hi.map((h, k) => h - GRIDS[i + 1].lo[k]))},0.,1.)*${v3(GRIDS[i + 1].n.map(n => n - 1))};
      uvw=(g+${v3(GRIDS[i + 1].at.map(q => q + 0.5))})/${v3([W, H, D])};
    }else `
    ).join('')}{
      vec3 g=(p+n*.62-${v3(GRIDS[0].lo)})/${v3(GRIDS[0].hi.map((h, i) => h - GRIDS[0].lo[i]))};
      uvw=(clamp(g,0.,1.)*${v3(GRIDS[0].n.map(n => n - 1))}+.5)/${v3([W, H, D])};
    }
    vec4 r=textureLod(aeSh0,uvw,0.),g=textureLod(aeSh1,uvw,0.),b=textureLod(aeSh2,uvw,0.);
    float man=1.;
#ifdef AE_MAN
    if(aeMan.w>.5&&n.y>.6){
      vec2 q=p.xz-aeMan.xz;
      man=1.-.46*exp(-dot(q,q)*9.)*smoothstep(-.3,-.75,p.y-aeMan.y);
    }
#endif
    vec3 c=man*vec3(r.x,g.x,b.x),d=man*vec3(dot(r.yzw,n),dot(g.yzw,n),dot(b.yzw,n));
    return max(3.14159*c+2.0944*d,.10*c);
  }`

const chunk = T.ShaderChunk,
  swap = (k, a, b) => {
    if (!chunk[k].includes(a)) throw Error('Light field: unsupported Three.js revision (' + k + ')')
    chunk[k] = chunk[k].replace(a, b)
  }

chunk.lights_pars_begin += `
#ifdef AE_FIELD
${fieldGLSL}
uniform vec4 aeBurn[${BURNS}];uniform int aeBurns;
float aeAsh(vec3 p){
  vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
  vec4 h=fract(sin(vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.)))*43758.5),k=fract(sin(vec4(1.,58.,114.,171.)+dot(i,vec3(1.,57.,113.)))*43758.5);
  vec4 x=mix(h,k,f.x);vec2 y=mix(x.xz,x.yw,f.y);return mix(y.x,y.y,f.z);
}
float aeSoot(vec3 p){
  float s=1.;
  for(int i=0;i<aeBurns;i++){
    vec3 d=p-aeBurn[i].xyz;float r=abs(aeBurn[i].w),l=length(d)/r;
    if(l>1.3)continue;
    vec3 way=d/max(length(d),.01);
    float n=.5*aeAsh(p*3.1)+.3*aeAsh(p*8.3)+.2*aeAsh(p*23.),ray=aeAsh(way*7.+aeBurn[i].xyz);
    float a=smoothstep(1.,.18,l+.55*(n-.5)+.30*(ray-.5));
    s*=1.-(aeBurn[i].w>0.?.93:.7)*a;
  }
  return s;
}
uniform float aeMode,aeFill;
float aeLit=0.,aeOpen=1.;
#endif`

chunk.lights_physical_fragment += `
#ifdef AE_FIELD
  if(aeBurns>0){
    float soot=aeSoot(cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz);
    material.diffuseColor*=soot;
    material.specularColor*=.25+.75*soot;
    material.roughness=mix(.92,material.roughness,soot);
  }
#endif`

chunk.lights_fragment_begin += `
#ifdef AE_FIELD
  vec3 aeAt=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  {
#ifdef AE_MAN
    {
      vec3 o=aeAt-aeMan.xyz;
      aeManHere=aeMan.w>.5&&dot(o,o)<20.;
    }
#endif
    vec3 ng=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
    IncidentLight lamp;
    lamp.visible=true;
    PhysicalMaterial soft=material;
    soft.roughness=max(material.roughness,.30);
    float aeDull=smoothstep(.12,.50,material.roughness);
    vec3 aeSpec=material.specularColor;
    float aeSoft=soft.roughness;
    vec3 aeSheen=soft.specularColor;
    float aeEdge=soft.specularF90;
    soft.specularColor*=aeDull;
#ifdef USE_CLEARCOAT
    soft.clearcoatRoughness=max(material.clearcoatRoughness,.3);
    soft.clearcoat*=.35;
#endif
    for(int j=0;j<aeCount;j++){
      int i=aeLive[j];
      vec3 d=aeLampAt[i].xyz-aeAt;
      float d2=dot(d,d);
      if(d2>aeLampAt[i].w)continue;
      vec3 l=d*inversesqrt(d2),lv=(viewMatrix*vec4(l,0.)).xyz;
      float face=dot(geometryNormal,lv),away=dot(ng,l),ease=1.;
#ifdef PART
#if PART==0||PART==5
      if(face<=-.45||away<-.32)continue;
      ease=smoothstep(-.32,.02,away);
#else
      if(face<=0.||away<-.02)continue;
      ease=smoothstep(-.02,.16,away);
#endif
#else
      if(face<=0.||away<-.02)continue;
#endif
      float k=ease*aeLampLight(i,aeAt,ng,l,d2);
      if(k<=0.)continue;
      lamp.color=aeLampRgb[i]*k;
      lamp.direction=lv;
      soft.specularColor=aeSheen;soft.roughness=aeSoft;soft.specularF90=aeEdge;
#ifdef AE_GLAZE
      soft.specularColor=aeSpec*mix(.55,1.,step(2.*aeLampRgb[i].b,aeLampRgb[i].r));soft.roughness=max(material.roughness,.20);
#endif
      if(aeLampBig[i]>0.){
        float a=soft.roughness*soft.roughness,wide=.42;
#ifdef AE_GLAZE
        wide=.09;
#endif
        float b=min(1.,a+wide*aeLampBig[i]*inversesqrt(d2)),keep=mix(1.,a*a/(b*b),.6);
#ifdef AE_MIRRORED
        keep*=.12;
#endif
        soft.specularColor*=keep;soft.specularF90*=keep;
        soft.roughness=sqrt(b);
      }
      aeLit+=face*dot(lamp.color,vec3(.25,.63,.12));
      RE_Direct(lamp,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,soft,
        reflectedLight);
    }
  }
#endif`

swap(
  'lights_fragment_maps',
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  `
#ifdef AE_FIELD
  {
    float w;
    vec3 n=inverseTransformDirection(geometryNormal,viewMatrix),e=aeBounce(aeAt,n,w)*aeVolume,
      open=getIBLIrradiance(geometryNormal);
#ifdef AE_ZONE
    w=1.;
#endif
    e=mix(open*step(.001,aeVolume),e,w);
    iblIrradiance+=e;
    float here=aeLit+dot(e,vec3(.25,.63,.12)),there=dot(open,vec3(.25,.63,.12));
    aeOpen=clamp(here/max(there,1e-4),.0,1.25);
  }
#else
  iblIrradiance += getIBLIrradiance( geometryNormal );
#endif`
)

chunk.lights_fragment_maps += `
#if defined( AE_FIELD ) && defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
 #ifdef AE_ROOM
  {vec3 q=step(AE_LO-.05,aeAt)*step(aeAt,AE_HI+.05);radiance*=mix(.3,1.,q.x*q.y*q.z);}
 #endif
 radiance*=mix(1.,aeOpen,smoothstep(.05,.45,material.roughness)*.9+.08);
 #ifdef USE_CLEARCOAT
  clearcoatRadiance*=mix(1.,min(1.,aeOpen),.35);
  #ifdef AE_MUD
   clearcoatRadiance*=2.4;
  #endif
 #endif
#endif`

chunk.dithering_fragment += `
#ifdef AE_FIELD
 if(aeMode>.5){
  vec3 q=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  if(aeMode<1.5)gl_FragColor=vec4(diffuseColor.rgb*mix(1.,.62,metalnessFactor),distance(q,cameraPosition));
  else if(aeMode<2.5)gl_FragColor=vec4(inverseTransformDirection(nonPerturbedNormal,viewMatrix),gl_FrontFacing?1.:-1.);
  else gl_FragColor=vec4(min(outgoingLight,vec3(40.)),1.);
 }
#endif`

export function field(A) {
  const { renderer: r, scene, small } = A,
    cell = small ? 512 : 1024
  const shade = new T.WebGLRenderTarget(COLS * cell, ROWS * cell, {
    colorBuffer: true,
    format: T.RedFormat,
    type: T.UnsignedByteType,
    generateMipmaps: false,
    depthTexture: new T.DepthTexture(COLS * cell, ROWS * cell, T.UnsignedShortType)
  })
  Object.assign(shade.depthTexture, {
    compareFunction: T.LessEqualCompare,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter
  })
  A.gpuTargets.add(shade)
  const tex = [0, 1, 2].map(() => {
    const t = new T.Data3DTexture(new Float32Array(W * H * D * 4), W, H, D)
    Object.assign(t, {
      format: T.RGBAFormat,
      type: T.FloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      needsUpdate: true
    })
    return t
  })
  if (!r.extensions.has('OES_texture_float_linear'))
    tex.forEach(t => {
      t.type = T.HalfFloatType
      t.image.data = new Uint16Array(W * H * D * 4)
    })
  const list = n => Array.from({ length: MAX }, n)
  const u = {
    aeSoft: A.dice.soft,
    aeCount: { value: 0 },
    aeLive: { value: new Int32Array(MAX) },
    aeLampAt: { value: list(() => new T.Vector4()) },
    aeLampDir: { value: list(() => new T.Vector4()) },
    aeLampRgb: { value: list(() => new T.Color(0, 0, 0)) },
    aeLampBig: { value: new Float32Array(MAX) },
    aeLampMat: { value: list(() => new T.Matrix4()) },
    aeShade: { value: shade.depthTexture },
    aeSh0: { value: tex[0] },
    aeSh1: { value: tex[1] },
    aeSh2: { value: tex[2] },
    aeVolume: { value: 1 },
    aeBurn: { value: Array.from({ length: BURNS }, () => new T.Vector4()) },
    aeBurns: { value: 0 },
    aeMode: { value: 0 },
    aeFill: { value: 2.7 },
    aeManCount: { value: 10 },
    aeMan: { value: new T.Vector4() },
    aeManA: { value: Array.from({ length: 10 }, () => new T.Vector4()) },
    aeManB: { value: Array.from({ length: 10 }, () => new T.Vector4()) }
  }
  const lamps = [],
    eye = new T.PerspectiveCamera(),
    down = new T.Vector3(),
    at = new T.Vector3(),
    half = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  const plain = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  A.lamp = (
    node,
    group,
    x,
    y,
    z,
    {
      dir = [0, -1, 0],
      rgb = [1, 1, 1],
      power = 1,
      reach = 26,
      cone = null,
      level = () => 1,
      near = 0.2,
      wide = 76,
      big = 0
    } = {}
  ) => {
    if (lamps.length >= MAX) throw Error('Too many lamps')
    const l = {
      node,
      group,
      p: new T.Vector3(x, y, z),
      dir: new T.Vector3(...dir).normalize(),
      rgb: new T.Color(...rgb),
      power,
      reach,
      cone,
      level,
      near,
      wide,
      i: lamps.length,
      dirty: true
    }
    u.aeLampBig.value[l.i] = big
    lamps.push(l)
    return l
  }
  A.tubeLamps = (tubes, group, o) =>
    tubes.at.forEach((p, i) => {
      for (const s of small ? [0] : [-0.36, 0.36]) {
        const l = A.lamp(
          tubes.group,
          group,
          p.x + (o.along === 'z' ? 0 : s),
          p.y - (o.drop ?? 0.05),
          p.z + (o.along === 'z' ? s : 0),
          { ...o, power: o.power * (small ? 2 : 1), level: () => tubes.level[i] }
        )
        l.second = s > 0
      }
    })
  A.field = { u, lamps, tex, shade, data: null }
  A.shadeSoon = () => {
    for (const l of lamps) l.dirty = true
  }
  const casters = []
  function drawShade(max) {
    if (!lamps.some(l => l.dirty)) return
    scene.updateMatrixWorld()
    const auto = r.shadowMap.autoUpdate,
      clear = r.autoClear,
      over = scene.overrideMaterial,
      was = r.getRenderTarget()
    r.shadowMap.autoUpdate = false
    r.autoClear = false
    casters.length = 0
    scene.traverseVisible(o => {
      if ((o.isMesh || o.isPoints || o.isLine) && !o.castShadow) casters.push([o, o.layers.mask])
    })
    for (const [o] of casters) o.layers.mask = 0
    scene.overrideMaterial = plain
    try {
      for (const l of lamps) {
        if (!l.dirty) continue
        if (max-- <= 0) break
        l.dirty = false
        at.copy(l.p).applyMatrix4(l.node.matrixWorld)
        down.copy(l.dir).transformDirection(l.node.matrixWorld)
        eye.fov = l.cone ? Math.min(150, l.cone * 2 + 8) : l.wide * 2
        eye.aspect = 1
        eye.near = l.near
        eye.far = l.reach + 4
        eye.updateProjectionMatrix()
        eye.position.copy(at)
        eye.up.set(Math.abs(down.y) > 0.9 ? 1 : 0, Math.abs(down.y) > 0.9 ? 0 : 1, 0)
        eye.lookAt(at.clone().add(down))
        eye.updateMatrixWorld()
        const x = (l.i % COLS) * cell,
          y = ((l.i / COLS) | 0) * cell
        shade.viewport.set(x, y, cell, cell)
        shade.scissor.set(x, y, cell, cell)
        shade.scissorTest = true
        r.setRenderTarget(shade)
        r.clear(true, true, false)
        r.render(scene, eye)
        u.aeLampMat.value[l.i].copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
        u.aeLampAt.value[l.i].set(at.x, at.y, at.z, l.reach * l.reach)
        u.aeLampDir.value[l.i].set(
          down.x,
          down.y,
          down.z,
          l.cone ? Math.cos((l.cone * Math.PI) / 180) : -Math.tan((l.wide * Math.PI) / 180) / cell
        )
      }
    } finally {
      scene.overrideMaterial = over
      for (const [o, m] of casters) o.layers.mask = m
      r.setRenderTarget(was)
      r.shadowMap.autoUpdate = auto
      r.autoClear = clear
    }
  }
  const shown = l => {
    for (let o = l.node; o; o = o.parent) if (!o.visible) return 0
    return 1
  }
  A.stepField = (gain, max = 99) => {
    drawShade(max)
    for (const l of lamps)
      (l.now ??= new T.Color())
        .copy(l.rgb)
        .multiplyScalar(l.power * l.level() * (gain[l.group] ?? 1) * shown(l))
    order(!1)
  }
  const order = brief => {
    let n = 0
    const room = !A.tracing && A.indoors?.(A.cam.position),
      lo = room ? 3.2 : 7,
      hi = room ? 6 : 11
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i],
        two = l.second !== undefined && !small
      let k = 1
      if (two) {
        const at = u.aeLampAt.value[l.i],
          pair = lamps[l.second ? i - 1 : i].i,
          f = u.aeLampAt.value[pair],
          w = brief
            ? 0
            : A.tracing
              ? 1
              : 1 - T.MathUtils.smoothstep(Math.hypot(f.x - A.cam.position.x, f.z - A.cam.position.z), lo, hi)
        k = l.second ? w : 2 - w
      }
      u.aeLampRgb.value[l.i].copy(l.now).multiplyScalar(k)
      if (k > 0.001 && l.now.g > 0.012) u.aeLive.value[n++] = l.i
    }
    u.aeCount.value = n
  }
  A.briefLight = order
  let last = ''
  A.mixField = (gain, tint = [1, 1, 1]) => {
    const data = A.field.data,
      key = GROUPS.map(g => (gain[g] ?? 1).toFixed(3)).join() + tint.map(t => t.toFixed(3))
    if (!data || key === last) return
    last = key
    for (let c = 0; c < 3; c++) {
      const out = tex[c].image.data,
        half = tex[c].type === T.HalfFloatType,
        sum = new Float32Array(W * H * D * 4)
      for (const g of GROUPS) {
        const d = data[g],
          k = gain[g] ?? 1
        if (d && k) for (let i = 0; i < sum.length; i++) sum[i] += d[c][i] * k
      }
      if (half) for (let i = 0; i < sum.length; i++) out[i] = T.DataUtils.toHalfFloat(Math.min(6e4, sum[i]))
      else out.set(sum)
      tex[c].needsUpdate = true
    }
  }
  A.remix = () => {
    last = ''
  }
  const goods = /goods|tins|jar|pickles|bag|bottle|crown|candy|sticker|poster|label|cans|fridge|cooler/i,
    packed = o => {
      for (let q = o; q; q = q.parent) if (goods.test(q.name)) return true
      return false
    }
  A.joinField = () => {
    const seen = new Set()
    scene.traverse(o => {
      for (const m of [].concat(o.material || []))
        if (m.isMeshStandardMaterial && !seen.has(m) && !m.defines?.AE_FIELD) {
          seen.add(m)
          m.defines = { ...m.defines, AE_FIELD: 1, ...(packed(o) ? {} : { AE_MAN: 1 }) }
          const old = m.onBeforeCompile
          m.onBeforeCompile = function (s, q) {
            old.call(m, s, q)
            Object.assign(s.uniforms, u)
          }
          const key = m.customProgramCacheKey
          m.customProgramCacheKey = () => key.call(m) + '-field'
          m.needsUpdate = true
        }
    })
  }
  A.loadField = text => {
    A.field.data = unpack(text)
    last = ''
  }
}

const FACE = 16,
  ROWF = 128,
  index = (g, x, y, z) => {
    const at = GRIDS[g].at
    return ((at[2] + z) * H + at[1] + y) * W + at[0] + x
  },
  every = f => {
    GRIDS.forEach((g, k) => {
      for (let z = 0; z < g.n[2]; z++)
        for (let y = 0; y < g.n[1]; y++) for (let x = 0; x < g.n[0]; x++) f(k, x, y, z, g)
    })
  },
  PROBES = GRIDS.reduce((a, g) => a + g.n[0] * g.n[1] * g.n[2], 0)

export function trace(A, { hops = 4, log = () => {} } = {}) {
  const { renderer: r, scene } = A,
    { u } = A.field,
    spots = []
  every((k, x, y, z, g) =>
    spots.push({ k, x, y, z, p: g.lo.map((l, i) => l + ((g.hi[i] - l) * [x, y, z][i]) / (g.n[i] - 1)) })
  )
  const faces = spots.length * 6,
    w = ROWF * FACE,
    h = Math.ceil(faces / ROWF) * FACE,
    make = (depth = true) =>
      new T.WebGLRenderTarget(w, h, {
        type: T.FloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: depth
      })
  const shot = [make(), make(), make(false)],
    eye = new T.PerspectiveCamera(90, 1, 0.03, 900)
  const look = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1]
    ],
    ups = [
      [0, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0, 0, 1],
      [0, 1, 0],
      [0, 1, 0]
    ]
  const turn = look.map((d, i) => {
    eye.position.set(0, 0, 0)
    eye.up.set(...ups[i])
    eye.lookAt(...d)
    eye.updateMatrixWorld()
    return { q: eye.quaternion.clone(), m: new T.Matrix3().setFromMatrix4(eye.matrixWorld) }
  })
  const off = [],
    hide = t => {
      scene.traverse(o => {
        if (o.isMesh && o.visible && t(o)) {
          o.visible = false
          off.push(o)
        }
      })
    },
    back = () => {
      for (const o of off.splice(0)) o.visible = true
    }
  const auto = r.shadowMap.autoUpdate,
    clear = r.autoClear,
    env = scene.environmentIntensity,
    tone = r.toneMapping
  r.shadowMap.autoUpdate = false
  r.autoClear = false
  r.toneMapping = T.NoToneMapping
  scene.updateMatrixWorld()
  const pass = (rt, only) => {
    r.setRenderTarget(rt)
    rt.scissorTest = false
    rt.viewport.set(0, 0, w, h)
    r.setClearColor(0, 0)
    r.clear()
    spots.forEach((s, i) => {
      if (only !== undefined && s.k !== only) return
      eye.position.set(...s.p)
      for (let f = 0; f < 6; f++) {
        const n = i * 6 + f,
          x = (n % ROWF) * FACE,
          y = ((n / ROWF) | 0) * FACE
        rt.viewport.set(x, y, FACE, FACE)
        r.setRenderTarget(rt)
        eye.quaternion.copy(turn[f].q)
        eye.updateMatrixWorld()
        r.render(scene, eye)
      }
    })
    rt.viewport.set(0, 0, w, h)
  }
  const began = performance.now(),
    level = { ...A.cfg }
  A.floorWater?.(false)
  hide(o => o.material.transparent || o.name === 'Sky')
  hide(o => !o.material.isMeshStandardMaterial)
  u.aeMode.value = 1
  pass(shot[0])
  u.aeMode.value = 2
  pass(shot[1])
  back()
  log('views', Math.round(performance.now() - began))
  scene.environmentIntensity = 0
  u.aeMode.value = 0
  scene.environmentIntensity = env
  Object.assign(A.cfg, level)
  log('glow', Math.round(performance.now() - began))
  const vs = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    out = new T.WebGLRenderTarget(w, h, {
      type: T.FloatType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: false
    })
  const where = `  uniform mat3 turn[6];
  void whereAt(ivec2 t,out vec3 o,out vec3 d){
    int n=(t.y/${FACE})*${ROWF}+t.x/${FACE},i=n/6,f=n-i*6;
    ivec3 g;vec3 lo,hi;
    ${GRIDS.map((g, k) => `${k ? 'else ' : ''}${k < GRIDS.length - 1 ? `if(i<${GRIDS.slice(0, k + 1).reduce((a, q) => a + q.n[0] * q.n[1] * q.n[2], 0)})` : ''}{i-=${GRIDS.slice(0, k).reduce((a, q) => a + q.n[0] * q.n[1] * q.n[2], 0)};g=ivec3(${g.n});lo=${v3(g.lo)};hi=${v3(g.hi)};}`).join(' ')}
    ivec3 c=ivec3(i%g.x,(i/g.x)%g.y,i/(g.x*g.y));
    vec3 s=vec3(c)/vec3(g-1);
    o=mix(lo,hi,s);
    vec2 q=(vec2(t%${FACE})+.5)/${FACE}.*2.-1.;
    d=turn[f]*vec3(q,-1.);
  }`
  const relight = new FullScreenQuad(
    new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...u,
        turn: { value: turn.map(t => t.m) },
        a: { value: shot[0].texture },
        b: { value: shot[1].texture },
        e: { value: null },
        glow: { value: 0 },
        open: { value: 0 },
        pano: { value: A.sky },
        only: { value: 0 }
      },
      fragmentShader: `${fieldGLSL}\n${where}\nuniform sampler2D a,b,e,pano;uniform float glow,open;
  void main(){ivec2 t=ivec2(gl_FragCoord.xy);vec3 o,d;whereAt(t,o,d);d=normalize(d);vec4 c=texelFetch(a,t,0),n=texelFetch(b,t,0);vec3 l=glow*texelFetch(e,t,0).rgb;
   if(c.a<=0.){gl_FragColor=vec4(l+open*textureLod(pano,vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5),3.).rgb*step(-.02,d.y),1.);return;}
   vec3 p=o+d*c.a,N=normalize(n.xyz);if(dot(N,d)>0.)N=-N;vec3 E=vec3(0.);
   for(int j=0;j<aeCount;j++){int i=aeLive[j];vec3 q=aeLampAt[i].xyz-p;float d2=dot(q,q);if(d2>aeLampAt[i].w)continue;vec3 L=q*inversesqrt(d2);float f=dot(N,L);if(f>0.)E+=aeLampRgb[i]*f*aeLampLight(i,p,N,L,d2);}
   if(aeVolume>.5){float w;vec3 k=aeBounce(p,N,w);E+=k;}
   gl_FragColor=vec4(l+min(c.rgb,.9)*E*.3183099,1.);}`
    })
  )
  const gather = new FullScreenQuad(
    new T.ShaderMaterial({
      vertexShader: vs,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        turn: relight.material.uniforms.turn,
        l: { value: out.texture },
        b: { value: shot[1].texture },
        a: { value: shot[0].texture }
      },
      fragmentShader: `  uniform sampler2D l,b,a;
  ${where}
  void main(){
    ivec2 t=ivec2(gl_FragCoord.xy);
    int i=t.y*64+t.x/4,ch=t.x%4;
    vec4 s=vec4(0.);
    float W=0.,bad=0.;
    for(int f=0;f<6;f++){
      int n=i*6+f;
      ivec2 c=ivec2(n%${ROWF},n/${ROWF})*${FACE};
      for(int y=0;y<${FACE};y++)for(int x=0;x<${FACE};x++){
        ivec2 q=c+ivec2(x,y);
        vec3 o,d;
        whereAt(q,o,d);
        float len=length(d),k=1./(len*len*len);
        d/=len;
        vec3 v=min(texelFetch(l,q,0).rgb,vec3(60.));
        if(ch<3)s+=k*v[ch]*vec4(1.,3.*d);
        float far=texelFetch(a,q,0).a;
        bad+=k*((far>0.&&(texelFetch(b,q,0).a<0.||far<.07))?1.:0.);
        W+=k;
      }
    }
    gl_FragColor=ch<3?s/W:vec4(bad/W);
  }`
    })
  )
  const rowsG = Math.ceil(spots.length / 64),
    sum = new T.WebGLRenderTarget(256, rowsG, {
      type: T.FloatType,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: false
    }),
    px = new Float32Array(256 * rowsG * 4)
  const inside = s => s.k === 0 && BORROW.find(b => s.p.every((v, i) => v > b[0][i] && v < b[1][i]))
  const result = {}
  let lost = 0
  for (const g of GROUPS) {
    const total = [0, 1, 2].map(() => new Float32Array(W * H * D * 4)),
      gain = Object.fromEntries(GROUPS.map(k => [k, k === g ? 1 : 0]))
    A.stepField(gain)
    u.aeVolume.value = 0
    for (let hop = 0; hop < hops; hop++) {
      const m = relight.material.uniforms
      m.glow.value = 0
      m.e.value = shot[2].texture
      m.open.value = 0
      r.setRenderTarget(out)
      relight.render(r)
      r.setRenderTarget(sum)
      gather.render(r)
      r.readRenderTargetPixels(sum, 0, 0, 256, rowsG, px)
      for (const t of total) t.fill(0)
      const good = new Uint8Array(W * H * D),
        get = (s, i) => {
          const o = ((i >> 6) * 256 + (i % 64) * 4) * 4
          return [px.subarray(o, o + 4), px.subarray(o + 4, o + 8), px.subarray(o + 8, o + 12), px[o + 12]]
        }
      lost = 0
      spots.forEach((s, i) => {
        const v = get(s, i),
          j = index(s.k, s.x, s.y, s.z)
        if (v[3] < 0.22 && !inside(s)) {
          good[j] = 1
          for (let c = 0; c < 3; c++) total[c].set(v[c], j * 4)
        } else lost++
      })
      for (const s of spots)
        if (inside(s)) {
          const ROOM = inside(s),
            way = [
              [s.p[0] - ROOM[0][0], -1, 0],
              [ROOM[1][0] - s.p[0], 1, 0],
              [s.p[2] - ROOM[0][2], 0, -1],
              [ROOM[1][2] - s.p[2], 0, 1]
            ].sort((a, b) => a[0] - b[0])[0],
            n = GRIDS[0].n
          let x = s.x,
            z = s.z,
            j = -1
          for (let k = 0; k < 9; k++) {
            x += way[1]
            z += way[2]
            if (x < 0 || z < 0 || x >= n[0] || z >= n[2]) break
            const q = index(0, x, s.y, z)
            if (good[q] === 1) {
              j = q
              break
            }
          }
          if (j >= 0) {
            const o = index(0, s.x, s.y, s.z)
            for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) total[c][o * 4 + q] = total[c][j * 4 + q]
            good[o] = 2
          }
        }
      for (let round = 0; round < 6; round++) {
        const add = []
        for (const s of spots) {
          const j = index(s.k, s.x, s.y, s.z)
          if (good[j]) continue
          const n = GRIDS[s.k].n,
            from = []
          for (const [dx, dy, dz] of [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
            [0, 0, 1],
            [0, 0, -1]
          ]) {
            const x = s.x + dx,
              y = s.y + dy,
              z = s.z + dz
            if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue
            const q = index(s.k, x, y, z)
            if (good[q]) from.push(q)
          }
          if (from.length) add.push([j, from])
        }
        for (const [j, from] of add)
          for (let c = 0; c < 3; c++)
            for (let q = 0; q < 4; q++)
              total[c][j * 4 + q] = from.reduce((a, f) => a + total[c][f * 4 + q], 0) / from.length
        for (const [j] of add) good[j] = 1
      }
      A.field.tex.forEach((t, c) => {
        if (t.type === T.HalfFloatType)
          for (let i = 0; i < total[c].length; i++) t.image.data[i] = T.DataUtils.toHalfFloat(total[c][i])
        else t.image.data.set(total[c])
        t.needsUpdate = true
      })
      u.aeVolume.value = 1
    }
    result[g] = total
  }
  log(
    'light',
    Math.round(performance.now() - began) + ' ms, ' + spots.length + ' probes, ' + lost + ' borrowed'
  )
  for (const t of [...shot, out, sum]) t.dispose()
  relight.dispose()
  gather.dispose()
  r.setRenderTarget(null)
  r.shadowMap.autoUpdate = auto
  r.autoClear = clear
  r.toneMapping = tone
  A.floorWater?.(true)
  A.field.data = result
  A.remix()
  return pack(result)
}

function pack(d) {
  const out = new Uint8Array(GROUPS.length * PROBES * 15),
    v = new DataView(out.buffer)
  let o = 0
  for (const g of GROUPS)
    every((k, x, y, z) => {
      const i = index(k, x, y, z)
      for (let c = 0; c < 3; c++) {
        const a = d[g][c],
          l = Math.max(0, a[i * 4])
        v.setUint16(o, T.DataUtils.toHalfFloat(Math.min(6e4, l)), true)
        o += 2
        for (let q = 1; q < 4; q++)
          v.setInt8(o++, l > 0 ? Math.round(Math.max(-1, Math.min(1, a[i * 4 + q] / (3 * l))) * 127) : 0)
      }
    })
  let s = ''
  for (let i = 0; i < out.length; i += 32768) s += String.fromCharCode(...out.subarray(i, i + 32768))
  return btoa(s)
}

function unpack(text) {
  const s = atob(text),
    b = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  const v = new DataView(b.buffer),
    d = {}
  let o = 0
  if (b.length !== GROUPS.length * PROBES * 15) {
    console.info('The stored light does not fit this version. Run npm run light.')
    return null
  }
  for (const g of GROUPS) {
    d[g] = [0, 1, 2].map(() => new Float32Array(W * H * D * 4))
    every((k, x, y, z) => {
      const i = index(k, x, y, z)
      for (let c = 0; c < 3; c++) {
        const l = T.DataUtils.fromHalfFloat(v.getUint16(o, true))
        o += 2
        d[g][c][i * 4] = l
        for (let q = 1; q < 4; q++) d[g][c][i * 4 + q] = (v.getInt8(o++) / 127) * 3 * l
      }
    })
  }
  return d
}
