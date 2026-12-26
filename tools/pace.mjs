import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-pace-')),
  flags: [
    '--allow-file-access-from-files',
    '--window-size=1920,1080',
    '--disable-frame-rate-limit',
    '--disable-gpu-vsync'
  ],
  onMessage: (type, text) => type === 'error' && console.log(type, text.slice(0, 600))
})

await chrome.send('Page.navigate', { url: pathToFileURL(path.resolve('dist/studio.html')).href })
for (let i = 0; i < 300 && !(await chrome.run('window.Aether?.ready').catch(() => 0)); i++) await pause(200)

const rows = await chrome.run(`(async()=>{
  const A=Aether,g=A.renderer.getContext(),px=new Uint8Array(4),rows=[]
  A.manual=true
  A.renderer.setPixelRatio(1);A.renderer.setSize(1920,1080,false);A.sized?.(1920,1080);A.cam.aspect=16/9
  const place=i=>{const p=A.places[i];A.cam.fov=p[7];A.cam.position.set(p[1],p[2],p[3]);A.cam.lookAt(p[4],p[5],p[6]);A.cam.updateProjectionMatrix();A.cam.updateMatrixWorld(true)}
  const V=(x,y,z)=>A.cam.position.clone().set(x,y,z)
  const wait=()=>{g.bindFramebuffer(g.FRAMEBUFFER,null);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px)}
  const go=(name,n)=>{let worst=0,sum=0,cpu=0;const all=[];wait()
    for(let i=0;i<n;i++){const t=performance.now();A.time+=1/60;A.stepScene(1/60);const c=performance.now();A.draw(1/60);wait();const e=performance.now()-t;all.push(e);sum+=e;cpu=Math.max(cpu,c-t)}
    all.sort((a,b)=>a-b);rows.push([name,+(sum/n).toFixed(1),+all[Math.floor(n*.95)].toFixed(1),+all.at(-1).toFixed(1),+cpu.toFixed(1)])}
  for(const i of ${process.argv[2] || '[0,1,2,3,7,9]'}){place(i);go(A.places[i][0]+' (warm)',4);rows.pop();go(A.places[i][0],24)}
  if(${process.argv[3] !== 'calm'}){
  place(1)
  A.detonate(0,V(-3,.1,1));go('charge, first frame',1);go('charge',60);A.repair()
  A.detonate(1,V(-3,.1,0));go('fuel can, first frame',1);go('fuel can',90);A.repair()
  A.detonate(2,V(.4,-1.2,2));go('underwater big charge, first frame',1);go('underwater big charge',60);A.repair()
  A.fireball();go('tunnel fireball',60);place(6);go('inside the tunnel fireball',50);A.repair();place(1)
  for(let k=0;k<5;k++)A.detonate(k%3,V(-3.2+k*.7,.1,3-3*k));go('five at once, first frame',1);go('five at once',70)}
  const mode='${process.argv[4] || ''}'
  if(mode){place(1);go('all on',30)
    const w=A.water.pass,m=A.mirrorPass,d=A.cfg.detail
    A.water.pass=()=>{};go('no water passes',30);A.water.pass=w
    A.mirrorPass=()=>{};go('no floor mirror',30);A.mirrorPass=m
    A.cfg.tunnelFire=0;A.inferno.step(1);go('no tunnel fire',30);A.cfg.tunnelFire=.8;A.inferno.step(1)
    for(const k of ['focus','grain','shafts','contact','ao','bounce'])if(k in A.cfg){const v=A.cfg[k];A.cfg[k]=0;A.changed?.();go('no '+k,20);A.cfg[k]=v}
    A.fireKey.castShadow=false;go('no blast shadow lamp',20);A.fireKey.castShadow=true}
  return rows})()`)

console.log('ms per frame at 1920x1080: average, 95%, worst, busiest step')
for (const r of rows) console.log(r[0].padEnd(38), r.slice(1).join('  '))
await chrome.close()
process.exit()
