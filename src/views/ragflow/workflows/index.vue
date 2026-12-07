<template>
  <ContentWrap>
    <el-form inline @submit.prevent="search">
      <el-form-item label="流程名称">
        <el-input v-model="filter" placeholder="请输入流程名称" clearable />
      </el-form-item>
      <el-form-item><el-button native-type="submit">搜索</el-button></el-form-item>
    </el-form>
    <el-table :data="page" v-loading="loading" empty-text="暂无启用的工作流">
      <el-table-column prop="name" label="流程名称" min-width="180" />
      <el-table-column prop="code" label="流程标识" min-width="150" />
      <el-table-column prop="remark" label="备注" min-width="220" show-overflow-tooltip />
      <el-table-column label="操作" align="right" width="96">
        <template #default="{ row }"
          ><el-button
            v-hasPermi="['ragflow:assistant:use']"
            link
            type="primary"
            :disabled="running"
            @click="open(row)"
            >运行</el-button
          ></template
        >
      </el-table-column>
    </el-table>
    <Pagination
      v-model:page="pageNo"
      v-model:limit="limit"
      :total="matches.length"
      @pagination="refresh"
    />
  </ContentWrap>
  <Dialog v-model="visible" title="运行工作流" width="640px">
    <el-form label-width="80px" :disabled="running">
      <el-form-item label="流程名称">{{ selected?.name }}</el-form-item>
      <el-form-item label="提问"
        ><el-input
          v-model="question"
          type="textarea"
          :rows="4"
          maxlength="8000"
          placeholder="输入要交给工作流的问题"
      /></el-form-item>
      <el-form-item v-if="answer !== undefined" label="执行结果">
        <pre class="answer">{{ answer }}</pre>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button type="primary" :loading="running" @click="run">运行</el-button>
      <el-button :disabled="running" @click="visible = false">关闭</el-button>
    </template>
  </Dialog>
</template>
<script setup lang="ts">
import { availableWorkflows, runPublished, type Catalog } from '@/api/ragflow/studio'
defineOptions({ name: 'RagflowPublishedWorkflows' })
const loading = ref(true),
  running = ref(false),
  visible = ref(false)
const workflows = ref<Catalog[]>([]),
  selected = ref<Catalog>()
const filter = ref(''),
  applied = ref(''),
  pageNo = ref(1),
  limit = ref(10)
const question = ref(''),
  answer = ref<string>()
const message = useMessage()
const matches = computed(() =>
  workflows.value.filter((w) => !applied.value || w.name.toLowerCase().includes(applied.value))
)
const page = computed(() =>
  matches.value.slice((pageNo.value - 1) * limit.value, pageNo.value * limit.value)
)
function search() {
  applied.value = filter.value.trim().toLowerCase()
  pageNo.value = 1
  void refresh()
}
function open(w: Catalog) {
  selected.value = w
  question.value = ''
  answer.value = undefined
  visible.value = true
}
async function run() {
  if (!selected.value || running.value) return
  const input = question.value.trim()
  if (!input) {
    message.warning('请输入问题')
    return
  }
  running.value = true
  answer.value = undefined
  try {
    answer.value = (await runPublished(selected.value.code, input)).answer
  } finally {
    running.value = false
  }
}
let revision = 0
async function refresh() {
  const requested = ++revision
  loading.value = true
  try {
    const current = await availableWorkflows()
    if (requested === revision) workflows.value = current
  } finally {
    if (requested === revision) loading.value = false
  }
}
onMounted(refresh)
</script>
<style scoped>
.answer {
  max-height: 300px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
}
</style>
