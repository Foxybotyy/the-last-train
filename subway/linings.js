import * as T from 'three'
import { patch } from '../engine/surfaces.js'
import { std, canvas, rng } from '../engine/model.js'
import { paintedMetal } from './metalwork.js'
import { tatterPaint } from './tatters.js'
import { wallHead, wallNormal, wallRough, wallVertex } from './masonry.js'

export const SEAT = 0.472

const extra = `
  uniform sampler2D peelMap,rustMap,rustN,coatN,steelMap,steelN;
  vec4 peelAt(vec2 q,float s){return textureGrad(peelMap,q*s,gx*s,gy*s);}
  vec4 grainAt(vec2 q){return textureGrad(coatN,q/.9,gx/.9,gy/.9);}
  float rbox(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
`

export function coated(A, tag, { color = 0xffffff, head = '', body, settings = {}, end = '' }) {
  const m = std(color, 1, 0, settings)
  m.defines = { ...m.defines, USE_UV: '' }
  return patch(m, tag, s => {
    Object.assign(s.uniforms, A.metal, { peelMap: { value: A.peelField.maps.map } })
    s.vertexShader = wallVertex.head + s.vertexShader.replace('#include <project_vertex>', wallVertex.body)
    s.fragmentShader =
      wallHead
      + extra
      + head
      + '\n'
      + s.fragmentShader
        .replace(
          '#include <map_fragment>',
          'vec2 lean=vec2(0.);vec3 nt=vec3(0.,0.,1.),col;float rr=.5;\n' + body
        )
        .replace('#include <roughnessmap_fragment>', wallRough)
        .replace('#include <normal_fragment_maps>', wallNormal + end)
  })
}

function prints() {
  const r = rng(771)
  return canvas(2048, 1024, (c, W, H) => {
    const paper = ['#b9ae8e', '#a8a48c', '#b3a07c', '#9ea392', '#b8a98a', '#aeb0a0', '#b09a86', '#a7a184'],
      ink = ['#5c2a1c', '#2c4450', '#3d4a2c', '#6a4a1c', '#33302a', '#5a2f3a', '#24443e', '#6b3a20'],
      big = [
        'MESA COLA',
        'BRIGHT & CO',
        'RIDE SAFELY',
        'Harlow Shoes',
        'NIGHT SCHOOL',
        'Pinegate Tea',
        'LOST SOMETHING?',
        'FENWICK RADIO'
      ],
      small = [
        'The cold one.',
        'Lamps for every room',
        'Hold the rail. Mind the doors.',
        'Two floors at Ash Street',
        'Enrol before September',
        'A better cup',
        'Ask at the ticket window',
        'Hear it properly'
      ]
    c.textBaseline = 'alphabetic'
    for (let i = 0; i < 8; i++) {
      const x = (i % 4) * 512,
        y = Math.floor(i / 4) * 256
      c.save()
      c.beginPath()
      c.rect(x, y, 512, 256)
      c.clip()
      c.fillStyle = paper[i]
      c.fillRect(x, y, 512, 256)
      c.fillStyle = ink[i]
      if (i % 3 === 0) c.fillRect(x, y + 176, 512, 80)
      if (i % 3 === 1) {
        c.beginPath()
        c.arc(x + 416, y + 128, 88, 0, 7)
        c.fill()
      }
      if (i % 3 === 2) c.fillRect(x + 18, y + 18, 10, 220)
      c.font = `bold ${i % 2 ? 'italic ' : ''}58px ${i % 2 ? 'Georgia' : 'Helvetica,Arial,sans-serif'}`
      c.fillText(big[i], x + 40, y + 108, 420)
      c.font = '28px Helvetica,Arial,sans-serif'
      c.fillStyle = i % 3 === 0 ? paper[i] : ink[i]
      c.fillText(small[i], x + 42, y + (i % 3 === 0 ? 224 : 158), 330)
      c.restore()
    }
    for (let i = 0; i < 8; i++) {
      const x = i * 256,
        y = 512
      c.save()
      c.beginPath()
      c.rect(x, y, 256, 512)
      c.clip()
      c.fillStyle = paper[(i + 3) % 8]
      c.fillRect(x, y, 256, 512)
      c.strokeStyle = c.fillStyle = ink[(i + 1) % 8]
      if (i % 4 === 0) {
        c.font = 'bold 30px Helvetica,Arial,sans-serif'
        c.fillText('ASH STREET LINE', x + 18, y + 48, 220)
        for (let k = 0; k < 4; k++) {
          c.strokeStyle = ink[(i + k * 2) % 8]
          c.lineWidth = 7
          c.beginPath()
          let px = x + 30 + k * 40,
            py = y + 84
          c.moveTo(px, py)
          for (let j = 0; j < 6; j++) {
            j % 2 ? (px = Math.max(x + 20, Math.min(x + 236, px + (r() - 0.5) * 150))) : (py += 60 + r() * 60)
            c.lineTo(px, py)
          }
          c.stroke()
        }
      } else if (i % 4 === 1) {
        c.fillRect(x + 20, y + 24, 216, 210)
        c.font = 'bold 40px Georgia'
        c.fillText('The Orchard', x + 20, y + 294, 216)
        c.fillText('at Night', x + 20, y + 338, 216)
        c.font = '19px Georgia'
        for (let k = 0; k < 5; k++)
          c.fillText('Playing nightly at the Regent', x + 20, y + 376 + k * 24, 150 + r() * 60)
      } else if (i % 4 === 2) {
        c.font = 'bold 44px Helvetica,Arial,sans-serif'
        ;['PLEASE', 'STAND', 'CLEAR OF', 'THE DOORS'].forEach((t, k) =>
          c.fillText(t, x + 20, y + 90 + k * 54, 216)
        )
        c.fillRect(x, y + 330, 256, 14)
      } else {
        c.font = 'bold 26px Helvetica,Arial,sans-serif'
        c.fillText('PASSENGER NOTICE', x + 18, y + 46, 220)
        for (let k = 0; k < 24; k++) c.fillRect(x + 18, y + 72 + k * 17, 150 + r() * 70, 5)
      }
      c.restore()
    }
    for (let i = 0; i < 900; i++) {
      const s = r() ** 5 * 70 + 1
      c.fillStyle = `rgba(${60 + r() * 50},${42 + r() * 30},${22 + r() * 16},${0.05 + 0.2 * r()})`
      c.beginPath()
      c.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 6, 0, 7)
      c.fill()
    }
  })
}

export function linings(A) {
  const M = A.mat,
    make = o => paintedMetal(A, o)
  const cream = {
    coat: [0.36, 0.318, 0.212],
    pale: [0.47, 0.425, 0.3],
    under: [0.2, 0.16, 0.105],
    dark: 0.72,
    gloss: 0.4,
    bleed: 0.12,
    thick: 0.6
  }
  M.enamel = make({ ...cream, loss: -0.035, older: 0.25, size: 0.8, foot: [0.3, 0.5, 0.06] })
  M.roofing = patch(
    make({
      ...cream,
      coat: [0.31, 0.28, 0.195],
      pale: [0.41, 0.375, 0.27],
      loss: 0.03,
      older: 0.2,
      size: 0.9,
      stain: 1.3
    }),
    'mould',
    s => {
      s.fragmentShader = s.fragmentShader
        .replace('vec3 nt=mix(mix(nc,ns', 'nc.xy*=.30;vec3 nt=mix(mix(nc,ns')
        .replace(
          'diffuseColor.rgb=col*cave;',
          `{float w=peelAt(s+.21,.33).r*.8+.2*peelAt(s+.5,1.3).r,in_=smoothstep(.50,.53,w),ring=smoothstep(.020,.0,abs(w-.505))+.6*smoothstep(.012,.0,abs(w-.575))+.4*smoothstep(.010,.0,abs(w-.64));
         float m=smoothstep(.50,.74,peelAt(s+.6,.45).g)*smoothstep(.46,.60,rustAt4(s*2.3).a+.25*(K.a-.5)),d=smoothstep(.42,.78,P.g*.6+S2.a*.4);
         col=mix(col,col*vec3(.70,.54,.34),clamp(in_*.55+ring*.55,0.,.85));
         col=mix(col,vec3(.022,.026,.017),m*.72);col*=1.-.38*d;}
         diffuseColor.rgb=col*cave;`
        )
    }
  )
  M.duct = make({
    coat: [0.14, 0.12, 0.085],
    pale: [0.22, 0.19, 0.14],
    under: [0.13, 0.08, 0.045],
    loss: 0.16,
    older: 0.1,
    size: 0.5,
    bleed: 0.24,
    thick: 0.4,
    dark: 0.85
  })
  M.door = make({
    coat: [0.075, 0.08, 0.07],
    pale: [0.13, 0.135, 0.115],
    under: [0.13, 0.09, 0.055],
    loss: 0.01,
    older: 0.15,
    size: 0.8,
    bleed: 0.2,
    gloss: 0.32,
    metal: 0.3,
    thick: 0.4,
    foot: [0, 0.5, 0.12]
  })
  M.pole = make({
    coat: [0.44, 0.43, 0.4],
    pale: [0.52, 0.51, 0.48],
    under: [0.17, 0.12, 0.08],
    loss: -0.15,
    older: 0.05,
    size: 0.3,
    bleed: 0.22,
    gloss: 0.24,
    metal: 1,
    thick: 0.15,
    wrap: true,
    foot: [0, 0.35, 0.18]
  })
  M.vent = patch(
    make({
      coat: [0.075, 0.066, 0.05],
      pale: [0.12, 0.105, 0.08],
      loss: 0.08,
      older: 0.2,
      size: 0.5,
      gloss: 0.5,
      thick: 0.4,
      foot: [0, 0.3, 0.15]
    }),
    'holes',
    s => {
      s.fragmentShader = s.fragmentShader.replace(
        'diffuseColor.rgb=col*cave;',
        `{vec2 h=q0/.0125;h.x+=.5*mod(floor(h.y),2.);float o=length(fract(h)-.5),b=smoothstep(.40,.26,o);float px=fw/.0125;
       float in_=step(abs(q0.y-.19),.115);b=mix(b,.32,smoothstep(.35,.9,px))*in_;cave*=1.-.93*b;}
       diffuseColor.rgb=col*cave;`
      )
    }
  )

  M.seat = coated(A, 'fibreglass', {
    body: `
  vec2 q=wlQ;gx=dFdx(q);gy=dFdy(q);wallFrame();
  float fw=max(length(gx),length(gy)),id=floor(q.x/${SEAT.toFixed(4)}),far=length(wEye);
  vec2 p=vec2(q.x-(id+.5)*${SEAT.toFixed(4)},q.y-.475),s=q+vec2(id*3.17,wlAt.x>${'-8.85'}?.6:.0);
  float d=rbox(p,vec2(${(SEAT / 2 - 0.021).toFixed(4)},.392),.075),h=th(vec2(id*7.3+floor(wlAt.z*.12)*3.1,wlAt.x>-8.85?4.:9.));
  float soft_=max(fw,.0009),ins=smoothstep(soft_,-soft_,d);
  vec4 P=peelAt(s,.9),P2=peelAt(s*1.7+.3,1.),K=crackAt(s*1.7),S=streakAt(s*vec2(2.1,1.5)),W=textureGrad(steelMap,s*1.1,gx*1.1,gy*1.1),R=textureGrad(rustMap,s*1.6,gx*1.6,gy*1.6);
  vec3 tint=h<.55?vec3(.66,.170,.012):h<.86?vec3(.47,.050,.018):vec3(.60,.112,.014);
  tint*=.80+.40*th(vec2(id,2.));tint=mix(tint,vec3(dot(tint,vec3(.33)))*vec3(1.25,1.,.8),.03+.12*P.r);
  vec3 shell=vec3(.43,.385,.275)*(.80+.30*P2.r);
  col=mix(shell,tint*(.84+.30*P2.a),ins);
  float seam=exp(-abs(d+.002)*150.),near=exp(-abs(d)*34.);
  float pit=smoothstep(.20,.0,abs(q.y-.435))*(.55+.45*smoothstep(.16,.05,abs(p.x)));
  float back=smoothstep(.50,.62,q.y),lip=smoothstep(.10,.03,q.y);
  float run=clamp((S.r*1.3+.35*S.g)*back*(.35+.65*smoothstep(.55,.88,q.y)),0.,1.);
  float film=clamp(.16+.9*smoothstep(.40,.66,.6*P.r+.4*P2.g)*(1.-.4*back)+.30*near+.25*lip,0.,.9);
  float heap=clamp(1.55*pit*smoothstep(.30,.62,.5*P.g+.5*P2.r+.28*pit)-.25,0.,1.);
  float grit=smoothstep(.34,.62,R.a+.25*heap)*heap;
  float cut=smoothstep(.25,.7,W.b)*(1.-back*.4),craze=hair(K.b/1.7+(1.-smoothstep(.50,.62,P.r))*.02,fw);
  float chip=smoothstep(.875,.885,P2.r*.6+P.a*.4+.07*near*(1.-ins)+.10*lip*P2.g);
  col=mix(col,vec3(.40,.36,.27)*(.6+.6*K.a),chip*.85);
  col=mix(col,col*1.35+.02,cut*.30*(1.-heap));
  col=mix(col,vec3(.085,.068,.045)*(.7+.7*K.a),film*.38);
  col=mix(col,vec3(.060,.044,.028),run*.50);col=mix(col,vec3(.030,.024,.017),seam*.72);col=mix(col,vec3(.03,.022,.015),craze*.7);
  col=mix(col,mix(vec3(.060,.048,.033),vec3(.155,.128,.092),R.a)*(.6+.7*P2.a),heap*.88);
  vec4 g=grainAt(s*1.4);
  rr=mix(.17+.16*g.a+.10*cut,.52,film*.75);rr=mix(rr,.94,max(heap,.6*chip));rr=mix(rr,.60,run*.6);
  vec3 nr=textureGrad(rustN,s*1.6,gx*1.6,gy*1.6).xyz*2.-1.;
  nt=mix(vec3((g.xy*2.-1.)*.22,1.),vec3(nr.xy*1.5,1.),heap);
  diffuseColor.rgb=col;`
  })

  M.tatter = tatterPaint(A)
  M.hollow = std(0x070605, 1)
  M.lino = coated(A, 'lino', {
    head: `
  float driftIn(vec2 p){float a=abs(p.x+8.85);return smoothstep(.50,.95,a);}
  const float TL=.3048;
  vec3 tileAt(vec2 q){
    vec2 c=(q+vec2(8.85,0.))/TL,i=floor(c),f=fract(c);float h=th(i+3.),h2=th(i.yx*1.7+11.);
    vec4 K=crackAt(q*1.15+vec2(h,h2));
    float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*TL,bad=step(.52,h2),chunk=bad*step(K.g,.10+.34*(h2-.52));
    float corner=step(.68,h)*step(length((f-vec2(step(.5,h2),step(.8,h)))*TL)+.03*(peelAt(q,2.3).a-.5),.030+.09*fract(h*9.));
    float gone=max(max(step(.955,h),chunk),corner);
    float joint=smoothstep(.0034,.0006,e+.0022*(peelAt(q,5.).a-.5));
    return vec3(gone,joint,bad*(1.-gone));
  }
  float dropAt(vec2 q){vec3 t=tileAt(q);return .0032*t.x+.0012*t.y*(1.-t.x);}
  `,
    body: `
  vec2 q=wlAt.xz;gx=dFdx(q);gy=dFdy(q);wallFrame();
  float fw=max(length(gx),length(gy));
  vec4 P=peelAt(q,.37),P1=peelAt(q+.4,.93),P2=peelAt(q*1.0+.17,2.3),R=textureGrad(rustMap,q*1.25,gx*1.25,gy*1.25),R2=textureGrad(rustMap,q.yx*3.1,gx.yx*3.1,gy.yx*3.1),C=cementAt(q*1.6);
  vec2 cell=(q+vec2(8.85,0.))/TL,id=floor(cell);float h=th(id+3.),h2=th(id.yx*1.7+11.);
  vec3 tl=tileAt(q);float gone=tl.x;
  vec4 K=crackAt(q*1.15+vec2(h,h2));
  vec2 g2=mod(id.x+id.y,2.)>.5?q.yx:q;vec4 S=textureGrad(steelMap,g2*vec2(.9,.22)+h,gx*.9,gy*.9);
  float odd=mod(id.x+id.y,2.);
  vec3 base=mix(vec3(.215,.188,.132),vec3(.098,.105,.078),odd)*(.80+.40*h);
  base*=.74+.52*S.r;base=mix(base,base*1.55+.012,smoothstep(.52,.70,S.r)*.35);
  float lane=smoothstep(.60,.15,abs(q.x+8.85+.10*sin(q.y*.8))),wear=smoothstep(.40,.64,P.r*.50+P1.g*.30+.20*lane+.10*(h2-.5));
  col=mix(base,mix(base*.72,vec3(.175,.150,.108),.55)*(.7+.6*C.a),wear*.72);
  float crack=tl.z*max(hair(K.b/1.15,fw),.6*hair(K.r/1.15,fw));
  float ridge=.5+.5*sin((q.x*.8+q.y*.6+.006*sin(q.y*40.+q.x*31.))*520.);ridge=mix(ridge,.5,smoothstep(.0025,.006,fw));
  vec3 glue=mix(vec3(.020,.015,.010),vec3(.078,.060,.040),.45*ridge+.55*R.a)*(.7+.6*P2.a);
  col=mix(col,glue,gone);
  col*=1.-.82*max(tl.y*(1.-gone),crack);
  float e=max(.0012,fw*.8),h0=dropAt(q);
  lean=vec2(dropAt(q+vec2(e,0.))-h0,dropAt(q+vec2(0.,e))-h0)/e;lean=clamp(lean,-1.2,1.2)*smoothstep(.010,.003,fw);
  float side=driftIn(q),dirt=smoothstep(.30,.62,.42*P.g+.34*P1.r+.24*R.a+.44*side-.16*lane+.10*gone);
  float grit=smoothstep(.40,.66,R2.a+.35*dirt-.12)*dirt;
  vec3 silt=mix(vec3(.052,.040,.026),vec3(.150,.120,.082),R.a*.6+.4*P2.a)*(.72+.5*R2.a);
  col=mix(col,silt,dirt*.80);col=mix(col,vec3(.19,.17,.135)*(.5+R2.a),step(.72,R2.a)*grit*.6);
  col=mix(col,vec3(.030,.024,.017),smoothstep(.48,.72,P1.g*.6+P.a*.4)*.55);
  float scuff=smoothstep(.55,.9,textureGrad(steelMap,q*.7,gx*.7,gy*.7).b)*(1.-dirt)*(1.-gone);col=mix(col,vec3(.014,.013,.011),scuff*.55);
  rr=mix(mix(.26,.62,wear),.95,max(dirt*.9,gone));
  vec3 n1=textureGrad(rustN,q*1.25,gx*1.25,gy*1.25).xyz*2.-1.,n2=textureGrad(rustN,q.yx*3.1,gx.yx*3.1,gy.yx*3.1).xyz*2.-1.;
  nt=vec3((n1.xy*1.1+n2.yx*.9)*max(dirt,.8*gone)+(grainAt(q).xy*2.-1.)*.12+(vec2(h,h2)-.5)*.030*(1.-gone),1.);
  diffuseColor.rgb=col;`
  })
  M.lino.userData.noShadow = true

  M.print = coated(A, 'print', {
    settings: { map: prints(), side: T.DoubleSide },
    body: `
  vec2 q=vec2(wlAt.z,wlAt.y);gx=dFdx(q);gy=dFdy(q);wallFrame();
  float fw=max(length(gx),length(gy));
  vec4 P=peelAt(q,.9),P2=peelAt(q+.3,2.1),S=streakAt(q*1.7),K=crackAt(q*1.6);
  col=texture2D(map,vMapUv).rgb;float l=dot(col,vec3(.3,.6,.1));
  col=mix(col,vec3(l)*vec3(1.08,.98,.80),.22)*(.86+.34*P2.r);
  float torn=smoothstep(.640,.647,P.r*.6+P2.a*.4),film=clamp(.05+.40*smoothstep(.48,.80,P.g*.6+P2.r*.4)+.5*S.r,0.,.8);
  col=mix(col,vec3(.105,.090,.064)*(.6+.8*K.a),torn);
  col=mix(col,vec3(.075,.060,.040),film*.70);col=mix(col,vec3(.05,.03,.016),S.r*.5);
  col*=1.-.6*hair(K.b/1.6+(1.-smoothstep(.46,.6,P.r))*.02,fw);
  rr=mix(.16+.35*film,.86,torn);nt=vec3((grainAt(q).xy*2.-1.)*.35,1.);
  diffuseColor.rgb=col;`
  })

  M.shard = coated(A, 'old-glass', {
    settings: { transparent: true, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.5 },
    head: 'varying vec4 gPane;',
    body: `
  vec2 q=gPane.xy;gx=dFdx(q);gy=dFdy(q);wallFrame();
  float fw=max(length(gx),length(gy)),id=gPane.z,cutE=gPane.w;vec2 s=q+vec2(id*1.37,id*.61);
  vec4 P=peelAt(s,.8),P2=peelAt(s+.4,2.2),S=streakAt(s*1.5),S2=streakAt(s*2.4+.3),K=crackAt(s*1.15+id*.17);
  float seat=wlAt.x<-9.8?1.:0.;
  float rim=max(smoothstep(.10,.0,.5-abs(q.x)),smoothstep(.12,.0,q.y+.24));
  vec4 G1=grainAt(s*1.1),G2=grainAt(s*3.7);float low=smoothstep(.12,-.42,q.y),speck=.5*G1.a+.5*G2.a;
  float film=clamp(.02+.10*seat+.18*low+.50*rim*(.3+P2.r)+.34*(P.r*.6+P2.r*.4-.46)+.30*S2.g+.30*S.r-.30*S.b,.012,1.);
  film=clamp(film*(.45+1.1*speck)+.10*smoothstep(.62,.80,speck),0.,1.);
  float some=step(.62,fract(id*.377+.21));float crack=some*max(.55*hair(K.r,fw),.30*hair(K.b/1.15+.0004,fw));
  float wipe=smoothstep(.02,.0,abs(P2.a-.5))*.12;
  col=mix(vec3(.030,.040,.034),mix(vec3(.050,.045,.032),vec3(.110,.098,.074),P2.r),smoothstep(.05,.7,film));
  col=mix(col,vec3(.52,.62,.57),crack*.85);
  float chipE=smoothstep(.42,.72,.5*P2.a+.5*G2.a);cutE*=.25+.75*chipE;col=mix(col,vec3(.075,.125,.104)*(.5+.9*P2.a),cutE);
  diffuseColor.a=clamp(mix(.035,.60,smoothstep(.02,1.05,film))+wipe*.6+.75*crack+.50*cutE,0.,.97);
  rr=mix(.045,.58,smoothstep(.10,.85,film));rr=mix(rr,.42,cutE);
  nt=vec3((grainAt(s).xy*2.-1.)*.10,1.);
  diffuseColor.rgb=col;`
  })
  patch(M.shard, 'pane', s => {
    s.vertexShader =
      'attribute vec4 pane;varying vec4 gPane;\n'
      + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ngPane=pane;')
  })
}
