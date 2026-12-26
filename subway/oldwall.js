import { bake, patch } from '../engine/surfaces.js'
import { std } from '../engine/model.js'
import { wallHead, wallNormal, wallRough, wallVertex } from './masonry.js'

export const peelField = (r, size) =>
  bake(r, {
    size,
    metres: 7,
    only: 'map',
    glsl: `
  vec2 w=wob(uv,6.,4)*.05;
  float big=fb((uv+w)*3.,3.,3),other=fb((uv+w)*4.+13.,4.,3),jag=lfb(uv*34.,34.,3)*.55+lfb(uv*120.,120.,3)*.30+lfb(uv*420.,420.,2)*.15;
  vec3 c=cells(uv*30.+.5*wob(uv,24.,3),30.);
  float chips=smoothstep(.50,.10,c.x*(.6+1.2*h21(vec2(c.z*91.,3.)))+1.5*(jag-.5)*(jag>.5?1.:.6))*step(.90,c.z);
  colour=vec3(clamp((big-.5)*1.9+.5,0.,1.),clamp((other-.5)*1.9+.5,0.,1.),chips);height=clamp((jag-.5)*1.7+.5,0.,1.);rough=.5;`
  })

export function oldWall(A, { tint = [1, 1, 1], loss = 0, dado = 1, water = -0.55 } = {}) {
  const stone = A.masonry
  A.peelField ??= peelField(A.renderer, stone.size)
  const m = std(0xffffff, 1)
  m.defines = { ...m.defines, USE_UV: '' }
  const u = {
    ...stone.uniforms,
    peelMap: { value: A.peelField.maps.map },
    owTint: { value: tint },
    owLoss: { value: loss },
    owDado: { value: dado }
  }
  return patch(m, 'old-wall' + water, sh => {
    Object.assign(sh.uniforms, u)
    sh.vertexShader = wallVertex.head + sh.vertexShader.replace('#include <project_vertex>', wallVertex.body)
    sh.fragmentShader =
      wallHead
      + `
  uniform sampler2D peelMap;uniform vec3 owTint;uniform float owLoss,owDado;
  vec4 peelAt(vec2 q){return textureGrad(peelMap,q*.142857,gx*.142857,gy*.142857);}
  vec4 fields(vec2 q){
    vec4 a=peelAt(q),b=peelAt(vec2(q.x*2.31+3.1,q.y*2.31+1.7));
    float up=q.y+.5*(b.r-.5),wet=.13*smoothstep(1.1,.05,up)+.12*smoothstep(2.7,4.0,up);
    float jag=.55*(a.a-.5)+.45*(b.a-.5);
    float paint=a.r*.66+b.r*.34+wet+owLoss+.20*jag+.30*b.b;
    float coat=a.g*.72+b.g*.28+.34*(a.r-.5)+wet*.7+owLoss+.13*jag;
    return vec4(paint,coat,jag,b.g);
  }
  float layer(vec2 q,out vec4 F,out vec3 k){
    F=fields(q);
    float bare=smoothstep(.555,.561,F.x),old=smoothstep(.590,.597,F.x),brick=smoothstep(.744,.778,F.y);
    vec4 s=crackAt(q*.83+.37);
    float zone=smoothstep(.440,.545,F.x)*(1.-bare),off=step(s.g,.62*zone)*step(.02,zone);
    bare=max(bare,off);old=max(old,off*step(.55,fract(s.g*37.)));
    k=vec3(bare,old,brick);
    float near=smoothstep(.500,.555,F.x)*(1.-bare),curl=near*near*(.0070*smoothstep(.38,.60,F.w)+.0020);
    float lift=zone*(1.-bare);curl=max(curl,lift*.0058*smoothstep(.017,.001,s.b)*(.35+.65*fract(s.g*13.)));
    float d=.0074-min(curl,.0070);
    float c=cementAt(q).a,flat_=mix(.0085,.0098+.0052*(.6-c),old);
    d+=.0045*lift*smoothstep(.0012,.0003,s.b);
    d=mix(d,flat_,bare);
    d+=.0042*splitOf(crackAt(q))*(1.-brick);
    float slab=d+.006*smoothstep(.720,.752,F.y);
    return mix(slab,.034+.034*(.80-brickAt(q).a),brick);
  }
  `
      + sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  gx=dFdx(wlQ);gy=dFdy(wlQ);wallFrame();
  vec4 F;vec3 k3;vec2 q=wlQ;float far=length(wEye),fw=max(length(gx),length(gy));
  float sink=layer(q,F,k3);
  if(aeGlance<.5&&far<${A.small ? 6 : 11}.){
    vec2 slant=wEye.xy/max(wEye.z,.16*far);float z=0.,was=0.;
    for(int i=0;i<${A.small ? 12 : 22};i++){
      sink=layer(wlQ-slant*z,F,k3);
      if(z>=sink)break;
      was=z;z+=max(.0007,min(.0070,(sink-z)*.5));
    }
    for(int i=0;i<4;i++){float mid=.5*(was+z);if(mid>=layer(wlQ-slant*mid,F,k3))z=mid;else was=mid;}
    q=wlQ-slant*z;sink=layer(q,F,k3);
  }
  float e=max(.0012,fw*.8);vec4 a4;vec3 a3;
  vec2 lean=vec2(layer(q+vec2(e,0.),a4,a3)-sink,layer(q+vec2(0.,e),a4,a3)-sink)/e;
  lean=clamp(lean,-1.4,1.4)*smoothstep(.022,.004,fw);
  float shut=0.;
  if(aeGlance<.5)for(int i=0;i<4;i++){
    vec2 o=i==0?vec2(0.,1.):i==1?vec2(.85,.4):i==2?vec2(-.85,.4):vec2(0.,-1.);float w=i==0?1.6:i<3?1.:.5;
    shut+=w*(max(0.,sink-layer(q+o*.009,a4,a3))+.6*max(0.,sink-layer(q+o*.030,a4,a3)));
  }
  float cave=exp(-shut*44.);
  vec4 c=cementAt(q),b=brickAt(q),kk=crackAt(q),S1=streakAt(q),S2=streakAt(q*1.73+vec2(.37,.61)),P=peelAt(q*.61+.4);
  float y=q.y,dirt=S1.a*.6+S2.a*.4,line=owDado*smoothstep(1.462,1.458,y);
  vec3 upper=mix(vec3(.360,.358,.296),vec3(.460,.444,.362),P.r),lower=mix(vec3(.048,.110,.086),vec3(.082,.152,.116),P.r);
  vec3 paint=mix(upper,lower,line)*(.86+.28*kk.a);
  paint=mix(paint,vec3(.055,.030,.022),owDado*smoothstep(.012,.009,abs(y-1.475))*.8);
  vec3 older=mix(vec3(.200,.235,.200),vec3(.260,.225,.150),line)*(.75+.5*kk.a);
  vec3 col=mix(paint,older,k3.x);col=mix(col,c.rgb*1.05,k3.y);
  float rim=smoothstep(.535,.555,F.x)*(1.-k3.x);
  col=mix(col,mix(paint*1.25+.03,vec3(.40,.375,.32),.35),rim*.55);
  col=mix(col,b.rgb,k3.z);
  float rr=mix(mix(.50,.78,k3.x),.90,max(k3.y,k3.z));
  float ln=hair(kk.r,fw)*(1.-k3.z);
  col=mix(col,col*vec3(.70,.62,.52),smoothstep(.007,.0,kk.r)*.28*(1.-k3.z));
  col=mix(col,c.rgb*vec3(.95,.86,.72),spallOf(kk)*.75*(1.-k3.z));
  col=mix(col,vec3(.030,.025,.020),ln*.9);
  float seep=clamp(.35+1.2*smoothstep(.50,.62,fields(q+vec2(0.,.35)).x)+.5*smoothstep(2.4,3.8,y),0.,1.3);
  float rust=clamp(max(S1.r,.8*S2.r)*seep*.95,0.,1.),wash=clamp((.8*S1.g+.6*S2.g+.4*S2.r)*seep,0.,.92);
  float film=clamp(1.5*smoothstep(.40,.70,dirt),0.,.9),low=smoothstep(.55,.0,y+.35*(kk.a-.5)),lime=clamp(1.5*S2.b*seep-.35,0.,1.);
  col*=mix(vec3(1.),vec3(.50,.42,.32),film*.75);
  col*=mix(vec3(1.),vec3(.34,.27,.18),wash*.85);
  col=mix(col,vec3(.120,.055,.024)*(.6+.8*S1.a),rust*.55);
  col=mix(col,vec3(.42,.40,.35),lime*.20*(1.-.8*k3.z));
  col=mix(col,vec3(.038,.034,.022)*(.6+.9*kk.a),low*.72);
  col=mix(col,vec3(.024,.030,.016),smoothstep(.5,.0,wlAt.y-(${water.toFixed(2)})-.25*(kk.a-.4))*.75);
  rr=mix(rr,.42,clamp(wash*.8+low*.4,0.,.8));
  vec3 nt=mix(vec3(.5,.5,1.),textureGrad(cementN,q*.41667,gx*.41667,gy*.41667).xyz,max(.35,k3.y));
  nt=mix(nt,textureGrad(brickN,q*.5,gx*.5,gy*.5).xyz,k3.z)*2.-1.;nt.xy*=1.2;
  float cu=closeUp()*max(.25,max(k3.y,k3.z));vec4 fa=fineAt(q);col*=mix(1.,.42+1.1*fa.a,cu);nt.xy+=fineN(q).xy*cu*.95;
  diffuseColor.rgb=col*owTint*cave;`
        )
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <normal_fragment_maps>', wallNormal)
  })
}
