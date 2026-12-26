import * as T from 'three'
import { patch } from '../engine/surfaces.js'
import { mirrorView } from '../engine/mirrors.js'
import { TRAINX } from './layout.js'

export const SIDE = TRAINX + 1.36

export function likeness(A) {
  const view = mirrorView(A),
    P = new T.Vector3(SIDE - 0.02, 1.42, 0),
    N = new T.Vector3(1, 0, 0),
    look = new T.Vector3()
  const u = {
    selfSeen: { value: view.rt.texture },
    selfMatrix: { value: view.matrix },
    selfOn: { value: 0 },
    trail: { value: new T.Vector4(0, 0, 1.18, 0) }
  }
  A.trail = u.trail.value
  const pass = {
    see() {
      const c = A.cam.position,
        near = c.x > SIDE + 0.05 ? 1 - T.MathUtils.smoothstep(c.x - SIDE, 1.7, 2.5) : 0,
        facing = -look.set(0, 0, -1).applyQuaternion(A.cam.quaternion).x
      const on = c.y < 2.4 && c.z < 10.6 && facing > 0.25 ? near : 0
      u.selfOn.value = on
      if (!on || !view.him(P, N)) {
        u.selfOn.value = 0
        return false
      }
      return true
    },
    draw() {
      view.draw(P, N, 1, A.film?.on ? 1 : 0.5, 0.01, u.selfSeen)
    }
  }
  A.likenessPass = () => pass.see() && pass.draw()
  const lines = `float wob=.010*sin(wlAt.z*3.1)+.004*sin(wlAt.z*9.7),line=0.;
    for(int i=0;i<4;i++){float y=trail.z+float(i)*.021-.002*float(i*i)+wob+.0016*sin(wlAt.z*(13.+float(i)*4.));line=max(line,smoothstep(.0078,.0040,abs(wlAt.y-y)));}
    line*=smoothstep(trail.x,trail.x+.04,wlAt.z)*(.72+.28*sin(wlAt.z*41.)*sin(wlAt.z*17.));`
  patch(A.mat.shard, 'likeness', s => {
    Object.assign(s.uniforms, u)
    s.fragmentShader =
      'uniform sampler2D selfSeen;uniform mat4 selfMatrix;uniform float selfOn;uniform vec4 trail;\n'
      + s.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          `if(trail.w>.5&&wlAt.z>4.&&wlAt.x>${(SIDE - 0.12).toFixed(3)}){
    float dust=.5+.5*sin(wlAt.z*5.+3.*sin(wlAt.y*7.));dust=.10+.13*dust*smoothstep(1.55,1.02,wlAt.y)+.09*smoothstep(1.2,1.0,wlAt.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.15,.12),dust/(dust+diffuseColor.a));diffuseColor.a=min(1.,diffuseColor.a+dust);
  }
  if(trail.w>.5&&wlAt.z>trail.x&&wlAt.z<trail.y&&wlAt.x>${(SIDE - 0.12).toFixed(3)}){
    ${lines}
    line*=.95;diffuseColor.a*=1.-.75*line;diffuseColor.rgb*=1.-.5*line;roughnessFactor=mix(roughnessFactor,.06,line);
  }
#include <lights_physical_fragment>`
        )
        .replace(
          '#include <opaque_fragment>',
          `if(selfOn>.001&&abs(wlAt.x-(${(SIDE - 0.03).toFixed(3)}))<.09){
    vec4 q=selfMatrix*vec4(wlAt,1.);vec2 g=q.xy/q.w;
    vec3 seen=textureLod(selfSeen,g+.0016*vec2(sin(wlAt.y*31.),cos(wlAt.z*27.))*.4,.15+1.8*rr).rgb;
    float c=saturate(dot(normalize(vViewPosition),normal));
    outgoingLight+=seen*(1.7/max(1.7,max(seen.r,max(seen.g,seen.b))))*selfOn*mix(.85,1.4,pow(1.-c,4.))*(1.-.6*smoothstep(.1,.6,rr))/max(diffuseColor.a,.04);
  }
#include <opaque_fragment>`
        )
  })
  patch(A.mat.steel, 'trail', s => {
    s.uniforms.trail = u.trail
    s.fragmentShader =
      'uniform vec4 trail;\n'
      + s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `if(trail.w>.5&&wlAt.z>trail.x&&wlAt.z<trail.y&&wlAt.x>${(SIDE - 0.06).toFixed(3)}){
    ${lines}
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+vec3(.16,.165,.155),line*.85);roughnessFactor=mix(roughnessFactor,.30,line*.8);
  }
#include <lights_physical_fragment>`
      )
  })
}
