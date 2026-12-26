import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { steady } from '../engine/visitor.js'

const file = fileURLToPath(import.meta.url),
  here = path.join(path.dirname(file), '..'),
  part = process.argv[2],
  PARTS = ['mouse', 'edit', 'film', 'blast', 'water', 'walk', 'visit', 'phone', 'speed']

if (!part) {
  const queue = [...PARTS]
  const bad = []
  const worker = async () => {
    while (queue.length) {
      const name = queue.shift()
      const code = await new Promise(done => {
        let text = ''
        const child = spawn(process.execPath, [file, name])
        child.stdout.on('data', data => (text += data))
        child.stderr.on('data', data => (text += data))
        child.on('close', code => {
          console.log(text.trimEnd())
          done(code)
        })
      })
      if (code) bad.push(name)
    }
  }
  await Promise.all([worker(), worker(), worker()])
  console.log(bad.length ? 'FAILED: ' + bad.join(', ') : 'All parts passed')
  process.exit(bad.length ? 1 : 0)
}

let passed = 0

const ok = (name, value, detail = '') => {
  assert(value, name + ' ' + detail)
  passed++
  console.log('  ok', name, detail)
}

const done = () => console.log('  ' + passed + ' checks passed')

if (part === 'mouse') {
  console.log('Mouse filter')
  const play = list => {
    const s = steady()
    s.reset()
    let sum = 0,
      most = 0
    for (const x of list) {
      const m = s.take(x, 0)
      if (m) {
        sum += m[0]
        most = Math.max(most, Math.abs(m[0]))
      }
    }
    return { sum, most }
  }
  const slow = Array(60).fill(4),
    spiked = [...slow]
  spiked[20] = 870
  spiked[41] = -1240
  ok(
    'ignores lone false jumps',
    Math.abs(play(spiked).sum - play(slow).sum) <= 9,
    `turned ${play(spiked).sum} px, ${play(slow).sum} without the jumps`
  )
  const pair = [...slow]
  pair[30] = 900
  pair[31] = -900
  ok('ignores a jump and its rebound', Math.abs(play(pair).sum - play(slow).sum) <= 9)
  const flick = [3, 8, 20, 45, 80, 120, 140, 130, 90, 50, 20, 6],
    real = flick.slice(2).reduce((a, b) => a + b)
  ok(
    'keeps a real flick',
    play(flick).sum > real * 0.8,
    `${Math.round((play(flick).sum / real) * 100)}% of it`
  )
  ok('drops the first events after capture', play([700, -300, 5, 5]).sum === 10)
  done()
  process.exit(0)
}

const editor = pathToFileURL(path.join(here, 'dist', 'studio.html')).href,
  walk = pathToFileURL(path.join(here, 'dist', 'index.html')).href

const chrome =
  process.env.CHROME
  || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome'
  ].find(fs.existsSync)

assert(chrome, 'Install Google Chrome or set CHROME')
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'subway-test-')),
  port = 9800 + PARTS.indexOf(part) * 50 + Math.floor(Math.random() * 50)

const browser = spawn(
  chrome,
  [
    '--headless=new',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + dir,
    '--enable-gpu',
    '--no-first-run',
    '--allow-file-access-from-files',
    '--window-size=1280,760',
    'about:blank'
  ],
  { stdio: 'ignore' }
)

const wait = ms => new Promise(r => setTimeout(r, ms)),
  errors = [],
  calls = new Map()
let id = 0,
  ws

const finish = async code => {
  try {
    ws?.send(JSON.stringify({ id: ++id, method: 'Browser.close' }))
  } catch {}
  await wait(400)
  browser.kill()
  await wait(200)
  try {
    fs.rmSync(dir, { recursive: true, force: true })
  } catch {}
  process.exit(code)
}

const guard = setTimeout(() => {
  console.error('Timed out')
  finish(1)
}, 100000)

const send = (method, params = {}) =>
  new Promise(r => {
    calls.set(++id, r)
    ws.send(JSON.stringify({ id, method, params }))
  })

const run = async code => {
  const r = await send('Runtime.evaluate', {
    expression: code,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  })
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}

const open = async url => {
  const t = Date.now()
  await send('Page.navigate', { url })
  for (let i = 0; i < 300; i++) {
    await wait(150)
    const s = await run(
      'window.Aether?.ready?1:document.body?.classList.contains("failed")?document.getElementById("phase").textContent:0'
    ).catch(() => 0)
    if (s === 1) return ((Date.now() - t) / 1000).toFixed(1) + ' s'
    if (s) throw Error(s)
  }
  throw Error('Did not start')
}

const mouse = (type, x, y, o = {}) =>
  send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
    ...o
  })

const drag = async (a, b, o) => {
  await mouse('mousePressed', ...a, o)
  for (let i = 1; i <= 6; i++)
    await mouse('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6, o)
  await mouse('mouseReleased', ...b, o)
}

const key = async (code, k, ms = 30, modifiers = 0) => {
  const p = {
    code,
    key: k,
    modifiers,
    windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : code === 'Escape' ? 27 : 0
  }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p })
  await wait(ms)
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p })
}

const pos = n => run(`Aether.props.get('${n}').position.toArray()`),
  cam = () => run('Aether.cam.position.toArray()'),
  near = (a, b, e = 1e-3) => a.every((v, i) => Math.abs(v - b[i]) < e),
  flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2])

const centre = q =>
  run(
    `(()=>{const r=document.querySelector(${JSON.stringify(q)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`
  )

const clean = async () => {
  const gl = await run('Aether.renderer.getContext().getError()')
  ok('no errors', gl === 0 && !errors.length, (gl ? 'WebGL error ' + gl + ' ' : '') + errors.join('\n'))
}

const light = () =>
  run(
    `(()=>{const A=Aether;A.draw(.016);const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.drawImage(A.canvas,0,0,32,32);const d=x.getImageData(0,0,32,32).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s/3072})()`
  )

try {
  for (let i = 0; i < 60 && !ws; i++) {
    await wait(150)
    try {
      ws = new WebSocket(
        (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page')
          .webSocketDebuggerUrl
      )
    } catch {}
  }
  await new Promise(r => (ws.onopen = r))
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.id) {
      calls.get(m.id)?.(m.result || { result: {}, exceptionDetails: { text: m.error?.message } })
      calls.delete(m.id)
    }
    if (m.method === 'Runtime.exceptionThrown')
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push(
        m.params.args
          .map(a => a.value || a.description)
          .join(' ')
          .slice(0, 400)
      )
  }
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await send('Page.bringToFront')
  const step = `window.V=(x,y,z)=>Aether.cam.position.clone().set(x,y,z);window.f=(n,d=1)=>{for(let i=0;i<n;i++){Aether.time+=1/60;Aether.stepScene(1/60);if(d&&i%d===d-1)Aether.draw(1/60)}};Aether.manual=true;`
  if (part === 'edit') {
    console.log('Editor')
    ok('opens in Edit mode', true, await open(editor))
    ok('is not playing', await run('!Aether.playing'))
    ok(
      'the explosives bar is hidden while editing',
      (await run('getComputedStyle(document.getElementById("arms")).display')) === 'none'
    )
    const name = 'Column 2'
    await run(
      `(()=>{const A=Aether,g=A.props.get('${name}').position,c=A.cam;c.position.set(g.x+.8,1.7,g.z+3.4);c.lookAt(g.x,1.2,g.z)})()`
    )
    await wait(300)
    const p = await run(
      `(()=>{const g=Aether.props.get('${name}'),r=document.getElementById('view').getBoundingClientRect(),v=g.position.clone();v.y+=1.2;v.x+=.02;v.z+=.1;v.project(Aether.cam);return [r.left+(v.x+1)/2*r.width,r.top+(1-v.y)/2*r.height]})()`
    )
    await mouse('mousePressed', ...p)
    await mouse('mouseReleased', ...p)
    const got = await run('document.querySelector(".row.on span")?.textContent')
    ok('click selects a prop', got === name, got)
    const before = await pos(name)
    await drag(p, [p[0] - 90, p[1] + 14], { modifiers: 8 })
    const moved = await pos(name)
    ok(
      'Shift-drag moves it',
      flat(moved, before) > 0.1 && flat(moved, before) < 6 && moved[1] === before[1],
      flat(moved, before).toFixed(2) + ' m'
    )
    await key('KeyZ', 'z', 30, 2)
    ok('undo restores it', near(await pos(name), before, 1e-4))
    await key('KeyZ', 'z', 30, 10)
    ok('redo moves it again', near(await pos(name), moved, 1e-4))
    await run(
      `document.querySelector('[data-tab="1"]').click();for(const [k,v] of [['tunnelFire',.4],['waterFoam',.5],['blastPower',1.3]]){const s=document.getElementById('set-'+k);s.dispatchEvent(new PointerEvent('pointerdown'));s.value=v;s.dispatchEvent(new Event('input'))}`
    )
    const set = await run('[Aether.cfg.tunnelFire,Aether.cfg.waterFoam,Aether.cfg.blastPower]')
    ok('fire, water and blast sliders change the scene', near(set, [0.4, 0.5, 1.3]), set.join())
    await run('Aether.go(7)')
    const view = await cam()
    await key('KeyS', 's', 30, 2)
    ok('saves on the device', await run('!!localStorage.getItem("aether-12.1-flooded-subway")'))
    await run('document.getElementById("play").click()')
    ok('Play starts at walking height', Math.abs((await cam())[1] - 1.64) < 0.5)
    ok(
      'and shows the explosives bar',
      (await run('getComputedStyle(document.getElementById("arms")).display')) === 'flex'
    )
    const a = await cam()
    await key('KeyW', 'w', 900)
    ok('walks forward', flat(await cam(), a) > 0.4, flat(await cam(), a).toFixed(2) + ' m')
    const c = await centre('#view')
    await mouse('mousePressed', ...c)
    await wait(200)
    await mouse('mouseReleased', ...c)
    let blown = 0
    for (let i = 0; i < 30 && !blown; i++) {
      await wait(150)
      blown = await run('Aether.field.u.aeBurns.value+Aether.smog*0')
    }
    ok('a click throws a charge and it goes off', blown > 0)
    await key('Escape', 'Escape')
    await wait(200)
    if (await run('Aether.playing')) await key('Escape', 'Escape')
    ok('Esc returns to the same view', near(await cam(), view, 1e-6) && !(await run('Aether.playing')))
    ok(
      'scene file round trip',
      await run(
        `(()=>{const s=JSON.stringify(Aether.snapshot());Aether.restore(JSON.parse(s));return JSON.stringify(Aether.snapshot())===s})()`
      )
    )
    ok(
      'rejects foreign files',
      await run(
        `(()=>{const s=JSON.stringify(Aether.snapshot());try{Aether.restore({version:9});return false}catch{return s===JSON.stringify(Aether.snapshot())}})()`
      )
    )
    fs.writeFileSync(path.join(dir, 'game.html'), await run('Aether.playable()'))
    await open(editor)
    ok('reopening keeps the moved column', near(await pos(name), moved))
    ok(
      'and the settings',
      near(await run('[Aether.cfg.tunnelFire,Aether.cfg.waterFoam,Aether.cfg.blastPower]'), [0.4, 0.5, 1.3])
    )
    ok('and the view', near(await cam(), view))
    await open(pathToFileURL(path.join(dir, 'game.html')).href)
    ok('the exported page carries the edits', (await run('Aether.playing')) && near(await pos(name), moved))
    await clean()
  }
  if (part === 'blast') {
    console.log('Explosions')
    await open(editor)
    await run(
      step
        + `window.state=()=>JSON.stringify([Aether.trainGlass.list.map((_,i)=>Aether.trainGlass.state[i]),Aether.tubesAll.map(t=>[t.health,t.base])]);window.first=state();window.gone=p=>Aether.tiles.smash(p,.001).length`
    )
    for (const [i, name] of ['charge', 'fuel can', 'big charge'].entries()) {
      const r = await run(
        `(()=>{const A=Aether;A.repair();A.cam.position.set(-2.6,1.6,4);A.weapon=${i};const o=A.toss(V(.05,-.1,-1).normalize(),.3),from=o.p.z;let n=0;while(!A.field.u.aeBurns.value&&n<600){f(1,0);n++}return [n/60,from-o.p.z,o.kind.fuse]})()`
      )
      ok(
        name + (i === 1 ? ' bursts where it lands' : ' goes off when its fuse runs out'),
        i === 1 ? r[0] > 0.2 && r[0] < 5 : Math.abs(r[0] - r[2]) < 0.05,
        r[0].toFixed(2) + ' s, ' + r[1].toFixed(1) + ' m away'
      )
    }
    const wall = await run(
      `(()=>{const A=Aether;A.repair();const all=A.debris.pools;A.detonate(0,V(2.4,1.1,1));const n=all.tile.next;A.repair();return n})()`
    )
    ok('a blast at the wall knocks tiles off', wall > 15, wall + ' pieces')
    const glass = await run(
      `(()=>{const A=Aether;A.repair();const a=state();A.detonate(2,V(-6.7,1,2));const b=state();return [a===first,a!==b,A.debris.pools.glass.next]})()`
    )
    ok(
      'a blast by the train breaks its windows',
      glass[0] && glass[1] && glass[2] > 20,
      glass[2] + ' pieces of glass'
    )
    const stay = await run(
      `(()=>{const A=Aether;for(let k=0;k<6;k++){A.detonate(k%3,V([-3,2.3,-6.8,.4,-3,-5][k],[.1,1,1,-1,3.6,.1][k],8-5*k));f(20,10)}f(420,30);let n=0,bad=[];for(const k in A.debris.pools)for(const b of A.debris.pools[k].list.slice(0,A.debris.pools[k].mesh.count)){n++;const p=b.p;if(!(p.x>-11.1&&p.x<2.95&&p.y>-1.6&&p.y<4.2&&p.z<13.2&&p.z>-46.5))bad.push([k,...p.toArray().map(v=>+v.toFixed(2)),b.on])}return [n,bad.length,JSON.stringify(bad.slice(0,4))]})()`
    )
    ok(
      'debris stays inside the station',
      stay[1] === 0,
      stay[0] + ' pieces, ' + stay[1] + ' out ' + (stay[1] ? stay[2] : '')
    )
    const rest = await run(
      `(()=>{const p=Aether.debris.pools;let on=0;for(const k in p)for(const b of p[k].list)on+=b.on;return on})()`
    )
    ok('and comes to rest', rest < 40, rest + ' still moving after 7 s')
    const pic = await run(
      `(()=>{const A=Aether;const c=document.createElement('canvas');c.width=64;c.height=36;const x=c.getContext('2d',{willReadFrequently:true});window.snap=()=>{A.draw(1/60);x.drawImage(A.canvas,0,0,64,36);return [...x.getImageData(0,0,64,36).data]};window.diff=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;A.cfg.grain=0;A.cfg.flicker=0;A.cfg.tunnelFire=0;A.repair();A.water.clear();A.cam.position.set(-2.7,1.6,9);A.cam.lookAt(-1.6,1.1,-10);A.cam.updateMatrixWorld();f(150,10);const a=snap();A.detonate(0,V(-3,.1,3));f(24,6);const hit=snap();f(480,20);const scar=snap();A.repair();A.water.clear();A.spray.clear();f(150,10);const b=snap();return [diff(a,hit),diff(a,scar),diff(a,b),state()===first]})()`
    )
    ok(
      'a blast fills the view, then leaves a mark',
      pic[0] > 12 && pic[1] > 0.6,
      pic
        .slice(0, 2)
        .map(v => v.toFixed(1))
        .join(' then ')
    )
    ok('Repair puts everything back', pic[3] && pic[2] < pic[1], pic[2].toFixed(2) + ' of 255 different')
    const surge = await run(
      `(()=>{const A=Aether;A.cfg.tunnelFire=0;A.cam.position.set(-1.6,1.5,-6);A.cam.lookAt(-1.2,1,-20);A.cam.updateMatrixWorld();f(20,5);const a=snap();A.fireball();f(45,9);const b=snap();const l=A.fireLevel;f(680,34);return [diff(a,b),l,A.inferno.age]})()`
    )
    ok(
      'the tunnel fireball reaches you and burns out',
      surge[0] > 25 && surge[1] > 1 && surge[2] < 0,
      'light ' + surge[1].toFixed(1)
    )
    const off = await run(
      `(()=>{const A=Aether;A.repair();A.cfg.damage=0;A.detonate(2,V(2.3,1,1));const r=[A.field.u.aeBurns.value,A.debris.pools.tile.next];A.cfg.damage=1;A.repair();return r})()`
    )
    ok('Damage at zero leaves the station whole', off[0] === 0 && off[1] === 0)
    await clean()
  }
  if (part === 'water') {
    console.log('Water')
    await open(editor)
    await run(
      step
        + `window.wave=()=>{let m=0;for(let x=-1.6;x<2.4;x+=.2)for(let z=-2;z<4;z+=.2)m=Math.max(m,Math.abs(Aether.water.heightAt(x,z)+.55));return m};Aether.cfg.damage=0`
    )
    const w = await run(
      `(()=>{const A=Aether;A.repair();A.water.clear();A.spray.clear();f(30,10);A.weapon=0;A.cfg.fuse=3;A.cam.position.set(-2.2,1.6,3);A.toss(V(.7,-.5,-.6).normalize(),0);const drops=()=>A.spray.landings?.length??0;let most=0;for(let i=0;i<60;i++){f(1,0);most=Math.max(most,wave())}A.repair();return [most]})()`
    )
    ok('a charge that falls in makes waves', w[0] > 0.004, (w[0] * 100).toFixed(1) + ' cm')
    const b = await run(
      `(()=>{const A=Aether;A.water.clear();A.cfg.fuse=1;A.detonate(0,V(.4,-1.2,1));let most=0;for(let i=0;i<50;i++){f(1,6);most=Math.max(most,wave())}f(900,30);return [most,wave()]})()`
    )
    ok('an underwater charge throws up big waves', b[0] > 0.05 && b[0] < 1.5, (b[0] * 100).toFixed(0) + ' cm')
    ok('which settle again', b[1] < b[0] * 0.35, (b[1] * 100).toFixed(1) + ' cm after 15 s')
    const look = await run(
      `(()=>{const A=Aether,c=document.createElement('canvas');c.width=80;c.height=45;const x=c.getContext('2d',{willReadFrequently:true}),snap=()=>{A.draw(1/60);A.draw(1/60);x.drawImage(A.canvas,0,0,80,45);return [...x.getImageData(0,24,80,21).data]},d=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length;A.repair();A.water.clear();A.cfg.grain=0;A.cfg.adapt=0;A.cam.position.set(.4,.9,4);A.cam.lookAt(.4,-.4,-6);A.cam.updateMatrixWorld();f(20,5);const out={};const base=snap();for(const k of ['waterClarity','waterRipples','waterReflect']){A.cfg[k]=0;out[k]=d(base,snap());A.cfg[k]=1}return out})()`
    )
    for (const k in look) ok(k + ' changes the picture', look[k] > 0.15, look[k].toFixed(2))
    await clean()
  }
  if (part === 'walk') {
    console.log('Walking')
    await open(editor)
    await run(
      step
        + `document.getElementById('play').click();window.go=(x,z,yaw,s,y=1.64)=>{const c=Aether.cam;c.position.set(x,y,z);c.rotation.set(0,yaw,0);for(let i=0;i<s*60;i++)Aether.walk(1/60,0,-1,false);return c.position.toArray()}`
    )
    const down = await run(
      `(()=>{const c=Aether.cam;go(-2.4,12.7,-Math.PI/2,1);const a=c.position.toArray();const b=go(a[0],a[2],0,4,a[1]);return [a,b]})()`
    )
    ok(
      'the steps lead down into the water',
      down[1][1] < 0.45 && down[1][2] < 10.4,
      'eyes at ' + down[1][1].toFixed(2) + ' m'
    )
    const up = await run(`(()=>{const a=go(-1.4,9.6,Math.PI,5,.19);return a})()`)
    ok('and back up again', up[1] > 1.4, 'eyes at ' + up[1].toFixed(2) + ' m')
    const wade = await run(`(()=>{const a=go(0,6,0,2,.19),b=go(-3,6.8,0,2);return [6-a[2],6.8-b[2]]})()`)
    ok(
      'wading is slower than walking',
      wade[0] < wade[1] * 0.85,
      wade.map(v => v.toFixed(1)).join(' m and ') + ' m'
    )
    const deep = await run(`go(.4,-22,0,14,.19)`)
    ok('you can wade into the tunnel', deep[2] < -26, 'to ' + deep[2].toFixed(1))
    const bad = await run(
      `(()=>{const bad=[];for(const x of [-6.4,-4.6,-2.4,.4])for(let z=-20;z<12;z+=4)for(let k=0;k<8;k++){const p=go(x,z,k*Math.PI/4,5,x>-1.9?.19:1.64);if(!(p[0]>-11.05&&p[0]<2.75&&p[2]<13&&p[2]>-46))bad.push([x,z,k])}return bad})()`
    )
    ok('walls stop you everywhere', !bad.length, bad.slice(0, 3).join(' '))
    const train = await run(
      `(()=>{const out=[];for(const [z0,z1] of Aether.trainGaps.map(g=>Array.isArray(g)?g:[g.z0,g.z1])){const p=go(-6.4,(z0+z1)/2,Math.PI/2,2.5);out.push(p[0])}return out})()`
    )
    ok(
      'the open train doors let you in',
      train.length && train.every(x => x < -7.8),
      train.map(x => x.toFixed(1)).join(', ')
    )
    const post = await run(`(()=>{const p=go(-3.7,8.2,0,3);return p})()`)
    ok('columns stop you', post[2] > 6, 'at ' + post[2].toFixed(2))
    const shut = await run(
      `(()=>{Aether.setDoors(0);const p=go(-6.4,3.2,Math.PI/2,2.5);Aether.setDoors(1);return p[0]})()`
    )
    ok('closed train doors keep you out', shut > -7.4, 'at ' + shut.toFixed(2))
    const strap = await run(
      `(()=>{const m=[...Aether.carriages[0].straps.merged.values()][0],was=m.p.array.slice();Aether.rockStraps(2);for(let i=0;i<8;i++)Aether.stepStraps(1/60);const far=Math.max(...m.p.array.map((v,i)=>Math.abs(v-was[i])));for(let i=0;i<1500;i++)Aether.stepStraps(1/60);const back=Math.max(...m.p.array.map((v,i)=>Math.abs(v-was[i])));return [far,back]})()`
    )
    ok(
      'the straps swing and hang still again',
      strap[0] > 0.02 && strap[1] < 1e-4,
      strap.map(v => v.toFixed(3)).join(' m, then ') + ' m'
    )
    await clean()
  }
  if (part === 'film') {
    console.log('The film')
    ok('opens in Edit', true, await open(editor))
    await run('Aether.manual=true')
    const first = await cam()
    await run(`document.getElementById('watch').click()`)
    const tell = `(()=>{const A=Aether;return {on:A.film.on,t:A.film.t,door:A.doors[0].open,power:A.tubesAll.filter(l=>l.fixed).reduce((a,l)=>{a[l.car]=Math.max(a[l.car]||0,l.level);return a},[]),front:A.inferno.run?A.inferno.front:-99,fade:A.fade,x:A.cam.position.x}})()`
    const to = t =>
      run(
        `(()=>{const A=Aether;while(A.film.on&&A.film.t<${t}){A.time+=1/30;A.film.step(1/30);A.stepScene(1/30);A.movePerson(1/30)}return ${tell}})()`
      )
    const a = await to(4)
    ok('starts with the doors shut and the train dark', a.on && a.door === 0 && Math.max(...a.power) === 0)
    const b = await to(10.6)
    ok(
      'the far car wakes first',
      b.power[2] > 0.5 && !b.power[0] && !b.power[1],
      b.power.map(v => v.toFixed(1)).join(' ')
    )
    const him = await run(`Aether.person.root.visible&&Aether.person.meshes.length`)
    ok('he is there, seen from his own eyes', him > 5)
    const c = await to(21)
    ok(
      'then every car',
      c.power.slice(1).every(v => v > 0.3)
    )
    const seen = await run(`(()=>{Aether.draw(1/60);return Aether.cam.position.y<1.4})()`)
    ok('he leans down to the window', seen)
    const p1 = await to(31.2),
      p2 = await to(32.4),
      p3 = await to(36.4),
      p4 = await to(41)
    ok(
      'the doors fight him: they give, snap back, stick, then give way',
      p1.door > 0.08 && p1.door < 0.2 && p2.door === 0 && p3.door > 0.25 && p3.door < 0.4 && p4.door > 0.8,
      [p1, p2, p3, p4].map(p => p.door.toFixed(2)).join(' ')
    )
    const d = await to(44.5)
    ok(
      'fire runs down the platform while he runs down the car',
      d.front > -4 && d.x < -8.5,
      'at ' + d.front.toFixed(1)
    )
    const e = await to(48.9)
    const reach = await run('Aether.flashover.state.reach'),
      toe = await run(
        `Math.min(...['toeL','toeR'].map(n=>{const P=Aether.person,m=P.bones.find(b=>b.name===n).matrixWorld,v=Aether.cam.position.clone().setFromMatrixPosition(m).applyMatrix4(P.root.matrix);return v.z}))`
      )
    ok('it pours in through the door he left open', e.door > 0.8 && reach > 3)
    ok(
      'and rolls along the car to where he lies',
      3.2 + reach > toe,
      'fire ' + (3.2 + reach).toFixed(1) + ' m, shoes ' + toe.toFixed(1) + ' m'
    )
    await to(49.9)
    const calm = await run('Aether.flashover.state.heat')
    ok('then it is sucked back out', calm < 0.35, 'heat ' + calm.toFixed(2))
    await to(50.6)
    const hit = await run('Aether.flashover.state.heat')
    ok('and the blast comes back for him', hit > 3 && hit > calm * 6, 'heat ' + hit.toFixed(2))
    ok('seen through the camcorder', await run('Aether.tape.on&&Aether.tape.level>1&&Aether.tape.gate===0'))
    const f = await to(50.95)
    ok('the recording dies at 51 seconds', f.on && (await run('Aether.tape.gate===1')))
    await to(52)
    ok(
      'and returns to the same editing view',
      near(await cam(), first, 0.001)
        && !(await run('Aether.playing'))
        && (await run(
          'Aether.fade===1&&!Aether.tape.on&&Aether.doors[0].open===1&&!Aether.person.root.visible'
        ))
    )
    await run(`Aether.watch();Aether.film.step(1);Aether.edit()`)
    ok('leaving early works too', near(await cam(), first, 0.001) && !(await run('Aether.film.on')))
    await clean()
  }
  if (part === 'visit') {
    console.log('Visitor page')
    ok('loads on a first visit', true, await open(walk))
    ok(
      'shows the start screen',
      await run('document.body.classList.contains("visiting")&&!document.body.classList.contains("started")')
    )
    const at = await cam()
    await key('KeyD', 'd', 500)
    ok('nobody moves before Walk in', near(await cam(), at, 0.02))
    const e = await centre('#enter')
    await mouse('mousePressed', ...e)
    await mouse('mouseReleased', ...e)
    await wait(500)
    ok('Walk in starts it', await run('document.body.classList.contains("started")'))
    ok('with the sound on', (await run('document.getElementById("sound").textContent')) === 'Sound on')
    const a = await cam()
    await key('KeyW', 'w', 900)
    ok('walks', flat(await cam(), a) > 0.5, flat(await cam(), a).toFixed(2) + ' m')
    await key('Digit2', '2')
    ok(
      '2 picks the fuel can',
      (await run('Aether.weapon')) === 1
        && (await run('document.querySelector("#arms [aria-pressed=true]").textContent')) === 'Fuel can'
    )
    await mouse('mousePressed', 640, 420)
    await wait(150)
    await mouse('mouseReleased', 640, 420)
    let lit = 0
    for (let i = 0; i < 40 && !lit; i++) {
      await wait(120)
      lit = await run('Aether.field.u.aeBurns.value')
    }
    ok('a click throws it and it bursts, even if the browser refuses to capture the mouse', lit > 0)
    await run('Aether.repair()')
    await run(
      `Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>Aether.canvas});document.dispatchEvent(new Event('pointerlockchange'))`
    )
    const n0 = await run(
      'window.thrown=0,(t=>Aether.toss=(...a)=>{window.thrown++;return t(...a)})(Aether.toss),0'
    )
    await mouse('mousePressed', 640, 420)
    await wait(700)
    await mouse('mouseReleased', 640, 420)
    ok('it also throws with the mouse captured', (await run('window.thrown')) === n0 + 1)
    await key('KeyF', 'f')
    ok('F sets off the tunnel', (await run('Aether.inferno.age')) >= 0)
    await wait(1500)
    await key('KeyR', 'r')
    ok('R repairs the station', await run('Aether.field.u.aeBurns.value===0&&Aether.inferno.age<0'))
    await run('document.getElementById("sound").click()')
    ok('sound switches off', (await run('document.getElementById("sound").textContent')) === 'Sound off')
    const b = await light()
    ok('the picture is lit', b > 12 && b < 200, b.toFixed(0) + ' of 255')
    await clean()
  }
  if (part === 'phone') {
    console.log('Phone, 390 x 780')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 780,
      deviceScaleFactor: 3,
      mobile: true
    })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    ok('loads', true, await open(walk))
    ok('uses the phone settings', await run('Aether.small'))
    const touch = (type, ...pts) =>
        send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) }),
      e = await centre('#enter')
    await touch('touchStart', [...e, 0])
    await touch('touchEnd')
    await wait(400)
    ok('Walk in works by touch', await run('document.body.classList.contains("started")'))
    const b = await light()
    ok('the picture is not black', b > 10, b.toFixed(0) + ' of 255')
    const a = await cam()
    await touch('touchStart', [90, 600, 1])
    await touch('touchMove', [90, 540, 1])
    await wait(900)
    await touch('touchEnd')
    ok('left thumb walks', flat(await cam(), a) > 0.4, flat(await cam(), a).toFixed(2) + ' m')
    const y = await run('Aether.cam.rotation.y')
    await touch('touchStart', [300, 400, 1])
    for (let i = 1; i < 9; i++) await touch('touchMove', [300 - i * 10, 400, 1])
    await touch('touchEnd')
    await wait(300)
    ok('right thumb looks', Math.abs((await run('Aether.cam.rotation.y')) - y) > 0.2)
    ok('looking around does not throw', (await run('Aether.field.u.aeBurns.value')) === 0)
    const can = await centre('#arms [data-arm="1"]')
    await touch('touchStart', [...can, 1])
    await touch('touchEnd')
    await wait(200)
    ok('the bar picks the fuel can', (await run('Aether.weapon')) === 1)
    await touch('touchStart', [280, 380, 1])
    await touch('touchEnd')
    let lit = 0
    for (let i = 0; i < 40 && !lit; i++) {
      await wait(150)
      lit = await run('Aether.field.u.aeBurns.value')
    }
    ok('a tap throws it', lit > 0)
    ok('nothing spills off the screen', await run('document.documentElement.scrollWidth<=innerWidth'))
    ok(
      'controls fit',
      await run(
        `[...document.querySelectorAll('#topbar button,#travel,#arms')].every(b=>{const r=b.getBoundingClientRect();return !r.width||r.left>=0&&r.right<=innerWidth+.5})`
      )
    )
    fs.writeFileSync(
      'dist/phone.png',
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    )
    await clean()
  }
  if (part === 'speed') {
    console.log('Speed, live at 1920 x 1080')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    })
    await open(walk)
    await run('document.getElementById("enter").click()')
    await run(
      `window.rate=(ms)=>new Promise(done=>{let n=0,t0=0,last=0,worst=0;const f=t=>{if(!t0)t0=t;else{n++;worst=Math.max(worst,t-last)}last=t;if(t-t0>ms)done([n*1000/(t-t0),worst]);else requestAnimationFrame(f)};requestAnimationFrame(f)});window.V=(x,y,z)=>Aether.cam.position.clone().set(x,y,z)`
    )
    await run('rate(2500)')
    const size = () => run('Aether.canvas.width+" x "+Aether.canvas.height')
    const show = async (name, floor, ms, before) => {
      if (before) await run(`void(()=>{${before}})()`)
      const r = await run(`rate(${ms})`)
      ok(
        name,
        r[0] > floor,
        r[0].toFixed(0) + ' fps, longest frame ' + r[1].toFixed(0) + ' ms, drawn at ' + (await size())
      )
    }
    await show('standing on the platform', 55, 3000)
    await show('one charge', 50, 3000, 'Aether.detonate(0,V(-3,.1,0))')
    await show('a fuel can', 50, 4000, 'Aether.detonate(1,V(-3,.1,-3))')
    await show('a big charge under water', 45, 3000, 'Aether.detonate(2,V(.4,-1.2,0))')
    await show('the tunnel fireball', 50, 3000, 'Aether.repair();Aether.fireball()')
    await show('fire running down the platform', 45, 3500, 'Aether.repair();Aether.fireball(true)')
    await run('Aether.repair();rate(400)')
    await show(
      'five blasts at once',
      30,
      4000,
      'for(let k=0;k<5;k++)Aether.detonate(k%3,V(-3.2+k*.7,.1,3-3*k))'
    )
    await clean()
  }
  done()
  clearTimeout(guard)
  await finish(0)
} catch (e) {
  console.error('FAILED', e.message, errors.join('\n'))
  clearTimeout(guard)
  await finish(1)
}
