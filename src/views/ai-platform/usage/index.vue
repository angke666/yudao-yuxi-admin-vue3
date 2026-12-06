<template>
  <ContentWrap>
    <el-table v-loading="loading" :data="rows" empty-text="暂无已同步的模型调用">
      <el-table-column label="应用" min-width="110">
        <template #default="{ row }">{{ names[row.app] || row.app }}</template>
      </el-table-column>
      <el-table-column prop="agent" label="Agent" min-width="140" />
      <el-table-column prop="engineRunId" label="引擎运行" min-width="180" />
      <el-table-column prop="operationId" label="模型操作" min-width="180" />
      <el-table-column label="Token">
        <template #default="{ row }">{{ row.totalTokens ?? '待核对' }}</template>
      </el-table-column>
      <el-table-column label="测试费用（CNY）" min-width="150">
        <template #default="{ row }">{{
          row.priceVersion ? (row.testAmount ?? '待核对') : '未启用'
        }}</template>
      </el-table-column>
    </el-table>
    <el-button :disabled="loading || !offset" @click="load(offset - 100)">上一页</el-button>
    <el-button :disabled="loading || rows.length < 100" @click="load(offset + 100)"
      >下一页</el-button
    >
    <el-button :disabled="loading" @click="load(offset)">刷新</el-button>
  </ContentWrap>
</template>
<script setup lang="ts">
import request from '@/config/axios'
defineOptions({ name: 'EmployeeModelUsage' })
interface Entry {
  app: string
  agent: string | null
  sessionId: string | null
  engineRunId: string
  operationId: string
  totalTokens: number | null
  priceVersion: string | null
  testAmount: string | null
}
const rows = ref<Entry[]>([])
const offset = ref(0)
const loading = ref(false)
const names: Record<string, string> = {
  studio: '工作台',
  creation: '创作坊',
  assistant: '企业助手',
  'contract-review': '合同审核'
}
async function load(start: number) {
  loading.value = true
  try {
    rows.value = await request.get({ url: '/ai-platform/usage/mine', params: { offset: start } })
    offset.value = start
  } finally {
    loading.value = false
  }
}
onMounted(() => load(0))
</script>
