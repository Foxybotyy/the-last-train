import * as T from 'three'
import { bake, dress, fineGrain } from '../engine/surfaces.js'
import { std, basic } from '../engine/model.js'

export function finishes(r, small) {
  fineGrain(r)
  const size = n => (small ? n / 2 : n)
  const wood = bake(r, {
    size: size(1024),
    metres: 1.1,
    relief: 0.003,
    glsl: `
  vec3 w=woodAt(uv*vec2(3.,1.));float g=lum(w),fibre=fb(vec2(uv.x*220.,uv.y*8.),220.,3),wide=fb(uv*4.,4.,5);
  height=.35+5.*g+.22*fibre;colour=mix(w*2.4,vec3(g)*vec3(2.2,2.0,1.8),.5)*(.6+.6*wide)*(.8+.35*fibre);rough=.74+.14*fibre;`
  })
  const water = bake(r, {
    size: size(1024),
    metres: 1.6,
    relief: 0.012,
    glsl: `
  float a=fb(uv*7.,7.,5),b=fb(uv*40.,40.,4),c=lfb(uv*90.,90.,3);vec3 s=cells(uv*46.,46.);
  height=.4+.4*a+.2*b+.25*smoothstep(.5,.1,s.x)*step(.6,s.z);colour=mix(vec3(.060,.048,.030),vec3(.135,.108,.070),a*.5+c*.5)*(.6+.7*b);rough=.9;`
  })
  const m = (tex, color, metal = 0, o = {}, own = {}) =>
    dress(std(color, 1, metal, own), tex, { dust: 0.06, ...o })
  const M = {
    bed: m(water, 0xffffff, 0, { dust: 0 }),
    wood: m(wood, 0xffffff),
    woodMaps: wood.maps,
    black: std(0x0b0b0b, 0.55),
    cable: std(0x0d0c0b, 0.62),
    tube: basic(0xffffff),
    pane: std(0x20261f, 0.08, 0, {
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: T.DoubleSide,
      envMapIntensity: 1.4
    }),
    void: basic(0x000000)
  }
  M.rubber = std(0x12110f, 0.8)
  return M
}
