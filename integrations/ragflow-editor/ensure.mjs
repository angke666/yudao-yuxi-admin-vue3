import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const revision = 'db1cd5929a7885a3074547791f5ecc4d2f891739'
const integration = dirname(fileURLToPath(import.meta.url))
const root = resolve(integration, '../..')
const dest = join(root, 'public/ragflow-editor')
const stamp = join(dest, 'build.json')
const hash = createHash('sha256').update(revision)
for (const source of ['build.mjs', 'entry.tsx', 'transport.ts', 'portal.tsx']) {
  hash.update(readFileSync(join(integration, source)))
}
const fingerprint = hash.digest('hex')
if (
  existsSync(stamp) &&
  existsSync(join(dest, 'editor.js')) &&
  existsSync(join(dest, 'style.css')) &&
  JSON.parse(readFileSync(stamp, 'utf8')).fingerprint === fingerprint
) {
  process.exit(0)
}
function run(bin, args, cwd) {
  execFileSync(bin, args, { cwd, stdio: 'inherit' })
}
let web = process.argv[2] || process.env.RAGFLOW_WEB
if (!web) {
  const checkout = join(root, '.cache', 'ragflow-editor', revision)
  mkdirSync(checkout, { recursive: true })
  if (!existsSync(join(checkout, '.git'))) run('git', ['init', '-q'], checkout)
  let head
  try {
    head = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      cwd: checkout,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {}
  if (head !== revision) {
    run(
      'git',
      ['fetch', '--depth=1', 'https://github.com/infiniflow/ragflow.git', revision],
      checkout
    )
    run('git', ['checkout', '--quiet', '--detach', revision], checkout)
  }
  web = join(checkout, 'web')
}
web = resolve(web)
if (!existsSync(join(web, 'node_modules/vite/package.json'))) {
  run(
    'npm',
    [
      'ci',
      '--legacy-peer-deps',
      '--no-audit',
      '--no-fund',
      '--replace-registry-host=always',
      '--registry=' + (process.env.npm_config_registry || 'https://registry.npmjs.org')
    ],
    web
  )
}
run(
  process.execPath,
  ['--max-old-space-size=6144', join(integration, 'build.mjs'), web, dest],
  root
)
writeFileSync(stamp, JSON.stringify({ upstreamRevision: revision, fingerprint }) + '\n')
