import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { loadEnv } from 'vite'
import { Resvg } from '@resvg/resvg-js'
import { studioModels } from '../src/studio/science.ts'
const domain = loadEnv('production', process.cwd()).VITE_SOUVIX_WEBSITE
let origin = ''
if (domain) {
  const url = new URL(domain)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.href.length > 56
  )
    throw Error('Use a short verified HTTPS website without credentials, query or fragment.')
  origin = url.origin
}
const base = await readFile('dist/index.html', 'utf8')
const mark = await readFile('public/mark.svg', 'utf8')
const escape = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const paths = []
const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()
for (const n of [192, 512]) await writeFile('dist/mark-' + n + '.png', png(mark, n))
async function page(path, title, summary, body) {
  paths.push(path)
  await mkdir('dist' + path, { recursive: true })
  const social = origin + path + 'social.png'
  const html = base
    .replace(/<title>.*?<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(
      /<meta name="description"[^>]*>/,
      `<meta name="description" content="${escape(summary)}">
    <meta property="og:title" content="${escape(title)}">
    <meta property="og:description" content="${escape(summary)}">
    <meta property="og:image" content="${escape(social)}">
    <meta property="og:type" content="website">
    <meta name="twitter:card" content="summary_large_image">
    ${origin ? '<link rel="canonical" href="' + origin + path + '"><meta property="og:url" content="' + origin + path + '">' : ''}`,
    )
    .replace(
      '<div id="root"></div>',
      '<div id="root"><main><h1>' +
        escape(title) +
        '</h1><p>' +
        escape(summary) +
        '</p>' +
        body +
        '</main></div>',
    )
  await writeFile('dist' + path + 'index.html', html)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#b9aeff"/><circle cx="1020" cy="40" r="260" fill="#fdcc88"/><ellipse cx="1020" cy="60" rx="390" ry="120" transform="rotate(-23 1020 60)" fill="none" stroke="#fff" stroke-width="20"/><g transform="translate(68 60) scale(.17)">${mark}</g><g fill="#111522" font-family="DejaVu Sans" font-weight="bold"><text x="180" y="120" font-size="36">SOUVIX SIMULATE</text><text x="72" y="405" font-size="${Math.min(90, 1590 / title.split(' · ')[0].length)}">${escape(title.split(' · ')[0])}</text><text x="75" y="500" font-size="36">Interactive science studio</text></g></svg>`
  await writeFile('dist' + path + 'social.png', png(svg, 1200))
}
const library = '<a href="/simulations/">Explore interactive simulations</a>'
await page(
  '/',
  'SOUVIX SIMULATE',
  'Create, investigate and animate scientific models in your browser. Build scenes and export images and videos.',
  library,
)
await page(
  '/simulations/',
  'Interactive simulations · Souvix Simulate',
  'Search, play and remix educational experiments.',
  studioModels
    .map(
      (m) =>
        '<p><a href="/simulations/' + m.id + '/">' + escape(m.name) + '</a> · ' + escape(m.summary) + '</p>',
    )
    .join(''),
)
for (const m of studioModels)
  await page(
    '/simulations/' + m.id + '/',
    m.name + ' · Souvix Simulate',
    m.summary,
    m.assumptions.map((a) => '<p>' + escape(a) + '</p>').join('') + library,
  )
if (origin) {
  await writeFile(
    'dist/sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      paths.map((path) => '<url><loc>' + origin + path + '</loc></url>').join('') +
      '</urlset>',
  )
  await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n')
} else
  console.log('Local build. Set VITE_SOUVIX_WEBSITE at build time for sitemap and absolute social links.')
// Cache only the build allowlist. Never cache provider traffic or project URLs.
const files = (await readdir('dist', { recursive: true }))
  .filter((p) => /\.(js|css|woff2|webmanifest|webp|svg)$|^mark-\d+.png$/.test(p) && p !== 'sw.js')
  .map((p) => '/' + p)
paths.push(...files)
const hash = createHash('sha256')
for (const p of paths)
  hash.update(p).update(await readFile('dist' + p + (p.endsWith('/') ? 'index.html' : '')))
const worker = `const name='souvix-static-${hash.digest('hex').slice(0, 16)}'
const files=${JSON.stringify(paths)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith('souvix-static-') && key!==name)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url)
  if(e.request.method!=='GET'||u.origin!==location.origin||!files.includes(u.pathname))return
  if(u.search && !(e.request.mode==='navigate' && u.pathname==='/' && ['?viewer','?classic'].includes(u.search)))return
  e.respondWith(caches.open(name).then(async c=>{
    const cached=await c.match(u.pathname)
    // Prefer the current build on navigation. Keep the installed release usable offline.
    if(e.request.mode==='navigate'){
      try{return await fetch(e.request,{cache:'no-cache'})}
      catch(error){if(cached)return cached;throw error}
    }
    return cached||fetch(e.request)
  }))
})`
await writeFile('dist/sw.js', worker)
console.log(
  'Generated',
  studioModels.length,
  'simulation pages and an offline cache of',
  paths.length,
  'files.',
)
