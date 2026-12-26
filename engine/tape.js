import * as T from 'three'

export const tapeGLSL = `
  uniform sampler2D hud,spread;uniform float tape,sensor,glitch,seed,smear,gate;uniform vec2 spin;
  float th(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return .5+1.2*(mix(mix(th(i),th(i+vec2(1.,0.)),f.x),mix(th(i+vec2(0.,1.)),th(i+1.),f.x),f.y)-.5);}
  vec2 tear,skip;float bad;
  vec2 bent(vec2 st){
    float asp=pixel.y/pixel.x,row=floor(st.y*68.),band=th(vec2(row,seed*13.));
    float roll=fract(st.y*.9-seed*.61),belt=smoothstep(.0,.05,roll)*smoothstep(.20,.08,roll);
    bad=belt*glitch;
    skip=vec2(0.,max(0.,glitch-.7)*.22*(th(vec2(seed,3.))-.5));
    tear=vec2((step(1.-glitch*.42,band)*(th(vec2(row*3.,seed))-.5)*.055+bad*(.05*sin(st.y*90.+seed*20.)+.05*(th(vec2(floor(st.y*270.),seed))-.5)))*glitch,0.);
    vec2 p=((st+skip+tear)*2.-1.)*vec2(1.,1./asp);
    float K=.17,edge=1.+K*(1.+1./(asp*asp));
    vec2 q=p*(1.+K*dot(p,p))/edge;
    q+=spin*(st.y-.5);
    return mix(st,clamp(q*vec2(1.,asp)*.5+.5,0.,1.),tape);
  }
  vec3 streak(vec2 uv){
    vec3 s=vec3(0.);
    for(int i=0;i<14;i++){vec3 c=textureLod(spread,vec2(uv.x,(float(i)+.5)/14.),3.5).rgb;s+=max(c-2.2,0.);}
    return min(s/14.,vec3(1.6));
  }
  vec3 develop(vec3 c,vec2 st){
    float y=dot(c,vec3(.2126,.7152,.0722)),dark=1.-smoothstep(.0,.62,y);
    c=mix(c,mix(vec3(y),c,.94),tape);c=mix(c,mix(c,c*c*(3.-2.*c),.62)*1.06,tape);
    c=mix(c,c*mix(vec3(.90,1.,1.05),vec3(1.04,1.,.94),smoothstep(.06,.7,y))+vec3(.004,.008,.010),tape);
    c=mix(c,vec3(dot(c,vec3(.33)))+.35*step(.72,th(vec2(floor(gl_FragCoord.x/14.),floor(st.y*270.))+seed)),bad*.55);
    float unit=max(1.,1./(pixel.y*760.));
    vec2 p=gl_FragCoord.xy/unit,g=floor(p);float noisy=min(1.,sensor*20.);
    float n=unit<1.3?th(g+seed*61.)+th(g+seed*17.+40.)-1.:sn(p*1.25+seed*61.)+sn(p*1.6+seed*17.+40.)-1.,m=sn(p/vec2(3.,1.)+seed*23.+7.)-.5,b=sn(p/vec2(7.,3.)+seed*41.)-.5,r=sn(p/vec2(6.,4.)+seed*31.+90.)-.5;
    float line=th(vec2(floor(g.y/1.),seed*9.))-.5,k=sensor*tape*(.18+.82*dark);
    c+=k*(.105*n+.060*m+.016*line);
    c+=k*vec3(.085*b,-.02*(b+r),.10*r);
    float hiss=step(.99994-.0011*sensor*step(.86,th(vec2(seed,5.)))-.002*glitch,th(vec2(floor(g.x/38.),g.y)+seed*3.));
    c+=tape*noisy*hiss*.32*smoothstep(1.,.0,fract(g.x/38.+seed));
    c*=1.-tape*noisy*.045*(.5+.5*sin(st.y*7.-clock*5.3))*dark;
    c*=1.-tape*noisy*.035*step(.5,fract(gl_FragCoord.y/(2.*max(1.,1./(pixel.y*540.)))));
    c*=1.-gate;
    vec2 hv=st+skip*.7+tear*.6;
    vec4 o=texture2D(hud,hv);float shade=texture2D(hud,hv+vec2(-1.3,1.3)*pixel*max(1.,1./(pixel.y*1080.))).a;
    c=mix(c,vec3(0.),shade*.42*tape*(1.-gate));
    o.rgb=mix(o.rgb,vec3(dot(o.rgb,vec3(.33))),.0);
    return mix(c,o.rgb/max(o.a,.001),o.a*tape*(1.-.75*gate));
  }`

const two = n => String(Math.floor(n)).padStart(2, '0')

export function tape(A, f) {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d')
  canvas.width = 1280
  canvas.height = 720
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.NoColorSpace
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  texture.premultiplyAlpha = true
  for (const k of ['tape', 'sensor', 'glitch', 'seed', 'smear', 'gate']) f[k] = { value: 0 }
  f.hud = { value: texture }
  f.spin = { value: new T.Vector2() }
  const S = (A.tape = {
    on: false,
    t: 0,
    glitch: 0,
    gain: 1,
    breath: 0,
    level: 0,
    hot: 0,
    blast: 0,
    gate: 0,
    hunt: 0,
    boot: 0
  })
  let drawn = -1,
    bars = [0, 0]
  const last = new T.Euler(0, 0, 0, 'YXZ'),
    now = new T.Euler(0, 0, 0, 'YXZ')
  const paint = () => {
    const H = canvas.height,
      W = canvas.width,
      u = H / 1080,
      w = W / u,
      t = (Math.floor(S.t * 24 + 0.01) + 0.05) / 24
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, W, H)
    c.setTransform(u, 0, 0, u, 0, 0)
    const ink = '#eef1ea',
      red = '#ff3a2a',
      font = (s, b = 600) => (c.font = `${b} ${s}px Consolas, "Courier New", monospace`)
    c.textBaseline = 'alphabetic'
    c.lineWidth = 3
    if (S.boot) {
      c.fillStyle = ink
      font(32)
      c.textAlign = 'left'
      c.fillText('PLAY  >  REC', 92, 118)
      texture.needsUpdate = true
      return
    }
    c.strokeStyle = 'rgba(238,241,234,.82)'
    const L = 46,
      m = 58
    for (const [x, y, a, b] of [
      [m, m, 1, 1],
      [w - m, m, -1, 1],
      [m, 1080 - m, 1, -1],
      [w - m, 1080 - m, -1, -1]
    ]) {
      c.beginPath()
      c.moveTo(x + a * L, y)
      c.lineTo(x, y)
      c.lineTo(x, y + b * L)
      c.stroke()
    }
    c.textAlign = 'left'
    if (t % 1 < 0.62) {
      c.fillStyle = red
      c.beginPath()
      c.arc(108, 107, 12, 0, 7)
      c.fill()
    }
    c.fillStyle = ink
    font(34)
    c.fillText('REC', 134, 119)
    font(28, 400)
    c.fillText(`00:00:${two(t)}:${two((t % 1) * 24)}`, 214, 118)
    const low = S.hot > 0.5 || t > 40
    c.textAlign = 'right'
    c.fillText('SP', w - 190, 118)
    c.strokeStyle = c.fillStyle = low && t % 0.9 < 0.5 ? red : ink
    c.strokeRect(w - 168, 93, 66, 29)
    c.fillRect(w - 102, 101, 7, 13)
    for (let i = 0; i < (low ? 1 : t > 20 ? 2 : 3); i++) c.fillRect(w - 162 + i * 19, 99, 15, 17)
    c.fillStyle = ink
    font(28, 400)
    const sec = 3 * 3600 + 12 * 60 + 9 + t
    c.textAlign = 'left'
    c.fillText('DEC 26 2026', 92, 1080 - 124)
    c.fillText(`AM ${two(sec / 3600)}:${two((sec / 60) % 60)}:${two(sec % 60)}`, 92, 1080 - 88)
    c.textAlign = 'right'
    const db = Math.round(clampDb(S.gain))
    if (db >= 3) c.fillText(`GAIN +${db}dB`, w - 92, 1080 - 136)
    c.textAlign = 'left'
    font(20, 400)
    for (let i = 0; i < 2; i++) {
      const y = 1080 - 112 + i * 20
      c.fillStyle = ink
      c.fillText(i ? 'R' : 'L', w - 342, y + 11)
      for (let k = 0; k < 16; k++) {
        c.fillStyle = k / 16 < bars[i] ? (k > 12 ? red : ink) : 'rgba(238,241,234,.20)'
        c.fillRect(w - 322 + k * 14.4, y - 2, 10, 12)
      }
    }
    if (S.hunt > 0) {
      const s = 1 + 0.35 * S.hunt * Math.abs(Math.sin(t * 13)),
        a = 74 * s,
        b = 48 * s
      c.strokeStyle = S.hunt > 0.5 ? 'rgba(238,241,234,.85)' : 'rgba(160,255,170,.85)'
      c.lineWidth = 2.5
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1]
      ]) {
        c.beginPath()
        c.moveTo(w / 2 + x * a, 540 + y * (b - 18))
        c.lineTo(w / 2 + x * a, 540 + y * b)
        c.lineTo(w / 2 + x * (a - 18), 540 + y * b)
        c.stroke()
      }
    }
    if (S.hot > 0.5 && t % 0.7 < 0.42) {
      c.textAlign = 'center'
      c.fillStyle = red
      font(34)
      c.fillText('! TEMP', w / 2, 1080 - 92)
    }
    texture.needsUpdate = true
  }
  const clampDb = g => Math.min(24, Math.max(0, 9 * Math.log2(Math.max(0.2, g))))
  S.update = dt => {
    const k = S.on ? (A.cfg.camcorder ?? 1) : 0
    f.tape.value = k
    if (!k) {
      f.glitch.value = f.gate.value = 0
      drawn = -1
      return
    }
    const h = Math.min(2160, A.renderer.domElement.height),
      w = Math.round((h * A.renderer.domElement.width) / A.renderer.domElement.height)
    if (canvas.height !== h || canvas.width !== w) {
      canvas.width = w
      canvas.height = h
      texture.dispose()
      drawn = -1
    }
    const frame = Math.floor(S.t * 24 + 0.01)
    f.sensor.value = (A.cfg.sensor ?? 1) * Math.min(2, 0.62 + 0.055 * clampDb(S.gain))
    f.seed.value = (frame % 997) * 0.137 + 1
    f.glitch.value = S.glitch
    f.smear.value = 1
    f.gate.value = S.gate
    now.copy(A.cam.rotation)
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x)),
      s = Math.min(0.2, Math.max(dt, 1 / 60)),
      view = Math.tan((A.cam.fov * Math.PI) / 360)
    f.spin.value.set(
      ((wrap(now.y - last.y) / s) * 0.0065) / view / A.cam.aspect,
      ((-wrap(now.x - last.x) / s) * 0.0065) / view
    )
    f.spin.value.clampLength(0, 0.06)
    last.copy(now)
    if (frame !== drawn) {
      drawn = frame
      const n = i => Math.sin(frame * (7.3 + i * 3.1)) * Math.sin(frame * 2.7 + i)
      bars = bars.map((b, i) => Math.max(b * 0.74, Math.min(1, S.level * (0.86 + 0.18 * n(i)))))
      paint()
    }
  }
}
