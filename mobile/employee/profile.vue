<script lang="ts" setup>
import { ref } from 'vue'
import { onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { loadMobileApp, openUpgrade, type MobileConfig } from '@/http/mobile-app'
import { useTokenStore } from '@/store/token'
import { useUserStore } from '@/store/user'
definePage({ style: { navigationBarTitleText: '我的' } })
const user = useUserStore()
const config = ref<MobileConfig>(),
  error = ref(false)
let epoch = 0
async function refresh() {
  const n = ++epoch
  config.value = undefined
  error.value = false
  try {
    const value = await loadMobileApp()
    if (n === epoch) config.value = value
  } catch {
    if (n === epoch) error.value = true
  }
}
onShow(refresh)
onHide(() => {
  epoch++
})
onUnload(() => {
  epoch++
})
function legal(kind: 'agreement' | 'privacy') {
  uni.navigateTo({ url: '/pages-core/user/settings/' + kind + '/index' })
}
async function signOut() {
  await useTokenStore().logout()
  uni.reLaunch({ url: '/pages-core/auth/login' })
}
</script>
<template>
  <view class="profile"
    ><text class="name">{{ user.userInfo.nickname || user.userInfo.username }}</text
    ><text>租户 {{ user.tenantId }}</text>
    <text v-if="config">{{ config.name }}</text>
    <button @click="legal('agreement')">用户协议</button>
    <button @click="legal('privacy')">隐私政策</button>
    <button v-if="config && config.update.action !== 'none'" @click="openUpgrade(config.update.url)"
      >前往更新</button
    >
    <button v-if="error" @click="refresh">重新加载应用配置</button
    ><button @click="signOut">退出登录</button></view
  >
</template>
<style scoped>
.profile {
  display: flex;
  flex-direction: column;
  gap: 32rpx;
  padding: 40rpx;
}
.name {
  font-weight: bold;
  font-size: 36rpx;
}
</style>
