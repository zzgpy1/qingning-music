import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 80)
const DIST = path.resolve(__dirname, 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
}

/** 只代理这些域名的请求，避免变成开放代理 */
const ALLOW_HOSTS = [
  'music.163.com',
  'p1.music.126.net',
  'p2.music.126.net',
  'mobilecdn.kugou.com',
  'c.y.qq.com',
  'y.gtimg.cn',
  'search.kuwo.cn',
  'app.c.nf.migu.cn',
  'yy.kxwa.top',
  'fsandroid.tx.kugou.com'
]

function isAllowed(host) {
  return ALLOW_HOSTS.some((h) => host === h || host.endsWith('.' + h))
}

async function proxy(res, target) {
  let url
  try {
    url = new URL(target)
  } catch {
    res.writeHead(400).end('bad url')
    return
  }
  if (!/^https?:$/.test(url.protocol) || !isAllowed(url.hostname)) {
    res.writeHead(403).end('host not allowed')
    return
  }
  try {
    const r = await fetch(url.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        Accept: '*/*'
      },
      redirect: 'follow'
    })
    const buf = Buffer.from(await r.arrayBuffer())
    res.writeHead(r.status, {
      'Content-Type': r.headers.get('content-type') || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store'
    })
    res.end(buf)
  } catch (e) {
    res.writeHead(502).end('proxy error: ' + e.message)
  }
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`)

  if (u.pathname === '/api/fetch') {
    const target = u.searchParams.get('url')
    if (!target) {
      res.writeHead(400).end('missing url')
      return
    }
    await proxy(res, target)
    return
  }

  let filePath = path.join(DIST, decodeURIComponent(u.pathname))
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403).end('forbidden')
    return
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST, 'index.html')
  }
  fs.readFile(filePath, (err, buf) => {
    if (err) {
      res.writeHead(404).end('not found')
      return
    }
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400'
    })
    res.end(buf)
  })
})

server.listen(PORT, () => console.log(`青柠音乐 Web 版已启动，端口 ${PORT}`))
