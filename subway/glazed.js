import * as T from 'three'
import { bake, patch } from '../engine/surfaces.js'
import { std, rng } from '../engine/model.js'
import { tileBreaks } from './fracture.js'
import { wallHead, wallNormal, wallRough, wallVertex } from './masonry.js'

export const hash = (x, y, k = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}

export const soft = (x, y, k) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g)
  return (
    (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v)
    + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v
  )
}

export const cloud = (x, y, k) =>
  soft(x, y, k) * 0.55 + soft(x * 2.1, y * 2.1, k + 1) * 0.28 + soft(x * 4.7, y * 4.7, k + 2) * 0.17

export const FINE = 4
const CUT = 0.12

export function glazedTiles(
  r,
  stone,
  {
    tile = 0.15,
    cols,
    rows,
    wear,
    green = () => false,
    height = s => s,
    ribs = [],
    water = -99,
    small = false
  }
) {
  const HW = cols * FINE,
    HH = rows * FINE
  const glaze = bake(r, {
    size: stone.size,
    metres: 1.2,
    relief: 0.0011,
    glsl: `
  float wide=fb(uv*5.,5.,5),mid=fb(uv*30.,30.,4),fine=fb(uv*260.,260.,3);
  vec3 c=cells(uv*190.+.5*wob(uv,90.,3),190.);
  float craze=smoothstep(.055,.010,c.y)*smoothstep(.52,.70,fb(uv*7.+5.,7.,4));
  vec3 k=cells(uv*150.,150.);float pit=smoothstep(.20,.08,k.x)*step(.95,k.z);
  float scum=smoothstep(.48,.72,fb(uv*17.+3.,17.,6));
  height=.6+.34*(mid-.5)+.30*(wide-.5)-.4*pit;colour=vec3(craze,pit,scum);rough=wide;`
  })
  const data = new Uint8Array(cols * rows * 4)
  const hurt = new Uint8Array(HW * HH * 4),
    hurtMap = new T.DataTexture(hurt, HW, HH)
  hurtMap.magFilter = hurtMap.minFilter = T.LinearFilter
  const breaks = tileBreaks(cols, rows, {
    weak: (x, y) => Math.min(1, Math.max(0.06, 0.55 + wear(x * tile, y * tile)))
  })
  const enc = v => Math.max(0, Math.min(255, Math.round((0.5 + (v - CUT) * 0.8) * 255)))
  const touch = () => {
    breaks.show(data)
    hurtMap.needsUpdate = true
  }
  let first
  const fresh = () => {
    if (first) {
      data.set(first[0])
      hurt.set(first[1])
      touch()
      return
    }
    for (let j = 0; j < HH; j++)
      for (let i = 0; i < HW; i++)
        hurt[(j * HW + i) * 4] = enc(wear(((i + 0.5) / FINE) * tile, ((j + 0.5) / FINE) * tile))
    const r = rng(903),
      spots = Math.round(cols * rows * 0.015)
    for (let k = 0; k < spots; k++) {
      const cx = r() * HW,
        cy = r() * HH,
        w = 0.45 + 1.7 * r() ** 3,
        h = w * (0.7 + 2.9 * r() ** 2),
        a = 0.55 + 0.45 * r()
      for (let j = Math.max(0, Math.floor(cy - h * 2)); j <= Math.min(HH - 1, cy + h * 2); j++)
        for (let i = Math.max(0, Math.floor(cx - w * 2)); i <= Math.min(HW - 1, cx + w * 2); i++) {
          const o = (j * HW + i) * 4 + 1
          hurt[o] = Math.max(hurt[o], 255 * a * Math.exp(-(((i - cx) / w) ** 2 + ((j - cy) / h) ** 2)))
        }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const o = (j * cols + i) * 4,
          dead = wear((i + 0.5) * tile, (j + 0.5) * tile) + 0.07 * (hash(i, j, 5) - 0.5) > CUT
        data[o] = dead ? 0 : 255
        data[o + 1] = hash(i, j, 11) * 255
        data[o + 2] = breaks.has[j * cols + i] * 100
        data[o + 3] = green(height((j + 0.5) * tile)) || hash(i, j, 15) > 0.997 ? 255 : 0
      }
    first = [data.slice(), hurt.slice()]
    touch()
  }
  fresh()
  const u = {
    ...stone.uniforms,
    hurtMap: { value: hurtMap },
    breakMap: { value: breaks.map },
    glazeMap: { value: glaze.maps.map },
    glazeN: { value: glaze.maps.normalMap }
  }
  const m = std(0xffffff, 1)
  m.ior = 1.68
  m.defines = { ...m.defines, USE_UV: '', AE_GLAZE: 1 }
  patch(m, 'vault-tiles', sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = wallVertex.head + sh.vertexShader.replace('#include <project_vertex>', wallVertex.body)
    sh.fragmentShader =
      wallHead
      + `
  uniform sampler2D breakMap,hurtMap,glazeMap,glazeN;
  const float TS=${tile};
  vec4 tileOf(vec2 id){return texelFetch(breakMap,clamp(ivec2(id),ivec2(0),ivec2(${cols - 1},${rows - 1}))+ivec2(0,${rows * 2}),0);}
  vec2 hurtAt(vec2 q){return textureLod(hurtMap,q/vec2(${(cols * tile).toFixed(3)},${(rows * tile).toFixed(3)}),0.).rg;}
  vec4 snapAt(vec2 id,vec2 f,float n,float g,float many){
    vec4 o=vec4(1.,0.,0.,0.);
    for(int L=0;L<2;L++){
      if(many<float(L)*.39+.2)break;
      vec4 c=texelFetch(breakMap,ivec2(id)+ivec2(0,L*${rows}),0);
      vec2 u=c.zw-c.xy;float l=length(u);u/=l;
      vec2 p=f-c.xy,m=vec2(-u.y,u.x);float t=dot(p,u)/l,own=th(id+float(L)*37.1),own2=th(id.yx+float(L)*11.7);
      float bow=(own-.5)*.075*t*(1.-t)*4.,d=(dot(p,m)-bow)*TS+(n-.5)*.0046+(g-.5)*.0011;
      float past=max(max(-t,t-1.)*l*TS,0.),wide=.00016+.00034*own2+.0005*smoothstep(.55,.75,n);
      float gap=length(vec2(d,past))-wide;
      float nick=smoothstep(.0038,.0004,abs(d)+past+.0060*(g-.5))*smoothstep(.56,.66,.62*n+.38*g+.13*smoothstep(.14,.0,min(t,1.-t)));
      vec2 mid=(c.xy+c.zw)*.5-.5;float small_=step(0.,d*dot(mid,m));
      bool corner=abs(c.x-c.z)>.02&&abs(c.y-c.w)>.02&&min(abs(mid.x)+abs(mid.y),1.)>.42;
      float out_=small_*step(past,.0001);
      if(gap<o.x)o.x=gap;
      o.y=max(o.y,nick);
      o.z+=out_*(own-.35)*1.4;
      if(corner&&own2>.62)o.w=max(o.w,out_*step(-wide,abs(d)-wide*2.));
    }
    return o;
  }
  float wall(vec2 q,vec2 h,out float bare){
    bare=0.;
    float c=cementAt(q).a,j=crackAt(q*1.7+.2).a;
    float s=h.r+.12*(j-.5)+.03*(c-.5);
    bare=smoothstep(.606,.642,s);
    float slab=.0155+.013*(.62-c)-.0035*smoothstep(.570,.606,s);
    return mix(slab,.046+.032*(.80-brickAt(q).a),bare);
  }
  float deepAt(vec2 q,out vec4 t,out vec2 f,out vec2 id,out vec3 kind){
    t=vec4(0.);f=id=vec2(0.);kind=vec3(0.);
    id=floor(q/TS);f=q/TS-id;t=tileOf(id);kind=vec3(0.);
    vec2 h=hurtAt(q);
    if(t.r<.5){float b=0.,d=wall(q,h,b);kind=vec3(1.,b,0.);return d;}
    vec4 k=crackAt(q);
    vec2 nudge=(vec2(th(id+2.1),th(id+6.3))-.5)*.0012,e=min(f,1.-f)*TS+nudge*sign(f-.5);
    float d=min(e.x,e.y)-.0005*(k.a-.5),r=.0055;
    vec2 c=max(r-e,0.);float round_=length(c);
    float loss=.62*smoothstep(.435,.56,h.r)+1.15*smoothstep(.16,.80,h.g+1.05*(k.a-.5)+.5*(k.g-.5))*step(.10,h.g);
    float gone=step(k.g,loss)*step(.03,loss);
    if(gone>.5){kind=vec3(0.,0.,1.);return .0088+.007*(.6-cementAt(q).a);}
    float snap=0.;
    if(t.b>.2){
      vec4 S=snapAt(id,f,k.a,cementAt(q*2.3).a,t.b);
      if(S.w>.5){kind=vec3(0.,0.,1.);return .0092+.007*(.6-cementAt(q).a);}
      snap=.0032*smoothstep(.0002,-.0003,S.x)+.0011*S.y+.0009*max(S.z,0.);
    }
    float rim=step(.05,loss)*smoothstep(.0013,.0002,k.b);
    float edge=.0010*smoothstep(.0,r,round_)*step(.0001,round_)*min(1.,round_/r)*1.2;
    float grout=1.-smoothstep(.0013,.0023,d);
    float sink=edge+(.0021+.0016*(.5-k.a))*grout+.0022*rim+snap;
    return sink;
  }
  `
      + sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec4 tt;vec2 tf,tid;vec3 kind;vec2 q=wlQ;float far=length(wEye),fw=max(length(gx),length(gy)),flank=0.;
  float sink=deepAt(q,tt,tf,tid,kind);
  if(aeGlance<.5&&far<${small ? 7 : 13}.){
    vec2 slant=wEye.xy/max(wEye.z,.14*far);float z=0.,was=0.;
    for(int i=0;i<${small ? 14 : 28};i++){
      sink=deepAt(wlQ-slant*z,tt,tf,tid,kind);
      if(z>=sink)break;
      was=z;z+=max(.0007,min(.0070,(sink-z)*.5));
    }
    for(int i=0;i<4;i++){float mid=.5*(was+z);if(mid>=deepAt(wlQ-slant*mid,tt,tf,tid,kind))z=mid;else was=mid;}
    sink=deepAt(wlQ-slant*z,tt,tf,tid,kind);
    flank=smoothstep(.0012,.0032,z-sink);z=min(z,mix(sink,z,step(.5,flank)));q=wlQ-slant*z;
  }
  float e=max(.0011,fw*.8);vec4 a4;vec2 a2,b2;vec3 a3;
  vec2 lean=vec2(deepAt(q+vec2(e,0.),a4,a2,b2,a3)-sink,deepAt(q+vec2(0.,e),a4,a2,b2,a3)-sink)/e;
  lean=clamp(lean,-1.5,1.5)*smoothstep(.02,.004,fw);
  float shut=0.;
  if(aeGlance<.5)for(int i=0;i<5;i++){
    vec2 o=i==0?vec2(0.,1.):i==1?vec2(.8,.5):i==2?vec2(-.8,.5):i==3?vec2(.7,-.6):vec2(-.7,-.6);
    float k=i==0?1.5:i<3?1.1:.5;
    shut+=k*(max(0.,sink-deepAt(q+o*.012,a4,a2,b2,a3))+.6*max(0.,sink-deepAt(q+o*.034,a4,a2,b2,a3)));
  }
  float cave=exp(-shut*34.);
  bool isTile=tt.r>.5&&kind.z<.5;
  vec2 hh=hurtAt(q);vec4 kk=crackAt(q);
  vec4 G=textureGrad(glazeMap,q/1.2+tid*.37,gx/1.2,gy/1.2),S1=streakAt(q),S2=streakAt(q*1.73+vec2(.37,.61));
  vec3 nt;float rr;vec3 col;float y=wlAt.y,own=tt.g,grout=0.,shine=1.;
  if(isTile&&flank<.5){
    vec2 ed=min(tf,1.-tf)*TS;float d=min(ed.x,ed.y);
    grout=1.-smoothstep(.0013,.0023+fw*.5,d);
    vec3 cream=mix(vec3(.500,.448,.330),vec3(.640,.590,.462),own);
    cream=mix(cream,vec3(.480,.385,.240),step(.82,own)*.42);
    cream=mix(cream,vec3(.560,.545,.470),step(.82,fract(own*17.3))*.6);
    cream*=.95+.10*G.a;
    vec3 green=mix(vec3(.012,.060,.045),vec3(.028,.112,.082),fract(own*7.3));
    green=mix(green,vec3(.060,.128,.092),step(.80,fract(own*13.7))*.7);
    green=mix(green,vec3(.010,.030,.028),step(.80,fract(own*23.1))*.8);
    float bandy=step(.5,tt.a);
    col=mix(cream,green,bandy);
    float thin=smoothstep(.0085,.0020,d);
    col=mix(col,mix(vec3(.300,.215,.128),vec3(.030,.052,.038),bandy),thin*(.22+.5*fract(own*5.7)));
    col*=1.-.38*G.r*step(.45,fract(own*3.1));
    col=mix(col,col*vec3(.70,.60,.46),G.b*.55*fract(own*11.9)*smoothstep(.055,.0,d+.05*(kk.a-.5)));
    float loss=.62*smoothstep(.435,.56,hh.r)+1.15*smoothstep(.16,.80,hh.g+1.05*(kk.a-.5)+.5*(kk.g-.5))*step(.10,hh.g);
    vec4 S=vec4(1.,0.,0.,0.);if(tt.b>.2)S=snapAt(tid,tf,kk.a,cementAt(q*2.3).a,tt.b);
    float line=max(hair(S.x,fw),step(.05,loss)*hair(kk.b-.0004,fw)*.9);
    float bruise=smoothstep(.0050,.0,S.x)*.30+step(.05,loss)*smoothstep(.006,.0,kk.b)*.3;
    col*=1.-.09*S.z;
    col=mix(col,col*vec3(.62,.50,.36),bruise);
    col=mix(col,vec3(.030,.024,.018),line*(1.-grout)*.92);
    col=mix(col,mix(vec3(.330,.255,.170),vec3(.470,.390,.285),G.a)*(.7+.5*kk.a),S.y*(1.-grout)*(1.-line)*.92);
    rr=.10+.60*S.y+.16*G.a*own+.22*G.b+.25*line;
    vec3 g=textureGrad(glazeN,q/1.2+tid*.37,gx/1.2,gy/1.2).xyz*2.-1.;
    nt=vec3((vec2(th(tid+1.3),th(tid+9.1))-.5)*.046+S.z*(vec2(th(tid+4.3),th(tid+7.7))-.5)*.10+g.xy*.85,1.);
    vec3 gr=mix(vec3(.070,.056,.040),vec3(.175,.150,.115),smoothstep(.35,.65,kk.a+.3*(G.a-.5)));
    col=mix(col,gr,grout);rr=mix(rr,.62,grout);
  }else if(flank>.5&&tt.r>.5){
    col=mix(vec3(.300,.215,.140),vec3(.420,.330,.235),kk.a)*(.55+.5*G.a);rr=.92;nt=vec3(0.,0.,1.);lean=vec2(0.);shine=0.;
  }else{
    shine=0.;
    vec4 c=cementAt(q);vec4 b=brickAt(q);float bare=kind.y;
    col=mix(c.rgb,b.rgb,bare);rr=mix(.90,.86,bare);
    nt=mix(textureGrad(cementN,q*.41667,gx*.41667,gy*.41667).xyz,textureGrad(brickN,q*.5,gx*.5,gy*.5).xyz,bare)*2.-1.;
    nt.xy*=1.25;float cu=closeUp();vec4 fa=fineAt(q);col*=mix(1.,.45+1.05*fa.a,cu);nt.xy+=fineN(q).xy*cu*.9;
  }
  float rib=1e3;
  ${ribs.map(z => `rib=min(rib,abs(q.x-(${z.toFixed(2)})));`).join('')}
  float above=max(smoothstep(.47,.56,hurtAt(q+vec2(0.,.10)).r),max(.85*smoothstep(.47,.56,hurtAt(q+vec2(0.,.30)).r),.6*smoothstep(.47,.56,hurtAt(q+vec2(0.,.62)).r)));
  above=max(above,1.3*max(hurtAt(q+vec2(0.,.12)).g,.7*hurtAt(q+vec2(0.,.28)).g));
  float wideRun=textureGrad(streakMap,q*vec2(.31,.16)+.13,gx*.31,gy*.16).r;float leak=clamp(.50+1.3*above+.95*smoothstep(.75,.10,rib)+.5*wideRun,0.,1.5),dirt=S1.a*.6+S2.a*.4;
  float rust=clamp((max(S1.r,.8*S2.r)*1.6+.25*S1.g)*leak,0.,1.);
  float wash=clamp((.75*S1.g+.55*S2.g+.35*S2.r)*(.45+1.1*leak)*(.6+dirt),0.,.95);
  float film=clamp(1.5*smoothstep(.36,.64,dirt+.10*smoothstep(2.6,4.0,y))+.45*smoothstep(3.1,4.1,y)+.30*smoothstep(.45,.75,wideRun+.4*(kk.a-.5))+.55*smoothstep(1.5,.2,y)*S2.a,0.,.92);
  float lime=clamp(1.6*S2.b*smoothstep(.35,.9,leak)-.25,0.,1.);
  float tide=smoothstep(.34,.0,y-(${water.toFixed(2)})-.22*(kk.a-.4)-.10*(S1.a-.5));
  float raw=1.-shine;
  col=mix(col,col*vec3(.58,.47,.33),film*(.62-.2*raw));
  col=mix(col,col*vec3(.36,.25,.14),wash*(.92-.3*raw));
  col=mix(col,mix(vec3(.150,.062,.022),vec3(.060,.030,.016),S1.a),rust*(.90-.30*raw));
  col=mix(col,vec3(.50,.475,.41),lime*.5);
  col=mix(col,vec3(.040,.034,.020)*(.6+.9*kk.a),tide*.84);
  rr=mix(rr,.42,film*.55*shine);rr=mix(rr,.36,max(rust,wash)*.5*shine);rr=mix(rr,.58,lime);
  rr=mix(rr,.22,tide*.7);rr=mix(rr,.45,raw*clamp(.7*wash+.6*rust,0.,.8));
  diffuseColor.rgb=col*cave;`
        )
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <normal_fragment_maps>', wallNormal)
  })
  return { material: m, data, hurt, HW, fresh, touch }
}
