import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const portal = fileURLToPath(new URL('../', import.meta.url))
const engine = resolve(
  process.env.YUXI_FRONTEND_DIR || join(portal, '../yudao-yuxi-agent-python/frontend')
)
const prebuilt = process.env.YUXI_STUDIO_ASSETS_DIR
if (prebuilt) {
  const assets = resolve(prebuilt)
  const manifest = JSON.parse(readFileSync(join(assets, 'studio-manifest.json'), 'utf8'))
  if (manifest['src/app/main.js']?.file !== 'studio.js' || !existsSync(join(assets, 'studio.js')))
    throw new Error('原生工作台构建产物不完整')
  for (const entry of Object.values(manifest)) {
    for (const file of [entry.file, ...(entry.css || []), ...(entry.assets || [])]) {
      if (
        !file ||
        file.startsWith('/') ||
        file.split(/[\\/]/).includes('..') ||
        !existsSync(join(assets, file))
      )
        throw new Error('原生工作台清单引用了未知文件')
    }
  }
  cpSync(assets, join(portal, 'public/yuxi-studio'), { recursive: true })
  process.exit(0)
}
if (!existsSync(join(engine, 'pnpm-lock.yaml')))
  throw new Error('请先按工作区版本清单检出 Yuxi，或设置 YUXI_FRONTEND_DIR')
const options = { cwd: engine, stdio: 'inherit', shell: process.platform === 'win32' }
execFileSync('corepack', ['pnpm', 'install', '--frozen-lockfile'], options)
execFileSync(
  'corepack',
  [
    'pnpm',
    'exec',
    'vite',
    'build',
    '--mode',
    'yudao',
    '--outDir',
    join(portal, 'public/yuxi-studio')
  ],
  options
)
