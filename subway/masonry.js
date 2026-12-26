import * as T from 'three'
import { bake } from '../engine/surfaces.js'
import { crackPaths } from './fracture.js'

export function masonry(r, small) {
  const size = small ? 1024 : 2048
  const brick = bake(r, {
    size,
    metres: 2,
    relief: 0.03,
    glsl: `
  float wide=fb(uv*4.,4.,5),mid=fb(uv*24.,24.,5),fine=fb(uv*190.,190.,3),sand=vn(uv*620.,620.);
  vec2 warp=wob(uv,18.,4)*.0052+wob(uv,90.,3)*.0022;
  vec2 b=(uv+warp)*vec2(8.,24.);float row=floor(b.y);b.x+=.5*mod(row,2.)+.10*(h21(vec2(mod(row,24.),3.))-.5);
  vec2 id=vec2(mod(floor(b.x),8.),mod(row,24.)),p=(fract(b)-.5)*vec2(.25,.0833);
  float own=h21(id),two=h21(id+31.),three=h21(id+57.),turn=(h21(id+83.)-.5)*.05;
  p+=vec2(three-.5,two-.5)*vec2(.005,.004);p=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p;
  vec2 half_=vec2(.1165-.005*two,.0338-.0035*three),q=abs(p)-half_+.007;
  float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-.007+.0075*(lfb(uv*70.,70.,4)-.5);
  float corner=smoothstep(.62,.95,three)*smoothstep(.055,.0,length(p-vec2(sign(two-.5),sign(own-.5))*half_)+.025*(mid-.5));
  sd+=.022*corner;
  float body=smoothstep(.0022,-.0030,sd),worn=smoothstep(.0,-.013,sd);
  float spall=step(.80,two)*smoothstep(.44,.60,mid*.55+wide*.45);
  vec3 pit=cells(uv*170.,170.);float hole=smoothstep(.36,.08,pit.x+.30*(mid-.5))*step(.965,pit.z)*.6;
  float g1=h21(id+101.),g2=h21(id+140.),g3=h21(id+171.);
  float drag=(vn(vec2(p.x*460.+p.y*130.*(g3-.5),p.y*26.)+id*7.,4096.)-.5)*step(g1,.55);
  float snapAt_=(g3-.5)*.12+.012*(vn(vec2(p.y*95.+g2*40.,g2*9.),4096.)-.5)+.004*(vn(vec2(p.y*420.,g3*9.),4096.)-.5);
  float snap=step(.80,g2)*smoothstep(.0016,.0004,abs(p.x-snapAt_));
  vec3 grog=cells(uv*330.+17.,330.);float grit=smoothstep(.34,.10,grog.x)*step(.80,grog.z);
  float part=smoothstep(.0024,.0006,abs(sd-.0012))*smoothstep(.42,.62,mid*.5+wide*.5);
  float bed=.16-.10*part+.10*grit*(fine+.2)+.17*mid+.10*fine+.10*(wide-.5);
  float face=.74+.17*(own-.5)+p.x*(three-.5)*1.3+p.y*(two-.5)*2.6+.09*(mid-.5)+.05*(fine-.5)-.10*(1.-worn)-.18*spall*(.6+.8*mid)-.09*hole+.055*drag*worn-.22*snap+.03*grit*(g1-.3);
  height=mix(bed,max(face,bed),body);
  vec3 clay=mix(vec3(.180,.078,.052),vec3(.300,.140,.088),own);
  clay=mix(clay,vec3(.120,.052,.040),step(.72,two)*.75);
  clay=mix(clay,vec3(.340,.185,.115),step(.80,three)*.65);
  clay*=.62+.36*mid+.34*fine;clay=mix(clay,vec3(.380,.165,.085)*(.7+.5*fine),spall*.7);
  clay=mix(clay,vec3(.052,.044,.038),smoothstep(.42,.66,fb(uv*7.+11.,7.,6))*.80);
  clay=mix(clay,vec3(.40,.375,.325)*(.75+.4*fine),smoothstep(.53,.70,fb(uv*13.+5.,13.,5)*.7+fine*.3)*.40);
  float flash_=smoothstep(-.02,.07,p.x*(g1>.5?1.:-1.)+.05*(mid-.5)+.02*(fine-.5))*step(.60,g3);
  clay=mix(clay,mix(vec3(.050,.036,.040),vec3(.098,.062,.056),mid),flash_*.72);
  clay=mix(clay,mix(vec3(.060,.030,.024),vec3(.42,.27,.18),step(.5,fract(grog.z*37.))),grit*.42);
  clay*=1.+.30*drag;
  float bloom=smoothstep(-.016,-.001,sd+.010*(mid-.5))*smoothstep(.46,.66,fb(uv*9.+41.,9.,5)+.25*(fine-.5));
  clay=mix(clay,vec3(.46,.44,.39)*(.7+.5*fine),bloom*.50);
  clay*=1.-.5*hole;clay*=1.-.82*snap;
  vec3 joint=mix(vec3(.105,.092,.074),vec3(.225,.200,.164),fine*.6+mid*.4)*(.7+.5*wide)*(.72+.56*sand);
  joint=mix(joint,mix(vec3(.060,.052,.044),vec3(.40,.36,.29),fract(grog.z*23.)),grit*.60);joint*=1.-.75*part;
  colour=mix(joint,clay,body);
  rough=.90-.08*worn*body;`
  })
  const cement = bake(r, {
    size,
    metres: 2.4,
    relief: 0.013,
    glsl: `
  float wide=fb(uv*3.,3.,6),mid=fb(uv*21.,21.,5),fine=fb(uv*240.,240.,3),grit=vn(uv*760.,760.);
  vec2 g=(uv+wob(uv,24.,4)*.0035)*16.,f=fract(g),e=min(f,1.-f);vec2 id=mod(floor(g),16.);
  float own=h21(id+5.),keep=smoothstep(.40,.60,fb(uv*7.+21.,7.,4)+.30*(own-.5));
  float ridge=smoothstep(.040,.012,min(e.x,e.y)+.035*(mid-.5))*keep*step(.35,h21(floor(g+.5)+17.));
  float skim=smoothstep(.505,.522,wide*.52+lfb(uv*19.,19.,5)*.34+fine*.05+.09*own*keep);
  vec3 a=cells(uv*62.+.4*wob(uv,60.,3),62.),c=cells(uv*150.,150.);
  float void_=smoothstep(.30,.08,a.x+.55*(mid-.42))*step(.95,a.z)*.8,stone=smoothstep(.40,.16,c.x+.5*(fine-.5))*step(.80,c.z)*(1.-skim)*.55;
  float drag=vn(vec2(uv.x*22.+3.*fb(uv*5.,5.,3),uv.y*260.),4096.);
  height=.42+.20*(mid-.5)+.10*(fine-.5)+.17*skim+.05*ridge+.05*(own-.5)*keep+.10*stone-.34*void_+.05*(drag-.5)*skim;
  vec3 deep=mix(vec3(.128,.108,.084),vec3(.236,.202,.158),mid*.5+fine*.5);
  vec3 top=mix(vec3(.225,.212,.184),vec3(.355,.338,.298),wide*.5+fine*.3+own*.2*keep);
  colour=mix(deep,top,skim)*(.80+.40*(fb(uv*9.+3.,9.,5)-.2))*(.88+.24*grit);
  colour=mix(colour,mix(vec3(.10,.09,.08),vec3(.34,.31,.27),c.z),stone*.55);
  colour=mix(colour,vec3(.34,.325,.285),ridge*.14);
  colour=mix(colour,vec3(.078,.060,.042),smoothstep(.50,.76,fb(uv*5.+31.,5.,6))*.62);
  colour*=1.-.62*void_;
  rough=.93-.10*skim;`
  })
  const crack = bake(r, {
    size,
    metres: 3,
    only: 'map',
    after: (renderer, target) => crackPaths(renderer, target),
    glsl: `
  vec2 sp=uv*42.+.9*wob(uv,30.,4);vec3 c=cells(sp,42.);
  colour=vec3(1.,c.z,clamp(c.y*.0714/.02,0.,1.));
  height=lfb(uv*36.,36.,5);rough=.5;`
  })
  const streak = bake(r, {
    size,
    metres: 4,
    only: 'map',
    glsl: `
#define h2(p,k) h21((p)+vec2((k)*7.31,(k)*3.17))
  vec3 out_=vec3(0.);float soft=fb(uv*30.,30.,4);
  for(int L=0;L<4;L++){
    float k=float(L),n=L==0?9.:L==1?26.:L==2?70.:22.,len=L==0?.85:L==1?.55:L==2?.34:.42,wide=L==0?.30:L==1?.17:L==2?.16:.12;
    float s=0.;
    for(int j=0;j<3;j++)for(int i=-1;i<=1;i++){
      vec2 id=vec2(mod(floor(uv.x*n)+float(i),n),float(j));
      if(h2(id,k+9.)>.62)continue;
      float x=(floor(uv.x*n)+float(i)+.15+.7*h2(id,k))/n,y=(float(j)+h2(id,k+2.))/3.,l=len*(.25+.75*h2(id,k+4.));
      float d=fract(y-uv.y+1.),t=d/l;if(t>1.)continue;
      float way=x+(vn(vec2(d*26.,id.x*3.+id.y*7.+k*31.),4096.)-.5)*.16/n+(vn(vec2(d*7.,id.x*5.+id.y+k*13.),4096.)-.5)*.35/n;
      float w=wide/n*(.45+.75*vn(vec2(d*17.,id.x+id.y*11.+k),4096.))*(1.-.45*t);
      float e=abs(uv.x-way)/w;
      s=max(s,smoothstep(1.,.15,e)*pow(1.-t,1.3)*smoothstep(0.,.012,d)*(.45+.55*h2(id,k+6.)));
    }
    s*=.55+.75*soft;
    if(L==0)out_.g=max(out_.g,s*.9);else if(L==1)out_.r=max(out_.r,s);else if(L==2)out_.r=max(out_.r,s*.75);else out_.b=s;
  }
  colour=clamp(out_,0.,1.);height=fb(uv*5.,5.,7);rough=.5;`
  })
  const uniforms = {
    brickMap: { value: brick.maps.map },
    brickN: { value: brick.maps.normalMap },
    cementMap: { value: cement.maps.map },
    cementN: { value: cement.maps.normalMap },
    crackMap: { value: crack.maps.map },
    streakMap: { value: streak.maps.map },
    aeGlance: { value: 0 }
  }
  return { uniforms, size }
}

export const wallVertex = {
  head: 'varying vec3 wlAt,wlN;varying vec2 wlQ;\n',
  body: `#include <project_vertex>
  {vec4 wp=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    wp=instanceMatrix*wp;
   #endif
   wlAt=(modelMatrix*wp).xyz;wlN=mat3(modelMatrix)*normal;wlQ=uv;}`
}

export const wallHead = `
  varying vec3 wlAt,wlN;varying vec2 wlQ;
  uniform sampler2D brickMap,brickN,cementMap,cementN,crackMap,streakMap;
  uniform float aeGlance;
  vec2 gx,gy;
  float th(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  vec4 brickAt(vec2 q){return textureGrad(brickMap,q*.5,gx*.5,gy*.5);}
  vec4 cementAt(vec2 q){return textureGrad(cementMap,q*.41667,gx*.41667,gy*.41667);}
  vec4 crackAt(vec2 q){vec4 c=textureGrad(crackMap,q*.33333,gx*.33333,gy*.33333);return vec4(c.r*.022-.002,c.g,c.b*.02,c.a);}
  vec4 streakAt(vec2 q){return textureGrad(streakMap,q*.25,gx*.25,gy*.25);}
  float hair(float d,float px){return clamp(.5+(.0001-d)/max(px,.00045),0.,1.)*min(1.,.0011/max(px,.0004)+.12);}
  float closeUp(){return smoothstep(.0030,.0007,max(length(gx),length(gy)));}
  vec4 fineAt(vec2 q){return textureGrad(cementMap,q.yx*1.93+.37,gx.yx*1.93,gy.yx*1.93);}
  vec3 fineN(vec2 q){return textureGrad(cementN,q.yx*1.93+.37,gx.yx*1.93,gy.yx*1.93).yxz*2.-1.;}
  float spallOf(vec4 k){return smoothstep(.0050,.0,k.r)*smoothstep(.50,.64,k.a);}
  float splitOf(vec4 k){return smoothstep(.0005,-.0005,k.r+.0010*(k.a-.5))+.34*spallOf(k);}
  vec3 wT,wB,wN,wEye;
  void wallFrame(){
    wN=normalize(wlN);
    vec3 e=cameraPosition-wlAt,p0=dFdx(wlAt),p1=dFdy(wlAt);
    if(dot(e,wN)<0.)wN=-wN;
    vec3 q1=cross(p1,wN),q0=cross(wN,p0);float s=sign(dot(q1,p0));
    wT=normalize((q1*gx.x+q0*gy.x)*s+1e-9);wB=normalize((q1*gx.y+q0*gy.y)*s+1e-9);
    wEye=vec3(dot(e,wT),dot(e,wB),dot(e,wN));
  }`

export const wallRough = 'float roughnessFactor=clamp(rr,.05,1.);'
export const wallNormal = `
  nt.xy+=lean;normal=normalize((viewMatrix*vec4(wT*nt.x+wB*nt.y+wN*max(nt.z,.25),0.)).xyz);`

export const metresUV = (g, up = 1) => {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)),
      ny = Math.abs(n.getY(i)),
      nz = Math.abs(n.getZ(i)),
      flat = ny > nx && ny > nz
    uv[i * 2] = nz >= nx && !flat ? p.getX(i) : flat ? p.getX(i) : p.getZ(i)
    uv[i * 2 + 1] = flat ? p.getZ(i) : p.getY(i) * up
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}
