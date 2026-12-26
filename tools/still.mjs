import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const [size = '1280x720', out = 'dist/still', ...views] = process.argv.slice(2)
const [w, h] = size.split('x').map(Number)

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-still-')),
  flags: ['--allow-file-access-from-files', `--window-size=${w},${h}`],
  onMessage: (type, text) => /error|warn/.test(type) && console.log(type, text.slice(0, 1600))
})

const t0 = Date.now()
await chrome.send('Page.navigate', { url: pathToFileURL(path.resolve('dist/studio.html')).href + '?quick' })
let up = 0

for (let i = 0; i < 450 && !up; i++) {
  up = await chrome.run('window.Aether?.ready||document.body.classList.contains("failed")&&-1').catch(() => 0)
  if (!up) await pause(200)
}

console.log('ready', up, Date.now() - t0, 'ms', await chrome.run('JSON.stringify(window.Aether?.marks)'))

if (up === true || up > 0) {
  for (const [i, v] of (views.length ? views : ['0']).entries()) {
    const [at, before = '', frames = '6'] = v.split('@@')
    const data = await chrome.run(`(async()=>{
      const A=Aether,q=${JSON.stringify(at)}.split(',').map(Number),p=q.length>1?['',...q]:A.places[q[0]]
      A.manual=true
      A.renderer.setPixelRatio(1);A.renderer.setSize(${w},${h},false);A.sized?.(${w},${h})
      A.cam.aspect=${w / h};A.cam.fov=p[7]||50;A.cam.position.set(p[1],p[2],p[3]);A.cam.lookAt(p[4],p[5],p[6]);A.cam.updateProjectionMatrix();A.cam.updateMatrixWorld(true)
      A.resetMeter?.();
      ${before};
      for(let i=0;i<${frames};i++){A.time+=1/60;A.stepScene(1/60);A.movePerson?.(1/60);A.draw(1/60)}
      return A.canvas.toDataURL('image/png')
    })()`)
    const file = `${out}${i}.png`
    fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'))
  }
}

await chrome.close()
process.exit()
