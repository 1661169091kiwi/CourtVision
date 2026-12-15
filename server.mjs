import { attachRooms } from './src/pair-server.js'
import http from 'node:http'
import https from 'node:https'
import { readFileSync, createReadStream, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
const root = resolve('public'),
  port = Number(process.env.PORT || 4173)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.woff2': 'font/woff2',
}
function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = resolve(
      root,
      '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)),
    )
    if (!path.startsWith(root + sep) || !statSync(path).isFile()) throw Error()
    res.writeHead(200, {
      'content-type': types[extname(path)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    createReadStream(path).pipe(res)
  } catch {
    res.writeHead(404)
    res.end()
  }
}
const tls = process.env.CERT && process.env.KEY
const server = tls
  ? https.createServer({ cert: readFileSync(process.env.CERT), key: readFileSync(process.env.KEY) }, handle)
  : http.createServer(handle)
attachRooms(server)
server.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log((tls ? 'https' : 'http') + '://' + (process.env.HOST || '127.0.0.1') + ':' + port),
)
