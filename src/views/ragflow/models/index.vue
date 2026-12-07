<template>
  <ContentWrap>
    <div class="model-head"
      ><strong>已接入模型</strong><el-button @click="load">刷新</el-button></div
    >
    <el-table :data="models" v-loading="loading" empty-text="本租户暂未接入模型">
      <el-table-column prop="name" label="模型" min-width="200" />
      <el-table-column label="用途"
        ><template #default="{ row }">{{
          row.types.map((t: string) => labels[t] || t).join('、')
        }}</template></el-table-column
      >
      <el-table-column prop="provider" label="供应商" min-width="150" />
      <el-table-column prop="instance" label="服务实例" min-width="120" />
      <el-table-column label="默认模型" width="100"
        ><template #default="{ row }"
          ><el-tag v-if="row.selected" type="success">默认</el-tag></template
        ></el-table-column
      >
    </el-table>
  </ContentWrap>
</template>
<script setup lang="ts">
import { getModels, type Model } from '@/api/ragflow/studio'
defineOptions({ name: 'RagflowModels' })
const models = ref<Model[]>([]),
  loading = ref(false)
const labels: Record<string, string> = {
  chat: '对话',
  embedding: '嵌入',
  rerank: '重排',
  asr: '语音识别',
  tts: '语音合成',
  image2text: '视觉'
}
async function load() {
  loading.value = true
  try {
    models.value = await getModels()
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>
<style scoped>
.model-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
</style>
