import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))

const engine = JSON.parse(fs.readFileSync('package.json')).aether
const size = text => Math.round(text.length / 1024) + ' KiB'

async function bundle(entry, name, minify) {
  const out = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    minify,
    legalComments: 'inline',
    loader: { '.json': 'json', '.bin': 'binary' },
    define: { BUILD: JSON.stringify(name) }
  })
  return out.outputFiles[0].text
}

const station = await bundle('app/main.js', engine, !process.argv.includes('--dev'))

const notice =
  '<!--\n' + fs.readFileSync('licenses/three.js.txt', 'utf8').replaceAll('--', '—') + '\n--></head>'

const studio = fs
  .readFileSync('app/index.html', 'utf8')
  .replaceAll('VERSION', engine)
  .replace('{{CSS}}', () => fs.readFileSync('app/studio.css', 'utf8'))
  .replace('</head>', () => notice)
  .replace('{{CODE}}', () => station.replace(/<\/script/gi, '<\\/script'))

const visitor = studio
  .replace('<body>', '<body data-player>')
  .replace(/<title>.*?<\/title>/, '<title>Ash Street</title>')
  .replace('<span>Aether Studio ' + engine + '</span><br>', '')

fs.mkdirSync('dist', { recursive: true })
fs.writeFileSync('dist/studio.html', studio)
fs.writeFileSync('dist/index.html', visitor)

console.log('dist/index.html   walk around   ', size(visitor))
console.log('dist/studio.html  scene editor  ', size(studio))
