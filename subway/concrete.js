import * as T from 'three'
import { bake, noise, patch } from '../engine/surfaces.js'
import { coated } from './linings.js'
import { BACK, CEIL, COLUMNS, COLX, EDGE, WATER } from './layout.js'

const f = n => n.toFixed(4)

const paveBake = (r, size) =>
  bake(r, {
    size,
    metres: 3,
    relief: 0.006,
    glsl: `
  float wide=fb(uv*3.,3.,5),mid=fb(uv*17.,17.,5),fine=fb(uv*210.,210.,3),grit=vn(uv*800.,800.);
  vec3 a=cells(uv*120.+.35*wob(uv,60.,3),120.),b=cells(uv*270.,270.);
  float worn=smoothstep(.42,.60,fb(uv*5.+9.,5.,5)*.7+mid*.3);
  float stone=smoothstep(.48,.22,a.x+.35*(fine-.5))*step(.35,a.z),chip=smoothstep(.46,.20,b.x)*step(.55,b.z)*(1.-stone);
  float pop=smoothstep(.34,.08,a.x+.2*(fine-.5))*step(.988,a.z);
  vec3 bug=cells(uv*64.+11.,64.);float hole=smoothstep(.17,.03,bug.x+.16*(fine-.5)+.10*(mid-.5))*step(.955,bug.z)*(.4+.6*fract(bug.z*53.));
  height=.52+.022*(mid-.5)+.035*(fine-.5)+.075*(grit-.5)+worn*(.018*stone+.012*chip-.02)-.16*pop-.15*hole;
  vec3 paste=mix(vec3(.066,.060,.050),vec3(.122,.111,.093),mid*.6+wide*.4)*(.76+.32*fine+.16*grit);
  vec3 pebble=mix(vec3(.040,.037,.033),vec3(.255,.230,.190),fract(a.z*17.))*(.75+.4*fine);
  colour=mix(paste,pebble,stone*worn*.85);colour=mix(colour,mix(vec3(.040,.037,.033),vec3(.245,.222,.185),fract(b.z*23.)),chip*(.25+.55*worn));
  colour*=1.-.55*pop;colour*=(1.-.6*hole)*(.80+.40*grit);rough=.8;`
  })

export function pavement(A, { curb = false, edges = [BACK, EDGE], alone = false } = {}) {
  const [LO, HI] = edges
  A.pave ??= paveBake(A.renderer, A.masonry.size)
  const m = coated(A, 'pavement' + curb + (alone ? edges : ''), {
    head: `${alone ? noise + 'float driftAt(vec2 p){return 0.;}' : ''}
  uniform sampler2D paveMap,paveN;
  vec4 paveAt(vec2 q,float s){return textureGrad(paveMap,q*s,gx*s,gy*s);}
  vec3 slabId;float chipped;
  float edgeOf(vec2 q){return min(${f(HI)}-q.x,q.x-(${f(LO)}));}
  float gapAt(vec2 q){
    ${
      curb
        ? 'float z=q.x/1.22+.37*step(wlAt.x,-4.),k=fract(z);slabId=vec3(floor(z),3.,0.);return 1.22*min(k,1.-k);'
        : `float d=edgeOf(q);bool lip=d<.5;float half_=step(q.x,-4.575),P=lip?1.22:2.44,z=q.y/P+(lip?.37*half_:.5*half_),k=fract(z);
    slabId=vec3(floor(z),half_,lip?1.:0.);
    float c=min(abs(d-.5),P*min(k,1.-k));return lip?c:min(c,abs(q.x+4.575));`
    }
  }
  float paintAt(vec2 q,vec4 p,vec4 s){
    ${
      curb
        ? 'float d=-wlAt.y;float on=smoothstep(.052,.040,d+.05*(s.r-.5))*step(min(abs(wlAt.x-('
          + f(EDGE)
          + ')),abs(wlAt.x-('
          + f(BACK)
          + '))),.075);'
        : 'float d=edgeOf(q);float on=smoothstep(.472,.466,d+.006*(s.a-.5));'
    }
    float loss=p.r*.44+s.r*.30+.34*(s.a-.5)+.26*s.b+${curb ? '.17+.10*(peelAt(q,3.7).a-.5)' : '.13*smoothstep(.16,.0,d)+.03'};
    return on*smoothstep(.565,.556,loss);
  }
  float level(vec2 q,out float paint,out float gap){
    vec4 p=peelAt(q,.23),s=peelAt(q.yx+.37,1.31);
    chipped=smoothstep(.60,.70,p.g*.55+s.g*.45+.22*(s.a-.5));
    gap=gapAt(q)-.0035-.004*(s.a-.5)-.020*chipped;
    paint=paintAt(q,p,s)*smoothstep(.0,.004,gap);
    return .0013*paint-.0065*smoothstep(.004,-.004,gap)-.0045*splitOf(crackAt(q*.71+.2));
  }`,
    body: `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec2 q=wlQ;float fw=max(length(gx),length(gy)),paint,gap,p2,g2;
  float h=level(q,paint,gap);vec3 id=slabId;
  float e=max(.0013,fw*.8);
  lean=-vec2(level(q+vec2(e,0.),p2,g2)-h,level(q+vec2(0.,e),p2,g2)-h)/e;
  lean=clamp(lean,-1.1,1.1)*smoothstep(.0075,.0018,fw);
  float own=th(id.xy*7.3+id.z*3.1),own2=th(id.yx*5.1+id.z*9.7+2.);
  lean+=(vec2(own,own2)-.5)*.018;
  vec2 far=q+vec2(own,own2)*2.;
  vec4 P=paveAt(far,.3333),Q=paveAt(far*1.9+.3,.12),big=peelAt(q+.21,.071),mid=peelAt(q,.31),fine=peelAt(q,1.7),K=crackAt(q*.71+.2);
  col=P.rgb*(.80+.36*own)*mix(vec3(1.),vec3(1.06,1.,.88),own2)*(.72+.62*big.r);
  col*=.80+.5*Q.a;
  float bruise=smoothstep(.50,.66,mid.g*.7+fine.g*.3);
  col*=mix(vec3(1.),vec3(.46,.43,.38),bruise*.75);
  float tide=smoothstep(.024,.004,abs(mid.r*.8+fine.r*.2-.44))*smoothstep(.40,.62,big.g);
  col=mix(col,vec3(.175,.158,.126)*(.7+.6*P.a),tide*.42);
  float fine2=sqrt(length(gx)*length(gy)),line=max(hair(K.r,fine2),smoothstep(.0011+fine2*.6,.0002,K.r+.0012*(fine.a-.5))*min(1.,.0026/max(fine2,.0008)));
  col=mix(col,col*vec3(.60,.55,.48),smoothstep(.008,.0,K.r)*.35);
  col=mix(col,mix(vec3(.070,.063,.052),vec3(.175,.158,.128),P.a),spallOf(K)*.7);
  col=mix(col,vec3(.012,.011,.009),line*.92);
  float grime=smoothstep(.030,.0,gap);
  col=mix(col,vec3(.034,.029,.022)*(.6+.8*P.a),grime*.62);
  float slot=max(smoothstep(.007,.001,gap)*(1.-.7*chipped),smoothstep(.0045,.0,K.r));lean*=1.-.82*slot;
  float raw=smoothstep(.006,-.004,gap)*chipped;
  col=mix(col,vec3(.018,.016,.013),smoothstep(.0015,-.0025,gap)*(1.-raw*.75));
  col=mix(col,vec3(.150,.134,.108)*(.5+P.a),raw*.55*smoothstep(-.016,-.004,gap));
  vec3 thin=mix(vec3(.225,.150,.026),vec3(.400,.265,.042),fine.r)*(.52+.62*P.a+.22*big.r);
  thin*=mix(vec3(1.),vec3(.40,.36,.30),clamp(bruise*.7+.5*smoothstep(.45,.62,fine.g),0.,.9));
  col=mix(col,thin,paint*.94);
  ${
    curb
      ? `
  vec4 S1=streakAt(q),S2=streakAt(q*1.73+vec2(.37,.61));
  float up=wlAt.y,seep=smoothstep(.25,.0,gap)*.6+.5;
  col*=mix(vec3(1.),vec3(.42,.34,.24),clamp((S1.g+S2.g)*.7,0.,.9));
  col=mix(col,vec3(.120,.055,.022)*(.6+.8*P.a),clamp((S1.r+.7*S2.r)*seep*.75,0.,.85));
  col=mix(col,vec3(.24,.225,.19),clamp(S2.b*1.3-.45,0.,1.)*seep*.5);
  float slime=smoothstep(.17,.0,up-(${f(WATER)})-.16*(fine.r-.35));
  col=mix(col,vec3(.016,.021,.010)*(.6+.9*P.a),slime*.88);
  rr=mix(mix(.80,.56,paint),.26,slime*.8);`
      : `
  vec2 c=vec2(abs(q.x-(${f(COLX)})),abs(mod(q.y-(${f(COLUMNS[0])})+2.4,4.8)-2.4));
  float ring=length(max(c-.30,0.))+.22*(mid.r-.5)+.07*(fine.r-.5);
  col=mix(col,vec3(.092,.043,.018)*(.5+P.a),smoothstep(.30,.02,ring)*.62);
  col*=1.-.42*smoothstep(.16,.0,ring);
  vec3 gum=cells(q*2.7+3.,4096.);
  float blob=smoothstep(.052,.036,gum.x+.018*(fine.a-.5))*step(.62,gum.z);
  col=mix(col,vec3(.020,.018,.016)*(.7+fract(gum.z*31.)),blob*.82);
  rr=mix(.80-.10*bruise,.55,paint);rr=mix(rr,.45,blob);
  float n4=grainAt(q*5.1+.7).a,n=peelAt(q,.9).r,heapHere=driftAt(wlAt.xz);
  float silt=smoothstep(.26,.50,heapHere*.95+.55*(mid.r-.45)+.35*(fine.r-.45)+.12*(n4-.5)+.3*(big.g-.5)+.02);
  col=mix(col,mix(vec3(.046,.036,.024),vec3(.150,.125,.090),clamp(.25+1.3*(n4-.35)+.6*(fine.a-.4),0.,1.))*(.7+.6*n),silt*.88);
  col*=1.-.55*smoothstep(.55,1.,heapHere);
  rr=mix(rr,.96,silt);lean*=1.-.8*silt;`
  }
  nt=textureGrad(paveN,far*.3333,gx*.3333,gy*.3333).xyz*2.-1.;nt.xy*=mix(.72,.45,paint);
  float cu=closeUp()*(1.-.5*paint);vec4 F1=paveAt(q.yx+.3,1.27),F2=textureGrad(paveMap,q*2.9,gx*2.9,gy*2.9);
  col*=mix(1.,(.50+.95*F1.a)*(.66+.66*F2.a),cu);col=mix(col,F1.rgb*1.05,cu*.35*(1.-paint));
  nt.xy+=cu*((textureGrad(paveN,q.yx*1.27+.381,gx.yx*1.27,gy.yx*1.27).yx*2.-1.)*.55+(textureGrad(paveN,q*2.9,gx*2.9,gy*2.9).xy*2.-1.)*.5);
  rr=clamp(rr+cu*.22*(F1.a-.5),.05,1.);rr=mix(rr,.97,slot);
  diffuseColor.rgb*=col*${curb ? '.88' : '.62'};`
  })
  return patch(m, 'pave-map', s =>
    Object.assign(s.uniforms, {
      paveMap: { value: A.pave.maps.map },
      paveN: { value: A.pave.maps.normalMap }
    })
  )
}

export function soffit(A, { beam = null, loss = 0 } = {}) {
  const m = coated(A, 'soffit' + (beam ? 'beam' : ''), {
    head: `
  uniform vec4 sfBeam;
  float along(vec2 q){return ${beam ? 'mod(q.y,4.)' : '0.'};}
  float arris(vec2 q){${
    beam
      ? 'float s=along(q);return exp(-pow(min(abs(s-sfBeam.x),abs(s-sfBeam.x-sfBeam.y))/.040,2.));'
      : 'return 0.;'
  }}
  vec4 fields(vec2 q){
    vec4 a=peelAt(q,.142857),b=peelAt(vec2(q.x*2.31+3.1,q.y*2.31+1.7),.142857);
    float leak=smoothstep(.56,.80,peelAt(q+4.3,.047).g),k=arris(q);
    float jag=.55*(a.a-.5)+.45*(b.a-.5);
    float paint=a.r*.62+b.r*.38-.018+.13*leak+.20*jag+.28*b.b+.06*k+sfBeam.w;
    float raw=a.g*.66+b.g*.34+.42*(a.r-.55)-.055+.10*leak+.13*jag+.12*k+sfBeam.w;
    return vec4(paint,raw,leak,b.g);
  }
  float bars(vec2 q,out float d){
    vec2 w=vec2(.004*sin(q.y*9.),.004*sin(q.x*7.));
    ${
      beam
        ? 'float s=along(q);d=min(abs(s-sfBeam.x-.034),abs(s-sfBeam.x-sfBeam.y+.034))+w.y;float t=abs(mod(q.x,.22)-.11);d=min(d,t+.002);'
        : 'vec2 i=floor(vec2(q.x+w.x,q.y+w.y)/vec2(.19,.34));w+=(vec2(th(i.xx+2.3),th(i.yy+7.1))-.5)*vec2(.05,.08);d=min(abs(mod(q.x+w.x,.19)-.095)+step(.72,th(i.xx+4.7))*.05,abs(mod(q.y+w.y,.34)-.17)+.002+step(.6,th(i.yy+1.9))*.05);'
    }
    return sqrt(max(0.,1.-d*d/.000049));
  }
  float layer(vec2 q,out vec4 F,out vec3 k){
    F=fields(q);
    float bare=smoothstep(.548,.554,F.x),old=smoothstep(.592,.599,F.x),rawc=smoothstep(.640,.652,F.y),deep=smoothstep(.845,.868,F.y);
    vec4 s=crackAt(q*.83+.37);
    float zone=smoothstep(.420,.540,F.x)*(1.-bare),off=step(s.g,.60*zone)*step(.02,zone);
    bare=max(bare,off);old=max(old,off*step(.55,fract(s.g*37.)));
    k=vec3(bare,old,rawc);
    float near=smoothstep(.485,.548,F.x)*(1.-bare),curl=near*near*(.0095*smoothstep(.38,.60,F.w)+.0025);
    float lift=zone*(1.-bare);curl=max(curl,lift*.0070*smoothstep(.017,.001,s.b)*(.35+.65*fract(s.g*13.)));
    float d=.0110-min(curl,.0105);
    vec4 c=cementAt(q);
    d+=.0060*lift*smoothstep(.0012,.0003,s.b);
    d=mix(d,mix(.0122,.0138+.0050*(.6-c.a),old),bare);
    d=mix(d,.0185+.0080*(.6-c.a),rawc);
    d+=.0045*splitOf(crackAt(q));
    if(deep>0.){float b;float r=bars(q,b);float pit=.037+.030*(.55-c.a)+.010*(.5-peelAt(q,1.9).a);d=mix(d,min(pit,r>0.?.035-.012*r:pit),deep);}
    return d;
  }`,
    body: `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec4 F;vec3 k3;vec2 q=wlQ;float far=length(wEye),fw=max(length(gx),length(gy));
  float sink=layer(q,F,k3);
  if(aeGlance<.5&&far<${A.small ? '5.' : '8.5'}){
    vec2 slant=wEye.xy/max(wEye.z,.20*far);float z=0.,was=0.;
    for(int i=0;i<${A.small ? 10 : 18};i++){
      sink=layer(wlQ-slant*z,F,k3);
      if(z>=sink)break;
      was=z;z+=max(.0009,min(.0080,(sink-z)*.55));
    }
    for(int i=0;i<4;i++){float mid=.5*(was+z);if(mid>=layer(wlQ-slant*mid,F,k3))z=mid;else was=mid;}
    q=wlQ-slant*z;sink=layer(q,F,k3);
  }
  float e=max(.0013,fw*.8);vec4 a4;vec3 a3;
  lean=vec2(layer(q+vec2(e,0.),a4,a3)-sink,layer(q+vec2(0.,e),a4,a3)-sink)/e;
  lean=clamp(lean,-1.4,1.4)*smoothstep(.024,.004,fw);
  float shut=0.;
  if(aeGlance<.5)for(int i=0;i<4;i++){
    vec2 o=i==0?vec2(0.,1.):i==1?vec2(.9,.3):i==2?vec2(-.9,.3):vec2(0.,-1.);
    shut+=max(0.,sink-layer(q+o*.010,a4,a3))+.6*max(0.,sink-layer(q+o*.034,a4,a3));
  }
  float cave=exp(-shut*40.);
  vec4 c=cementAt(q),kk=crackAt(q),T1=peelAt(q+1.7,.19),T2=peelAt(q,.83),P=peelAt(q*.61+.4,.142857);
  float deep=smoothstep(.845,.868,F.y),leak=F.z;
  vec3 paint=mix(vec3(.400,.425,.330),vec3(.560,.540,.415),P.r)*(.84+.32*kk.a);
  vec3 older=mix(vec3(.150,.178,.146),vec3(.235,.196,.128),T1.g)*(.75+.5*kk.a);
  col=mix(paint,older,k3.x);
  float back=smoothstep(.520,.546,F.x)*(1.-k3.x);
  col=mix(col,mix(paint*1.25+.03,vec3(.40,.375,.32),.35),back*.65);
  col=mix(col,c.rgb*mix(vec3(.92,.86,.74),vec3(1.05),P.g),k3.y*(1.-k3.z)*.75);
  col=mix(col,c.rgb*vec3(.86,.80,.70),k3.z);
  float bd,r=bars(q,bd),bar=step(.001,r)*deep;
  vec3 rust=textureGrad(rustMap,q*1.3,gx*1.3,gy*1.3).rgb;
  col=mix(col,vec3(.120,.060,.028)*(.5+c.a),deep*smoothstep(.045,.004,bd)*.80);
  col=mix(col,rust*1.15,bar);
  rr=mix(mix(.50,.76,k3.x),.92,k3.z);
  col=mix(col,vec3(.028,.023,.018),hair(kk.r,fw)*.9*(1.-deep));
  float damp=clamp(leak*1.1+.35*smoothstep(.55,.70,T1.g),0.,1.);
  float wetline=T1.r*.75+T2.r*.25,ring=smoothstep(.030,.002,abs(wetline-.50))+.7*smoothstep(.020,.002,abs(wetline-.57));
  col*=mix(vec3(1.),vec3(.58,.47,.33),damp*smoothstep(.46,.60,wetline)*.85);
  col*=mix(vec3(1.),vec3(.50,.36,.20),min(ring,1.)*(.25+.75*damp)*.62);
  col=mix(col,vec3(.150,.066,.026)*(.6+.8*kk.a),damp*smoothstep(.56,.74,T2.r*.6+T1.g*.4)*.62);
  float salt=damp*smoothstep(.016,.0,kk.r)*smoothstep(.40,.60,T2.g);
  col=mix(col,vec3(.46,.44,.39)*(.75+.5*T2.a),salt*.60);
  col*=mix(1.,.74,smoothstep(.48,.68,T2.g*.4+P.g*.6));
  ${
    beam
      ? `
  float s=along(q),low=s<sfBeam.x?s:s>sfBeam.x+sfBeam.y?2.*sfBeam.x+sfBeam.y-s:-1.;
  if(low>=0.){
    vec2 v=vec2(q.x,-low);vec4 S1=textureGrad(streakMap,v*.31,gx*.31,gy*.31),S2=textureGrad(streakMap,v*.55+.4,gx*.55,gy*.55);
    col*=mix(vec3(1.),vec3(.38,.30,.20),clamp((S1.g+.8*S2.g)*(.45+.8*damp),0.,.9));
    col=mix(col,vec3(.115,.052,.022)*(.6+.8*kk.a),clamp((S1.r+.6*S2.r)*(.25+.8*damp),0.,.85)*.75);
    col*=mix(.50,1.,smoothstep(.0,.075,low+.03*(T2.r-.5)));
  }else col*=.92;
  col=mix(col,col*vec3(.70,.60,.48),arris(q)*.5);`
      : `col*=mix(.62,1.,smoothstep(.12,.32,abs(mod(wlAt.z-11.8,2.4)-1.2)<1.06?.4:.12));`
  }
  col*=mix(1.,.42,smoothstep(-9.,-23.,wlAt.z));
  rr=mix(rr,.30,damp*smoothstep(.50,.62,wetline)*.55);
  nt=mix(vec3(.5,.5,1.),textureGrad(cementN,q*.41667,gx*.41667,gy*.41667).xyz,max(.40,max(k3.y*.8,k3.z)))*2.-1.;nt.xy*=1.2;
  float cu=closeUp()*max(.25,k3.z);vec4 fa=fineAt(q);col*=mix(1.,.42+1.1*fa.a,cu);nt.xy+=fineN(q).xy*cu*.95;
  diffuseColor.rgb*=col*cave;`
  })
  return patch(m, 'soffit-size', s => {
    s.uniforms.sfBeam = { value: new T.Vector4(beam?.[0] ?? 0, beam?.[1] ?? 0, 0, loss) }
  })
}

export function paintCurl(A) {
  return coated(A, 'paint-curl', {
    settings: { side: T.DoubleSide },
    body: `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec4 a=peelAt(wlAt.xz,.61),b=peelAt(wlQ+wlAt.xz,3.1);
  vec3 face=mix(vec3(.268,.292,.236),vec3(.400,.392,.312),a.r)*(.7+.5*b.r),chalk=mix(vec3(.25,.23,.185),vec3(.15,.122,.085),smoothstep(.40,.62,a.g))*(.65+.6*b.a);
  col=mix(chalk,face,gl_FrontFacing?1.:0.)*mix(1.,.42,smoothstep(-9.,-23.,wlAt.z));
  rr=gl_FrontFacing?.55:.92;nt=grainAt(wlQ*2.).xyz*2.-1.;nt=vec3(nt.xy*.5,1.);
  diffuseColor.rgb*=col;`
  })
}
