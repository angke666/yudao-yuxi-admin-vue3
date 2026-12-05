<template>
  <section class="native-studio">
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <p v-else-if="loading" role="status">正在加载 AI 工作台…</p>
    <div ref="target"></div>
  </section>
</template>
<script setup lang="ts">
import { formatToken, getAccessToken, getTenantId, getVisitTenantId } from '@/utils/auth'
import { useUserStore } from '@/store/modules/user'
import { studioJson } from './entry'
import { getInfo } from '@/api/login'
import { inMountOrder } from './mountQueue'
defineOptions({ name: 'NativeAiStudio' })
const router = useRouter(),
  route = useRoute(),
  target = ref<HTMLElement>(),
  loading = ref(true),
  error = ref('')
const paths: Record<string, string> = {
  chat: '/agent',
  space: '/workspace',
  agents: '/agent-manage?tab=agents',
  models: '/agent-manage?tab=providers',
  schedules: '/agent-manage?tab=schedules',
  integration: '/agent-manage?tab=integration',
  knowledge: '/extensions?tab=knowledge',
  skills: '/extensions?tab=skills',
  tools: '/extensions?tab=tools',
  mcp: '/extensions?tab=mcp',
  analytics: '/dashboard'
}
for (const section of [
  'prompts',
  'evaluation',
  'sessions',
  'feedback',
  'usage',
  'sandbox',
  'settings',
  'jobs'
])
  paths[section] = '/station/' + section
const base = '/yuxi-studio/'
const section =
  route.path === '/m/workbench'
    ? 'chat'
    : String(route.meta.query?.section || route.path.split('/').pop())
const tenant = getTenantId(),
  employee = useUserStore().getUser.id
let disposed = false,
  mounted: { unmount: () => void } | undefined
const styles: HTMLLinkElement[] = []
function headers() {
  const visit = getVisitTenantId()
  if (
    disposed ||
    getTenantId() !== tenant ||
    useUserStore().getUser.id !== employee ||
    !getAccessToken() ||
    (visit && String(visit) !== String(tenant))
  )
    throw new Error('当前访问租户或员工身份已变化，请重新进入工作台')
  return { Authorization: formatToken(getAccessToken()), 'tenant-id': String(tenant) }
}
function cleanup() {
  mounted?.unmount()
  mounted = undefined
  styles.splice(0).forEach((el) => el.remove())
}
onMounted(async () => {
  try {
    await inMountOrder(async () => {
      if (disposed || !target.value) return
      if (!Object.hasOwn(paths, section)) throw new Error('无效的芋道菜单')
      const access = await studioJson(
        '/admin-api/ai-platform/studio/entry/' + section,
        headers,
        getInfo
      )
      if (!Array.isArray(access.data)) throw new Error('工作台菜单响应格式异常，请核对服务版本')
      const me = await studioJson('/admin-api/ai-platform/studio/api/auth/me', headers, getInfo)
      if (!me.uid || !me.role) throw new Error('工作台用户响应格式异常，请核对 Yuxi 服务版本')
      const res = await fetch(base + 'studio-manifest.json', { cache: 'no-cache' })
      if (!res.ok) throw new Error('尚未部署工作台页面资源')
      const manifest = await res.json(),
        asset = manifest['src/app/main.js']
      if (!asset?.isEntry || asset.file !== 'studio.js') throw new Error('工作台页面资源版本有误')
      if (disposed) return
      const files = new Set<string>(),
        visited = new Set<string>()
      function visit(key: string) {
        if (visited.has(key)) return
        visited.add(key)
        const m = manifest[key]
        for (const name of m.imports || []) visit(name)
        for (const css of m.css || []) files.add(css)
      }
      visit('src/app/main.js')
      for (const name of files) {
        if (!/^assets\/[\w.-]+\.css$/.test(name)) throw new Error('无效的工作台样式')
        const link = document.createElement('link')
        link.rel = 'stylesheet'
        link.href = base + name
        document.head.append(link)
        styles.push(link)
      }
      const bundle = await import(/* @vite-ignore */ base + asset.file)
      if (disposed || !target.value) return
      async function navigate(key: string, native: string) {
        if (disposed || !access.data.includes(key + ':view') || !paths[key]) return
        const record = router
          .getRoutes()
          .find((r) => r.meta.query?.section === key || r.path === '/ai-studio/' + key)
        if (record) await router.push({ path: record.path, query: { native } })
      }
      const suggested = typeof route.query.native === 'string' ? route.query.native : ''
      const initial =
        suggested.startsWith('/') && !suggested.startsWith('//') ? suggested : paths[section]
      const callback = new URLSearchParams({ tab: 'mcp' })
      for (const k of ['mcp_oauth_result', 'mcp_oauth_error'])
        if (typeof route.query[k] === 'string') callback.set(k, String(route.query[k]))
      const oauthReturn = section === 'mcp' && callback.size > 1
      mounted = await bundle.mountStudio(
        target.value,
        {
          scope: String(tenant) + ':' + String(employee),
          element: target.value.parentElement,
          section,
          headers,
          navigate,
          location: (native: string) => {
            if (disposed) return
            const next = native === paths[section] ? undefined : native
            if (
              route.query.native !== next ||
              route.query.mcp_oauth_result ||
              route.query.mcp_oauth_error
            )
              void router.replace({
                query: {
                  ...route.query,
                  native: next,
                  mcp_oauth_result: undefined,
                  mcp_oauth_error: undefined
                }
              })
          },
          grants: access.data
        },
        oauthReturn ? '/extensions?' + callback.toString() : initial
      )
      if (disposed) cleanup()
    })
  } catch (e) {
    if (!disposed) error.value = e instanceof Error ? e.message : '工作台加载失败'
    cleanup()
  } finally {
    loading.value = false
  }
})
function verifyScope() {
  if (disposed) return
  try {
    headers()
  } catch {
    disposed = true
    error.value = '工作台身份已切换，请从当前账号的菜单重新进入'
    target.value?.replaceChildren()
    void inMountOrder(cleanup)
  }
}
const scopeCheck = window.setInterval(verifyScope, 750)
window.addEventListener('storage', verifyScope)
onBeforeUnmount(() => {
  clearInterval(scopeCheck)
  window.removeEventListener('storage', verifyScope)
  disposed = true
  void inMountOrder(cleanup)
})
</script>
<style scoped>
.native-studio {
  min-height: 70vh;
  position: relative;
}
</style>
