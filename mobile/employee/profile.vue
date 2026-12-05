<script lang="ts" setup>
import { useTokenStore } from '@/store/token'
import { useUserStore } from '@/store/user'
definePage({ style: { navigationBarTitleText: '我的' } })
const user = useUserStore()
async function signOut() {
  await useTokenStore().logout()
  uni.reLaunch({ url: '/pages-core/auth/login' })
}
</script>
<template>
  <view class="profile"
    ><text class="name">{{ user.userInfo.nickname || user.userInfo.username }}</text
    ><text>租户 {{ user.tenantId }}</text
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
