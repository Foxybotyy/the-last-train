import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const [out = 'dist/grip.png', times = '29.05,29.6,30.4,31.2', mode = 'eye', size = '800x450'] =
  process.argv.slice(2)
const [w, h] = size.split('x').map(Number)

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-grip-')),
  flags: ['--allow-file-access-from-files', `--window-size=${w},${h}`],
  onMessage: (type, text) =>
    /error|warn/.test(type) && !/X4000/.test(text) && console.log(type, text.slice(0, 1600))
})

await chrome.send('Page.navigate', { url: pathToFileURL(path.resolve('dist/studio.html')).href + '?quick' })

for (let i = 0; i < 450; i++) {
  if (await chrome.run('window.Aether?.ready||document.body.classList.contains("failed")').catch(() => 0))
    break
  await pause(200)
}

const told = await chrome
  .run(
    `(async()=>{
  const A=Aether,F=A.film,P=A.person,times=[${times}],cols=2,says=[]
  A.manual=true;A.renderer.setPixelRatio(1);A.renderer.setSize(${w},${h},false);A.cam.aspect=${w / h}
  const sheet=document.createElement('canvas');sheet.width=${w}*cols;sheet.height=${h}*Math.ceil(times.length/cols);const g=sheet.getContext('2d')
  F.start()
  const V=A.cam.position.constructor,M=A.cam.matrixWorld.constructor
  for(const [n,t] of times.entries()){
    F.t=Math.max(F.t,t-.35);while(F.t<t-1e-4){const dt=Math.min(1/60,t-F.t);A.time+=dt;F.step(dt);A.stepScene(dt);A.movePerson(dt)}
    const door=A.doors.find(d=>Math.abs(d.z-3.2)<.5),o=door.open,half=.496*o-.003,face=-8.85+1.36-.034,back=face-.038
    const at=(b,l)=>new V(0,l||0,0).applyMatrix4(P.live[b]).applyMatrix4(P.root.matrix),row={t,half:+half.toFixed(4),cam:A.cam.position.toArray().map(v=>+v.toFixed(2)),yaw:+A.cam.rotation.y.toFixed(2),root:[P.S.x,P.S.y,P.S.z,P.S.yaw,P.S.walk,P.S.run].map(v=>+v.toFixed(2)),chest:at(1).toArray().map(v=>+v.toFixed(2)),sh:['uarmL','uarmR'].map((_,i)=>at(i?13:10).toArray().map(v=>+v.toFixed(2))),wantL:P.S.act?.hands?.L?.at?.map(v=>+v.toFixed(2)),face:+face.toFixed(3)}
    for(const [s,base] of [['L',16],['R',31]]){
      const wr=at(s==='L'?12:15),h=P.S.act?.hands?.[s]
      const want=h?.at?new V(...h.at):wr
      const tell=[]
      for(let d=1;d<5;d++){const p=[0,1,2].map(j=>at(base+d*3+j));p.push(at(base+d*3+2,[0,.0176,.0188,.0184,.0156][d]))
        tell.push(p.map(q=>{const dx=q.x>face?q.x-face:q.x<back?back-q.x:0,z=Math.abs(q.z-3.2)-half,dz=z<0?-z:0,inside=!dx&&!dz;return inside?-Math.round(1000*Math.min(face-q.x,q.x-back,z)):Math.round(1000*Math.hypot(dx,dz))}).join('/'))}
      const f3=(b)=>new V().setFromMatrixColumn(P.live[b],1).normalize(),bend=Math.round(57.3*f3(s==='L'?11:14).angleTo(f3(s==='L'?12:15)));row[s]={off:Math.round(1000*want.distanceTo(wr)),bend,gaps:tell.join(' ')}
    }
    says.push(JSON.stringify(row))
    if('${mode}'==='none')continue
    if('${mode}'!=='eye'){const c=A.cam,[x,y,z,a,b,e,f]='${mode}'.split(',').map(Number);c.position.set(x,y,z);c.lookAt(a,b,e);c.fov=f;c.updateProjectionMatrix();A.cfg.focusAt=Math.hypot(x-a,y-b,z-e)}
    A.resetMeter?.();const life=A.time
    for(let k=0;k<8;k++)A.draw(1/60)
    g.drawImage(A.canvas,(n%cols)*${w},Math.floor(n/cols)*${h})
  }
  return says.join('\\n')+'@@'+sheet.toDataURL('image/png')
})()`
  )
  .catch(e => String(e).slice(0, 1500))

const [text, image] = told.split('@@')
console.log(text)
if (image) fs.writeFileSync(out, Buffer.from(image.split(',')[1], 'base64'))
await chrome.close()
process.exit()
