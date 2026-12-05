import { ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { http } from '@/http/http'
import { useUserStore } from '@/store/user'

export interface MobileConfig {
  revision: number
  name: string
  logo: string
  welcome: string
  homeAssistant: string
  shortcuts: { label: string; target: string }[]
  update: { action: 'none' | 'available' | 'required'; latest: number; url: string; notes: string }
}
const base = '/ai-platform/mobile-app'
export function loadMobileApp() {
  let channel = 'h5',
    build = 0
  // #ifdef MP-WEIXIN
  channel = 'weixin'
  // #endif
  // #ifdef APP-PLUS
  const info = uni.getSystemInfoSync()
  channel = info.platform === 'ios' ? 'ios' : 'android'
  build = Number(info.appVersionCode) || 0
  // #endif
  return http.get<MobileConfig>(base + '/client', { channel, build })
}

export function openUpgrade(link: string) {
  // #ifdef APP-PLUS
  if (link.startsWith('https://')) plus.runtime.openURL(link)
  // #endif
}

export function usePublishedLegal(kind: 'agreement' | 'privacy') {
  const body = ref(''),
    state = ref<'loading' | 'error' | 'ready'>('loading')
  let epoch = 0
  async function load() {
    const n = ++epoch
    body.value = ''
    state.value = 'loading'
    if (!useUserStore().tenantId) {
      state.value = 'ready'
      return
    }
    try {
      const text = await http.get<string>(base + '/legal/' + kind)
      if (n === epoch) {
        body.value = text
        state.value = 'ready'
      }
    } catch {
      if (n === epoch) state.value = 'error'
    }
  }
  onShow(load)
  onHide(() => {
    epoch++
  })
  onUnload(() => {
    epoch++
  })
  return { body, state, load }
}
