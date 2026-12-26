import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))

const [
  size = '1280x720',
  out = 'dist/film.mp4',
  span = '0-51',
  rate = '24',
  columns = '4',
  shots = '10',
  clean = ''
] = process.argv.slice(2)

const [w, h] = size.split('x').map(Number)
const fps = Number(rate)
const n = Number(shots)
const sheet = !span.includes('-')

const picks = sheet
  ? span.split(',').map(t => Math.round(t * fps))
  : (([a, b]) => Array.from({ length: Math.round((b - a) * fps) }, (_, i) => Math.round(a * fps) + i))(
      span.split('-').map(Number)
    )

const shape = sheet
  ? ['-vf', `vflip,tile=${columns}x${Math.ceil(picks.length / columns)}`, '-frames:v', '1']
  : [
      '-vf',
      'vflip,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      w > 2000 ? 'medium' : 'veryfast',
      '-crf',
      w > 2000 ? '14' : '17',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-movflags',
      '+faststart'
    ]

const pens = [out, clean]
  .filter(Boolean)
  .map(to =>
    spawn(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s',
        size,
        '-r',
        String(fps),
        '-i',
        '-',
        ...shape,
        to
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] }
    )
  )

let got = 0
const began = Date.now()

const server = http.createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-headers', '*')
  if (req.method !== 'POST') return res.end()
  const parts = []
  req.on('data', d => parts.push(d))
  req.on('end', () => {
    const pen = pens[req.url === '/clean' ? 1 : 0]
    if (pen === pens[0]) got++
    if (!sheet && pen === pens[0] && got % 24 === 0)
      console.log(got, 'of', picks.length, Math.round((Date.now() - began) / 1000) + ' s')
    pen.stdin.write(Buffer.concat(parts)) ? res.end('ok') : pen.stdin.once('drain', () => res.end('ok'))
  })
})

await new Promise(r => server.listen(0, '127.0.0.1', r))
const post = 'http://127.0.0.1:' + server.address().port + '/'

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-film-')),
  flags: ['--allow-file-access-from-files', '--disable-web-security', `--window-size=${w},${h}`],
  onMessage: (type, text) =>
    /error|warn/.test(type) && !/X4000|Texture: Unable/.test(text) && console.log(type, text.slice(0, 1200))
})

await chrome.send('Page.navigate', {
  url: pathToFileURL(path.resolve('dist/studio.html')).href + '?fresh&quick'
})

for (let i = 0; i < 250; i++) {
  const s = await chrome
    .run('document.body.classList.contains("failed")?2:window.Aether?.ready?1:0')
    .catch(() => 0)
  if (s === 2) process.exit(1)
  if (s) break
  await pause(200)
}

const told = await chrome
  .run(
    `(async()=>{
  const A=Aether,c=A.cfg,picks=${JSON.stringify(picks)},fps=${fps},last=picks.at(-1),gl=A.renderer.getContext()
  A.manual=true
  A.renderer.setPixelRatio(1);A.renderer.setSize(${w},${h},false)
  A.cam.aspect=${w / h};A.cam.updateProjectionMatrix()
  A.flashover.cell=${sheet ? 0.04 : 0.033}
  c.detail=${sheet ? 80 : 110}
  A.time=100
  A.film.start()
  const was={q:A.cam.quaternion.clone(),p:A.cam.position.clone()},want=new Set(picks),hand=['L','R'].map(()=>({p:A.cam.position.clone(),v:A.cam.position.clone()})),px=new Uint8Array(${w * h * 4})
  for(let i=0;i<=last;i++){
    const go=dt=>{A.time+=dt;if(A.film.on)A.film.step(dt);A.stepScene(dt);A.movePerson(dt)}
    const near=picks.some(p=>p>=i&&p-i<${sheet ? 40 : 45})
    const swing=2*Math.acos(Math.min(1,Math.abs(was.q.dot(A.cam.quaternion)))),step=was.p.distanceTo(A.cam.position)
    was.q.copy(A.cam.quaternion);was.p.copy(A.cam.position)
    let rush=0
    for(const [k,s] of ['L','R'].entries()){
      const b=A.person?.wrist?.(s,hand[k].v);if(!b)continue
      b.project(A.cam);const d=Math.hypot((b.x-hand[k].p.x)*A.cam.aspect,b.y-hand[k].p.y)*.5
      if(Math.abs(b.z)<1&&Math.abs(b.x)<1.7&&Math.abs(b.y)<1.9)rush=Math.max(rush,Math.min(.8,d))
      hand[k].p.copy(b)
    }
    const smear=.5*Math.max(rush*1.4,swing/(A.cam.fov*Math.PI/180)+step/1.8)*${h},n=Math.round(Math.min(96,Math.max(${n},A.film.sudden?.(i/fps)?28:0,i?1.25*smear/${(3 * h) / 1440}:0)))
    if(want.has(i)){
      A.photograph(n,()=>go(.5/fps/n),1/fps)
      go(.5/fps)
      gl.readPixels(0,0,${w},${h},gl.RGBA,gl.UNSIGNED_BYTE,px)
      await fetch(${JSON.stringify(post)},{method:'POST',body:px})
      if(${!!clean}){A.reprint();gl.readPixels(0,0,${w},${h},gl.RGBA,gl.UNSIGNED_BYTE,px);await fetch(${JSON.stringify(post)}+'clean',{method:'POST',body:px})}
    }else{
      {const m=near?n:2;for(let k=0;k<m;k++)go(.5/fps/m)}
      go(.5/fps)
      if(near&&i%${sheet ? 5 : 1}===0)A.draw(${sheet ? 5 : 1}/fps)
    }
  }
  return 'done'
})()`
  )
  .catch(e => String(e).slice(0, 900))

await Promise.all(
  pens.map(pen => {
    pen.stdin.end()
    return new Promise(r => pen.on('close', r))
  })
)

console.log(told, got + ' frames', Math.round((Date.now() - began) / 1000) + ' s', out)
await chrome.close()
server.close()
process.exit(told === 'done' ? 0 : 1)
