<template>
  <ContentWrap>
    <div class="agent-head"
      ><strong>已授权的 Agent</strong><el-input v-model="search" clearable placeholder="搜索助手"
    /></div>
    <el-table v-loading="loading" :data="visible" empty-text="暂无可用助手">
      <el-table-column prop="name" label="助手名称" min-width="170" />
      <el-table-column prop="code" label="标识" min-width="140" />
      <el-table-column prop="remark" label="说明" min-width="180" />
      <el-table-column label="操作" width="185"
        ><template #default="{ row }">
          <el-button
            type="primary"
            link
            @click="router.push({ path: destinations.chat, query: { assistant: row.code } })"
            >使用助手</el-button
          >
          <el-button
            v-hasPermi="['ragflow:studio:open']"
            link
            @click="router.push({ path: destinations.studio, query: { workflow: row.code } })"
            >配置工作流</el-button
          >
        </template></el-table-column
      >
    </el-table>
  </ContentWrap>
</template>
<script setup lang="ts">
import { availableWorkflows, type Catalog } from '@/api/ragflow/studio'
defineOptions({ name: 'RagflowAgents' })
const route = useRoute()
const destinations = computed(() =>
  route.path.startsWith('/ai1/')
    ? { chat: '/ai1/session', studio: '/ai1/console/workflow' }
    : { chat: '/ragflow/assistant', studio: '/ragflow/studio' }
)
const router = useRouter(),
  search = ref(''),
  rows = ref<Catalog[]>([]),
  loading = ref(true)
const visible = computed(() =>
  rows.value.filter((r) =>
    (r.name + ' ' + r.code).toLowerCase().includes(search.value.toLowerCase())
  )
)
onMounted(async () => {
  try {
    rows.value = await availableWorkflows()
  } finally {
    loading.value = false
  }
})
</script>
<style scoped>
.agent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.agent-head .el-input {
  width: 220px;
}
</style>
