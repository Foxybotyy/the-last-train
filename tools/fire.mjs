import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'
import { openChrome, pause } from './chrome.mjs'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const [out = 'dist/fire.png', times = '45.4,45.7,46,46.5', size = '640x360', cell = '0.05', view = ''] =
  process.argv.slice(2)
const [w, h] = size.split('x').map(Number)

const { outputFiles } = await esbuild.build({
  entryPoints: ['tools/fire.page.js'],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022'
})

fs.mkdirSync('dist', { recursive: true })

fs.writeFileSync(
  'dist/fire.html',
  '<!doctype html><meta charset="utf-8"><body><script type="module">'
    + outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
    + '</script>'
)

const chrome = await openChrome({
  profile: fs.mkdtempSync(path.join(os.tmpdir(), 'subway-fire-')),
  flags: ['--allow-file-access-from-files', `--window-size=${w},${h}`],
  onMessage: (type, text) =>
    /error|warn/.test(type) && !/X4000|X3595/.test(text) && console.log(type, text.slice(0, 1500))
})

await chrome.send('Page.navigate', { url: pathToFileURL(path.resolve('dist/fire.html')).href })

for (let i = 0; i < 100; i++) {
  if (await chrome.run('!!window.shoot').catch(() => 0)) break
  await pause(100)
}

const told = await chrome
  .run(`shoot([${times}],${w},${h},${cell},[${view}])`)
  .catch(e => String(e).slice(0, 1500))
const [text, image] = String(told).split('@@')
console.log(text)
if (image) fs.writeFileSync(out, Buffer.from(image.split(',')[1], 'base64'))
await chrome.close()
process.exit()
