import { createReadStream, existsSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const rootDir = dirname(fileURLToPath(import.meta.url))

const PREVIEW_ASSET_PREFIX = /^\/(lab-previews|lab-thumbs|lab-gallery)\//
const ASSET_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}

const guardPreviewAssets = (middlewares) => {
  middlewares.use((req, res, next) => {
    let pathname
    try {
      pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname)
    } catch {
      return next()
    }
    if (!PREVIEW_ASSET_PREFIX.test(pathname) || pathname.includes('..')) {
      const accept = String(req.headers?.accept || '')
      const isAppRoute = pathname === '/' || pathname === '/lab' || pathname.startsWith('/lab/') || pathname.startsWith('/legal/')
      if (isAppRoute && accept.includes('text/html')) req.url = '/'
      return next()
    }
    res.setHeader('Access-Control-Allow-Origin', '*')
    const filePath = resolve(rootDir, 'public', `.${pathname}`)
    let isFile = false
    try {
      isFile = existsSync(filePath) && statSync(filePath).isFile()
    } catch {
      isFile = false
    }
    if (!isFile) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('Preview asset not found.')
      return undefined
    }
    const ext = pathname.slice(pathname.lastIndexOf('.')).toLowerCase()
    if (ASSET_MIME[ext]) res.setHeader('Content-Type', ASSET_MIME[ext])
    const size = statSync(filePath).size
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers?.range || ''))
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : 0
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < size) {
        res.statusCode = 206
        res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Length', String(end - start + 1))
        if (req.method === 'HEAD') return res.end()
        createReadStream(filePath, { start, end }).pipe(res)
        return undefined
      }
    }
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Content-Length', String(size))
    if (req.method === 'HEAD') return res.end()
    createReadStream(filePath).pipe(res)
    return undefined
  })
}

const labPreviewAssets = () => ({
  name: 'lab-preview-assets',
  configureServer(server) {
    guardPreviewAssets(server.middlewares)
  },
  configurePreviewServer(server) {
    guardPreviewAssets(server.middlewares)
  },
})

export default defineConfig({
  plugins: [react(), labPreviewAssets()],
  server: { port: 5173, strictPort: true },
})
