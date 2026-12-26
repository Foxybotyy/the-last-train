import * as T from 'three'
import { FIRE } from '../engine/layers.js'
import { takeNoise, takeCells } from '../effects/volumes/noise.js'
import { TUNNEL, FAR, WATER, WALL, LEFT, CEIL } from './layout.js'

const f = v => v.toFixed(3)

export function inferno(A) {
  const u = {
    flow: { value: takeNoise() },
    cells: { value: takeCells() },
    depth: { value: null },
    useDepth: { value: false },
    range: { value: new T.Vector2(0.06, 400) },
    lo: { value: new T.Vector3() },
    hi: { value: new T.Vector3() },
    dice: A.dice?.pixel ?? { value: new T.Vector2() },
    extra: { value: 0 },
    clock: { value: 0 },
    burn: { value: 0 },
    age: { value: -1 },
    run: { value: 0 },
    steps: { value: 60 },
    cold: { value: new T.Color(0.012, 0.016, 0.014) }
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
      fragmentShader: `
  precision highp sampler3D;
  uniform sampler3D flow,cells;uniform sampler2D depth;uniform bool useDepth;uniform vec2 range,dice;
  uniform vec3 lo,hi,cold;uniform float clock,burn,age,steps,run,extra;
  varying vec3 at;varying vec4 clip;
  #define ss smoothstep
  const vec3 C=vec3(${f(TUNNEL.x)},${f(TUNNEL.y)},${f(FAR)});
  const float R=${f(TUNNEL.r)},WET=${f(WATER)},TOP=${f(CEIL)};
  const mat3 twist=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
  vec4 fld(vec3 p){return texture(flow,p*.0625)-.5;}
  vec4 blob(vec3 p){return texture(cells,p*.125)-.5;}
  vec3 hue(float h){
    h=clamp(h,0.,1.);
    vec3 c=vec3(.30,.030,.002)*ss(0.,.20,h);
    c=mix(c,vec3(1.65,.27,.018),ss(.14,.44,h));
    c=mix(c,vec3(4.4,1.12,.085),ss(.40,.76,h));
    return mix(c,vec3(8.6,3.55,.62),ss(.78,1.10,h));
  }
  float bill(vec3 v,float curl,out float fine,out vec4 wide){
    wide=fld(v*.62);
    vec3 n=v+wide.xyz*curl;
    vec4 a=blob(n),b=blob(twist*n*2.13+.34*wide.xyz+vec3(0.,-.16*clock,0.));
    vec4 c=blob(n*4.61+.42*b.xyz-vec3(0.,.35*clock,0.));
    vec4 d=blob(twist*n*9.7+.5*c.xyz);
    vec4 e=vec4(0.);if(extra>.5)e=blob(n*21.3+.7*d.xyz+vec3(0.,-.9*clock,0.));
    fine=c.w+.9*d.w+.7*e.w;
    return a.w*.50+b.w*.30+c.w*.145+d.w*.095+e.w*.050;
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
    if(age<0.){
      vec2 v=d.xy,q=o.xy-C.xy;float qa=dot(v,v),qb=dot(q,v),r=R+.25,qc=dot(q,q)-r*r,disc=qb*qb-qa*qc;
      if(disc<0.)discard;
      t0=max(t0,(-qb-sqrt(disc))/max(qa,1e-6));t1=min(t1,(-qb+sqrt(disc))/max(qa,1e-6));
    }
    if(t1<=t0)discard;
    float jit=fract(52.982*fract(dot(gl_FragCoord.xy+dice+floor(clock*60.)*vec2(5.588,3.17),vec2(.06711056,.00583715))));
    float span=t1-t0,ds,bend=age<0.?1.9:1.45;
    float front=age<0.?-9.:run>.5?-2.+7.*(1.-exp(-2.*age))+6.9*age:-2.+13.5*(1.-exp(-1.35*age))+1.1*age,cool=age<0.?0.:exp(-.42*age);
    vec3 color=vec3(0.);float trans=1.;
    for(int i=0;i<120;i++){
      if(float(i)>=steps||trans<.006)break;
      float s0=float(i)/steps,s1=(float(i)+1.)/steps;
      s0=pow(s0,bend);s1=pow(s1,bend);ds=span*(s1-s0);
      vec3 p=o+d*(t0+span*mix(s0,s1,.12+.76*jit));
      float z=p.z-C.z,h=p.y-WET,r=length(p.xy-C.xy);
      if(z<.05&&r>R-.02){
        if(z<-.6||r>R+.3)break;
        continue;
      }
      if(h<.0)continue;
      if(p.x<-7.49&&p.y<2.47&&p.y>-1.2&&p.z<10.62)continue;
      float lobe=run>.5?6.5*fld(vec3(p.x*.9,p.y*1.1,front*.30)).x+1.6*fld(vec3(p.x*2.1,p.y*2.2,front*.55+4.)).y+.55*(p.y-1.7):0.;
      float old=run>.5?.42+max(0.,front-z)/10.5+.05*age+.55*max(0.,age-4.6):age;
      float edge=z<.05?1.:0.;
      vec3 v=vec3(p.x*1.04,p.y*.80-clock*1.42,p.z*.84-clock*.22)*.80;
      float push=0.;
      if(age>=0.){
        float roll=age*2.3*exp(-.3*age);
        v=mix(v,vec3(p.x*1.1,p.y*1.1-clock*.9,p.z*.95-mix(2.6*(1.-exp(-1.1*age))*2.1,5.6*age,run))*mix(1.25,.82,run),ss(-3.,1.,z)*ss(9.,5.,old));
        float out_=max(z,0.),wide=R*1.02+.36*out_+.22*max(0.,out_-3.);
        float rise=min(C.y+.08*out_+.07*out_*min(age,3.),2.7);
        vec2 q=vec2((p.x-C.x)/wide,(p.y-rise)/min(wide,2.25));
        if(run>.5){float far=ss(3.,9.,out_);q=vec2((p.x-mix(C.x,-2.6,far))/mix(wide,6.6,far),(p.y-mix(rise,1.9,far))/mix(min(wide,2.25),3.1,far));}
        push=1.-length(q);
        push=min(push,(front+lobe-z)*.30);
        push-=ss(2.6,6.5,old)*1.2*ss(1.6,.2,p.y)*ss(-1.,1.,z);
      }
      float reach=ss(1.0,-.35,z)*ss(-20.5,-15.,z);
      if(z>1.3&&push<-.62)continue;
      vec4 slow=z>1.3?vec4(0.):fld(vec3(p.x*1.25+3.,p.y*.34-clock*.62,p.z*.62+clock*.09));
      float tall=mix(.35,3.1,burn)*(.84+1.05*ss(-.20,.24,slow.x)),rim=ss(R+.02,R-.34,r+.5*slow.y);
      float idle=burn*reach*(1.08-h/tall);
      if(max(idle,push)<-.70&&!(z<.05&&h>tall*.22))continue;
      vec4 wide;float fine,n=bill(v,age<0.?.80:.78,fine,wide);
      float k=0.;vec3 glow=vec3(0.),grey=vec3(0.);
      if(burn>.01&&z<1.3){
        float gap=.80*ss(.02,-.26,slow.z+.35*wide.y)*ss(.12,.9,h);
        float heat=idle*.74+2.7*n+.70*wide.w-gap*.8-.06-.55*(1.-rim)*ss(.1,.6,h);
        float wisp=1.5*n+1.5*slow.w+.5*wide.x-.30-.30*ss(2.1,3.2,h)-.4*(1.-rim);
        heat=max(heat,wisp*burn*reach+.10);
        float fire=ss(.24,.42,heat)*ss(.0,.04,h)*reach*ss(0.,.1,burn);
        float hot=ss(.12,1.42,heat+.46*exp(-h*2.6)+.22*fine);
        float crease=ss(-.23,.24,n+.13*fine);
        float cell=.07+1.42*crease*crease;
        float thick=fire*13.;
        k+=thick;glow+=thick*hue(hot*mix(.80,1.06,crease))*cell*(.6+.6*burn);
        float up=ss(.10,.62,h/2.9+.75*n+.55*wide.y+.4*gap);
        float soot=up*ss(-.26,.14,n+.45*wide.x+.10)*(1.-fire)*burn*rim*reach*5.2;
        k+=soot;
        float near=ss(-.10,.24,heat),low=ss(2.6,.2,h);
        grey+=soot*(vec3(.020,.018,.017)*cold*16.+vec3(.78,.185,.034)*(near*near*(.10+.75*crease*crease)+.050*low*crease));
      }
      if(age>=0.){
        float s=min(push,.62)+1.75*n+.95*wide.w+.16*fine-.10;
        float density=ss(.0,mix(.10,.40,ss(1.5,6.,old)),s);
        if(density>.001){
          float inner=ss(.0,.8,s);
          float heat=mix(1.10,.62,ss(.1,1.4,old))*exp(-.30*old)+.42*inner*exp(-.35*old)+2.3*n*mix(1.,-.35,ss(.8,2.2,old))+1.15*wide.y+.34*fine-.16*ss(.6,3.,old)*(p.y-1.2);
          heat+=.42*ss(2.4,.0,front-z)*exp(-.9*old)-.55*ss(3.4,6.5,old);
          float fire=ss(.24,.44,heat);
          float fade=ss(11.,5.5,old);
          float thick=density*mix(mix(7.5,1.1,ss(2.,8.,old)),6.5,fire)*fade;
          k+=thick;
          float crease=ss(-.24,.26,n+.10*fine);
          glow+=thick*fire*hue(ss(.20,1.75,heat)*mix(1.,.70,run))*mix(.06+1.0*crease*crease,.03+1.5*crease*crease*crease,run)*mix(.55,.95,ss(.4,2.4,old))*mix(1.,.62,run);
          float near=ss(-.30,.30,heat);
          grey+=thick*(1.-fire)*(vec3(.115,.105,.100)*cold*(1.2+7.*crease*crease)*mix(1.,1.9,ss(1.5,5.,old))+vec3(.70,.15,.022)*near*near*near*(.02+.30*crease*crease)*exp(-.55*old));
        }
      }
      if(k<=0.)continue;
      float pass=exp(-k*ds);
      color+=trans*(glow+grey)/k*(1.-pass);
      trans*=pass;
    }
    if(trans>.999)discard;
    gl_FragColor=vec4(min(color,vec3(60.)),1.-trans);
  }`
    })
  )
  mesh.name = 'Tunnel fire'
  mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.layers.set(FIRE)
  mesh.renderOrder = -2
  A.scene.add(mesh)
  let age = -1,
    burn = 0
  const eye = new T.Vector3()
  return {
    mesh,
    surge(run = false) {
      age = 0
      u.run.value = run ? 1 : 0
    },
    set(v) {
      burn = v
    },
    get run() {
      return age >= 0 && u.run.value > 0.5
    },
    get front() {
      return FAR - 2 + 7 * (1 - Math.exp(-2 * age)) + 6.9 * age
    },
    get age() {
      return age
    },
    stop() {
      age = -1
    },
    active: () => burn > 0.012 || age >= 0,
    step(dt) {
      const goal = A.emberGoal ?? A.cfg.tunnelFire,
        run = u.run.value > 0.5
      if (age >= 0) {
        age += dt
        if (age > 11) age = -1
      }
      burn += (goal - burn) * (1 - Math.exp(-dt * 0.9))
      if (dt > 0.9) burn = goal
      const t = A.time,
        flick =
          1
          + 0.1 * Math.sin(t * 11.3)
          + 0.09 * Math.sin(t * 7.1 + 1)
          + 0.07 * Math.sin(t * 19.7 + 2)
          + 0.1 * Math.sin(t * 2.3)
      let level = burn * 0.92 * flick
      if (age >= 0)
        level += 3.4 * Math.min(1, age * 7) * Math.exp(-0.62 * age) * (0.9 + 0.12 * Math.sin(t * 13))
      A.fireLevel = level
      const k = age < 0 ? 0 : 1 - Math.exp(-1.35 * age),
        out = run ? -2 + 7 * (1 - Math.exp(-2 * age)) + 6.9 * age : -2 + 13.5 * k + 1.1 * Math.max(0, age)
      u.lo.value.set(age < 0 ? TUNNEL.x - TUNNEL.r : LEFT, WATER, FAR - 21)
      u.hi.value.set(
        age < 0 ? TUNNEL.x + TUNNEL.r : WALL,
        age < 0 ? TUNNEL.y + TUNNEL.r : CEIL,
        FAR + (age < 0 ? 1.4 : Math.min(run ? 36 : 33, 2 + out))
      )
      mesh.scale.subVectors(u.hi.value, u.lo.value)
      mesh.position.addVectors(u.hi.value, u.lo.value).multiplyScalar(0.5)
      mesh.updateMatrixWorld()
      mesh.visible = burn > 0.012 || age >= 0
      u.burn.value = burn
      u.age.value = age
      u.clock.value = t
    },
    view(depth, camera = A.cam) {
      u.depth.value = depth
      u.useDepth.value = !!depth
      u.range.value.set(camera.near, camera.far)
      u.steps.value = depth
        ? A.cfg.detail * (age >= 0 ? 1.2 - 0.62 * T.MathUtils.smoothstep(age, 2.1, 3) : 0.72)
        : 26
      u.extra.value = A.shoots ? 1 : 0
      const m = mesh.material
      m.depthTest = !depth
      eye.copy(A.cam.position)
      m.side = depth || (eye.z < u.hi.value.z && age >= 0) ? T.BackSide : T.FrontSide
    }
  }
}
