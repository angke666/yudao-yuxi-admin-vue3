<template>
  <ContentWrap>
    <div class="file-toolbar">
      <strong>知识文件（{{ total }}）</strong>
      <div class="actions">
        <el-button @click="retrievalVisible = true">检索测试</el-button>
        <el-button @click="loadPage">刷新</el-button>
        <span v-hasPermi="['ragflow:knowledge:write']">
          <input ref="picker" type="file" hidden @change="upload" />
          <el-button type="primary" :loading="uploading" @click="picker?.click()"
            >上传并解析</el-button
          >
        </span>
      </div>
    </div>
    <el-table v-loading="loading" :data="files" row-key="id" empty-text="当前知识库还没有文件">
      <el-table-column prop="name" label="文件名" min-width="240" />
      <el-table-column label="解析状态" min-width="130">
        <template #default="{ row }">
          <el-tag :type="row.progress < 0 ? 'danger' : row.progress >= 1 ? 'success' : 'info'">
            {{
              row.progress < 0
                ? '解析失败'
                : row.progress >= 1
                  ? '已完成'
                  : row.progress > 0
                    ? Math.round(row.progress * 100) + '%'
                    : '待解析或排队中'
            }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="chunks" label="分块数" width="90" />
      <el-table-column label="操作" width="180">
        <template #default="{ row }">
          <el-button link type="primary" @click="preview?.open(row.id, row.name)"
            >查看原件</el-button
          >
          <el-button
            v-if="row.progress <= 0"
            v-hasPermi="['ragflow:knowledge:write']"
            link
            type="primary"
            :disabled="pending.has(row.id)"
            @click="parse(row.id)"
            >开始解析</el-button
          >
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      v-if="total > 20"
      v-model:current-page="page"
      :page-size="20"
      :total="total"
      layout="prev, pager, next"
      class="pages"
      @current-change="loadPage"
    />
  </ContentWrap>
  <DocumentPreview ref="preview" />
  <el-drawer v-model="retrievalVisible" title="知识检索测试" size="min(520px, 94vw)">
    <el-form label-position="top" @submit.prevent="testRetrieval">
      <el-form-item label="检索问题"
        ><el-input v-model="query" type="textarea" :rows="3" maxlength="8000" aria-label="检索问题"
      /></el-form-item>
      <el-button type="primary" native-type="submit" :loading="retrieving" :disabled="!query.trim()"
        >检索</el-button
      >
    </el-form>
    <el-empty v-if="hits && !hits.length" description="没有命中资料" :image-size="52" />
    <div v-for="(hit, i) in hits || []" :key="i" class="hit">
      <strong>{{ hit.name }}{{ hit.page ? ' · 第 ' + hit.page + ' 页' : '' }}</strong>
      <el-button type="primary" link @click="preview?.open(hit.documentId, hit.name, hit.page)"
        >查看原文</el-button
      >
      <p>{{ hit.excerpt.replace(/<[^>]+>/g, ' ') }}</p>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { getDocuments, parseDocument, uploadDocument, type KnowledgeFile } from '@/api/ragflow'
import DocumentPreview from '../DocumentPreview.vue'
import { retrieve } from '@/api/ragflow/studio'
import type { Source } from '@/api/ragflow'
defineOptions({ name: 'RagflowKnowledge' })
const files = ref<KnowledgeFile[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const uploading = ref(false)
const picker = ref<HTMLInputElement>()
const pending = reactive(new Set<string>())
const preview = ref<InstanceType<typeof DocumentPreview>>()
const retrievalVisible = ref(false),
  query = ref(''),
  retrieving = ref(false)
const hits = ref<Source[]>()
async function testRetrieval() {
  if (!query.value.trim() || retrieving.value) return
  retrieving.value = true
  hits.value = undefined
  try {
    hits.value = await retrieve(query.value.trim())
  } finally {
    retrieving.value = false
  }
}
let timer: ReturnType<typeof setTimeout> | undefined
let disposed = false
let generation = 0
async function loadPage() {
  const current = ++generation
  loading.value = true
  try {
    const result = await getDocuments(page.value)
    if (disposed || current !== generation) return
    files.value = result.items
    total.value = result.total
    for (const item of result.items)
      if (item.progress >= 1 || item.progress < 0) pending.delete(item.id)
  } finally {
    if (current === generation) loading.value = false
  }
}
function poll(attempt = 0) {
  clearTimeout(timer)
  if (disposed || !pending.size || attempt >= 30) {
    pending.clear()
    return
  }
  timer = setTimeout(async () => {
    try {
      await loadPage()
      poll(attempt + 1)
    } catch {
      pending.clear()
    }
  }, 3000)
}
async function parse(id: string) {
  await parseDocument(id)
  pending.add(id)
  poll()
}
async function upload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || uploading.value) return
  if (file.size > 16 * 1024 * 1024) {
    ElMessage.warning('单个文件最大 16 MB')
    return
  }
  uploading.value = true
  try {
    const doc = await uploadDocument(file)
    try {
      await parse(doc.id)
      ElMessage.success('文件已上传，解析已提交')
    } catch {
      ElMessage.warning('文件已上传，可在列表中再次提交解析')
    }
    page.value = 1
    await loadPage()
  } finally {
    uploading.value = false
  }
}
onMounted(loadPage)
onBeforeUnmount(() => {
  disposed = true
  generation++
  clearTimeout(timer)
})
</script>
<style scoped>
.hit {
  padding: 12px;
  margin-top: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.hit p {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
}

.file-toolbar,
.actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.file-toolbar {
  justify-content: space-between;
  margin-bottom: 18px;
}

.pages {
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
