<template>
  <ContentWrap title="我的模型用量">
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon class="mb-12px">
      <el-button link type="primary" @click="load">重试</el-button>
    </el-alert>
    <el-table v-loading="loading" :data="rows" empty-text="暂无已同步的模型调用">
      <el-table-column label="应用" min-width="110">
        <template #default="{ row }">{{ names[row.app] || row.app }}</template>
      </el-table-column>
      <el-table-column label="助手" min-width="140">
        <template #default="{ row }">{{ row.agent || '—' }}</template>
      </el-table-column>
      <el-table-column label="会话" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tooltip :content="'运行 ' + row.engineRunId + ' · 操作 ' + row.operationId">
            <span>{{ row.sessionId ? '会话 ' + short(row.sessionId) : '后台调用' }}</span>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column label="Token" min-width="100">
        <template #default="{ row }">{{ row.totalTokens ?? '待核对' }}</template>
      </el-table-column>
      <el-table-column label="测试费用（CNY）" min-width="150">
        <template #default="{ row }">
          {{ row.priceVersion ? (row.testAmount ?? '待核对') : '未启用' }}
        </template>
      </el-table-column>
    </el-table>
    <Pagination
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
  </ContentWrap>
</template>
<script setup lang="ts">
import * as UsageApi from '@/api/ai-platform/usage'
defineOptions({ name: 'EmployeeModelUsage' })
const rows = ref<UsageApi.UsageEntry[]>([])
const total = ref(0)
const loading = ref(false)
const error = ref('')
const query = reactive({ pageNo: 1, pageSize: 20 })
const names: Record<string, string> = {
  studio: '工作台',
  creation: '创作坊',
  assistant: '企业助手',
  'contract-review': '合同审核'
}
const short = (id: string) => (id.length > 12 ? id.slice(0, 8) + '…' : id)
async function load() {
  loading.value = true
  error.value = ''
  try {
    const page = await UsageApi.getMyUsagePage(query)
    rows.value = page.list
    total.value = page.total
  } catch (err) {
    error.value = err instanceof Error ? err.message : '用量读取失败'
  } finally {
    loading.value = false
  }
}
onMounted(load)
</script>
