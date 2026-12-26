import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const [out = 'dist/arms.png', pick = 'all'] = process.argv.slice(2)
const w = 640,
  h = 480

const poses = {
  straight: [
    [0.3, 1.33, -0.46],
    [0, 0.05, -1],
    [-1, 0.1, 0],
    [0.6, -1, 0.2]
  ],
  turned: [
    [0.3, 1.33, -0.46],
    [0, 0.05, -1],
    [0, 1, 0],
    [0.6, -1, 0.2]
  ],
  bent: [
    [0.24, 1.32, -0.3],
    [-0.45, 0.85, -0.2],
    [-0.8, -0.5, 0.1],
    [1, -0.7, 0.2]
  ],
  palm: [
    [0.15, 1.28, -0.3],
    [-0.14, 0.8, -0.62],
    [1, 0.1, -0.2],
    [0.7, -1, 0.2]
  ]
}

const views = [
  ['straight', [0.32, 1.85, -0.2], [0.32, 1.33, -0.27], 0.34],
  ['straight', [0.95, 1.36, -0.24], [0.32, 1.33, -0.27], 0.34],
  ['turned', [0.3, 1.85, -0.2], [0.32, 1.33, -0.27], 0.34],
  ['turned', [0, 1.64, 0], [0.34, 1.3, -0.4], 0.5],
  ['bent', [0, 1.64, 0.02], [0.24, 1.32, -0.34], 0.6],
  ['bent', [0.75, 1.45, -0.62], [0.32, 1.25, -0.16], 0.42],
  ['palm', [0, 1.64, 0], [0.2, 1.25, -0.32], 0.55],
  ['palm', [-0.42, 1.45, -0.5], [0.24, 1.22, -0.2], 0.42]
].filter(v => pick === 'all' || v[0] === pick)

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-arms-')),
  flags: ['--allow-file-access-from-files', `--window-size=${w},${h}`],
  onMessage: (type, text) => /error|warn/.test(type) && console.log(type, text.slice(0, 1600))
})

await chrome.send('Page.navigate', { url: pathToFileURL(path.resolve('dist/studio.html')).href + '?quick' })

for (let i = 0; i < 450; i++) {
  if (await chrome.run('window.Aether?.ready||document.body.classList.contains("failed")').catch(() => 0))
    break
  await pause(200)
}

const data = await chrome
  .run(
    `(async()=>{
  const A=Aether,S=A.person.S,poses=${JSON.stringify(poses)},views=${JSON.stringify(views)},X=-4.4,Z=2.6,cols=2
  A.manual=true;A.renderer.setPixelRatio(1);A.renderer.setSize(${w},${h},false);A.sized?.(${w},${h});A.cam.aspect=${w / h}
  A.cfg.focusAt=.6
  const sheet=document.createElement('canvas');sheet.width=${w}*cols;sheet.height=${h}*Math.ceil(views.length/cols);const g=sheet.getContext('2d')
  const put=p=>[X+p[0],p[1],Z+p[2]]
  for(const [i,[name,eye,to,wide]] of views.entries()){
    const [at,tip,thumb,pole]=poses[name]
    S.pin={x:X,z:Z,yaw:0,y:0,act:{hands:{R:{w:1,at:put(at),tip,thumb,pole,curl:[.12,.2,.14],grip:[.1,.2,.15],fan:.03}},feet:{}}}
    const e=put(eye),t=put(to),d=Math.hypot(e[0]-t[0],e[1]-t[1],e[2]-t[2])
    A.cam.position.set(...e);A.cam.lookAt(...t);A.cam.fov=2*Math.atan(wide/2/d)*180/Math.PI;A.cam.updateProjectionMatrix();A.cam.updateMatrixWorld(true)
    A.cfg.focusAt=d
    A.resetMeter?.()
    for(let k=0;k<10;k++){
      A.time+=1/60;A.stepScene(1/60);A.movePerson(1/60)
      A.scene.traverse(o=>{if(o.name==='Camera head')o.layers.set(5)});A.fireLow.position.set(X-.5,2.5,Z-1.1);A.fireLow.color.setRGB(1,.95,.88);A.fireLow.intensity=5
      A.draw(1/60)
    }
    g.drawImage(A.canvas,(i%cols)*${w},Math.floor(i/cols)*${h})
  }
  return sheet.toDataURL('image/png')
})()`
  )
  .catch(e => console.log(String(e).slice(0, 900)))

if (data) fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'))
await chrome.close()
process.exit()
