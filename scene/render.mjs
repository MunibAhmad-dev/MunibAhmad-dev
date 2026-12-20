/**
 * Films scene.js into year.webp (the loop) and year.jpg (a still).
 *   node scene/render.mjs            whole film; needs ffmpeg
 *   node scene/render.mjs --still    one frame
 * With GITHUB_TOKEN set it first fetches the latest contribution calendar.
 */
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LOGIN = 'MunibAhmad-dev', WIDTH = 1280, HEIGHT = 540, SECONDS = 12, FPS = 16, QUALITY = 60
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), still = process.argv.includes('--still')

if (process.env.GITHUB_TOKEN) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` },
    body: JSON.stringify({ query: `{user(login:"${LOGIN}"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount weekday}}}}}}` }),
  })
  const weeks = (await r.json()).data?.user?.contributionsCollection.contributionCalendar.weeks
  if (!weeks?.length) throw new Error('GitHub sent no contribution calendar')
  const days = weeks.flatMap(w => w.contributionDays).map(d => ({ date: d.date, weekday: d.weekday, count: d.contributionCount }))
  fs.writeFileSync(path.join(root, 'scene/days.json'), JSON.stringify(days))
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }
const server = http.createServer((q, s) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))
  if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404).end(); return }
  s.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s)
}).listen(0, '127.0.0.1')
await new Promise(r => server.once('listening', r))

const browser = await chromium.launch({ channel: process.env.CI ? 'chrome' : undefined, args: process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'year-'))
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } })
  page.on('pageerror', e => { throw e }); page.setDefaultTimeout(120000)
  await page.goto(`http://127.0.0.1:${server.address().port}/scene/index.html?w=${WIDTH}&h=${HEIGHT}`)
  await page.waitForFunction(() => window.ready)
  const shoot = async (t, type, quality) => Buffer.from((await page.evaluate(([t, type, quality]) => { drawAt(t); return document.querySelector('canvas').toDataURL(type, quality) }, [t, type, quality])).split(',')[1], 'base64')
  fs.writeFileSync(path.join(root, 'year.jpg'), await shoot(0, 'image/jpeg', 0.9))
  if (!still) {
    const n = SECONDS * FPS
    for (let i = 0; i < n; i++) fs.writeFileSync(path.join(tmp, String(i).padStart(4, '0') + '.png'), await shoot(i / n, 'image/png'))
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'), '-c:v', 'libwebp_anim', '-quality', String(QUALITY), '-compression_level', '4', '-loop', '0', path.join(root, 'year.webp')])
    console.log('year.webp', (fs.statSync(path.join(root, 'year.webp')).size / 1e6).toFixed(2), 'MB,', n, 'frames')
  }
} finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
