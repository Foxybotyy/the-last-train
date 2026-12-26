import * as T from 'three'

const vertexShader = 'void main(){gl_Position=vec4(position.xy,0.,1.);}'
const HALF = T.HalfFloatType

const gridGLSL = `
precision highp float;precision highp int;precision highp sampler2D;
uniform ivec4 grid;
ivec2 cell(ivec3 c){c=clamp(c,ivec3(0),grid.xyz-1);return ivec2((c.x%grid.w)*grid.z+c.z,(c.x/grid.w)*grid.y+c.y);}
ivec3 here(){ivec2 q=ivec2(gl_FragCoord.xy);return ivec3((q.y/grid.y)*grid.w+q.x/grid.z,q.y%grid.y,q.x%grid.z);}
vec4 tri(sampler2D s,vec3 p){
  vec3 n=vec3(grid.xyz);
  p=clamp(p,vec3(.5),n-.5);
  float x=p.x-.5,i=floor(x),f=x-i,w=float(grid.w);
  vec2 size=vec2(textureSize(s,0)),q=vec2(p.z,p.y);
  float j=min(i+1.,n.x-1.);
  return mix(textureLod(s,(vec2(mod(i,w)*n.z,floor(i/w)*n.y)+q)/size,0.),textureLod(s,(vec2(mod(j,w)*n.z,floor(j/w)*n.y)+q)/size,0.),f);
}`

const noiseGLSL = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n31(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 v31(vec3 p){return vec3(n31(p),n31(p+37.1),n31(p+71.7))-.5;}`

const passes = {
  curl: `
uniform sampler2D vel;
void main(){
  ivec3 c=here();
  #define V(x,y,z) texelFetch(vel,cell(c+ivec3(x,y,z)),0).xyz
  vec3 dx=V(1,0,0)-V(-1,0,0),dy=V(0,1,0)-V(0,-1,0),dz=V(0,0,1)-V(0,0,-1);
  vec3 w=.5*vec3(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x);
  gl_FragColor=vec4(w,length(w));
}`,
  move: `
uniform sampler2D vel,stuff,curl,mask;uniform float dt,h,clock,swirl,lift,jet,wide,stir;uniform vec3 aim;
${noiseGLSL}
void main(){
  ivec3 c=here();vec4 m=texelFetch(mask,cell(c),0);
  if(m.r>.5){gl_FragColor=vec4(0.);return;}
  vec3 p=vec3(c)+.5,k=vec3(dt/h),a=texelFetch(vel,cell(c),0).xyz,b=tri(vel,p-.5*k*a).xyz;
  vec3 v=tri(vel,p-k*b).xyz;
  #define W(x,y,z) texelFetch(curl,cell(c+ivec3(x,y,z)),0).w
  vec3 g=vec3(W(1,0,0)-W(-1,0,0),W(0,1,0)-W(0,-1,0),W(0,0,1)-W(0,0,-1));
  g/=length(g)+1e-3;
  v+=dt*swirl*cross(g,texelFetch(curl,cell(c),0).xyz)/h*.05;
  vec4 s=texelFetch(stuff,cell(c),0);
  v.y+=dt*lift*(min(s.y,1.4)+.4*min(s.z,1.));
  vec3 at=p*h;
  v+=dt*stir*min(1.,s.y*1.5)*(v31(at*5.+vec3(0.,-clock*2.,clock))+.7*v31(at*11.-vec3(clock*3.,0.,0.)));
  if(m.b>.5&&abs(jet)>.01){
    vec3 n=v31(vec3(at.yz*3.2,clock*6.))*1.5+v31(vec3(at.yz*8.,clock*11.));
    vec3 goal=jet*(aim+vec3(.25,.5,wide)*n);
    v=mix(v,goal,.85);
  }
  gl_FragColor=vec4(v,0.);
}`,
  carry: `
uniform sampler2D vel,stuff,mask;uniform float dt,h;
void main(){
  ivec3 c=here();
  if(texelFetch(mask,cell(c),0).r>.5){gl_FragColor=texelFetch(stuff,cell(c),0);return;}
  vec3 p=vec3(c)+.5,k=vec3(dt/h),a=texelFetch(vel,cell(c),0).xyz,b=tri(vel,p-.5*k*a).xyz;
  gl_FragColor=tri(stuff,p-k*b);
}`,
  burn: `
uniform sampler2D vel,stuff,ahead,behind,mask;uniform float dt,h,clock,jet,feed,air,heat,rate,cool,fade,fresh;uniform vec4 spark;
${noiseGLSL}
void main(){
  ivec3 c=here();vec4 m=texelFetch(mask,cell(c),0);
  if(m.r>.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec3 p=vec3(c)+.5,k=vec3(dt/h),a=texelFetch(vel,cell(c),0).xyz,b=tri(vel,p-.5*k*a).xyz,q=clamp(p-k*b,vec3(.5),vec3(grid.xyz)-.5);
  vec4 s=texelFetch(ahead,cell(c),0)+.5*(texelFetch(stuff,cell(c),0)-texelFetch(behind,cell(c),0));
  ivec3 i=ivec3(floor(q-.5));vec4 lo=vec4(1e9),hi=vec4(-1e9);
  for(int n=0;n<8;n++){vec4 t=texelFetch(stuff,cell(i+ivec3(n&1,(n>>1)&1,n>>2)),0);lo=min(lo,t);hi=max(hi,t);}
  s=clamp(s,lo,hi);
  vec3 at=p*h;
  if(m.b>.5&&feed>0.){
    float n=n31(vec3(at.yz*4.5,clock*9.))+.5*n31(vec3(at.yz*11.,clock*17.));
    float on=smoothstep(.42,.72,n+.35*feed);
    s=mix(s,vec4(1.,heat*(.75+.5*n),.12,air),on*min(1.,feed));
  }
  if(m.g>.5)s=mix(s,vec4(0.,0.,0.,1.),.5);
  if(spark.w>0.){
    float r=length((at-spark.xyz)*vec3(1.,1.,.8))+.5*(n31(at*3.+clock)-.5);
    s.y=max(s.y,1.1*smoothstep(spark.w,spark.w-.25,r));
  }
  float lit=smoothstep(.16,.34,s.y),used=min(min(s.x,s.w*1.15),rate*dt*lit*s.x*(.12+s.w)*4.);
  s.x-=used;s.w-=used*.87;
  s.y+=used*1.55;
  s.z+=used*(.18+.75*smoothstep(.75,.15,s.w));
  float hot=s.y*s.y;
  s.y-=dt*(cool*hot*(.25+.75*min(s.z*1.6,1.))+.25*s.y);
  s.z*=exp(-dt*fade);s.w=mix(s.w,1.,min(1.,dt*fresh));s.x*=exp(-dt*fresh);
  gl_FragColor=clamp(s,vec4(0.),vec4(4.,1.8,4.,1.));
}`,
  need: `
uniform sampler2D vel,stuff,was,mask;uniform float dt,h,swell;
void main(){
  ivec3 c=here();
  if(texelFetch(mask,cell(c),0).r>.5){gl_FragColor=vec4(0.);return;}
  #define U(x,y,z) texelFetch(vel,cell(c+ivec3(x,y,z)),0).xyz
  float d=.5*(U(1,0,0).x-U(-1,0,0).x+U(0,1,0).y-U(0,-1,0).y+U(0,0,1).z-U(0,0,-1).z);
  float gone=max(0.,texelFetch(was,cell(c),0).x-texelFetch(stuff,cell(c),0).x)/dt;
  gl_FragColor=vec4(d-h*swell*gone,gone,0.,1.);
}`,
  gather: `
uniform sampler2D fine;uniform ivec4 big;
ivec2 up(ivec3 c){c=clamp(c,ivec3(0),big.xyz-1);return ivec2((c.x%big.w)*big.z+c.z,(c.x/big.w)*big.y+c.y);}
void main(){
  ivec3 c=here()*2;float d=0.;
  for(int n=0;n<8;n++)d+=texelFetch(fine,up(c+ivec3(n&1,(n>>1)&1,n>>2)),0).x;
  gl_FragColor=vec4(d*.5,0.,0.,1.);
}`,
  spread: `
uniform sampler2D coarse;uniform ivec4 small;
void main(){
  vec3 p=(vec3(here())+.5)*.5,n=vec3(small.xyz);p=clamp(p,vec3(.5),n-.5);
  float x=p.x-.5,i=floor(x),f=x-i,w=float(small.w),j=min(i+1.,n.x-1.);vec2 size=vec2(textureSize(coarse,0)),q=vec2(p.z,p.y);
  gl_FragColor=vec4(mix(textureLod(coarse,(vec2(mod(i,w)*n.z,floor(i/w)*n.y)+q)/size,0.).x,textureLod(coarse,(vec2(mod(j,w)*n.z,floor(j/w)*n.y)+q)/size,0.).x,f));
}`,
  relax: `
uniform sampler2D press,want,mask;
void main(){
  ivec3 c=here();float p=texelFetch(press,cell(c),0).x,s=0.;
  vec4 m=texelFetch(mask,cell(c),0);
  if(m.r>.5||m.g>.5){gl_FragColor=vec4(0.);return;}
  for(int n=0;n<6;n++){
    ivec3 o=ivec3(0);o[n>>1]=(n&1)*2-1;
    ivec2 q=cell(c+o);vec4 w=texelFetch(mask,q,0);
    s+=w.r>.5?p:w.g>.5?0.:texelFetch(press,q,0).x;
  }
  gl_FragColor=vec4((s-texelFetch(want,cell(c),0).x)/6.);
}`,
  settle: `
uniform sampler2D vel,press,want,mask;uniform float drag,dt;
void main(){
  ivec3 c=here();vec4 m=texelFetch(mask,cell(c),0);
  if(m.r>.5){gl_FragColor=vec4(0.);return;}
  float p=texelFetch(press,cell(c),0).x;vec3 v=texelFetch(vel,cell(c),0).xyz,g;bvec3 stop=bvec3(false);
  for(int k=0;k<3;k++){
    ivec3 o=ivec3(0);o[k]=1;ivec2 a=cell(c+o),b=cell(c-o);vec4 ma=texelFetch(mask,a,0),mb=texelFetch(mask,b,0);
    g[k]=.5*((ma.r>.5?p:texelFetch(press,a,0).x)-(mb.r>.5?p:texelFetch(press,b,0).x));
    if(ma.r>.5&&v[k]-g[k]>0.||mb.r>.5&&v[k]-g[k]<0.)stop[k]=true;
  }
  v-=g;
  for(int k=0;k<3;k++)if(stop[k])v[k]=0.;
  v*=exp(-drag*dt);
  float l=length(v);if(l>45.)v*=45./l;
  gl_FragColor=vec4(v,texelFetch(want,cell(c),0).y);
}`
}

export function blaze({ renderer: r, lo, hi, h = 0.05, solid, open, mouth }) {
  const levels = []
  let n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h / 8) * 8)
  for (let l = 0; l < 4; l++) {
    const cols = Math.max(
      1,
      Math.min(n[0], Math.floor(8192 / n[2]), Math.ceil(Math.sqrt((n[0] * n[1]) / n[2]) * 1.4))
    )
    levels.push({
      n: [...n],
      cols,
      w: cols * n[2],
      t: Math.ceil(n[0] / cols) * n[1],
      grid: new T.Vector4(n[0], n[1], n[2], cols)
    })
    n = n.map(v => v / 2)
  }
  const [top] = levels
  const map = levels.map(l => new Uint8Array(l.w * l.t * 4))
  const spot = (l, x, y, z) => 4 * ((Math.floor(x / l.cols) * l.n[1] + y) * l.w + (x % l.cols) * l.n[2] + z)
  for (let x = 0; x < top.n[0]; x++)
    for (let y = 0; y < top.n[1]; y++)
      for (let z = 0; z < top.n[2]; z++) {
        const p = [lo[0] + (x + 0.5) * h, lo[1] + (y + 0.5) * h, lo[2] + (z + 0.5) * h],
          i = spot(top, x, y, z),
          edge = x < 1 || y < 1 || z < 1 || x > top.n[0] - 2 || y > top.n[1] - 2 || z > top.n[2] - 2,
          out = edge && open(...p)
        map[0][i] = out ? 0 : edge || solid(...p) ? 255 : 0
        map[0][i + 1] = out ? 255 : 0
        map[0][i + 2] = !out && !map[0][i] && mouth(...p) ? 255 : 0
        map[0][i + 3] = 255
      }
  for (let k = 1; k < levels.length; k++) {
    const a = levels[k - 1],
      b = levels[k]
    for (let x = 0; x < b.n[0]; x++)
      for (let y = 0; y < b.n[1]; y++)
        for (let z = 0; z < b.n[2]; z++) {
          let wall = 0,
            out = 0
          for (let q = 0; q < 8; q++) {
            const i = spot(a, x * 2 + (q & 1), y * 2 + ((q >> 1) & 1), z * 2 + (q >> 2))
            wall += map[k - 1][i] > 127
            out += map[k - 1][i + 1] > 127
          }
          const i = spot(b, x, y, z)
          map[k][i] = !out && wall > 4 ? 255 : 0
          map[k][i + 1] = out ? 255 : 0
          map[k][i + 3] = 255
        }
  }
  const target = (l, format = T.RGBAFormat, type = HALF) =>
    new T.WebGLRenderTarget(l.w, l.t, {
      type,
      format,
      depthBuffer: false,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      generateMipmaps: false
    })
  for (const [k, l] of levels.entries()) {
    l.mask = new T.DataTexture(map[k], l.w, l.t)
    l.mask.needsUpdate = true
    l.press = [target(l, T.RedFormat, T.FloatType), target(l, T.RedFormat, T.FloatType)]
    for (const p of l.press)
      p.texture.minFilter = p.texture.magFilter = r.extensions.has('OES_texture_float_linear')
        ? T.LinearFilter
        : T.NearestFilter
    l.want = target(l, T.RGFormat, T.FloatType)
    l.want.texture.minFilter = l.want.texture.magFilter = T.NearestFilter
  }
  let vel = [target(top), target(top)],
    stuff = [target(top), target(top)]
  const spare = target(top),
    back = target(top),
    curl = target(top)
  const u = {
    grid: { value: top.grid },
    big: { value: top.grid },
    small: { value: top.grid },
    h: { value: h },
    dt: { value: 0.01 }
  }
  for (const k of [
    'vel',
    'stuff',
    'curl',
    'mask',
    'ahead',
    'behind',
    'was',
    'fine',
    'coarse',
    'press',
    'want'
  ])
    u[k] = { value: null }
  const dials = {
    clock: 0,
    swirl: 5,
    lift: 16,
    jet: 0,
    wide: 0.8,
    stir: 26,
    feed: 0,
    air: 0.35,
    heat: 0.75,
    rate: 5,
    cool: 1.1,
    fade: 0.25,
    fresh: 0,
    swell: 5,
    drag: 0.15
  }
  for (const k in dials) u[k] = { value: dials[k] }
  u.aim = { value: new T.Vector3(-1, 0.1, 0) }
  u.spark = { value: new T.Vector4() }
  const scene = new T.Scene(),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  scene.add(quad)
  const mats = {}
  for (const k in passes)
    mats[k] = new T.ShaderMaterial({
      vertexShader,
      fragmentShader: gridGLSL + passes[k],
      uniforms: u,
      depthTest: false,
      depthWrite: false
    })
  const run = (name, out, set) => {
    for (const k in set) u[k].value = set[k]?.texture ?? set[k]
    quad.material = mats[name]
    r.setRenderTarget(out)
    r.render(scene, eye)
  }
  const clear = () => {
    const c = r.getClearColor(new T.Color()),
      a = r.getClearAlpha()
    r.setClearColor(0, 0)
    for (const t of [...vel, spare, back, curl, ...levels.flatMap(l => l.press)]) {
      r.setRenderTarget(t)
      r.clear()
    }
    r.setClearColor(0, 1)
    for (const t of stuff) {
      r.setRenderTarget(t)
      r.clear()
    }
    r.setClearColor(c, a)
    r.setRenderTarget(null)
  }
  const step = dt => {
    const auto = r.autoClear,
      was = r.getRenderTarget()
    r.autoClear = false
    u.dt.value = dt
    u.clock.value += dt
    u.grid.value = top.grid
    u.mask.value = top.mask
    run('curl', curl, { vel: vel[0] })
    run('move', vel[1], { vel: vel[0], stuff: stuff[0], curl })
    vel.reverse()
    run('carry', spare, { vel: vel[0], stuff: stuff[0] })
    u.dt.value = -dt
    run('carry', back, { vel: vel[0], stuff: spare })
    u.dt.value = dt
    run('burn', stuff[1], { vel: vel[0], stuff: stuff[0], ahead: spare, behind: back })
    run('need', top.want, { vel: vel[0], was: spare, stuff: stuff[1] })
    stuff.reverse()
    for (let k = 1; k < levels.length; k++)
      run('gather', levels[k].want, {
        grid: levels[k].grid,
        big: levels[k - 1].grid,
        fine: levels[k - 1].want
      })
    for (let k = levels.length - 1; k >= 0; k--) {
      const l = levels[k],
        last = levels[k + 1]
      u.grid.value = l.grid
      u.mask.value = l.mask
      if (last) run('spread', l.press[0], { small: last.grid, coarse: last.press[0] })
      for (let i = 0; i < [18, 12, 16, 60][k]; i++) {
        run('relax', l.press[1], { press: l.press[0], want: l.want })
        l.press.reverse()
      }
    }
    run('settle', vel[1], { vel: vel[0], press: top.press[0], want: top.want })
    vel.reverse()
    r.autoClear = auto
    r.setRenderTarget(was)
  }
  clear()
  return {
    dials: u,
    grid: top.grid,
    h,
    lo: new T.Vector3(...lo),
    hi: new T.Vector3(...top.n.map((v, i) => lo[i] + v * h)),
    clear,
    step,
    get vel() {
      return vel[0].texture
    },
    get stuff() {
      return stuff[0].texture
    },
    dispose() {
      for (const t of [
        ...vel,
        ...stuff,
        spare,
        back,
        curl,
        ...levels.flatMap(l => [...l.press, l.want, l.mask])
      ])
        t.dispose()
    }
  }
}
