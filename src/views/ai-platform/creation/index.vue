<template>
  <ContentWrap>
    <div class="workshop">
      <section class="form-panel" aria-label="创作表单">
        <h2>创作坊</h2>
        <el-radio-group v-model="kind" aria-label="创作类型">
          <el-radio-button v-for="k in kinds" :key="k" :value="k">{{ names[k] }}</el-radio-button>
        </el-radio-group>
        <el-form label-position="top" @submit.prevent="generate">
          <el-form-item label="作品标题">
            <el-input v-model="form.title" maxlength="150" placeholder="给这份作品起个名字" />
          </el-form-item>
          <el-form-item v-if="kind === 'writing'" label="写作场景">
            <el-select v-model="form.style" aria-label="写作场景">
              <el-option v-for="s in styles" :key="s" :value="s" :label="s" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="kind === 'translation'" label="目标语言">
            <el-select v-model="form.language" aria-label="目标语言">
              <el-option v-for="s in languages" :key="s" :value="s" :label="s" />
            </el-select>
          </el-form-item>
          <el-form-item :label="kind === 'translation' ? '待翻译原文' : '参考材料'">
            <el-input
              v-model="form.source"
              type="textarea"
              :rows="4"
              maxlength="16000"
              resize="vertical"
              :placeholder="
                kind === 'translation' ? '输入需要翻译的原文' : '可输入需保留的事实、段落或要点'
              "
            />
          </el-form-item>
          <el-form-item label="补充要求">
            <el-input
              v-model="form.instructions"
              type="textarea"
              :rows="2"
              maxlength="4000"
              resize="vertical"
              placeholder="例如受众、语气或必须保留的术语"
            />
          </el-form-item>
          <el-button
            native-type="submit"
            type="primary"
            :loading="submitting"
            :disabled="!canSubmit"
          >
            {{ pending && pending.body === formString ? '重试同一提交' : '生成作品' }}
          </el-button>
        </el-form>
        <div class="section-heading"
          ><h3>我的{{ names[kind] }}</h3
          ><el-button text @click="loadList()">刷新列表</el-button></div
        >
        <p v-if="!works.length" class="hint">此类型下还没有作品。</p>
        <button
          v-for="item in works"
          :key="item.id"
          type="button"
          class="history-item"
          :class="{ selected: item.id === active?.id }"
          :title="item.title"
          @click="openWork(item.id)"
          >{{ item.title }}</button
        >
        <el-button v-if="nextCursor" text @click="loadList(nextCursor)">加载更多</el-button>
      </section>
      <section class="result-panel" aria-live="polite" aria-label="创作结果">
        <div class="section-heading"
          ><h3>{{ active?.title || '创作结果' }}</h3>
          <el-tag v-if="active">{{ statuses[active.status] || '已接收' }}</el-tag></div
        >
        <el-alert v-if="notice" type="warning" :closable="false" :title="notice" />
        <template v-if="active">
          <div class="actions">
            <el-button text @click="openWork(active.id)">重新读取</el-button>
            <el-button
              v-if="active.status === 'in_progress' || active.status === 'requires_action'"
              text
              @click="cancel"
              >停止生成</el-button
            >
            <el-button v-if="text && active.status === 'completed'" text @click="downloadText"
              >下载 Markdown</el-button
            >
            <el-button
              v-if="finished(active.status) && active.status !== 'requires_action'"
              text
              @click="archive"
              >归档</el-button
            >
          </div>
          <div
            v-if="active.kind === 'mindmap' && active.status === 'completed' && text"
            class="map-preview"
          >
            <MapPreview :content="text" :plain-labels="true" status="success" />
          </div>
          <pre v-else-if="text" class="result-text">{{ text }}</pre>
          <p v-else class="hint">{{
            finished(active.status) ? '此作品没有可显示的正文。' : '正在等待引擎输出…'
          }}</p>
          <p v-if="active.outputTokens != null" class="hint"
            >输出 {{ active.outputTokens }} token</p
          >
        </template>
        <el-empty v-else description="填写表单生成作品，或打开左侧历史" />
      </section>
    </div>
  </ContentWrap>
</template>
<script setup lang="ts">
import * as api from '@/api/ai-platform/creation'
import type { Kind, Work } from '@/api/ai-platform/creation'
import MapPreview from '@/views/ai1/creation/mindmap/my/components/Right.vue'

defineOptions({ name: 'YuxiCreationWorkshop' })
const route = useRoute()
const router = useRouter()
const message = useMessage()
const names: Record<Kind, string> = { writing: '写作', translation: '翻译', mindmap: '思维导图' }
const statuses: Record<string, string> = {
  idle: '已接收',
  queued: '排队中',
  in_progress: '生成中',
  completed: '已完成',
  cancelled: '已停止',
  failed: '失败',
  requires_action: '等待确认'
}
const finished = (s: string) => ['completed', 'failed', 'cancelled', 'requires_action'].includes(s)
const styles = ['文章', '商务回复', '通用文案', '周报', '社交文案', '润色改写']
const languages = ['英文', '中文', '日文', '韩文', '法文', '德文']
const kinds = ref<Kind[]>([])
const kind = ref<Kind>('writing')
const form = reactive({
  title: '',
  source: '',
  instructions: '',
  style: styles[0],
  language: languages[0]
})
const body = computed(() => ({
  ...form,
  kind: kind.value,
  style: kind.value === 'writing' ? form.style : '',
  language: kind.value === 'translation' ? form.language : ''
}))
const formString = computed(() => JSON.stringify(body.value))
const canSubmit = computed(
  () =>
    kinds.value.includes(kind.value) &&
    !!form.title.trim() &&
    (kind.value !== 'translation' || !!form.source.trim())
)
const submitting = ref(false)
const pending = ref<{ id: string; body: string }>()
const works = ref<Work[]>([])
const nextCursor = ref<string>()
const active = ref<Work>()
const text = ref('')
const notice = ref('')
let stream: AbortController | undefined
let revision = 0
let listRevision = 0
let closed = false
let initialising = true

function detach() {
  revision++
  stream?.abort()
  stream = undefined
}
async function loadList(after?: string) {
  const serial = ++listRevision
  try {
    const result = await api.getWorks(kind.value, after)
    if (serial !== listRevision || closed) return
    works.value = after ? [...works.value, ...result.items] : result.items
    nextCursor.value = result.nextCursor ?? undefined
  } catch {
    if (serial === listRevision && !closed) notice.value = '读取作品列表失败，请刷新列表'
  }
}
async function openWork(id: string) {
  detach()
  const serial = revision
  notice.value = ''
  text.value = ''
  active.value = undefined
  try {
    const work = await api.getWork(id)
    if (closed || serial !== revision) return
    if (kind.value !== work.kind) {
      initialising = true
      kind.value = work.kind
      await nextTick()
      initialising = false
      void loadList()
    }
    active.value = work
    // Active streams replay from their first event. Completed works use their saved output.
    text.value = finished(work.status) ? work.content : ''
    if (route.query.work !== id) void router.replace({ query: { ...route.query, work: id } })
    if (finished(work.status)) return
    const control = new AbortController()
    stream = control
    await api.watchWork(
      id,
      control.signal,
      (delta) => {
        if (serial === revision) {
          text.value += delta
          if (active.value) active.value.status = 'in_progress'
        }
      },
      (result) => {
        if (serial === revision) {
          active.value = result
          text.value = result.content
          if (!finished(result.status)) notice.value = '作品正在生成，可以重新读取进度。'
        }
      }
    )
  } catch {
    if (closed || serial !== revision) return
    try {
      const saved = await api.getWork(id)
      if (serial !== revision || closed) return
      active.value = saved
      if (finished(saved.status)) {
        text.value = saved.content
        return
      }
    } catch {
      if (serial === revision) {
        active.value = undefined
        text.value = ''
      }
    }
    if (!closed && serial === revision)
      notice.value = '读取中断或无权访问。可以从我的作品重新读取，已受理的生成会继续。'
  }
}
async function generate() {
  if (!canSubmit.value || submitting.value) return
  const snap = formString.value
  const selection = revision
  if (pending.value?.body !== snap) pending.value = { body: snap, id: crypto.randomUUID() }
  submitting.value = true
  notice.value = ''
  try {
    const result = await api.createWork(JSON.parse(snap), pending.value!.id)
    pending.value = undefined
    if (closed || selection !== revision) return
    void loadList()
    void openWork(result.id)
  } catch {
    if (!closed) notice.value = '提交未获确认。重试同一份表单会复用原请求标识。'
  } finally {
    submitting.value = false
  }
}
async function cancel() {
  if (!active.value) return
  const id = active.value.id
  await api.cancelWork(id)
  if (active.value?.id === id) void openWork(id)
}
async function archive() {
  if (!active.value) return
  const id = active.value.id
  try {
    await message.confirm('将这份作品移出我的作品列表？')
  } catch {
    return
  }
  await api.archiveWork(id)
  if (active.value?.id === id) {
    detach()
    active.value = undefined
    text.value = ''
    void router.replace({ query: { ...route.query, work: undefined } })
  }
  await loadList()
}
function downloadText() {
  if (!active.value) return
  const file = URL.createObjectURL(new Blob([text.value], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = file
  a.download = active.value.title.replace(/[/\\:*?"<>|]/g, '_') + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(file), 1000)
}
watch(kind, () => {
  if (initialising) return
  detach()
  active.value = undefined
  text.value = ''
  notice.value = ''
  pending.value = undefined
  works.value = []
  nextCursor.value = undefined
  void router.replace({ query: { ...route.query, work: undefined } })
  void loadList()
})
watch(
  () => route.query.work,
  (id) => {
    if (!closed && !initialising && typeof id === 'string' && active.value?.id !== id) {
      void openWork(id)
    }
  }
)
onMounted(async () => {
  try {
    kinds.value = await api.getKinds()
    if (closed) return
    if (!kinds.value.length) {
      notice.value = '当前租户没有配置创作类型'
      return
    }
    kind.value = kinds.value[0]
    await nextTick()
    initialising = false
    await loadList()
    if (!closed && typeof route.query.work === 'string') void openWork(route.query.work)
  } catch (err) {
    notice.value = err instanceof Error ? err.message : '创作服务暂时无法访问，请稍后重试'
  }
})
onBeforeUnmount(() => {
  closed = true
  detach()
  listRevision++
})
</script>
<style scoped>
.workshop {
  display: grid;
  grid-template-columns: minmax(280px, 350px) minmax(0, 1fr);
  gap: 28px;
  min-height: 62vh;
}
.form-panel {
  min-width: 0;
}
.form-panel form {
  margin-top: 16px;
}
h2 {
  font-size: 20px;
  margin: 0 0 16px;
}
h3 {
  font-size: 16px;
  margin: 0;
  overflow-wrap: anywhere;
}
.section-heading,
.actions {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin: 15px 0;
}
.actions {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.history-item {
  display: block;
  text-align: left;
  width: 100%;
  border: 0;
  background: none;
  color: inherit;
  padding: 8px;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.history-item.selected {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.result-panel {
  min-width: 0;
  border-left: 1px solid var(--el-border-color-lighter);
  padding-left: 24px;
}
.result-text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
  line-height: 1.75;
}
.map-preview {
  height: clamp(360px, 54vh, 720px);
}
.hint {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
@media (max-width: 720px) {
  .workshop {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
  }
  .result-panel {
    border: 0;
    padding-left: 0;
  }
}
</style>
