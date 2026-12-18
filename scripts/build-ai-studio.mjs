import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// 宿主页与工作台 mountStudio 之间的桥接协议版本；两侧改动 bridge 字段时同步递增。
export const BRIDGE_VERSION = 2

const portal = fileURLToPath(new URL('../', import.meta.url))
const output = join(portal, 'public/yuxi-studio')
const engine = resolve(
  process.env.YUXI_FRONTEND_DIR || join(portal, '../yudao-yuxi-agent-python/frontend')
)
// 生产构建（--require-clean）忽略本地调试开关，版本锁、干净检出与桥接协议校验一律生效。
const production = process.argv.includes('--require-clean')
const unlocked = process.env.YUXI_ALLOW_UNLOCKED === '1' && !production
if (process.env.YUXI_ALLOW_UNLOCKED === '1' && production)
  console.warn('生产构建忽略 YUXI_ALLOW_UNLOCKED')

/** 期望的引擎提交：显式环境变量优先，否则读后端仓随附的三仓版本锁。 */
function expectedRevision() {
  if (process.env.YUXI_EXPECTED_REVISION) return process.env.YUXI_EXPECTED_REVISION
  const lock = join(portal, '../yudao-yuxi-cloud/integration/workspace/repositories.json')
  if (!existsSync(lock)) return ''
  const entry = JSON.parse(readFileSync(lock, 'utf8')).find(
    (item) => item.path === 'yudao-yuxi-agent-python'
  )
  return entry?.revision || ''
}

function requireLocked(actual, source) {
  const expected = expectedRevision()
  if (!expected) {
    if (unlocked) return console.warn('未找到 Yuxi 版本锁，按 YUXI_ALLOW_UNLOCKED=1 继续')
    throw new Error('未找到 Yuxi 版本锁：设置 YUXI_EXPECTED_REVISION 或检出 ../yudao-yuxi-cloud')
  }
  if (actual === expected) return
  const message = `${source} 的 Yuxi 提交 ${actual || '(未知)'} 与版本锁 ${expected} 不一致`
  if (!unlocked) throw new Error(message + '；本地调试可设置 YUXI_ALLOW_UNLOCKED=1')
  console.warn(message + '，按 YUXI_ALLOW_UNLOCKED=1 继续')
}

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
  const stamp = existsSync(join(assets, 'build.json'))
    ? JSON.parse(readFileSync(join(assets, 'build.json'), 'utf8'))
    : {}
  requireLocked(stamp.revision, '预构建产物')
  if (stamp.bridgeVersion !== BRIDGE_VERSION && !unlocked)
    throw new Error(`预构建产物的桥接协议 ${stamp.bridgeVersion} 与门户 ${BRIDGE_VERSION} 不一致`)
  cpSync(assets, output, { recursive: true })
  process.exit(0)
}

if (!existsSync(join(engine, 'pnpm-lock.yaml')))
  throw new Error('请先按工作区版本清单检出 Yuxi，或设置 YUXI_FRONTEND_DIR')
const git = (...args) =>
  execFileSync('git', ['-C', engine, ...args], { encoding: 'utf8' }).toString().trim()
const revision = git('rev-parse', 'HEAD')
requireLocked(revision, engine)
if (production && git('status', '--porcelain', '--', '.'))
  throw new Error(`${engine} 有未提交改动，生产构建需要干净检出`)

const options = { cwd: engine, stdio: 'inherit', shell: process.platform === 'win32' }
execFileSync('corepack', ['pnpm', 'install', '--frozen-lockfile'], options)
execFileSync(
  'corepack',
  ['pnpm', 'exec', 'vite', 'build', '--mode', 'yudao', '--outDir', output],
  options
)
writeFileSync(
  join(output, 'build.json'),
  JSON.stringify({ revision, bridgeVersion: BRIDGE_VERSION }, null, 2) + '\n'
)
