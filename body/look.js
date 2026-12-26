import * as T from 'three'
import { W, H, K, KH, KA } from './skin.js'
import { camGLSL } from '../engine/camcorder.js'
import { FARM } from './pose.js'

const KIND = {
  canvas: 0,
  rubber: 1,
  lace: 2,
  metal: 3,
  hole: 4,
  patch: 5,
  skin: 6,
  nail: 7,
  cotton: 8,
  denim: 9,
  leather: 10,
  steel: 11,
  badge: 12,
  loop: 13,
  strap: 15,
  dial: 16
}

const armBendGLSL = `uniform mat4 uFarm;uniform vec4 uHinge,uArm,uWrist;
   vec3 spin(vec3 p,vec3 k,float a){float c=cos(a),s=sin(a);return p*c+cross(k,p)*s+k*dot(k,p)*(1.-c);}
   float ramp(float x){x=clamp(x,0.,1.);return mix(x,x*x*(3.-2.*x),.75);}
   vec3 armShape(vec3 p,vec3 n){
    float a=uHinge.w,b=min(a/1.6,1.3),u=p.y+258.,f=smoothstep(10.,-26.,p.z),r=smoothstep(2.,26.,p.z);
    p+=n*(b*f*(2.4*exp(-pow((u-56.)/36.,2.))+2.2*exp(-pow((u+66.)/38.,2.)))
     +uArm.w*(1.5*f*exp(-pow((u-72.)/50.,2.))+1.3*r*exp(-pow((u-70.)/44.,2.))));
    p.z+=b*r*3.6*exp(-pow((u+4.)/17.,2.)-pow((p.x+5.)/16.,2.));return p;}
   vec3 crease(vec3 q,vec4 k,vec3 way,float w,float u,vec4 fit){
    vec3 v=cross(k.xyz,way),t=spin(v,k.xyz,k.w),h=spin(q,k.xyz,k.w*w);
    float d=dot(q,v),x=dot(h,v),y=dot(h,t),c=cos(k.w*.5),e=min(fit.x*(1.-c*c),fit.x*.42)+1e-5,m=max(e-abs(x-y),0.)/e;
    return h+normalize(v+t)*(d-min(x,y)+m*m*e*.25)/c*mix(.32,fit.w*(1.-.55*exp(-u*u/fit.y)),smoothstep(-fit.z,fit.z,d));}
   vec3 armBend(vec3 p,vec3 n){
    float g=clamp((-30.-p.y)/206.,0.,1.),u=p.y+258.,c=smoothstep(-34.,34.,p.z);g=1.-mix(g,g*g*(3.-2.*g),.35);p=armShape(p,n);
    vec3 q=spin(vec3(-uArm.x*p.x,-p.y,p.z)*.001,vec3(0.,1.,0.),uArm.y*g);
    if(p.y>-37.)q=crease(q,uWrist,vec3(0.,-1.,0.),ramp((p.y+37.)/59.),p.y+7.,vec4(.018,400.,.005,.42));
    q.y-=${FARM};
    q=crease(q,uHinge,vec3(0.,1.,0.),1.-ramp((p.y-mix(-318.,-312.,c))/mix(120.,88.,c)),u,vec4(.030,700.,.004,1.));
    return (uFarm*vec4(q,1.)).xyz;}`

const armSkinGLSL = ` if(armW>0.){vec3 m=normalize(vec3(-normal.z,-normal.y,-uArm.x*normal.x)),a=normalize(abs(m.y)<.9?cross(m,vec3(0.,1.,0.)):cross(m,vec3(1.,0.,0.))),b=cross(m,a);
  armAt=armBend(aAt,m);armN=normalize(cross(armBend(aAt+a*.8,m)-armAt,armBend(aAt+b*.8,m)-armAt))*uArm.x;
  vFold=min(uArm.z,1.3)*smoothstep(4.,-24.,aAt.z)*exp(-pow((aAt.y+257.)/8.,2.));}`

const vertexTop = `
attribute float aKind;attribute vec4 aMark;attribute vec3 aAt;
varying vec3 vAt,vBn;varying vec4 vMark;flat varying int vKind;
#if PART==1||PART==2
uniform highp sampler2DArray uFold,uFoldN;uniform int uLayer[12];uniform float uShare[12];
#endif
`

const paint = `
varying vec3 vAt,vBn;varying vec4 vMark;flat varying int vKind;
float bh11(float p){p=fract(p*.1031);p*=p+33.33;return fract(p*(p+p));}
float bh21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float bh31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float bn2(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(bh21(i),bh21(i+vec2(1,0)),f.x),mix(bh21(i+vec2(0,1)),bh21(i+1.),f.x),f.y);}
float bn(vec3 p){vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(mix(bh31(i),bh31(i+vec3(1,0,0)),f.x),mix(bh31(i+vec3(0,1,0)),bh31(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh31(i+vec3(0,0,1)),bh31(i+vec3(1,0,1)),f.x),mix(bh31(i+vec3(0,1,1)),bh31(i+1.),f.x),f.y),f.z);}
float bf(vec3 p){return bn(p)*.52+bn(p*2.03+7.1)*.28+bn(p*4.1+3.7)*.20;}
vec2 bcell(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(bh21(i+g),bh21(i+g+57.3));float d=dot(g+o-f,g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(vec2(a,b));}
float bsee(float px,float size){return 1.-smoothstep(.17,.42,px/size);}
float bfine(float px,float size){return 1.-smoothstep(.07,.17,px/size);}
struct Look{vec3 c,g;float r,m,h,soft,skin,ao;}; 
#if PART==0
uniform sampler2D uRelief,uColour;varying vec4 vHand,vOwn;varying vec2 vMix;varying float vFold;
void take(vec2 uv,float w,vec2 dx,vec2 dy,float k,vec3 R1,vec3 R2,float det,inout Look L){
 if(w<.004)return;vec4 a=textureGrad(uRelief,uv,dx,dy);vec3 c=textureGrad(uColour,uv,dx,dy).rgb;L.c+=w*c*c;L.r+=w*a.a;L.ao+=w*a.b;
 vec2 s=(a.rg-.5)*3.,mm=vec2(${W}.,${H}.)/k,x=dx*mm,y=dy*mm;L.g+=w*.001*(s.x*(x.x*R1+y.x*R2)+s.y*(x.y*R1+y.y*R2))/det;}
#endif
#if PART==1||PART==2
varying float vWork;
#endif
#if PART>0
uniform sampler2D uThread,uKnit,uCrease;vec3 R1,R2;float det;
void tilt(vec2 s,vec2 dx,vec2 dy,inout Look L){L.g+=(s.x*(dx.x*R1+dy.x*R2)+s.y*(dx.y*R1+dy.y*R2))/det;}
vec2 slopeOf(vec4 t){return (t.rg-.5)*3.;}
float loop1(vec2 q,float len,float r){float x=(fract(q.x/len)-.5)*len,e=max(abs(x)-(len*.40-r*.5),0.),d=(q.y*q.y+e*e)/(r*r);return sqrt(max(0.,1.-d))*(1.+.16*sin((x*.9+q.y*1.5)*4.4/r))*(1.-.30*smoothstep(.2,1.,abs(x)/(len*.42)));}
void sew(vec2 q,vec2 dx,vec2 dy,float px,float len,float r,vec3 tint,inout vec3 c,inout Look L){
 if(abs(q.y)>4.)return;float e=.06,h=loop1(q,len,r),sink=.36*exp(-q.y*q.y/1.7),see=1.-smoothstep(.5,1.6,px/r);
 vec2 s=vec2(loop1(q+vec2(e,0.),len,r)-loop1(q-vec2(e,0.),len,r),loop1(q+vec2(0.,e),len,r)-loop1(q-vec2(0.,e),len,r))*r*.75/(2.*e);
 float on=smoothstep(.02,.30,h),soft=1.-smoothstep(r*.8-px*.5,r*.8+px*.6,abs(q.y));soft*=smoothstep(.10-px/len,.10+px/len,.5-abs(fract(q.x/len)-.5));on=mix(soft*min(1.,r*1.7/px),on,see);
 c*=1.-.42*exp(-q.y*q.y/1.1)*(1.-on);c=mix(c,tint*(.55+.60*h*see+.35*(1.-see)),on);L.r=mix(L.r,.66,on);
 tilt((mix(vec2(0.),clamp(s,-1.6,1.6),on)+vec2(0.,sink*2.*q.y/1.7*(1.-on)))*see,dx*.001,dy*.001,L);}
#endif
#if PART==6
uniform float uRec;vec3 camGlow=vec3(0.),camA,camB,camX,camY,camN,camL;float camGlass=0.;
${camGLSL}
#endif
void main_look(out Look L){
 vec3 p=vAt,n=normalize(vBn);float px=max(length(dFdx(vAt)),length(dFdy(vAt)))*(vKind==8||vKind==9?1000.:1.);
 L.c=vec3(.5);L.r=.8;L.m=0.;L.h=0.;L.soft=0.;L.skin=0.;L.g=vec3(0.);L.ao=1.;
#if PART==0
 vec3 N=normalize(vNormal),dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),R1=cross(dy,N),R2=cross(N,dx);float det=dot(dx,R1);det=abs(det)<1e-14?1e-14:det;
 vec2 hx=dFdx(vHand.xy),hy=dFdy(vHand.xy),ix=dFdx(vHand.zw),iy=dFdy(vHand.zw),ox=dFdx(vOwn.xy),oy=dFdy(vOwn.xy),qx=dFdx(vOwn.zw),qy=dFdy(vOwn.zw);
 if(vKind==${KIND.skin}){
  L.skin=1.;L.c=vec3(0.);L.r=0.;L.ao=0.;float b=clamp(vMix.x,0.,1.),f=clamp(vMix.y,0.,1.),k=vAt.y<10.?${KA}:${K}.;
  take(vHand.xy,(1.-b)*(1.-f),hx,hy,${KH},R1,R2,det,L);take(vHand.zw,(1.-b)*f,ix,iy,${KH},R1,R2,det,L);
  take(vOwn.xy,b*(1.-f),ox,oy,k,R1,R2,det,L);take(vOwn.zw,b*f,qx,qy,k,R1,R2,det,L);
  L.c*=mix(vec3(1.),vec3(.99,.95,.935),min(vFold,1.));L.r=mix(L.r,L.r+.13,smoothstep(-6.,-50.,vAt.y));
 }else{
  float s=vMark.x,t=vMark.y,e=abs(s),g=bf(p*.35),cut=t+.055*s*s;
  vec3 c=mix(vec3(.500,.268,.205),vec3(.560,.325,.255),g);
  c=mix(c,vec3(.560,.365,.250),.70*smoothstep(.45,.88,cut));
  c=mix(c,vec3(.640,.500,.430),(vMark.z>.5?.80:.52)*(1.-smoothstep(vMark.z>.5?.21:.13,vMark.z>.5?.27:.20,t+(vMark.z>.5?.16:.24)*s*s+.03*g)));
  float band=smoothstep(.905,.925,cut+.010*sin(s*7.+p.x)+.006*sin(s*19.));c=mix(c,vec3(.455,.235,.160),.40*smoothstep(.86,.90,cut)*(1.-band));c=mix(c,vec3(.585,.505,.385),.85*band);
  c=mix(c,vec3(.36,.26,.18),.35*band*smoothstep(.55,.95,e)+.30*smoothstep(1.0,1.02,t));
  c*=1.-.42*smoothstep(.80,.98,e)-.40*(1.-smoothstep(.02,.10,t));
  L.c=c;L.r=.29+.12*g+.18*band+.25*(1.-smoothstep(.02,.09,t));L.ao=1.-.35*smoothstep(.82,1.,e);L.skin=.45;
  float ridge=sin(s*31.+2.*bn(p*.6))+.6*sin(s*67.+p.y*.2)+.5*sin(s*113.+p.x);c*=1.+.014*ridge;L.c=c*(1.-.10*smoothstep(.62,.8,bf(p*1.7+9.)));L.h=(.0085*ridge+.05*(bf(vec3(p.xy*.22,1.))-.5))*bfine(px,.45);
 }
#else
 vec3 N=normalize(vNormal),Dx=dFdx(-vViewPosition),Dy=dFdy(-vViewPosition);R1=cross(Dy,N);R2=cross(N,Dx);det=dot(Dx,R1);det=abs(det)<1e-14?1e-14:det;
#endif
#if PART==1
 {
  float hem=vMark.x,neck=vMark.y,set=vMark2.x*1000.,roll=vMark2.y;vec2 uv=vMark.zw,ux=dFdx(uv),uy=dFdy(uv),a=uv*1000.;
  float big=bf(p*7.),mid=bf(p*34.),rib=1.-smoothstep(.0206,.0212,neck);
  vec4 th=texture(uThread,uv/.015),cr=texture(uCrease,uv/.46);
  vec3 c=mix(vec3(.128,.126,.121),vec3(.186,.183,.175),big);c*=.92+.16*mid;
  c=mix(c,vec3(.25,.245,.232),.24*smoothstep(.45,.75,bf(p*13.+4.))+.10*smoothstep(.45,.80,cr.a));
  float yarn=bn2(vec2(floor(a.y/.75)*1.7,a.x*.035));c*=1.+.13*(yarn-.5)*bsee(px,.75);
  {float m1=bn2(vec2(a.x*.55+3.*bn2(a*.3),a.y*2.6)),m2=bn2(vec2(a.x*.21+7.,a.y*1.1+4.*bn2(a*.13)));c*=mix(1.,.84+.26*smoothstep(.22,.62,m1),bsee(px,1.4))*(.94+.12*m2);}
  float s=bsee(px,.95);c*=mix(1.,.46+.98*th.a,s);tilt(slopeOf(th)*(1.-rib)*mix(.12,.95,s),ux,uy,L);
  tilt(slopeOf(cr)*(.16+.30*vWork),ux,uy,L);
  c+=.035*vec3(1.,.98,.94)*smoothstep(.80,.97,bn2(a*vec2(5.,1.1)+9.*bn2(a*.5)))*bsee(px,.5);
  if(neck<.022){float ang=atan(p.x,-p.z)*81.,w=6.283/2.2,q=ang*w;vec2 k=vec2(cos(q)*.30*w*rib,0.);tilt(k*bfine(px,1.6),vec2(dFdx(ang),0.)*.001,vec2(dFdy(ang),0.)*.001,L);c*=mix(1.,.66+.40*(.5+.5*sin(q)),rib*bsee(px,2.2));}
  c*=1.-.50*exp(-pow((neck-.0213)/.0007,2.));
  vec3 dye=vec3(.175,.172,.165);
  c=mix(c,vec3(.105,.088,.066),.34*smoothstep(.56,.82,bf(p*9.+2.)+.18*smoothstep(.03,.0,hem)));vec2 qx,qy;
  if(hem<.030){vec2 q=vec2(a.x,(hem-.0186)*1000.);qx=dFdx(q);qy=dFdy(q);float pull=sin(a.x*1.9+3.*bn2(vec2(a.x*.14,1.)));tilt(vec2(.16*pull*exp(-pow((q.y+1.)/6.,2.)),0.),ux,uy,L);
   sew(q-vec2(0.,1.6),qx,qy,px,2.7,.36,dye,c,L);sew(q+vec2(1.1,1.6),qx,qy,px,2.7,.36,dye,c,L);c*=1.-.16*smoothstep(.0212,.0216,hem)*(1.-smoothstep(.0216,.026,hem));}
  if(abs(set)<14.){float k=exp(-set*set/.9);c*=1.-.36*k;vec2 d=vec2(set,0.);tilt(vec2(-.75*exp(-pow((set+3.2)/2.6,2.))*sign(set+3.2)*smoothstep(0.,1.2,abs(set+3.2))+.9*set*k,0.),dFdx(d)*.001,dFdy(d)*.001,L);
   vec2 q=vec2(a.y*.8+a.x*.4,set+5.);sew(q,dFdx(q),dFdy(q),px,2.7,.34,dye,c,L);}
  if(roll>.05)c*=roll>1.?.62:1.04;if(!gl_FrontFacing)c*=.80;
  L.c=c;L.r=.88;L.soft=.60;L.ao=(.62+.55*th.a*s+.27*(1.-s))*(.90+.18*cr.a);
 }
#elif PART==2
 {
  float side=vMark.x*1000.,inner=vMark.y*1000.,hem=p.y-.054,front=vMark.w,roll=vMark2.y;vec2 uv=vec2(vMark.z,p.y),ux=dFdx(uv),uy=dFdy(uv),a=uv*1000.;
  vec4 th=texture(uThread,uv/.024),cr=texture(uCrease,uv/.26+.2),cs=texture(uCrease,uv.yx/.15);float s=.45*bsee(px,1.0)+.55*(1.-smoothstep(.20,.95,px/1.10));
  float slub=mix(.5,bn2(a*vec2(2.,.030)),bsee(px,.8))*.40+mix(.5,bn2(a*vec2(.93,.055)+9.),bsee(px,1.6))*.30+mix(.5,bn2(a*vec2(.31,.012)+4.),bsee(px,5.))*.30,big=bf(p*9.),mid=bf(p*42.);
  float wear=.36+.32*(big-.5);
  wear+=.30*front*smoothstep(.42,.58,p.y)*(1.-smoothstep(.70,.86,p.y))+.20*front*exp(-pow((p.y-.475)/.070,2.));
  wear+=.12*(1.-front)*smoothstep(.62,.80,p.y)-.10*(1.-smoothstep(.10,.34,p.y));
  {float ax=abs(p.x)-.015,y=p.y-.795-ax*.34+.010*(bn(p*24.)-.5),w=sin(y*6.283/.0290+1.2*bn(p*13.));wear+=.44*front*(smoothstep(.0,1.,w)-.25)*smoothstep(.0,.03,ax)*(1.-smoothstep(.09,.15,ax))*smoothstep(-.10,-.03,y)*(1.-smoothstep(.05,.09,y));}
  float as=abs(side+4.),ai=abs(inner),so=1.-smoothstep(5.,13.,as),si=1.-smoothstep(4.,12.,ai),sh=1.-smoothstep(12.8,14.4,hem*1000.),mid_=1.-smoothstep(3.,9.,abs(p.x*1000.-4.));if(p.y<.79||front<.5)mid_=0.;
  float pk=smoothstep(.30,.72,bn2(vec2(a.y*.155+side*.05,3.)))*.75+.25*bn2(vec2(a.y*.40,8.)),pi_=smoothstep(.30,.72,bn2(vec2(a.y*.16+inner*.05,13.))),ph=.7*smoothstep(.28,.74,bn2(vec2(a.x*.19+hem*1000.*.17,21.)))+.3*bn2(vec2(a.x*.47+hem*1000.*.2,5.));
  wear+=.32*so*(pk-.38)+.30*si*(pi_-.40)+.30*sh*(ph-.30)+.30*exp(-pow((side+9.2)/1.1,2.))+.22*exp(-pow(side/1.0,2.))+.34*exp(-pow((hem*1000.-13.6)/1.1,2.));
  if(roll>.05&&roll<1.)wear+=.50;wear+=.34*(1.-smoothstep(0.,.0035,abs(hem)));
  wear=clamp(wear+.20*(mid-.5)+.36*(slub-.5)+.15*(cr.a-.45),0.,1.);
  vec3 dark=vec3(.0075,.0078,.0088),pale=vec3(.105,.108,.112),core=vec3(.15,.150,.148);
  float crown=mix(.5,th.a,s),W=clamp(wear*wear*.92+.05+(crown-.5)*.55*(.25+wear),0.,1.);
  vec3 warp=mix(dark,pale,W)*(1.+.55*(slub-.5)),weft=mix(core*.62,core,crown)*mix(vec3(.50,.58,.72),vec3(1.),wear*.7);
  float over=mix(.80,th.b,s),flip_=roll>1.||(!gl_FrontFacing&&roll<.05&&hem<.075)?1.:0.;
  vec3 c=mix(weft,warp,mix(over,.30*over,flip_));c*=mix(1.,.50+.92*crown,s);
  tilt(slopeOf(th)*mix(.12,.92,bsee(px,.95)),ux,uy,L);tilt(slopeOf(cr)*(.85+1.4*vWork),ux,uy,L);tilt(slopeOf(cs).yx*(.40+.9*vWork),ux,uy,L);
  c+=.075*smoothstep(.84,.97,bn2(a*vec2(1.2,5.)+7.*bn2(a*.6)))*bsee(px,.6);
  L.h=.75*so*(.45+.55*pk)+.75*si*(.45+.55*pi_)+.62*sh*(.25+.75*ph)+.6*mid_;
  c*=1.-.60*exp(-pow((side+9.9)/.55,2.))-.50*exp(-pow((side-.3)/.5,2.))-.45*exp(-pow((hem*1000.-14.5)/.6,2.));
  vec3 gold=vec3(.050,.048,.046)*(.86+.28*mid);vec2 q,qx,qy;
  if(hem<.018&&roll<.05){q=vec2(a.x,hem*1000.-11.2);sew(q,dFdx(q),dFdy(q),px,3.5,.58,gold,c,L);}
  if(as<9.){q=vec2(a.y,side+1.8);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,3.4,.54,gold,c,L);q+=vec2(1.3,5.6);sew(q,qx,qy,px,3.4,.54,gold,c,L);}
  if(ai<9.){q=vec2(a.y,inner-3.);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,3.4,.54,gold,c,L);q+=vec2(1.7,6.);sew(q,qx,qy,px,3.4,.54,gold,c,L);}
  if(mid_>.01&&(p.z>0.||p.y<.838)){q=vec2(a.y,p.x*1000.-2.);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,3.4,.54,gold,c,L);q-=vec2(1.1,6.);sew(q,qx,qy,px,3.4,.54,gold,c,L);}
  if(p.y>.826&&p.z<.03){ 
   float S=vMark.z*sign(p.x)+.1312,wb=(p.y-.9765)*1000.;
   if(abs(p.x)<.07&&wb<1.){vec2 f=vec2(-p.x,p.y-.880)*1000.;float d=(f.y>0.?f.x:length(f))-35.,l=f.y>0.?f.y:-35.*atan(-f.y,max(f.x,.01));if(f.x>-1.){q=vec2(l,d);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,3.4,.54,gold,c,L);q-=vec2(1.2,-6.);sew(q,qx,qy,px,3.4,.54,gold,c,L);}
    float lap=f.x+3.;if(f.y>-34.){c*=1.-.62*exp(-pow((lap+.5)/.7,2.));c=mix(c,pale*1.3,.34*exp(-pow((lap-.9)/.8,2.)));L.h+=1.1*smoothstep(-.6,.6,lap)*(1.-smoothstep(36.,46.,d+35.))*smoothstep(-34.,-28.,f.y);}}
   {vec2 e=vec2((.274-S)/.146,(.9765-p.y)/.080);float E=length(e),g=length(vec2(e.x/.146,e.y/.080)),d=(E-1.)*E/max(g,1.)*1000.,l=atan(e.y,e.x)*112.;
    if(E<1.6&&wb<0.){c*=1.-.70*exp(-pow((d+.7)/.8,2.))-.16*smoothstep(0.,-3.,d);c=mix(c,pale*1.35,.40*exp(-pow((d-.6)/.8,2.)));L.h+=1.2*smoothstep(-.7,.7,d)*(1.-smoothstep(10.,24.,d));q=vec2(l,d-3.);qx=dFdx(q);qy=dFdy(q);if(abs(d)<14.){sew(q,qx,qy,px,3.4,.54,gold,c,L);q-=vec2(1.,6.);sew(q,qx,qy,px,3.4,.54,gold,c,L);}}}
   if(wb>-3.){c*=1.-.55*exp(-pow((wb+.3)/.7,2.));L.h+=1.3*smoothstep(-.6,.6,wb);q=vec2(a.x,wb-2.6);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,3.4,.54,gold,c,L);q.y-=33.;sew(q,qx,qy,px,3.4,.54,gold,c,L);}
   for(int i=0;i<2;i++){vec2 r=(vec2(S,p.y)-(i==0?vec2(.1345,.9695):vec2(.2600,.9020)))*1000.;float d=length(r);if(d<6.){float k=1.-smoothstep(4.1,4.1+max(px,.12),d);c=mix(c*(1.-.5*(1.-smoothstep(4.1,5.6,d))),mix(vec3(.62,.30,.16),vec3(.20,.13,.09),smoothstep(.45,.8,mid+.3*smoothstep(2.6,3.4,d))),k);L.m=mix(L.m,.95,k);L.r=mix(max(L.r,.86),.36+.2*mid,k);L.h+=k*(.9-.5*smoothstep(1.6,2.4,d)+.35*smoothstep(2.4,3.,d));L.g*=1.-k;}}
  }
  float dust=(1.-smoothstep(.0,.20,hem))*smoothstep(.30,.75,bf(p*21.+2.)+.25*(1.-smoothstep(0.,.05,hem)));c=mix(c,vec3(.23,.180,.125),.26*dust*(.5+.8*crown));
  if(p.y>.886&&atan(abs(p.x),-p.z)>1.36)discard;
  L.c=c;L.r=L.m>.5?L.r:max(L.r,.86);L.soft=.22*(1.-L.m);L.ao=mix(.58+.60*crown,1.,L.m)*(.90+.18*cr.a)*(1.-.30*exp(-pow((side+9.9)/1.2,2.)));
 }
#elif PART==4
 {
  float g1=bf(p*.045),g2=bf(p*.16+4.);
  if(vKind==${KIND.leather}){
   vec2 a=vMark.xy;vec2 u=a*.95;vec2 b=bcell(u+.35*vec2(bn2(u*.7),bn2(u*.7+7.)));float see=bsee(px,1.);float peb=smoothstep(.02,.34,b.y-b.x);bool clip_=vMark.z>1.5;
   float e=clip_?min(vMark.w,42.):18.-abs(a.y),worn=smoothstep(3.2,.6,e)*(.45+.75*g2)+.35*smoothstep(.55,.80,bf(p*.028+9.));
   vec3 c=mix(vec3(.105,.043,.018),vec3(.185,.083,.036),g1*1.1);c=mix(c,vec3(.29,.155,.075),.55*clamp(worn,0.,1.));c*=mix(.93,.72+.32*peb,see);
   float bend=clip_?0.:smoothstep(.62,.95,bn2(vec2(a.x*.42,a.y*.025+3.)))*smoothstep(.35,.7,g2);c=mix(c,vec3(.045,.018,.009),.40*bend);L.h=(.10*peb*see-.16*bend)*.8-.35*exp(-pow((e-3.4)/.45,2.));
   c*=1.-.45*exp(-pow((e-3.4)/.5,2.))-.55*(1.-smoothstep(.0,.9,e))*(vMark.z>.5?1.:0.);
   L.c=c;L.r=mix(.50,.36,smoothstep(.3,.8,g1))+.10*worn+.08*(1.-peb)*see;L.soft=.05;
   vec2 q=vec2(clip_?atan(a.y,a.x)*36.:a.x,e-5.4),qx=dFdx(q),qy=dFdy(q);if(vMark.z>.5&&vMark.w<90.&&abs(qx.x)+abs(qy.x)<30.)sew(q,qx,qy,px,3.0,.42,vec3(.40,.27,.14)*(.8+.4*g2),c,L);
   if(vMark.w>=1.&&vMark.w<90.&&!clip_){float k=vMark.w-1.,h=abs(mod(k-14.,25.)-12.5)-12.5;h=length(vec2(12.5-abs(mod(k-24.,25.)-12.5),a.y));h=length(vec2(abs(mod(k-24.+12.5,25.)-12.5),a.y));if(k>14.){float o=1.-smoothstep(2.4,2.4+max(px,.1),h);c=mix(c*(1.-.4*(1.-smoothstep(2.4,3.6,h))),vec3(.010,.006,.004),o);L.h-=1.2*o;}}
   L.c=c;
  }else if(vKind==${KIND.steel}){
   float line=bn2(vec2(vMark.x*.25,vMark.y*7.)),sc=smoothstep(.72,.95,bn2(p.xy*vec2(.55,2.8)+p.z));L.m=1.;L.c=mix(vec3(.34,.335,.325),vec3(.22,.21,.195),.55*g2);L.c=mix(L.c,vec3(.16,.12,.085),.45*smoothstep(.62,.85,bf(p*.35+2.)));L.r=.34+.14*g2+.07*line*bsee(px,.2)-.05*sc;L.h=.010*line*bsee(px,.3);
  }else if(vKind==${KIND.strap}){
   vec2 a=vMark.xy;float see=bsee(px,1.),e=vMark.z-abs(a.y),g=bf(vec3(a*.5,1.));vec2 b=bcell(a*1.25);float peb=smoothstep(.02,.34,b.y-b.x);
   vec3 c=mix(vec3(.020,.013,.009),vec3(.052,.033,.021),g);c*=mix(.9,.7+.35*peb,see);c=mix(c,vec3(.075,.052,.034),.5*smoothstep(1.3,.1,e)*(.4+.8*g2));L.h=.08*peb*see-.25*exp(-pow((e-2.6)/.35,2.));L.r=.48+.12*g;L.soft=.05;
   vec2 q=vec2(a.x,e-2.0);if(vMark.w>.9)sew(q,dFdx(q),dFdy(q),px,2.4,.30,vec3(.30,.25,.18),c,L);L.c=c;
  }else if(vKind==${KIND.dial}){
   vec2 q=vMark.xy;float r=length(q),an=atan(q.x,q.y),aa=max(px,.05);vec3 c=vec3(.0065,.0068,.0072);
   float m=abs(mod(an+.05236,.10472)-.05236)*r,h=abs(mod(an+.2618,.5236)-.2618)*r,quarter=abs(mod(an+.7854,1.5708)-.7854)*r;
   float lum=(1.-smoothstep(.13,.13+aa,m))*step(14.2,r)*step(r,15.6);lum=max(lum,(1.-smoothstep(.55,.55+aa,h))*step(11.6,r)*step(r,14.8));lum=max(lum,(1.-smoothstep(.95,.95+aa,quarter))*step(10.2,r)*step(r,14.8));
   float H=1.196,M=1.780,S=3.6;
   vec2 u=vec2(dot(q,vec2(cos(H),-sin(H))),dot(q,vec2(sin(H),cos(H))));float hand=(1.-smoothstep(.75,.75+aa,abs(u.x)+.05*max(0.,u.y-5.)))*step(-2.,u.y)*step(u.y,8.6);
   u=vec2(dot(q,vec2(cos(M),-sin(M))),dot(q,vec2(sin(M),cos(M))));hand=max(hand,(1.-smoothstep(.55,.55+aa,abs(u.x)))*step(-2.5,u.y)*step(u.y,13.2));
   u=vec2(dot(q,vec2(cos(S),-sin(S))),dot(q,vec2(sin(S),cos(S))));float sec=(1.-smoothstep(.13,.13+aa,abs(u.x)))*step(-4.,u.y)*step(u.y,14.);
   c=mix(c,vec3(.42,.43,.36),clamp(lum,0.,1.));c=mix(c,vec3(.52,.51,.45),hand);c=mix(c,vec3(.55,.09,.03),sec);c=mix(c,vec3(.4),1.-smoothstep(1.1,1.1+aa,r));
   float scr=smoothstep(.86,.98,bn2(q*vec2(.5,4.)+3.))*.5;L.c=c;L.r=.36+.16*scr+.06*g1;L.m=0.;
  }else if(vKind==${KIND.badge}){
   vec2 uv=vMark.xy/84.+.5;vec2 z=vec2(1./1024.,0.);vec2 t=texture(uThread,uv).rg;float ink=vMark.z>1.5?0.:t.g;
   vec2 s=vMark.z>1.5?vec2(0.):vec2(texture(uThread,uv+z.xy).r-texture(uThread,uv-z.xy).r,texture(uThread,uv+z.yx).r-texture(uThread,uv-z.yx).r)*1.05/(2.*84./1024.);
   vec2 m=vMark.xy*.001;tilt(clamp(s,-1.4,1.4),dFdx(m),dFdy(m),L);
   float low=(1.-smoothstep(.30,.55,t.r)),tar=smoothstep(.45,.80,bf(p*.12+1.))*.5+.6*low,sc=smoothstep(.80,.97,bn2(vMark.xy*vec2(.7,3.6)+3.))+smoothstep(.82,.97,bn2(vMark.yx*vec2(.6,3.1)));
   L.c=mix(vec3(.86,.60,.255),vec3(.42,.245,.085),clamp(tar,0.,.9));L.m=1.;L.r=.17+.20*tar+.05*sc+.05*g2;
   L.c=mix(L.c,vec3(.006,.012,.045),ink);L.m=mix(L.m,0.,ink);L.r=mix(L.r,.12,ink);L.ao=1.-.35*low;
  }else{
   vec2 u=vMark.xy*.001;vec4 th=texture(uKnit,u/.024);float s=bsee(px,1.);tilt(slopeOf(th)*.9*s,dFdx(u),dFdy(u),L);float W=clamp(.34+.5*(g2-.4)+.40*smoothstep(4.2,5.6,abs(vMark.x))+.4*smoothstep(17.,20.5,vMark.y),0.,1.);
   vec3 c=mix(vec3(.15,.150,.148)*.7,mix(vec3(.0075,.0078,.0088),vec3(.105,.108,.112),W*W+.05),mix(.8,th.b,s));c*=mix(1.,.5+.9*th.a,s);vec2 q=vec2(vMark.y,abs(vMark.x)-3.4);if(vMark.z>.5)sew(q,dFdx(q),dFdy(q),px,3.4,.5,vec3(.47,.215,.055),c,L);
   float bar=smoothstep(1.7,1.2,abs(vMark.y+20.6));c=mix(c,vec3(.47,.215,.055)*(.5+.5*sin(vMark.x*7.)*bsee(px,.9)),bar*.8);L.c=c;L.r=.88;L.soft=.22;L.ao=.75+.3*th.a;
  }
 }
#elif PART==6
 {
  vec3 X=dFdx(-vViewPosition)*1000.,Y=dFdy(-vViewPosition)*1000.;camA=dFdx(vAt);camB=dFdy(vAt);camN=normalize(cross(X,Y));camX=X;camY=Y;camL=-normalize(cross(camA,camB));vec3 v=normalize(vViewPosition);if(dot(camN,v)<0.){camN=-camN;camL=-camL;}
  if(dot(camL,n)<0.)n=-n;
  float a=dot(X,X),b=dot(X,Y),c=dot(Y,Y),k=max(a*c-b*b,1e-12),e=dot(v,X),f=dot(v,Y);vec3 V=normalize((c*e-b*f)/k*camA+(a*f-b*e)/k*camB+dot(v,camN)*camL);
  CamLook q;camLook(vKind,p,n,vMark,px,V,uThread,uRec,q);L.c=q.c;L.r=q.r;L.m=q.m;L.h=q.h;L.ao=q.ao;camGlow=q.glow;camGlass=q.glass;
 }
#elif PART==3
 if(vKind==${KIND.canvas}||vKind==${KIND.rubber}){
  float dirt=bf(p*.035+3.),grime=bf(p*.13),scr=bn2(vec2(p.z*.16+p.x*.05,p.y*2.1+p.x*1.7+p.z*.3));
  vec3 white=mix(vec3(.560,.530,.450),vec3(.640,.615,.540),bf(p*.02));
  bool cap=vKind==${KIND.canvas}&&vMark.x>0.;
  if(vKind==${KIND.rubber}||cap){
   vec3 c=white;float t=cap?1.:vMark.x,H=cap?34.:vMark.y,y=t*H;
   if(!cap){
    float side=1.-smoothstep(.95,.975,t);
    float a1=(1.-smoothstep(.55,.85,abs(y-(H-6.2))))*side,a2=(1.-smoothstep(.35,.6,abs(y-(H-11.5))))*side*0.;
    float toe=smoothstep(158.,166.,p.z)*smoothstep(.10,.15,t)*(1.-smoothstep(.76,.80,t));
    if(toe>.01){vec2 q=vec2(atan(p.x+4.,p.z-128.)*92.,y),qx=dFdx(q),qy=dFdy(q);if(abs(qx.x)>40.)qx.x=0.;if(abs(qy.x)>40.)qy.x=0.;float mid_=smoothstep(.30,.32,t)*(1.-smoothstep(.58,.60,t)),see=bsee(px,1.9);
     vec2 r=vec2(q.x+q.y,q.x-q.y)*.36,f=fract(r)-.5,g=vec2(-sign(f.x)*step(.08,abs(f.x)),-sign(f.y)*step(.08,abs(f.y)))*step(max(abs(f.x),abs(f.y)),.46)*.62,d=vec2(g.x+g.y,g.x-g.y)*.6;float ry=q.y*6.283/2.5,hollow=mix(.5-.5*cos(ry),smoothstep(.38,.5,max(abs(f.x),abs(f.y))),mid_);
     tilt(mix(vec2(0.,-sin(ry)*.75),d,mid_)*toe*see,qx*.001,qy*.001,L);c=mix(c,vec3(.17,.145,.11),toe*see*hollow*(.25+.55*grime));c*=1.-.12*toe*(1.-see);}
    c=mix(c,vec3(.022),a1);L.h-=.12*a1;
    if(y<.6&&t<.03)c=vec3(.23,.115,.05);
   }
   float low=cap?0.:1.-smoothstep(0.,.75,t),front=smoothstep(110.,190.,p.z);
   float sc=smoothstep(.60,.95,scr)*smoothstep(.46,.70,grime)*.6;
   c=mix(c,vec3(.155,.128,.098),clamp(.08+low*.42*smoothstep(.25,.7,dirt)+.22*smoothstep(.50,.85,grime)*(cap?.5:1.)+sc*.42*(.35+.65*front),0.,.8));
   if(cap){float e=1.-smoothstep(0.,4.5,vMark.x);c=mix(c,vec3(.13,.105,.08),.50*(1.-smoothstep(0.,1.6,vMark.x))+.16*e);L.h+=.08*bn(p*.5)-.10*sc;
    float cr=1.-smoothstep(.0,.035,abs(bn2(p.xz*.16+8.+1.5*bn2(p.xz*.5))-.5));c*=1.-.16*cr*bsee(px,1.1)*smoothstep(.45,.7,grime);}
   else c=mix(c,vec3(.10,.08,.06),.7*smoothstep(.955,1.,t));
   L.c=c;L.r=.30+.30*grime+.14*sc;L.h+=.05*bf(p*.8);
  }else{
   float st=vMark.y,s=bsee(px,.68),w=smoothstep(.50,.74,abs(n.x));vec2 u1=p.xz*.001,u2=p.zy*.001;vec4 t1=texture(uThread,u1/.011),t2=texture(uThread,u2/.011),cr=texture(uCrease,(w>.5?u2:u1)/.12);
   float crown=mix(t1.a,t2.a,w),up=mix(t1.b,t2.b,w);tilt(slopeOf(t1)*(1.-w),dFdx(u1),dFdy(u1),L);tilt(slopeOf(t2)*w,dFdx(u2),dFdy(u2),L);
   vec3 c=mix(vec3(.0185,.0185,.0205),vec3(.052,.050,.0505),.55*dirt+.45*grime);c=mix(c,vec3(.075,.072,.070),.30*smoothstep(.45,.85,cr.a));
   c*=mix(1.,(.28+1.35*crown)*(.86+.28*up),s);c+=.030*smoothstep(.84,.97,bn2(p.xz*vec2(5.,1.4)+p.y*3.))*bsee(px,.6);
   c=mix(c,vec3(.115,.110,.104),.55*smoothstep(-.35,.45,st)*(1.-smoothstep(.45,1.3,st)));c*=1.-.6*exp(-pow((st+.6)/.55,2.));
   vec3 white2=vec3(.60,.58,.52)*(.74+.42*grime);vec2 q=vec2(p.z*.72+p.y*.70+p.x*.2,st-1.7),qx=dFdx(q),qy=dFdy(q);
   if(st>-2.&&st<8.){sew(q,qx,qy,px,2.9,.48,white2,c,L);q-=vec2(1.2,2.7);sew(q,qx,qy,px,2.9,.48,white2,c,L);}
   if(p.z<-30.&&p.y>42.){q=vec2(p.y,abs(p.x)-3.4);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,2.9,.48,white2,c,L);q-=vec2(1.2,2.7);sew(q,qx,qy,px,2.9,.48,white2,c,L);}
   if(vMark.x>-9.){q=vec2(p.x,vMark.x+2.2);qx=dFdx(q);qy=dFdy(q);sew(q,qx,qy,px,2.9,.48,white2,c,L);q+=vec2(1.2,2.7);sew(q,qx,qy,px,2.9,.48,white2,c,L);}
   c=mix(c,vec3(.150,.125,.098),.24*smoothstep(.50,.90,grime+.38*(1.-smoothstep(32.,58.,p.y))));
   if(p.y>170.)c=vec3(.45,.43,.40);
   L.c=c;L.r=max(.90*step(.79,L.r),L.r);L.soft=.22;L.ao=.62+.55*mix(.6,crown,s);
  }
 }else if(vKind==${KIND.lace}){
  float x=vMark.y,s=bsee(px,.95);vec2 u=vec2(x,vMark.x)*.001;vec4 t=texture(uKnit,u/.0165);tilt(slopeOf(t)*.95,dFdx(u),dFdy(u),L);
  vec3 c=mix(vec3(.52,.50,.44),vec3(.66,.645,.59),bf(p*.12));c*=mix(1.,.36+1.05*t.a,s);
  c=mix(c,vec3(.19,.155,.115),.60*smoothstep(.45,.85,bf(p*.09+5.)+.30*smoothstep(2.8,3.9,abs(x))));
  L.c=c;L.r=.90;L.soft=.25;L.ao=(.55+.65*mix(.6,t.a,s))*(1.-.35*smoothstep(3.,3.9,abs(x)));
 }else if(vKind==${KIND.metal}){float g=bf(p*.9);L.c=mix(vec3(.46,.45,.43),vec3(.24,.21,.17),smoothstep(.5,.8,g));L.m=.95;L.r=.34+.25*g;
 }else if(vKind==${KIND.patch}){
  vec2 q=vMark.xy;float r=length(q),an=atan(q.x,q.y);an=mod(an+.62832,1.25664)-.62832;vec2 k=r*vec2(sin(abs(an)),cos(an));vec2 A=vec2(0.,.56),B=vec2(.2140*sin(.62832)/.62832*.98,.2140*cos(.62832)*1.);B=.225*vec2(sin(.62832),cos(.62832));vec2 e=B-A,d=k-A;float star=(e.x*d.y-e.y*d.x)/length(e);
  float aa=max(fwidth(r),.004);vec3 c=mix(vec3(.66,.645,.60),vec3(.60,.57,.50),bf(p*.2));
  c=mix(c,vec3(.022,.045,.16),smoothstep(-aa,aa,-star));c=mix(c,vec3(.33,.022,.026),1.-smoothstep(.012,.012+aa,abs(r-.70)));c=mix(c,vec3(.022,.045,.16),1.-smoothstep(.018,.018+aa,abs(r-.88)));
  c=mix(c,vec3(.21,.17,.125),.40*smoothstep(.45,.8,bf(p*.11+2.)));L.c=c;L.r=.62;L.h=.12*smoothstep(-aa,aa,-star)+.1*sin(atan(q.x,q.y)*90.)*smoothstep(.93,.97,r);
 }else{L.c=vec3(.006);L.r=1.;}
#endif
}
`

const SOOT = { value: 0 }
const GHOST = { value: 1 }

function lookMaterial(A) {
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1, metalness: 0 })
  m.defines = { ...m.defines, AE_SELF: 1, PART: 0 }
  m.userData.u = {
    uFold: { value: null },
    uFoldN: { value: null },
    uLayer: { value: new Int32Array(12) },
    uShare: { value: new Float32Array(12) },
    uSway: { value: null },
    uConeA: { value: null },
    uConeB: { value: null },
    uCones: { value: 0 },
    uThread: { value: null },
    uKnit: { value: null },
    uCrease: { value: null },
    uRelief: { value: null },
    uColour: { value: null },
    uFarm: { value: null },
    uHinge: { value: null },
    uArm: { value: null },
    uWrist: { value: null },
    uTall: { value: 1080 },
    uGrain: { value: 1 },
    uRec: { value: 1 }
  }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u)
    const put = (k, a, b) => {
      if (!s[k].includes(a)) throw Error('The body shader does not match this Three.js revision: ' + a)
      s[k] = s[k].replace(a, b)
    }
    put(
      'vertexShader',
      '#include <common>',
      '#include <common>\n'
        + vertexTop
        + `attribute vec2 aMark2;varying vec2 vMark2;\n#if PART==0\nattribute vec4 aHand,aOwn;varying vec4 vHand,vOwn;varying vec2 vMix;varying float vFold;${armBendGLSL}\n#elif PART<3\nattribute vec3 aPush,aOut;attribute vec4 aNode,aHold;uniform highp sampler2D uSway;varying float vWork;uniform vec4 uConeA[16],uConeB[16];uniform int uCones;\n#endif`
    )
    put(
      'vertexShader',
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
   vec3 foldBy=vec3(0.);
   #if PART==1||PART==2
   {int id=int(aPush.z+.5);ivec2 t=ivec2(id%256,id/256);vec3 fn=vec3(0.);
   #if PART==1
   float right=smoothstep(-.05,.05,position.x);
   for(int i=0;i<12;i++){float part=uShare[i]*(i<6?1.-right:right);if(part>.001){foldBy+=part*texelFetch(uFold,ivec3(t,uLayer[i]),0).xyz;fn+=part*(texelFetch(uFoldN,ivec3(t,uLayer[i]),0).xyz*2.-1.);}}
   #else
   for(int i=0;i<6;i++)if(uShare[i]>.001){foldBy+=uShare[i]*texelFetch(uFold,ivec3(t,uLayer[i]),0).xyz;fn+=uShare[i]*(texelFetch(uFoldN,ivec3(t,uLayer[i]),0).xyz*2.-1.);}
   #endif
   fn=normalize(fn);foldBy+=fn*aPush.x;objectNormal=normalize(fn*aPush.y+aOut);}
   vec3 swayBy=vec3(0.),swayTurn=vec3(0.);vWork=0.;for(int i=0;i<4;i++){int k=int(aNode[i]+.5);vec4 a=texelFetch(uSway,ivec2(k,1),0);swayBy+=aHold[i]*texelFetch(uSway,ivec2(k,0),0).xyz;swayTurn+=aHold[i]*a.xyz;vWork+=aHold[i]*a.w;}
   #endif
   vAt=aAt;vMark=aMark;vMark2=aMark2;vKind=int(aKind+.5);vBn=normal;
#if PART==0
 vHand=aHand;vOwn=aOwn;vMix=aMark2;vFold=0.;vec3 armAt=vec3(0.),armN=vec3(0.);float armW=1.-smoothstep(12.,25.,aAt.y);if(aKind>6.5&&aKind<7.5)armW=0.;
${armSkinGLSL}
#endif`
    )
    put('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n transformed+=foldBy;')
    put(
      'vertexShader',
      '#include <skinnormal_vertex>',
      `#include <skinnormal_vertex>
   #if PART==1||PART==2
   objectNormal+=cross(swayTurn,objectNormal);
   #elif PART==0
   objectNormal=normalize(mix(objectNormal,armN,armW));
   #endif`
    )
    put(
      'vertexShader',
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
   #if PART==0
   transformed=mix(transformed,armAt,armW);
   #endif
   #if PART==1||PART==2
   {vec3 before=transformed;transformed+=swayBy;int from=0,to=uCones;
    #if PART==2
    if(aAt.x<0.)to=uCones/2;else from=uCones/2;
    #endif
    if(dot(swayBy,swayBy)>1e-8)for(int i=from;i<to;i++){vec3 a=uConeA[i].xyz,ab=uConeB[i].xyz-a;float t=clamp(dot(transformed-a,ab)/dot(ab,ab),0.,1.),t0=clamp(dot(before-a,ab)/dot(ab,ab),0.,1.);vec3 d=transformed-a-ab*t;float l=length(d),r=min(mix(uConeA[i].w,uConeB[i].w,t),length(before-a-ab*t0));if(l<r)transformed+=d*((r-l)/max(l,1e-4));}
    }
   #endif`
    )
    put('fragmentShader', '#include <common>', '#include <common>\nvarying vec2 vMark2;vec3 skinSmooth;')
    put(
      'fragmentShader',
      '#include <clipping_planes_pars_fragment>',
      '#include <clipping_planes_pars_fragment>\n' + paint
    )
    put(
      'fragmentShader',
      '#include <color_fragment>',
      '#include <color_fragment>\n \n #if PART==0\n if(uGhost>0.&&vAt.y<-398.)discard;\n #endif\n Look look;main_look(look);\n #if PART==0||PART==1\n {float a=bf(vAt*.045+3.)*.6+bf(vAt*.17)*.3+bf(vAt*.6)*.2,k=uSoot*smoothstep(.95-.75*uSoot,1.15-.55*uSoot,a+.25);look.c=mix(look.c,vec3(.017,.015,.013),k*.86);look.r=mix(look.r,.86,k);}\n #endif\n diffuseColor.rgb=look.c;'
    )
    put('fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor=look.r;')
    put('fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor=look.m;')
    put(
      'fragmentShader',
      '#include <normal_fragment_maps>',
      `{
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),R1=cross(dy,normal),R2=cross(normal,dx);float det=dot(dx,R1);
   vec2 dh=vec2(dFdx(look.h),dFdy(look.h))*.001;dh*=min(1.,length(vec2(length(dx),length(dy)))*1.6/max(1e-7,length(dh)));
   normal=normalize(abs(det)*normal-sign(det)*(dh.x*R1+dh.y*R2));}
   {float f=1.-saturate(dot(normal,normalize(vViewPosition)));diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.7+.012,look.soft*f*f*f);}`
    )
    put(
      'fragmentShader',
      'normal=normalize(abs(det)*normal-sign(det)*(dh.x*R1+dh.y*R2));}',
      `normal=normalize(abs(det)*normal-sign(det)*(dh.x*R1+dh.y*R2));
   skinSmooth=normal;{float turned=gl_FrontFacing?1.:-1.;vec3 lean=look.g*uGrain;float l=length(lean);lean*=min(1.,1.7/max(l,1e-4));normal=normalize(normal-lean*turned);}
   }`
    )
    put(
      'fragmentShader',
      '#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>
   uniform float uGrain,uGhost,uSoot;
   #if PART==0
   float skinShare=1.;
   void RE_Direct_Skin(const in IncidentLight l,const in vec3 at,const in vec3 N,const in vec3 E,const in vec3 Nc,const in PhysicalMaterial m,inout ReflectedLight o){
    float nl=dot(N,l.direction),ns=dot(skinSmooth,l.direction);vec3 w=vec3(.34,.25,.21)*skinShare,b=mix(vec3(nl),vec3(ns),vec3(.66,.34,.20)*skinShare),d=max((b+w)/((1.+w)*(1.+w)),0.)+vec3(.075,.056,.044)*(.5-.5*ns);
    o.directDiffuse+=l.color*d*BRDF_Lambert(m.diffuseColor);vec3 f=l.color*saturate(nl);PhysicalMaterial oil=m;oil.roughness=max(.16,m.roughness*.56);
    o.directSpecular+=f*(.62*BRDF_GGX(l.direction,E,N,m)+.10*(1.+uSoot)*BRDF_GGX(l.direction,E,N,oil));}
   #undef RE_Direct
   #define RE_Direct RE_Direct_Skin
   #endif`
    )
    put(
      'fragmentShader',
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
   #if PART==6
   totalEmissiveRadiance+=camGlow;
   #endif`
    )
    put(
      'fragmentShader',
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
   #if PART==6
   if(camGlass>1.5){
    vec3 v=geometryViewDir,sum=vec3(0.);float a=dot(camA,camA),b=dot(camA,camB),c=dot(camB,camB),k=max(a*c-b*b,1e-12),slant=saturate(dot(v,camN));
    for(int i=0;i<4;i++){vec2 g=cmghost(i);vec3 q=normalize(vec3(vMark.xy/g.x,1.));float e=dot(q,camA),f=dot(q,camB);vec3 N=normalize((c*e-b*f)/k*camX+(a*f-b*e)/k*camY+dot(q,camL)*camN),tint=cmcoat(i,slant),R=reflect(-v,N),Rw=inverseTransformDirection(R,viewMatrix),o;
     #ifdef USE_ENVMAP
     o=getIBLRadiance(v,N,.10);
     #else
     o=irradiance*.32*(.4+.9*smoothstep(-.3,.9,Rw.y));
     #endif
     #ifdef AE_FIELD
     for(int j=0;j<aeCount;j++){int l=aeLive[j];vec3 d=aeLampAt[l].xyz-aeAt;float d2=dot(d,d);if(d2>aeLampAt[l].w)continue;d.x+=clamp(Rw.x*sqrt(d2)-d.x,-.37,.37);float s=dot(Rw,normalize(d));o+=aeLampRgb[l]/max(.4,max(aeLampRgb[l].r,aeLampRgb[l].b))*(11.*smoothstep(.9955,.9985,s)+.35*smoothstep(.93,1.,s));}
     #endif
     sum+=g.y*tint*2.4*o;}
    reflectedLight.indirectSpecular+=sum*(1.+3.*pow(1.-slant,4.));
   }
   #endif
   #if PART==0
   {float a=clamp(look.ao*1.7,0.,1.);reflectedLight.indirectDiffuse*=pow(vec3(a),vec3(.55,.85,1.))*vec3(1.07,1.,.97);reflectedLight.indirectSpecular*=a*.72;reflectedLight.directSpecular*=mix(.45,1.,a);}
   #else
   {float a=clamp(look.ao,0.,1.);reflectedLight.indirectDiffuse*=a;reflectedLight.indirectSpecular*=a;reflectedLight.directDiffuse*=mix(.72,1.,a);}
   #endif`
    )
  }
  const dressed = m.onBeforeCompile
  m.onBeforeCompile = function (s, q) {
    dressed.call(this, s, q)
    s.uniforms.uGhost = GHOST
    s.uniforms.uSoot = SOOT
    s.fragmentShader = s.fragmentShader.replace(
      '#include <dithering_fragment>',
      '#include <dithering_fragment>\n gl_FragColor.a=uGhost;\n #if PART==0\n if(uGhost>0.)gl_FragColor.a=5.;\n #endif'
    )
  }
  m.customProgramCacheKey = () => 'person'
  return m
}

export { armBendGLSL, armSkinGLSL, GHOST, SOOT, KIND, lookMaterial }
