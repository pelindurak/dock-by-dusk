import {readdir, readFile} from 'node:fs/promises'
import {createServer} from 'node:http'

const assets = new Map([
  ['/', ['game.html', 'text/html; charset=utf-8']],
  ['/game.html', ['game.html', 'text/html; charset=utf-8']],
  ['/game.js', ['game.js', 'text/javascript; charset=utf-8']],
  ['/harbor.css', ['harbor.css', 'text/css; charset=utf-8']],
  [
    '/pixelify-sans-latin-wght-normal.woff2',
    ['pixelify-sans-latin-wght-normal.woff2', 'font/woff2'],
  ],
])

for (const filename of await readdir(
  new URL('./public/art/', import.meta.url),
)) {
  if (filename.endsWith('.png'))
    assets.set(`/art/${filename}`, [`art/${filename}`, 'image/png'])
}

const port = Number(process.env.DOCK_BY_DUSK_PORT || 3000)
createServer(async (req, res) => {
  const asset = assets.get(req.url?.split('?')[0])
  if (!asset) {
    res.writeHead(404).end()
    return
  }
  const [filename, type] = asset
  try {
    const contents = await readFile(
      new URL(`./public/${filename}`, import.meta.url),
    )
    res.writeHead(200, {'Content-Type': type})
    res.end(contents)
  } catch {
    res.writeHead(503).end('Run npm run build before starting the preview.')
  }
}).listen(port, '127.0.0.1', () =>
  console.log(`Dock by Dusk preview: http://127.0.0.1:${port}`),
)
