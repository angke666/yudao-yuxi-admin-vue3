<script lang="ts" setup>
import { useAppStore } from '@/store/modules/app'
import { useDesign } from '@/hooks/web/useDesign'

defineOptions({ name: 'Footer' })

const { getPrefixCls } = useDesign()

const prefixCls = getPrefixCls('footer')

const appStore = useAppStore()

const title = computed(() => appStore.getTitle)
</script>

<template>
  <div
    :class="prefixCls"
    class="h-[var(--app-footer-height)] bg-[var(--app-content-bg-color)] text-center leading-[var(--app-footer-height)] text-[var(--el-text-color-placeholder)] overflow-hidden"
  >
    <span>{{ title }}</span>
    <span class="mx-2">·</span>
    <a href="https://github.com/YunaiV/yudao-cloud" target="_blank" rel="noopener noreferrer"
      >芋道 Cloud</a
    >
    <span class="mx-1">/</span>
    <a
      href="https://github.com/yudaocode/yudao-ui-admin-vue3"
      target="_blank"
      rel="noopener noreferrer"
      >芋道 Vue 3</a
    >
    <span class="mx-1">/</span>
    <a href="https://github.com/xerrors/Yuxi" target="_blank" rel="noopener noreferrer">Yuxi</a>
  </div>
</template>
