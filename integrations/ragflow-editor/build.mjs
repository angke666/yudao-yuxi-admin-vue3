// Build against the unmodified RAGFlow v1.0.0 web checkout (db1cd592), after npm ci in that checkout.
import { createRequire } from 'node:module'
import { dirname, join, resolve, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  mkdtempSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  existsSync,
  readdirSync,
  renameSync
} from 'node:fs'

const integration = dirname(fileURLToPath(import.meta.url))
const upstream = resolve(process.argv[2] || process.env.RAGFLOW_WEB || '')
const upstreamRoot = resolve(process.env.RAGFLOW_ROOT || join(upstream, '..'))
const output = resolve(process.argv[3] || join(integration, '../../public/ragflow-editor'))
const req = createRequire(join(upstream, 'package.json'))
if (req('./package.json').version !== '1.0.0') throw new Error('需要 RAGFlow v1.0.0 的 web 目录')
const { build } = await import(pathToFileURL(req.resolve('vite')).href)
const { default: react } = await import(pathToFileURL(req.resolve('@vitejs/plugin-react')).href)
mkdirSync(dirname(output), { recursive: true })
if (
  existsSync(output) &&
  readdirSync(output).length &&
  !existsSync(join(output, 'RAGFlow-LICENSE.txt'))
) {
  throw new Error('编辑器构建输出目录必须为空或是此前生成的画布资源目录')
}
const delivery = mkdtempSync(join(dirname(output), '.ragflow-build-'))
const ready = join(delivery, 'ready')
const previous = join(delivery, 'previous')
const stage = mkdtempSync(join(upstream, '.yudao-canvas-'))
try {
  for (const name of ['entry.tsx', 'transport.ts', 'portal.tsx'])
    copyFileSync(join(integration, name), join(stage, name))
  const css = readFileSync(join(upstream, 'tailwind.css'), 'utf8').replace(/:root\b/g, ':host')
  writeFileSync(join(stage, 'upstream-style.css'), css)
  const sources = resolve(upstream, 'src')
  const requestFiles = new Set(
    ['utils/next-request', 'utils/request'].map((name) => join(sources, name))
  )
  const transport = join(stage, 'transport.ts')
  // Radix portals belong to this editor's shadow root, not the portal's document body.
  const rawPortal = req.resolve('@radix-ui/react-portal').replace(/index\.js$/, 'index.mjs')
  process.chdir(upstream)
  await build({
    configFile: false,
    root: upstream,
    publicDir: false,
    base: './',
    plugins: [
      {
        name: 'yudao-canvas-api',
        enforce: 'pre',
        resolveId(name, importer) {
          if (name === '__upstream_radix_portal__') return rawPortal
          if (name === '@radix-ui/react-portal') return join(stage, 'portal.tsx')
          const path = name.startsWith('@/')
            ? resolve(sources, name.slice(2))
            : name.startsWith('.') && importer
              ? resolve(dirname(importer), name)
              : ''
          if (requestFiles.has(path.replace(/\.tsx?$/, ''))) return transport
        }
      },
      react()
    ],
    resolve: {
      alias: [
        { find: '@', replacement: sources },
        { find: '@parent', replacement: upstreamRoot }
      ]
    },
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NODE_DEBUG': 'undefined' },
    css: {
      modules: { localsConvention: 'camelCase' },
      preprocessorOptions: {
        less: {
          javascriptEnabled: true,
          additionalData: '@import "@/less/variable.less"; @import "@/less/mixins.less";',
          modifyVars: { hack: 'true; @import "@/less/index.less";' }
        }
      }
    },
    build: {
      outDir: ready,
      emptyOutDir: false,
      target: 'es2022',
      minify: 'esbuild',
      reportCompressedSize: false,
      cssCodeSplit: false,
      rollupOptions: {
        input: join(stage, 'entry.tsx'),
        preserveEntrySignatures: 'strict',
        output: {
          entryFileNames: 'editor.js',
          chunkFileNames: 'chunks/[name]-[hash].js',
          assetFileNames: ({ name }) =>
            name && extname(name) === '.css' ? 'style.css' : 'assets/[name]-[hash][extname]'
        }
      }
    }
  })
  copyFileSync(join(upstreamRoot, 'LICENSE'), join(ready, 'RAGFlow-LICENSE.txt'))
  if (existsSync(output)) renameSync(output, previous)
  try {
    renameSync(ready, output)
  } catch (error) {
    if (existsSync(previous) && !existsSync(output)) renameSync(previous, output)
    throw error
  }
} finally {
  rmSync(stage, { recursive: true, force: true })
  if (existsSync(output) || !existsSync(previous))
    rmSync(delivery, { recursive: true, force: true })
}
