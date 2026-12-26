import * as T from 'three'
import { bake, patch } from '../engine/surfaces.js'
import { std } from '../engine/model.js'
import { wallHead, wallNormal, wallRough } from './masonry.js'

export function metalwork(r, stone, small) {
  const size = small ? 1024 : 2048
  const rust = bake(r, {
    size,
    metres: 1.2,
    relief: 0.0075,
    glsl: `
  float wide=fb(uv*4.,4.,6),mid=fb(uv*17.+3.,17.,5),fine=fb(uv*110.,110.,4),dust=fb(uv*420.,420.,2);
  float f1=lfb(uv*9.,9.,6)*.62+lfb(uv*46.+5.,46.,4)*.38,f2=lfb(uv*15.+21.,15.,5)*.60+lfb(uv*80.,80.,3)*.40;
  float s1=smoothstep(.500,.512,f1),s2=smoothstep(.560,.570,f2),s3=smoothstep(.585,.594,f1*.5+f2*.5);
  float lip=smoothstep(.470,.500,f1)*(1.-s1);
  vec3 a=cells(uv*95.+.5*wob(uv,60.,3),95.),b=cells(uv*250.,250.);
  float pit=smoothstep(.46,.12,a.x+.5*(fine-.5))*step(.52,a.z),speck=smoothstep(.40,.15,b.x)*step(.60,b.z);
  height=.30+.17*s1+.13*s2+.10*s3+.09*(mid-.5)+.10*(fine-.5)+.05*lip-.17*pit*(1.-.5*s1)-.05*speck;
  vec3 k=mix(vec3(.062,.028,.016),vec3(.150,.060,.026),mid*.6+fine*.4);
  k=mix(k,vec3(.255,.098,.034),smoothstep(.46,.66,fine*.55+wide*.45)*.75);
  k=mix(k,vec3(.340,.155,.052),smoothstep(.54,.72,dust*.45+f2*.55)*(1.-s1)*.75);
  k=mix(k,mix(vec3(.040,.030,.026),vec3(.092,.052,.036),fine),s1*.78);
  k=mix(k,mix(vec3(.034,.029,.027),vec3(.070,.052,.042),dust),s2*.62);
  k=mix(k,vec3(.300,.128,.045),lip*.45);
  k*=(.72+.50*dust)*(.84+.32*b.z*speck+.10);k*=1.-.55*pit;
  colour=k;rough=clamp(.90-.18*s1-.16*s2+.10*(dust-.5),0.,1.);`
  })
  const coat = bake(r, {
    size: small ? 512 : 1024,
    metres: 0.9,
    relief: 0.0022,
    only: 'normalMap',
    glsl: `
  float brush=vn(vec2(uv.x*150.+2.*fb(uv*4.,4.,3),uv.y*7.),4096.)*.55+vn(vec2(uv.x*330.,uv.y*11.+5.),4096.)*.45;
  float peel=fb(uv*130.,130.,2),lump=fb(uv*22.+3.,22.,4),sag=fb(vec2(uv.x*30.,uv.y*5.),30.,3);
  vec3 g=cells(uv*70.+9.,70.);float grit=smoothstep(.30,.05,g.x)*step(.86,g.z);
  height=.46+.16*(brush-.5)+.15*(peel-.5)+.34*(lump-.5)+.18*(sag-.5)+.20*grit;colour=vec3(0.);
  rough=clamp(.5+.8*(lump-.5)+.5*(peel-.5)+.25*(brush-.5),0.,1.);`
  })
  const steel = bake(r, {
    size,
    metres: 1.8,
    relief: 0.0016,
    glsl: `
  float wide=fb(uv*3.,3.,5),mid=fb(uv*19.,19.,5),fine=fb(uv*230.,230.,3);
  float roll=vn(vec2(uv.x*5.,uv.y*520.),4096.)*.5+vn(vec2(uv.x*11.+3.,uv.y*900.),4096.)*.5,cut=0.;
  for(int i=0;i<5;i++){
    float t=.35+1.25*h21(vec2(float(i),3.)),c=cos(t),s=sin(t);
    vec2 p=vec2(c*uv.x+s*uv.y,c*uv.y-s*uv.x)+.006*wob(uv,5.,2);
    float n=vn(vec2(p.x*(5.+4.*float(i)),p.y*(210.+90.*float(i))+float(i)*7.),4096.);
    cut=max(cut,smoothstep(.93,.97,n)*(.4+.6*vn(p*9.+float(i),4096.)));
  }
  float edge=smoothstep(.0,.03,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));cut*=edge;
  float bloom=smoothstep(.48,.72,fb(uv*8.+11.,8.,6)),water=smoothstep(.030,.004,abs(fb(uv*6.+31.,6.,5)-.5));
  height=.6+.10*(roll-.5)+.14*(mid-.5)+.06*(fine-.5)-.16*cut;
  colour=vec3(clamp(.5*wide+.3*mid+.2*roll,0.,1.),bloom,max(cut,.45*water));
  rough=clamp(.5+.5*(wide-.5)+.3*(roll-.5)+.3*bloom-.2*cut,0.,1.);`
  })
  return {
    ...stone.uniforms,
    rustMap: { value: rust.maps.map },
    rustN: { value: rust.maps.normalMap },
    coatN: { value: coat.maps.normalMap },
    steelMap: { value: steel.maps.map },
    steelN: { value: steel.maps.normalMap }
  }
}

const list = v => new T.Vector3(...v)

export function paintedMetal(
  A,
  {
    coat = [0.02, 0.082, 0.056],
    pale = [0.042, 0.125, 0.09],
    under = [0.3, 0.27, 0.165],
    loss = 0,
    older = 0.5,
    gloss = 0.3,
    edges = 1,
    stain = 1,
    dirt = 1,
    metal = 0,
    thick = 1,
    dark = 1,
    size = 1,
    bleed = 0.09,
    foot,
    wrap = false,
    rivets,
    panel
  } = {}
) {
  const m = std(0xffffff, 1, 1)
  m.userData.measure = measureParts
  if (wrap) m.userData.wrap = true
  else m.userData.box = true
  m.defines = {
    ...m.defines,
    USE_UV: '',
    AE_GLAZE: 1,
    ...(wrap && { MW_WRAP: 1 }),
    ...(panel && { MW_PANEL: 1 }),
    ...(rivets && { MW_RIVETS: 1 })
  }
  const u = {
    ...A.metal,
    peelMap: { value: A.peelField.maps.map },
    mwCoat: { value: list(coat) },
    mwPale: { value: list(pale) },
    mwUnder: { value: list(under) },
    mwA: { value: new T.Vector4(loss, older, gloss, edges) },
    mwB: { value: new T.Vector4(stain, dirt, metal, thick) },
    mwFoot: { value: new T.Vector3(...(foot || [-99, 1, 0])) },
    mwC: { value: new T.Vector3(dark, 1 / size, bleed) }
  }
  if (panel) {
    u.panelMap = { value: panel.map }
    u.mwPanel = { value: new T.Vector4(...panel.box) }
  }
  m.look = u
  return patch(m, 'metal' + (wrap ? 'w' : '') + (panel ? 'p' : '') + (rivets || ''), sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader =
      'attribute vec3 mwPart,mwHalf;varying vec3 mwAt,mwN,mwP,mwH,wlAt,wlN;varying vec2 wlQ;\n'
      + sh.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
  {vec4 lp=vec4(transformed,1.);vec3 ln=normal;
   #ifdef USE_INSTANCING
    lp=instanceMatrix*lp;ln=mat3(instanceMatrix)*normal;
   #endif
   mwAt=lp.xyz;mwN=ln;mwP=mwPart;mwH=mwHalf;wlAt=(modelMatrix*lp).xyz;wlN=mat3(modelMatrix)*ln;wlQ=uv;}`
      )
    sh.fragmentShader =
      wallHead
      + `
  varying vec3 mwAt,mwN,mwP,mwH;
  uniform sampler2D peelMap,rustMap,rustN,coatN,steelMap,steelN;
  uniform vec3 mwCoat,mwPale,mwUnder,mwFoot;uniform vec4 mwA,mwB;uniform vec3 mwC;
  #ifdef MW_PANEL
   uniform sampler2D panelMap;uniform vec4 mwPanel;
  #endif
  #ifdef MW_RIVETS
   float rivetAt(vec3 p,bool side){${rivets || 'return 1.;'}}
  #endif
  vec2 mwSeed;float mwBias;
  vec4 peelAt(vec2 q,float s){return textureGrad(peelMap,q*s,gx*s,gy*s);}
  vec4 rustAt4(vec2 q){return textureGrad(rustMap,q*.83333,gx*.83333,gy*.83333);}
  vec4 wearAt(vec2 q){
    vec2 s=q+mwSeed;vec4 a=peelAt(s,.41*mwC.y),b=peelAt(s*vec2(1.,.8)+vec2(.31,.77),1.13*mwC.y);
    float jag=.42*(a.a-.5)+.58*(b.a-.5);
    float v=a.r*.56+b.r*.44+(mwC.y>1.01?.20:.095)*jag+mwBias;
    float o=v-.007-.20*mwA.y*smoothstep(.40,.72,b.g*.6+a.g*.4)-.05*(b.a-.5);
    return vec4(v,o,jag,b.g);
  }
  float skin(vec2 q,out vec4 F,out vec3 k){
    F=wearAt(q);
    float soft=mix(.026,.0,step(.55,mwB.w)),off=smoothstep(.560-soft,.5635+soft,F.x),deep=smoothstep(.560-soft,.5640+soft,F.y);
    vec4 s=crackAt((q+mwSeed)*2.6+.21);
    float zone=smoothstep(.485,.553,F.x)*(1.-off)*step(.55,mwB.w),drop=step(s.g,.50*zone*zone)*step(.05,zone);
    off=max(off,drop);deep=max(deep*off,drop*step(.62,fract(s.g*41.)));
    k=vec3(off,deep,zone*(1.-off));
    float near=smoothstep(.528,.560,F.x)*(1.-off)*step(.55,mwB.w),lift=near*near*(.0018+.0030*step(.46,F.w+.2*fract(s.g*7.)));
    float loose=k.z*(1.-off);lift=max(lift,loose*.0030*smoothstep(.0075,.0004,s.b/2.6)*(.25+.75*fract(s.g*13.)));
    float d=.0042-min(lift,.0040);
    d+=.0016*loose*smoothstep(.0007,.0001,s.b/2.6);
    float w=smoothstep(.25,.75,peelAt(q+mwSeed*1.7,1.3).b)*smoothstep(.40,.50,F.x)*(1.-off);d-=.0010*w;
    d=mix(d,.0056,off);
    d=mix(d,mix(.0034,.0068,step(.55,mwB.w))+.0060*(.62-rustAt4(q+mwSeed).a),deep);
    return d*mwB.w;
  }
  `
      + sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  vec3 ab=abs(mwN);bool mwTop=ab.y>max(ab.x,ab.z)*1.02,mwSide=ab.x>ab.z;vec2 q0;
  #ifdef MW_WRAP
   q0=wlQ;gx=dFdx(q0);gy=dFdy(q0);mwSeed=vec2(.37,.13)+floor(wlAt.zx*.21)*.37;mwTop=false;
  #else
   vec3 X=dFdx(mwAt),Y=dFdy(mwAt);
   q0=mwTop?mwAt.xz:mwSide?mwAt.zy:mwAt.xy;gx=mwTop?X.xz:mwSide?X.zy:X.xy;gy=mwTop?Y.xz:mwSide?Y.zy:Y.xy;
   mwSeed=wlQ*13.+(mwTop?vec2(.7,.2):mwSide?vec2(.33*sign(mwN.x),.51):vec2(.17*sign(mwN.z),.0));
  #endif
  wallFrame();
  float far=length(wEye),fw=max(length(gx),length(gy)),edge=1.,stud=1.;
  bool isStud=mwH.x==0.;
  if(!isStud&&mwH.x<50.){vec3 d=mwH-abs(mwP);edge=max(0.,d.x+d.y+d.z-min(d.x,min(d.y,d.z))-max(d.x,max(d.y,d.z)));}
  #ifdef MW_WRAP
   isStud=false;edge=1.;
  #endif
  #ifdef MW_RIVETS
   if(!isStud&&!mwTop)stud=rivetAt(mwAt,mwSide);
  #endif
  float low=smoothstep(mwFoot.x+mwFoot.y,mwFoot.x,wlAt.y);
  float seam=0.,fall=0.;
  #ifdef MW_PANEL
   if(mwSide){vec2 pp=(vec2(mwAt.z,mwAt.y)-mwPanel.xy)*mwPanel.zw;vec2 t=texture2D(panelMap,pp).rg;seam=t.r;fall=t.g;}
  #endif
  mwBias=mwA.x-.45+(mwC.y>1.01?.42*(textureLod(peelMap,(q0+mwSeed)*.105+.6,2.).g-.55):0.)+mwA.w*(.060*smoothstep(.022,.0,edge)+.070*smoothstep(.034,.013,stud)+(isStud?.052:0.))+mwFoot.z*low*low+.24*seam*seam;
  vec4 F;vec3 k3;vec2 q=q0;float sink=skin(q,F,k3);
  if(aeGlance<.5&&far<${A.small ? 3 : 6}.){
    vec2 slant=wEye.xy/max(wEye.z,.25*far);float z=0.,was=0.;
    for(int i=0;i<${A.small ? 6 : 12};i++){
      sink=skin(q0-slant*z,F,k3);
      if(z>=sink)break;
      was=z;z+=max(.0005,(sink-z)*.6);
    }
    for(int i=0;i<3;i++){float mid=.5*(was+z);if(mid>=skin(q0-slant*mid,F,k3))z=mid;else was=mid;}
    q=q0-slant*z;sink=skin(q,F,k3);
  }
  float e=max(.0009,fw*.8);vec4 a4;vec3 a3;
  vec2 lean=vec2(skin(q+vec2(e,0.),a4,a3)-sink,skin(q+vec2(0.,e),a4,a3)-sink)/e;
  lean=clamp(lean,-1.5,1.5)*smoothstep(.016,.003,fw);
  float shut=1.4*max(0.,sink-skin(q+vec2(0.,.006),a4,a3))+max(0.,sink-skin(q+vec2(.005,-.002),a4,a3))+max(0.,sink-skin(q+vec2(-.005,-.002),a4,a3));
  float cave=exp(-shut*110.);
  vec2 s=q+mwSeed;
  vec4 R=rustAt4(s),W=textureGrad(steelMap,s*.5556,gx*.5556,gy*.5556),P=peelAt(s*.53+.4,.5),K=crackAt(s*1.9+.2),S1=streakAt(s*1.4),S2=streakAt(s*2.3+vec2(.37,.61));
  float up1=wearAt(q+vec2(0.,.035)).x,up2=wearAt(q+vec2(0.,.11)).x,up3=wearAt(q+vec2(0.,.27)).x;
  float above=mwTop?0.:max(smoothstep(.535,.585,up1),max(.80*smoothstep(.535,.60,up2),.55*smoothstep(.535,.62,up3)));
  above=max(above,1.2*fall);
  float drip=clamp((max(S1.r,.85*S2.r)*1.5+.30*S1.g)*(.10+1.15*above)*mwB.x,0.,1.),wash=clamp((.7*S1.g+.6*S2.g+.3*S2.r)*(.35+.9*above),0.,.95)*mwB.y;
  if(mwTop){drip=0.;wash=0.;}
  float grime=smoothstep(.38,.68,.6*S1.a+.4*P.r)*mwB.y;
  vec3 paint=mix(mwCoat,mwPale,smoothstep(.25,.80,P.r*.7+.3*K.a))*(.86+.28*W.r);
  paint=mix(paint,mwPale*1.25,W.b*.35);paint*=mix(1.,.55,mwB.y*smoothstep(.42,.70,.5*P.g+.5*S2.a));
  float old=k3.x*(1.-k3.y);
  vec3 base=mwUnder*(.60+.55*K.a+.25*W.r);base=mix(base,base*vec3(.62,.66,.58),smoothstep(.45,.62,P.g));
  float blister=smoothstep(.25,.75,peelAt(q+mwSeed*1.7,1.3).b)*smoothstep(.40,.50,F.x)*(1.-k3.x);
  float halo=smoothstep(.560-mwC.z,.560,F.x+.10*(K.a-.5)+.10*(S1.g-.2))*(1.-k3.x);halo*=halo;
  vec3 rust=R.rgb*mwC.x;
  vec3 col=mix(paint,base,old);
  col=mix(col,mix(col*vec3(.62,.44,.28),vec3(.125,.062,.030)*(.7+.7*K.a),halo*.75),halo*.80*mwB.x*(1.-old));
  col=mix(col,col*vec3(.55,.36,.20),clamp(halo*.25+.5*old*smoothstep(.5,.56,F.y+.04),0.,.85)*mwB.x);
  col=mix(col,rust*1.05,k3.y);
  col=mix(col,vec3(.110,.046,.020)*(.7+.7*K.a),blister*.75*mwB.x);
  col=mix(col,col*vec3(.60,.52,.40),grime*.50);
  col=mix(col,col*vec3(.42,.32,.20),wash*.62);
  col=mix(col,mix(vec3(.170,.066,.022),vec3(.062,.028,.014),S1.a),drip*(.82-.45*k3.y));
  float craze=hair(crackAt(s*2.6+.21).b/2.6+(1.-k3.z)*.02,fw)*(1.-k3.x);
  col=mix(col,vec3(.018,.015,.011),craze*.75);
  float lip=smoothstep(.545,.560,F.x)*(1.-k3.x)*step(.55,mwB.w);col=mix(col,mwPale*1.5+.02,lip*.34);
  float dust=mwTop&&mwN.y>0.?.55+.4*(K.a-.5):0.;col=mix(col,vec3(.100,.086,.064)*(.6+.8*K.a),dust*mwB.y*.8);
  col=mix(col,vec3(.032,.029,.021)*(.6+.8*K.a),low*.55*smoothstep(.30,.62,S1.a+.35*low));
  float tight=isStud?0.:smoothstep(.021,.0155,stud);
  cave*=1.-.45*tight;
  float wear_=clamp(max(k3.x,blister*.8),0.,1.),gl=textureGrad(coatN,s/.9,gx/.9,gy/.9).a;
  float rr=mix(mwA.z*(.72+.65*gl)+.14*grime+.10*W.g,.72,old);
  rr=mix(rr,.80-.10*R.a,k3.y);rr=mix(rr,.62,blister);
  rr=mix(rr,.34,clamp(wash*.35+drip*.25,0.,.6)*(1.-k3.y));rr=mix(rr,.88,dust*mwB.y);
  rr=mix(rr,.86,smoothstep(.14,.60,length(lean)));
  float mwMetal=mwB.z*(1.-wear_)*(1.-.75*drip)*(1.-.35*wash)*(1.-dust);
  vec3 nc=textureGrad(coatN,s/.9,gx/.9,gy/.9).xyz*2.-1.,ns=textureGrad(steelN,s*.5556,gx*.5556,gy*.5556).xyz*2.-1.,nr=textureGrad(rustN,s*.83333,gx*.83333,gy*.83333).xyz*2.-1.;
  vec3 nt=mix(mix(nc,ns,step(.01,mwB.z)*.85),nr*vec3(1.25,1.25,1.),max(k3.y,.35*old));
  diffuseColor.rgb=col*cave;`
        )
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=clamp(mwMetal,0.,1.);')
        .replace('#include <normal_fragment_maps>', wallNormal)
  })
}

export function measureParts(o, geom, wrap) {
  const n = geom.attributes.position.count,
    part = new Float32Array(n * 3),
    half = new Float32Array(n * 3)
  const boxy = /Box|Extrude/.test(o.geometry.type) || o.geometry.parameters?.segments !== undefined
  const scale = new T.Vector3().setFromMatrixScale(o.matrixWorld)
  if (boxy) {
    o.geometry.computeBoundingBox()
    const b = o.geometry.boundingBox,
      c = b.getCenter(new T.Vector3()),
      h = b.getSize(new T.Vector3()).multiplyScalar(0.5).multiply(scale),
      p = o.geometry.attributes.position
    for (let i = 0; i < n; i++) {
      part[i * 3] = (p.getX(i) - c.x) * scale.x
      part[i * 3 + 1] = (p.getY(i) - c.y) * scale.y
      part[i * 3 + 2] = (p.getZ(i) - c.z) * scale.z
      half[i * 3] = Math.max(1e-4, h.x)
      half[i * 3 + 1] = h.y
      half[i * 3 + 2] = h.z
    }
  } else half.fill(o.geometry.userData.stud ? 0 : 99)
  geom.setAttribute('mwPart', new T.BufferAttribute(part, 3))
  geom.setAttribute('mwHalf', new T.BufferAttribute(half, 3))
  if (wrap) {
    const uv = geom.attributes.uv,
      g = o.geometry,
      q = g.parameters || {}
    if (g.type === 'CylinderGeometry') {
      const round = Math.PI * 2 * scale.x * Math.max(q.radiusTop, q.radiusBottom)
      for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * q.height * scale.y)
    } else if (g.type === 'TubeGeometry') {
      const long = q.path.getLength(),
        round = Math.PI * 2 * q.radius
      for (let i = 0; i < n; i++) uv.setXY(i, uv.getY(i) * round, uv.getX(i) * long)
    } else if (/Box/.test(g.type)) {
      const p = geom.attributes.position,
        N = geom.attributes.normal
      for (let i = 0; i < n; i++) {
        const nx = Math.abs(N.getX(i)),
          ny = Math.abs(N.getY(i)),
          nz = Math.abs(N.getZ(i))
        ny > nx && ny > nz
          ? uv.setXY(i, p.getX(i), p.getZ(i))
          : nx > nz
            ? uv.setXY(i, p.getZ(i), p.getY(i))
            : uv.setXY(i, p.getX(i), p.getY(i))
      }
    }
  }
}
