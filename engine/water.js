import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { patch, noise } from './surfaces.js'

const UNDER = 5,
  FLAMES = 29,
  RINGS = 24,
  WAVES = 60,
  TILE = 2.4,
  STEP = 1 / 60,
  REACH = 5,
  GRAVITY = 9.81

const screen = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'
const f = v => (Number.isInteger(v) ? v + '.' : String(+v.toFixed(7)))

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function pullTaps() {
  const n = 64,
    at = (x, y) => {
      let s = 0
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = ((i - n / 2) * 2 * Math.PI) / n,
            b = ((j - n / 2) * 2 * Math.PI) / n
          s += Math.hypot(a, b) * Math.cos(a * x + b * y)
        }
      return s / (n * n)
    }
  const table = new Map(),
    w = (x, y) => {
      const a = Math.max(Math.abs(x), Math.abs(y)),
        b = Math.min(Math.abs(x), Math.abs(y)),
        k = a + ',' + b
      if (a > REACH || Math.hypot(a, b) > REACH + 0.6) return 0
      if (!table.has(k)) table.set(k, at(a, b))
      return table.get(k)
    }
  const taps = []
  let sum = 0
  for (let y = -REACH; y <= REACH; y++) {
    const spans =
      y === 0
        ? [[-5, -4], [-3, -2], [-1], [1], [2, 3], [4, 5]]
        : [[-5, -4], [-3, -2], [-1, 0], [1, 2], [3, 4], [5]]
    for (const s of spans) {
      const k = s.map(x => w(x, y)),
        total = k[0] + (k[1] || 0)
      if (Math.abs(total) < 1e-7) continue
      const share = s.length > 1 ? k[1] / total : 0
      if (share >= 0 && share <= 1) taps.push([s[0] + share, y, total])
      else s.forEach((x, i) => taps.push([x, y, k[i]]))
      sum += total
    }
  }
  return { taps, centre: -sum }
}

const stepShader = ({ taps, centre }) => `
  varying vec2 st;
  uniform sampler2D now;
  uniform vec2 texel,size,corner;
  uniform vec4 bore;
  uniform float pull,damp,life;
  vec2 fold(vec2 q){
    vec2 p=corner+q*size,c=corner+st*size;
    if(p.y<bore.z||p.y>bore.w)return q;
    float o=p.x-bore.x;
    if(abs(o)<=bore.y)return q;
    if(c.y<bore.z)return vec2(q.x,(2.*bore.z-p.y-corner.y)/size.y);
    if(c.y>bore.w)return vec2(q.x,(2.*bore.w-p.y-corner.y)/size.y);
    return vec2((bore.x+sign(o)*(2.*bore.y-abs(o))-corner.x)/size.x,q.y);
  }
  void main(){
    vec4 c=texture2D(now,st);
    vec2 world=corner+st*size,edge=texel*6.*size;
    bool tight=bore.y>0.&&world.y>bore.z-edge.y&&world.y<bore.w+edge.y;
    if(tight&&world.y>bore.z&&world.y<bore.w&&abs(world.x-bore.x)>bore.y+texel.x*size.x){
      gl_FragColor=vec4(0.);
      return;
    }
    float s=${f(centre)}*c.r;
    if(tight){
${taps.map(([x, y, w]) => `      s+=${f(w)}*texture2D(now,fold(st+vec2(${f(x)},${f(y)})*texel)).r;`).join('\n')}
    }else{
${taps.map(([x, y, w]) => `      s+=${f(w)}*texture2D(now,st+vec2(${f(x)},${f(y)})*texel).r;`).join('\n')}
    }
    vec2 ex=vec2(texel.x,0.),ey=vec2(0.,texel.y);
    vec4 l=texture2D(now,tight?fold(st-ex):st-ex),r=texture2D(now,tight?fold(st+ex):st+ex),
      d=texture2D(now,tight?fold(st-ey):st-ey),u=texture2D(now,tight?fold(st+ey):st+ey);
    vec4 mean=(l+r+d+u)*.25-c;
    float speed=c.r-c.g,next=c.r+speed*damp+.16*(mean.r-mean.g)-pull*s;
    next=clamp(next*.9998,-.42,.42);
    vec2 slope=vec2(r.r-l.r,u.r-d.r)*.5/(texel*size);
    float torn=max(0.,length(slope)-.42);
    float fresh=c.b*exp(-${f(STEP)}*1.5/life)+torn*.10;
    float lace=(c.a+mean.a*.10)*exp(-${f(STEP)}*.30/life)+(c.b+mean.b*.35)*.017;
    gl_FragColor=vec4(next,c.r,min(fresh+mean.b*.06,1.2),min(lace,max(min(c.a,1.),.74)));
  }`

const pushVertex = `
  attribute vec4 spot,push;
  uniform vec2 size,corner;
  varying vec2 at;
  varying vec4 how;
  void main(){
    at=position.xy*2.6;
    how=push;
    vec2 p=(spot.xy+at*spot.z-corner)/size;
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`

const pushFragment = `
  varying vec2 at;
  varying vec4 how;
  uniform vec4 bore;
  float h1(vec2 p){
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float soft(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);
  }
  void main(){
    float r2=dot(at,at),k=exp(-r2);
    float rag=soft(at*2.3+how.w*37.)+.5*soft(at*6.1+how.w*11.)-.75;
    float ring=exp(-pow((sqrt(r2)-.95-.5*rag)*1.9,2.));
    float h=-how.x*(1.-r2)*k*(1.+.5*rag);
    float foam=how.z*clamp((.75*exp(-r2*.8)+.7*ring)*(.72+1.1*rag),0.,1.);
    gl_FragColor=vec4(h,h*how.y,foam,foam*.45);
  }`

const tileShader = `
  varying vec2 st;
  uniform vec4 waves[${WAVES}];
  uniform float turn[${WAVES}];
  void main(){
    float h=0.;
    vec2 s=vec2(0.);
    for(int i=0;i<${WAVES};i++){
      vec4 w=waves[i];
      float a=dot(w.xy,st)*6.2831853+turn[i];
      h+=w.z*cos(a);
      s-=w.z*w.xy*${f((2 * Math.PI) / TILE)}*sin(a);
    }
    gl_FragColor=vec4(h,s,dot(s,s));
  }`

const foamShader = `
  varying vec2 st;
  ${noise}
  void main(){
    vec2 uv=st,bend=vec2(fb(uv*6.,6.,5),fb(uv*6.+13.,6.,5))-.5;
    vec2 q=uv+bend*.16;
    vec3 a=cells(q*7.,7.),b=cells(q*17.+3.,17.),c=cells(uv*46.+bend*1.7,46.),d=cells(uv*120.+5.,120.);
    float web=min(min(a.y*.85,b.y*1.5+.03),1.);
    float lace=1.-smoothstep(.0,.34,web)*(.72+.28*smoothstep(.0,.3,c.y));
    float wide=fb(uv*4.+7.,4.,5);
    float bubbles=smoothstep(.55,.12,c.x)*(.45+.55*c.z)*.6+smoothstep(.6,.1,d.x)*d.z*.4;
    gl_FragColor=vec4(clamp(lace*.78+.42*(wide-.5)+.10*bubbles,0.,1.),bubbles,wide,smoothstep(.10,.0,c.y));
  }`

const surfaceGLSL = `
  varying vec3 waAt;
  uniform sampler2D waSim,waTile,waFoam,waMirror,waMirrorZ,waUnder,waUnderZ;
  uniform vec4 waArea;
  uniform vec2 waCell;
  uniform vec4 waBore;
  uniform mat4 waMirrorTo,waMirrorBack,waUnderTo,waUnderBack;
  uniform vec3 waAbsorb,waMurk;
  uniform float waLevel,waBed,waClear,waCalm,waShine,waFoaming,waGlow,waPlain,waClock,waHasUnder,waTaps;
  uniform vec4 waRing[${RINGS}];
  uniform int waRings;
  vec3 waN;
  vec2 waSlope;
  vec2 waRest,waGx,waGy;
  float waStill=1.,waSpread,waFrothy=0.,waLace=0.,waShore=1.;
  vec4 waSample(vec2 p){
    return textureLod(waSim,(p-waArea.xy)*waArea.zw,0.);
  }
  vec2 waTilt(vec2 p,float e){
    vec2 a=vec2(max(e,waCell.x),0.),b=vec2(0.,max(e,waCell.y));
    return vec2(waSample(p+a).r-waSample(p-a).r,waSample(p+b).r-waSample(p-b).r)/(2.*vec2(a.x,b.y));
  }
  float waHigh(vec2 p){
    vec2 n=1./(waArea.zw*waCell),q=(p-waArea.xy)*waArea.zw*n-.5,i=floor(q),f=q-i,f2=f*f,f3=f2*f;
    vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3;
    vec2 a=(i-.5+w1/g0)/n,b=(i+1.5+w3/g1)/n;
    return g0.y*(g0.x*textureLod(waSim,a,0.).r+g1.x*textureLod(waSim,vec2(b.x,a.y),0.).r)
      +g1.y*(g0.x*textureLod(waSim,vec2(a.x,b.y),0.).r+g1.x*textureLod(waSim,b,0.).r);
  }
  vec2 waLean(vec2 p,float e){
    e=max(e,waCell.x*.6);
    return vec2(waHigh(p+vec2(e,0.))-waHigh(p-vec2(e,0.)),waHigh(p+vec2(0.,e))-waHigh(p-vec2(0.,e)))/(2.*e);
  }
  const mat2 waWay=mat2(.7986,.6018,-.6018,.7986);
  vec4 waFine(vec2 p,vec2 gx,vec2 gy){
    vec2 o=vec2(.013,-.021)*waClock;
    float patchy=textureLod(waTile,p*.031+o*.3,2.).r*46.;
    vec4 a=textureGrad(waTile,(p+o)/${f(TILE)},gx/${f(TILE)},gy/${f(TILE)});
    vec2 q=waWay*p*1.73-o;
    vec4 b=textureGrad(waTile,q/${f(TILE)},waWay*gx*1.73/${f(TILE)},waWay*gy*1.73/${f(TILE)});
    float ka=.72*(1.+.45*clamp(patchy,-1.,1.)),kb=.52*(1.-.55*clamp(patchy,-1.,1.));
    vec2 s=a.yz*ka+(b.yz*waWay)*kb;
    float v=max(0.,a.w-dot(a.yz,a.yz))*ka*ka+max(0.,b.w-dot(b.yz,b.yz))*kb*kb;
    return vec4(s,v,a.r*ka+b.r*kb/1.73);
  }
  vec2 waDrips(vec2 p,float px){
    vec2 s=vec2(0.);
    for(int i=0;i<waRings;i++){
      vec4 g=waRing[i];
      vec2 o=p-g.xy;
      float t=g.z,r2=dot(o,o),far=.12+.52*t;
      if(r2>far*far)continue;
      float r=sqrt(r2),front=.235*t+.012,wide=.022+.075*t;
      float x=(r-front)/wide,band=exp(-x*x);
      float k=mix(150.,310.,smoothstep(-1.2,1.4,x))/(1.+.75*t);
      float fade=smoothstep(2.8,.4,px*k);
      float a=g.w*band*exp(-1.15*t)*inversesqrt(.25+9.*r)*smoothstep(0.,.05,t);
      s+=o/max(r,.004)*a*sin(k*(r-front)-t*9.)*fade;
      float bead=exp(-r2*2600.)*exp(-7.*t)*g.w;
      s-=o*bead*60.;
    }
    return s;
  }
  float waFresnel(float c){
    c=clamp(c,0.,1.);
    float g=sqrt(.7769+c*c),a=(g-c)/(g+c),b=(c*(g+c)-1.)/(c*(g-c)+1.);
    return .5*a*a*(1.+b*b);
  }
  vec3 waFrom(mat4 m,sampler2D z,vec2 uv,out float open){
    float d=textureLod(z,uv,0.).x;
    open=step(.999999,d);
    vec4 p=m*vec4(vec3(uv,d)*2.-1.,1.);
    return p.xyz/p.w;
  }
  vec2 waOn(mat4 m,vec3 p){
    vec4 q=m*vec4(p,1.);
    return q.w>.001?q.xy/q.w:vec2(-9.);
  }
  vec2 waAim(vec3 eye,vec2 slope,float base,out float F){
    vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    float c=dot(n,eye);
    if(c<.015){
      n=normalize(n+eye*(.03-c));
      c=.03;
    }
    vec3 d=reflect(-eye,n);
    d.y=abs(d.y)+.004;
    F=waFresnel(c);
    return waOn(waMirrorTo,waAt+normalize(d)*base);
  }
  vec4 waReflect(vec3 eye,vec2 p,vec2 gx,vec2 gy,vec2 rest,float still,vec3 other){
    vec2 way=normalize(eye.xz+1e-5),side=vec2(-way.y,way.x),uv0=waOn(waMirrorTo,vec3(waAt.x,waLevel,waAt.z)),n=vec2(textureSize(waMirror,0));
    float open,F;
    vec3 there=waFrom(waMirrorBack,waMirrorZ,clamp(uv0,.002,.998),open);
    float base=clamp(length(there-waAt),.02,60.);
    vec3 sum=vec3(0.);
    float weight=0.,bright=0.;
    for(int j=0;j<4;j++){
      if(float(j)>=waTaps)break;
      vec2 o=j==0?vec2(-.375,-.125):j==1?vec2(.375,.125):j==2?vec2(.125,-.375):vec2(-.125,.375);
      vec4 fine=waFine(p+gx*o.x+gy*o.y,gx*.5,gy*.5);
      vec2 s=rest+fine.xy*waCalm*still;
      s*=min(1.,1.6/max(length(s),1e-4));
      float sd=sqrt(fine.z*waCalm*waCalm*still*still+.000006+.02*smoothstep(.2,1.,waFrothy));
      vec2 m=waAim(eye,s,base,F);
      float far=clamp(length(waFrom(waMirrorBack,waMirrorZ,clamp(m,.002,.998),open)-waAt),.02,60.),reach=mix(base,far,.65);
      vec2 e=waAim(eye,s+sd*way,reach,F);
      m=waAim(eye,s,reach,F);
      float lod=clamp(log2(max(length((e-m)*n)*.62,1.)),0.,5.);
      for(int i=0;i<3;i++){
        float q=float(i-1),w=i==1?1.:.52;
        vec2 uv=waAim(eye,s+sd*(way*q*1.25+side*q*(j<2?.8:-.8)),reach,F);
        vec3 c3=min(textureLod(waMirror,clamp(uv,.002,.998),lod).rgb,vec3(60.));
        c3=mix(c3,other,smoothstep(.0,.35,max(abs(uv.x-.5),abs(uv.y-.5))-.5));
        w/=1.+.02*dot(c3,vec3(.33));
        sum+=w*F*c3;
        bright+=w*F;
        weight+=w;
      }
    }
    return vec4(sum,bright)/weight;
  }
  float waFocus(vec2 p,float deep){
    float e=.035;
    vec2 t=vec2(.013,-.021)*waClock;
    vec2 o=textureLod(waTile,(p+t)/${f(TILE)},1.6).yz,x=textureLod(waTile,(p+t+vec2(e,0.))/${f(TILE)},1.6).yz,
      y=textureLod(waTile,(p+t+vec2(0.,e))/${f(TILE)},1.6).yz;
    vec2 a=(x-o)*waCalm+waTilt(p+vec2(e,0.),0.)-waTilt(p,0.),b=(y-o)*waCalm+waTilt(p+vec2(0.,e),0.)-waTilt(p,0.);
    float k=deep*.25/e;
    return clamp(1./max(.16,abs((1.-k*a.x)*(1.-k*b.y)-k*k*a.y*b.x)),.2,5.);
  }
  vec4 waBelow(vec3 eye,vec2 slope,vec3 lit,out float path){
    vec3 n=normalize(vec3(-slope.x,1.,-slope.y)),d=refract(-eye,n,.7502);
    d.y=min(d.y,-.12);
    float deep=max(.02,waAt.y-waBed),s=deep/-d.y,open=1.;
    vec3 rgb=vec3(.105,.085,.055)*lit;
    vec3 hit=waAt+d*s;
    if(waHasUnder>.5){
      vec2 uv=clamp(waOn(waUnderTo,hit),.002,.998);
      for(int i=0;i<3;i++){
        vec3 w=waFrom(waUnderBack,waUnderZ,uv,open);
        if(open>.5)break;
        float along=dot(w-waAt,d);
        s=clamp(mix(s,along,.8),.004,deep/-d.y+.02);
        hit=waAt+d*s;
        uv=clamp(waOn(waUnderTo,hit),.002,.998);
      }
      if(open<.5)rgb=textureLod(waUnder,uv,0.).rgb;
    }
    path=s;
    float down=max(0.,waLevel-hit.y);
    vec3 through=exp(-waAbsorb*waClear*(s+down));
    if(through.g>.004)rgb*=mix(1.,waFocus(hit.xz,down),waGlow*.55*smoothstep(.03,.25,down));
    return vec4(rgb*through,through.g);
  }
`

const surfaceStart = `
  {
    vec2 p=waAt.xz,gx=dFdx(p),gy=dFdy(p);
    float px=max(length(gx),length(gy)),near=sqrt(max(length(gx)*length(gy),1e-8));
    vec4 here=waSample(p);
    vec4 fine=waFine(p,gx,gy);
    waFrothy=here.b;
    waLace=here.a;
    float still=1.-.55*smoothstep(.1,.8,waLace);
    waRest=waLean(p,px*.5)+waDrips(p,near);waStill=still;waGx=gx;waGy=gy;
    waSpread=fine.z*waCalm*waCalm*still*still+.000012+.02*smoothstep(.2,1.,waFrothy);
    vec2 lo=p-waArea.xy,hi=waArea.xy+1./waArea.zw-p;
    vec4 rim=vec4(lo.x,hi.x,lo.y,hi.y);
    vec2 lean=vec2(1.,0.);
    if(waBore.y>0.&&p.y>waBore.z&&p.y<waBore.w)rim.xy=vec2(p.x-waBore.x+waBore.y,waBore.x+waBore.y-p.x);
    float edge=min(rim.x,rim.y);
    lean=rim.x<rim.y?vec2(-1.,0.):vec2(1.,0.);
    if(min(rim.z,rim.w)<edge){
      edge=min(rim.z,rim.w);
      lean=rim.z<rim.w?vec2(0.,-1.):vec2(0.,1.);
    }
    edge+=.0035*(textureLod(waFoam,p*1.7,0.).b-.5);
    float curl=max(.0065,px*.9);
    waShore=max(0.,edge);
    waRest+=lean*min(1.25,.0085/curl)*exp(-waShore/curl);
    waSlope=waRest+fine.xy*waCalm*still;
    float l=length(waSlope);
    waSlope*=min(1.,1.6/max(l,1e-4));
    waN=normalize(vec3(-waSlope.x,1.,-waSlope.y));
  }
  diffuseColor.rgb=waMurk;`

const surfaceEnd = `
  {
    vec3 eye=normalize(cameraPosition-waAt),lit=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(waMurk,vec3(1e-4));
    float path,F;
    vec3 shine,below;
    if(waPlain>.5){
      F=waFresnel(dot(waN,eye));
      shine=lit*F*.35;
      below=vec3(0.);
      path=1.;
    }else{
      vec4 r=waReflect(eye,waAt.xz,waGx,waGy,waRest,waStill,lit*.35);
      shine=r.rgb*waShine;
      F=r.a;
      below=waBelow(eye,waSlope,lit,path).rgb;
    }
    vec3 body=lit*waMurk*(1.-exp(-waAbsorb*waClear*path*1.6));
    vec3 c=(1.-F)*(body+below)+shine+reflectedLight.directSpecular*.16*(1.-waPlain);
    vec2 p=waAt.xz+waSlope*.012;
    float amount=waFoaming*max(waFrothy,waLace*.86);
    amount*=.5+1.0*textureLod(waFoam,p*.21,1.).b;
    if(amount>.012){
      vec4 a=texture2D(waFoam,p*.72+vec2(.004,-.006)*waClock),b=texture2D(waFoam,(waWay*p)*1.93-vec2(.005,.003)*waClock);
      float web=mix(a.r,b.r,.36),grain=mix(a.g,b.g,.5);
      float cut=1.-clamp(amount*1.02,0.,1.),soft=.045+fwidth(web)*.8;
      float cover=smoothstep(cut-soft*.4,cut+soft+.16,web+.10*(grain-.5));
      float thick=smoothstep(.35,1.,amount)*.8+.2;
      vec3 white=lit*mix(vec3(.30,.29,.24),vec3(.74,.75,.72),thick*(.55+.45*grain));
      white*=.72+.50*grain;
      cover*=mix(.48,.97,thick);
      c=mix(c,white,cover);
      float haze=smoothstep(.12,1.,waFrothy)*.42*waFoaming;
      c=mix(c,lit*vec3(.30,.33,.29),haze*(1.-cover));
    }
    outgoingLight=c;
  }
  #include <opaque_fragment>`

export function makeWater(A, { level = 0, areas, round = [], look = {} }) {
  const { renderer: r, scene, cam } = A
  const absorb = new T.Vector3(...(look.absorb || [1.5, 1.34, 2.35])),
    murk = new T.Color(...(look.murk || [0.019, 0.0195, 0.0125])),
    calm = look.calm ?? 1
  r.extensions.has('EXT_color_buffer_float')
  const fine = r.extensions.has('OES_texture_float_linear') && r.extensions.has('EXT_float_blend'),
    small = A.small
  const type = fine ? T.FloatType : T.HalfFloatType
  const near = { magFilter: T.LinearFilter, minFilter: T.LinearFilter, depthBuffer: false }
  const own = [],
    keep = t => {
      own.push(t)
      A.gpuTargets?.add(t)
      return t
    }

  A.settings?.push([
    'Water',
    ['waterClarity', 'Clarity', 0.2, 4, 0.02, 1],
    ['waterRipples', 'Small ripples', 0, 3, 0.02, 1],
    ['waterReflect', 'Reflections', 0, 1.5, 0.02, 1],
    ['waterLife', 'Ripple life', 0.2, 3, 0.02, 1],
    ['waterFoam', 'Foam', 0, 2, 0.02, 1],
    ['waterCaustics', 'Light on the bottom', 0, 2, 0.02, 1],
    ['waterSpray', 'Spray', 0, 2, 0.02, 1]
  ])
  const get = (k, v) => A.cfg?.[k] ?? v

  const mirror = keep(
      new T.WebGLRenderTarget(4, 4, {
        type: T.HalfFloatType,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType)
      })
    ),
    under = keep(
      new T.WebGLRenderTarget(4, 4, {
        type: T.HalfFloatType,
        depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType)
      })
    )
  const tile = keep(
      new T.WebGLRenderTarget(small ? 512 : 1024, small ? 512 : 1024, {
        type: T.HalfFloatType,
        wrapS: T.RepeatWrapping,
        wrapT: T.RepeatWrapping,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        depthBuffer: false,
        anisotropy: 8
      })
    ),
    froth = keep(
      new T.WebGLRenderTarget(small ? 512 : 1024, small ? 512 : 1024, {
        wrapS: T.RepeatWrapping,
        wrapT: T.RepeatWrapping,
        generateMipmaps: true,
        minFilter: T.LinearMipmapLinearFilter,
        depthBuffer: false,
        anisotropy: 8
      })
    )

  const rand = random(8117),
    waves = [],
    turning = new Float32Array(WAVES)
  {
    const taken = new Set()
    while (waves.length < WAVES) {
      const long = 0.026 * Math.pow(0.95 / 0.026, 1 - Math.pow(rand(), 0.95)),
        angle = rand() * Math.PI * 2,
        i = Math.round((Math.cos(angle) * TILE) / long),
        j = Math.round((Math.sin(angle) * TILE) / long)
      if ((!i && !j) || taken.has(i + ',' + j) || taken.has(-i + ',' + -j)) continue
      taken.add(i + ',' + j)
      const k = (Math.hypot(i, j) * 2 * Math.PI) / TILE,
        along = 0.7 + (0.5 * Math.abs(j)) / Math.hypot(i, j),
        steep = (0.0165 * along * (0.6 + 0.8 * rand())) / Math.pow(1 + Math.pow(k / 42, 2), 0.75),
        speed = Math.sqrt(GRAVITY * k + 0.000074 * k * k * k)
      waves.push({ i, j, a: steep / k, speed, phase: rand() * Math.PI * 2, k })
    }
  }
  const long = [...waves].sort((a, b) => b.a - a.a).slice(0, 8)

  const bake = (fragmentShader, uniforms = {}) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        vertexShader: screen,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        blending: T.NoBlending
      })
    )
  const tilePass = bake(tileShader, {
      waves: { value: waves.map(w => new T.Vector4(w.i, w.j, w.a, 0)) },
      turn: { value: turning }
    }),
    foamPass = bake(foamShader),
    stepUniforms = {
      now: { value: null },
      texel: { value: new T.Vector2() },
      size: { value: new T.Vector2() },
      corner: { value: new T.Vector2() },
      bore: { value: new T.Vector4() },
      pull: { value: 0 },
      damp: { value: 1 },
      life: { value: 1 }
    },
    stepPass = bake(stepShader(pullTaps()), stepUniforms)

  const shared = {
    waTile: { value: tile.texture },
    waFoam: { value: froth.texture },
    waMirror: { value: mirror.texture },
    waMirrorZ: { value: mirror.depthTexture },
    waUnder: { value: under.texture },
    waUnderZ: { value: under.depthTexture },
    waMirrorTo: { value: new T.Matrix4() },
    waMirrorBack: { value: new T.Matrix4() },
    waUnderTo: { value: new T.Matrix4() },
    waUnderBack: { value: new T.Matrix4() },
    waAbsorb: { value: absorb },
    waMurk: { value: murk },
    waLevel: { value: level },
    waClear: { value: 1 },
    waCalm: { value: calm },
    waTaps: { value: 4 },
    waShine: { value: 1 },
    waFoaming: { value: 1 },
    waGlow: { value: 1 },
    waPlain: { value: 0 },
    waClock: { value: 0 },
    waHasUnder: { value: 0 },
    waRing: { value: Array.from({ length: RINGS }, () => new T.Vector4()) },
    waRings: { value: 0 }
  }

  const root = new T.Group()
  root.name = 'Water'
  scene.add(root)
  const pools = areas.map(a => {
    const w = a.x1 - a.x0,
      d = a.z1 - a.z0,
      cell = Math.max(look.cell ?? (small ? 0.07 : 0.036), Math.max(w, d) / 2048),
      nx = Math.max(8, Math.round(w / cell)),
      nz = Math.max(8, Math.round(d / cell))
    const make = () =>
      keep(
        new T.WebGLRenderTarget(nx, nz, {
          ...near,
          type,
          wrapS: T.MirroredRepeatWrapping,
          wrapT: T.MirroredRepeatWrapping
        })
      )
    const bore = new T.Vector4(0, 0, 0, 0)
    for (const o of round) {
      if (o.x < a.x0 || o.x > a.x1 || o.z1 <= a.z0 || o.z0 >= a.z1) continue
      const half = Math.sqrt(Math.max(0, o.r * o.r - (level - o.y) ** 2))
      bore.set(o.x, half, o.z0, o.z1)
    }
    const pool = { a, w, d, cell: w / nx, nx, nz, now: make(), next: make(), bore }
    const uniforms = (pool.u = {
      ...shared,
      waSim: { value: pool.now.texture },
      waArea: { value: new T.Vector4(a.x0, a.z0, 1 / w, 1 / d) },
      waCell: { value: new T.Vector2(w / nx, d / nz) },
      waBore: { value: bore },
      waBed: { value: a.bed ?? level - 1 }
    })
    const material = patch(
      new T.MeshStandardMaterial({ roughness: 0.2, metalness: 0, defines: { STANDARD: '', AE_MIRRORED: 1 } }),
      'water',
      s => {
        Object.assign(s.uniforms, uniforms)
        s.vertexShader =
          'varying vec3 waAt;uniform sampler2D waSim;uniform vec4 waArea;uniform float waLevel;\n'
          + s.vertexShader.replace(
            '#include <begin_vertex>',
            `vec3 transformed=position;
  {
    vec2 q=(position.xz-waArea.xy)*waArea.zw;
    transformed.y=waLevel+textureLod(waSim,q,0.).r;
    waAt=transformed;
  }`
          )
        s.fragmentShader =
          surfaceGLSL
          + s.fragmentShader
            .replace('#include <map_fragment>', surfaceStart)
            .replace(
              '#include <normal_fragment_maps>',
              'normal=normalize((viewMatrix*vec4(waN,0.)).xyz);roughnessFactor=clamp(.16+sqrt(waSpread)*1.2,.16,.6);'
            )
            .replace('#include <opaque_fragment>', surfaceEnd)
      }
    )
    const gx = Math.max(2, Math.ceil(w / (small ? 0.2 : 0.1))),
      gz = Math.max(2, Math.ceil(d / (small ? 0.2 : 0.1)))
    const geo = new T.PlaneGeometry(w, d, gx, gz)
      .rotateX(-Math.PI / 2)
      .translate((a.x0 + a.x1) / 2, level, (a.z0 + a.z1) / 2)
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'Water'
    mesh.receiveShadow = true
    mesh.raycast = () => {}
    root.add(mesh)
    pool.mesh = mesh
    return pool
  })

  const MOST = 512,
    pushGeo = new T.InstancedBufferGeometry(),
    spot = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4),
    push = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4)
  pushGeo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  pushGeo.setIndex([0, 1, 2, 0, 2, 3])
  spot.setUsage(T.DynamicDrawUsage)
  push.setUsage(T.DynamicDrawUsage)
  pushGeo.setAttribute('spot', spot)
  pushGeo.setAttribute('push', push)
  const pushScene = new T.Scene(),
    pushMesh = new T.Mesh(
      pushGeo,
      new T.ShaderMaterial({
        vertexShader: pushVertex,
        fragmentShader: pushFragment,
        uniforms: { size: stepUniforms.size, corner: stepUniforms.corner, bore: stepUniforms.bore },
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
        transparent: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
        blendSrcAlpha: T.OneFactor,
        blendDstAlpha: T.OneFactor
      })
    ),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  pushMesh.frustumCulled = false
  pushScene.add(pushMesh)

  const waiting = [],
    past = [],
    rings = []
  let clock = 0,
    owed = 0,
    count = 0,
    painted = false
  const inside = (x, z) => pools.find(p => x >= p.a.x0 && x <= p.a.x1 && z >= p.a.z0 && z <= p.a.z1)

  const splash = ({ x, z }, strength = 1, radius) => {
    if (!inside(x, z) || strength <= 0) return false
    const wide = radius ?? 0.16 + 0.17 * strength
    if (strength < 0.2) {
      rings.push({ x, z, t: 0, s: Math.min(0.5, 0.09 + 1.6 * strength) })
      if (rings.length > RINGS) rings.shift()
      if (strength > 0.02) waiting.push([x, z, Math.max(0.075, wide), 0.026 * strength, 1, 0.9 * strength])
      return true
    }
    waiting.push([
      x,
      z,
      Math.max(0.09, wide),
      Math.min(0.3, 0.052 * strength),
      1,
      Math.min(1.1, 0.28 + 0.16 * strength)
    ])
    past.push({ x, z, t: 0, a: Math.min(0.22, 0.03 * strength), r: wide })
    if (past.length > 8)
      past.splice(
        past.reduce(
          (m, p, i) => (p.a * Math.exp(-0.7 * p.t) < past[m].a * Math.exp(-0.7 * past[m].t) ? i : m),
          0
        ),
        1
      )
    return true
  }
  const disturb = (x, z, radius = 0.3, amount = 1) => {
    if (inside(x, z)) waiting.push([x, z, Math.max(0.08, radius), 0.0035 * amount, 0, 0.012 * amount])
  }
  const heightAt = (x, z) => {
    if (!inside(x, z)) return level
    let h = 0
    const k = shared.waCalm.value * 0.72
    for (const w of long)
      h += k * w.a * Math.cos(((w.i * x + w.j * z) * 2 * Math.PI) / TILE + w.phase - w.speed * clock)
    for (const p of past) {
      const d = Math.hypot(x - p.x, z - p.z),
        wave = 2.6 * p.r,
        c = Math.sqrt((GRAVITY * wave) / (2 * Math.PI)),
        front = 0.62 * c * p.t,
        q = (d - front) / (p.r + 0.35 * p.t)
      h +=
        p.a
        * Math.exp(-q * q - 0.7 * p.t)
        * Math.min(1, p.r / Math.max(0.3 * p.r, d))
        * Math.cos((2 * Math.PI * (d - c * p.t)) / wave + Math.PI)
    }
    return level + h
  }

  function restoreAfter(work) {
    const target = r.getRenderTarget(),
      auto = r.autoClear,
      sh = r.shadowMap.autoUpdate
    r.autoClear = false
    r.shadowMap.autoUpdate = false
    try {
      work()
    } finally {
      r.setRenderTarget(target)
      r.autoClear = auto
      r.shadowMap.autoUpdate = sh
    }
  }
  function clear() {
    waiting.length = past.length = rings.length = 0
    clock = owed = count = 0
    painted = false
    shared.waRings.value = 0
    restoreAfter(() => {
      const was = new T.Color(),
        alpha = r.getClearAlpha()
      r.getClearColor(was)
      r.setClearColor(0, 0)
      for (const p of pools)
        for (const t of [p.now, p.next]) {
          r.setRenderTarget(t)
          r.clear(true, false, false)
        }
      r.setClearColor(was, alpha)
    })
  }
  function tick() {
    const life = Math.max(0.05, get('waterLife', 1))
    const batch = waiting.splice(0, MOST)
    batch.forEach(([x, z, wide, high, still, foam], i) => {
      spot.setXYZW(i, x, z, wide, 0)
      push.setXYZW(i, high, still, foam, (count++ * 0.618) % 1)
    })
    if (batch.length) {
      pushGeo.instanceCount = batch.length
      spot.needsUpdate = push.needsUpdate = true
    }
    for (const p of pools) {
      const u = stepUniforms
      u.texel.value.set(1 / p.nx, 1 / p.nz)
      u.size.value.set(p.w, p.d)
      u.corner.value.set(p.a.x0, p.a.z0)
      u.bore.value.copy(p.bore)
      u.pull.value = (GRAVITY * STEP * STEP) / p.cell
      u.damp.value = Math.exp((-0.62 * STEP) / life)
      u.life.value = life
      if (batch.length) {
        r.setRenderTarget(p.now)
        r.render(pushScene, flat)
      }
      u.now.value = p.now.texture
      r.setRenderTarget(p.next)
      stepPass.render(r)
      ;[p.now, p.next] = [p.next, p.now]
      p.u.waSim.value = p.now.texture
    }
    clock += STEP
    for (const g of rings) g.t += STEP
    while (rings.length && rings[0].t > 4.5) rings.shift()
    for (const g of past) g.t += STEP
    for (let i = past.length - 1; i >= 0; i--) if (past[i].t > 9) past.splice(i, 1)
  }
  const step = dt => {
    owed = Math.min(owed + dt, STEP * 4.01)
    if (owed < STEP - 1e-6 && painted) return
    restoreAfter(() => {
      if (!painted) {
        r.setRenderTarget(froth)
        foamPass.render(r)
        painted = true
      }
      while (owed >= STEP - 1e-6) {
        owed -= STEP
        tick()
      }
      waves.forEach((w, i) => (turning[i] = (w.phase - w.speed * clock) % (2 * Math.PI)))
      r.setRenderTarget(tile)
      tilePass.render(r)
    })
    shared.waClock.value = clock
    rings.forEach((g, i) => shared.waRing.value[i].set(g.x, g.z, g.t, g.s))
    shared.waRings.value = rings.length
  }

  const eye = new T.PerspectiveCamera(),
    dive = new T.PerspectiveCamera(),
    plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4(),
    look2 = new T.Vector3(),
    up = new T.Vector3(),
    half = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
  function cut(c, side, height) {
    plane.setComponents(0, side, 0, -side * height).applyMatrix4(c.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const p = c.projectionMatrix,
      e = p.elements
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    c.projectionMatrixInverse.copy(p).invert()
  }
  const fit = (rt, part) => {
    const w = Math.max(2, Math.ceil(r.domElement.width * part)),
      h = Math.max(2, Math.ceil(r.domElement.height * part))
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h)
  }
  const lights = new WeakSet()
  function findUnder(view) {
    let found = false
    view.traverse(o => {
      if (o.isLight && o.layers.isEnabled(0) && !lights.has(o)) {
        lights.add(o)
        o.layers.enable(UNDER)
      } else if (o.isMesh && o.layers.isEnabled(UNDER)) found = true
    })
    return found
  }
  let looked = 0
  const pass = (view = scene, from = cam) => {
    const u = shared
    u.waClear.value = 1 / Math.max(0.05, get('waterClarity', 1))
    u.waCalm.value = calm * get('waterRipples', 1)
    u.waTaps.value = A.strain ? 2 : 4
    u.waShine.value = get('waterReflect', 1)
    u.waFoaming.value = get('waterFoam', 1)
    u.waGlow.value = get('waterCaustics', 1)
    if (from.position.y <= level + 0.01) return
    if (looked++ % 120 === 0) u.waHasUnder.value = findUnder(view) ? 1 : 0
    fit(mirror, look.mirror ?? (small ? 0.5 : 0.8))
    fit(under, look.under ?? (small ? 0.5 : 0.75))
    eye.position.copy(from.position)
    eye.position.y = 2 * level - from.position.y
    look2.set(0, 0, -1).applyQuaternion(from.quaternion).add(from.position)
    look2.y = 2 * level - look2.y
    up.set(0, 1, 0).applyQuaternion(from.quaternion)
    up.y *= -1
    eye.up.copy(up)
    eye.lookAt(look2)
    eye.near = from.near
    eye.far = from.far
    eye.projectionMatrix.copy(from.projectionMatrix)
    eye.updateMatrixWorld()
    cut(eye, 1, level - 0.05)
    u.waMirrorTo.value.copy(half).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    u.waMirrorBack.value.copy(eye.matrixWorld).multiply(eye.projectionMatrixInverse)
    dive.near = from.near
    dive.far = from.far
    dive.projectionMatrix.copy(from.projectionMatrix)
    from.matrixWorld.decompose(dive.position, dive.quaternion, dive.scale)
    dive.updateMatrixWorld()
    cut(dive, -1, level + 0.02)
    u.waUnderTo.value.copy(half).multiply(dive.projectionMatrix).multiply(dive.matrixWorldInverse)
    u.waUnderBack.value.copy(dive.matrixWorld).multiply(dive.projectionMatrixInverse)
    const target = r.getRenderTarget(),
      sh = r.shadowMap.autoUpdate,
      auto = r.autoClear,
      seen = root.visible,
      hidden = water.skip.map(o => o.visible)
    r.shadowMap.autoUpdate = false
    r.autoClear = true
    root.visible = false
    water.skip.forEach(o => (o.visible = false))
    try {
      A.floorWater?.(false)
      A.briefLight?.(true)
      if (A.glance) A.glance.value = 1
      if (u.waHasUnder.value) {
        dive.layers.set(UNDER)
        r.setRenderTarget(under)
        r.render(view, dive)
      }
      eye.layers.set(0)
      A.person?.inMirror(eye)
      if (A.fire?.active) {
        A.fire.mirror()
        eye.layers.enable(FLAMES)
      }
      r.setRenderTarget(mirror)
      r.render(view, eye)
    } finally {
      if (A.glance) A.glance.value = 0
      A.person?.offMirror()
      A.briefLight?.(false)
      A.floorWater?.(true)
      r.setRenderTarget(target)
      r.shadowMap.autoUpdate = sh
      r.autoClear = auto
      root.visible = seen
      water.skip.forEach((o, i) => (o.visible = hidden[i]))
      u.waPlain.value = 0
    }
  }

  const water = {
    level,
    under: UNDER,
    areas,
    mesh: root,
    uniforms: shared,
    pools,
    skip: [],
    splash,
    disturb,
    heightAt,
    inside: (x, z) => !!inside(x, z),
    step,
    pass,
    clear,
    plain: on => (shared.waPlain.value = on ? 1 : 0),
    refresh: () => (looked = 0),
    dispose() {
      root.removeFromParent()
      for (const p of pools) {
        p.mesh.geometry.dispose()
        p.mesh.material.dispose()
      }
      for (const t of own) {
        t.dispose()
        A.gpuTargets?.delete(t)
      }
      for (const p of [tilePass, foamPass, stepPass]) {
        p.material.dispose()
        p.dispose()
      }
      pushGeo.dispose()
      pushMesh.material.dispose()
    }
  }
  clear()
  return water
}
