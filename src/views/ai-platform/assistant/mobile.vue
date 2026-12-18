<template>
  <main class="assistant-page">
    <header
      ><h1>企业助手</h1><el-button :disabled="sending" @click="newChat">新对话</el-button></header
    >
    <div class="selectors">
      <label
        >助手<select :value="code" :disabled="sending" @change="chooseAssistant">
          <option v-for="item in catalog" :key="item.code" :value="item.code">{{
            item.name
          }}</option>
        </select></label
      >
      <label
        >模型<select v-model="model" :disabled="sending || waiting"
          ><option value="">沿用会话或助手模型</option
          ><option v-for="m in allowedModels" :key="m" :value="m">{{ m }}</option></select
        ></label
      >
      <label
        >最近对话<select :value="sid" :disabled="sending" @change="chooseSession">
          <option value="">新对话</option
          ><option v-for="item in sessions" :key="item.id" :value="item.id">{{
            item.title
          }}</option>
        </select></label
      >
    </div>
    <p v-if="selectedEntry?.description">{{ selectedEntry.description }}</p>
    <div v-if="note" role="status" class="note"
      >{{ note }} <button v-if="sid" @click="openChat(sid)">重新读取</button></div
    >
    <section aria-label="对话记录" aria-live="polite">
      <p v-if="!messages.length && !note">输入问题开始对话。</p>
      <p v-if="hasEarlier">当前显示最近的对话内容。</p>
      <article v-for="m in messages" :key="m.id" :class="m.role"
        ><b>{{ m.role === 'user' ? '我' : '助手' }}</b
        ><p>{{ m.text }}</p></article
      >
      <article v-for="tool in tools" :key="tool.id" class="tool-card">
        <b>{{ tool.name || '工具' }} · {{ toolState(tool.status) }}</b>
        <p v-for="(v, k) in tool.result" :key="k">{{ k }} · {{ v }}</p>
      </article>
      <fieldset v-if="approval">
        <legend>工具审批</legend>
        <div v-for="call in approval.calls" :key="call.id">
          <b>{{ call.name }}</b>
          <p v-for="(v, k) in call.fields" :key="k">{{ k }} · {{ v }}</p>
          <select v-model="choices[call.id]" :aria-label="call.name + '审批决定'">
            <option :value="undefined" disabled>请选择</option>
            <option v-for="v in call.choices" :key="v" :value="v">{{
              v === 'approve' ? '同意' : '拒绝'
            }}</option>
          </select>
        </div>
        <el-button :disabled="sending || !reviewBody(approval, choices)" @click="review"
          >提交决定</el-button
        >
      </fieldset>
      <p v-if="waiting && !approval">助手正在处理…</p>
    </section>
    <form @submit.prevent="submit"
      ><label for="agent-question">问题</label
      ><textarea
        id="agent-question"
        v-model="draft"
        maxlength="8000"
        rows="3"
        placeholder="输入问题"
      ></textarea>
      <el-button
        type="primary"
        native-type="submit"
        :loading="sending"
        :disabled="!draft.trim() || !code || waiting"
        >发送</el-button
      ></form
    >
  </main>
</template>
<script setup lang="ts">
import { useConversation, reviewBody, toolState } from '@/api/ai-platform/assistant/conversation'
import * as api from '@/api/ai-platform/assistant'
import { getTenantId } from '@/utils/auth'
import { useUserStore } from '@/store/modules/user'
defineOptions({ name: 'MobileEnterpriseAssistant' })
const catalog = ref<api.CatalogEntry[]>([]),
  code = ref(''),
  sid = ref(''),
  draft = ref('')
const sessions = ref<api.ChatSession[]>([])
const live = useConversation()
const { messages, tools, approval, choices, waiting, hasEarlier, note } = live
const model = ref(''),
  allowedModels = ref<string[]>([])
async function loadModels() {
  const chosen = code.value
  model.value = ''
  allowedModels.value = []
  const options = await api.models(chosen)
  if (!closed && code.value === chosen) allowedModels.value = options
}
const selectedEntry = computed(() => catalog.value.find((entry) => entry.code === code.value))
const sending = ref(false)
let sequence = 0,
  closed = false
function reset() {
  ++sequence
  live.clear()
  sid.value = ''
}
function newChat() {
  reset()
  draft.value = ''
}
async function loadList() {
  const selected = code.value,
    result = await api.list(selected)
  if (!closed && code.value === selected) sessions.value = result
}
async function chooseAssistant(e: Event) {
  newChat()
  code.value = (e.target as HTMLSelectElement).value
  sessions.value = []
  await Promise.all([loadList(), loadModels()])
}
function chooseSession(e: Event) {
  draft.value = ''
  void openChat((e.target as HTMLSelectElement).value)
}
function openChat(id: string) {
  reset()
  if (!id) return
  sid.value = id
  waiting.value = true
  const selected = code.value,
    tenant = getTenantId(),
    employee = useUserStore().getUser.id
  const ctrl = new AbortController()
  live.follow(
    (cursor, receive) => api.observe(selected, id, cursor, ctrl.signal, receive),
    () => ctrl.abort(),
    () => !closed && tenant === getTenantId() && employee === useUserStore().getUser.id
  )
}
async function review() {
  if (!approval.value || sending.value) return
  const body = reviewBody(approval.value, choices.value)
  if (!body) return
  const n = sequence
  sending.value = true
  try {
    await api.decide(code.value, sid.value, body, crypto.randomUUID())
    if (n === sequence) openChat(sid.value)
  } catch {
    if (n === sequence) {
      openChat(sid.value)
      note.value = '正在核对最新审批状态'
    }
  } finally {
    sending.value = false
  }
}
async function submit() {
  const text = draft.value.trim()
  if (!text || !code.value || sending.value || waiting.value) return
  const n = sequence
  const key =
    'agent-draft:' +
    getTenantId() +
    ':' +
    useUserStore().getUser.id +
    ':' +
    code.value +
    ':' +
    sid.value
  sending.value = true
  try {
    let intent: { text: string; id: string; model?: string } | null = null
    try {
      intent = JSON.parse(sessionStorage.getItem(key) || 'null')
    } catch {
      /* Retry metadata can be replaced. */
    }
    if (intent?.text !== text || intent.model !== model.value)
      intent = { text, id: crypto.randomUUID(), model: model.value }
    sessionStorage.setItem(key, JSON.stringify(intent))
    let id = sid.value
    if (id) await api.send(code.value, id, text, intent.id, model.value)
    else id = (await api.begin(code.value, text, intent.id, model.value)).id
    sessionStorage.removeItem(key)
    if (closed || n !== sequence) return
    draft.value = ''
    openChat(id)
    await loadList()
  } catch {
    if (!closed && n === sequence) note.value = '提交未获确认，可重试原问题。'
  } finally {
    sending.value = false
  }
}
onMounted(async () => {
  try {
    catalog.value = await api.entries()
    if (closed) return
    code.value =
      catalog.value.find((entry) => entry.code === 'support')?.code || catalog.value[0]?.code || ''
    if (code.value) await Promise.all([loadList(), loadModels()])
    else note.value = '当前账号没有可用助手，请管理员核对租户助手绑定与 Yuxi 共享范围'
  } catch (err) {
    note.value = err instanceof Error ? err.message : '企业助手服务暂时无法访问，请稍后重试'
  }
})
let paused = false
onDeactivated(() => {
  paused = true
  live.stop()
})
onActivated(() => {
  if (paused && sid.value) openChat(sid.value)
  paused = false
})
onBeforeUnmount(() => {
  closed = true
  reset()
})
</script>
<style scoped>
.assistant-page {
  max-width: 780px;
  padding: 20px;
  margin: auto;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  box-sizing: border-box;
}

header,
.selectors {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

h1 {
  font-size: 22px;
}

.selectors label {
  flex: 1;
  min-width: 0;
}

label,
b {
  display: block;
  font-size: 14px;
}

select,
textarea {
  width: 100%;
  padding: 8px;
  margin: 5px 0 10px;
  font: inherit;
  color: inherit;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  box-sizing: border-box;
}

article {
  padding: 12px 16px;
  margin: 10px 0;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

article.user {
  background: var(--el-color-primary-light-9);
}

article p {
  margin: 6px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.note {
  margin: 10px 0;
}

section {
  min-height: 20vh;
}

form {
  margin-top: 16px;
}

@media (width <= 600px) {
  .assistant-page {
    min-height: 100dvh;
    padding: 14px 16px 24px;
  }

  .selectors {
    align-items: flex-start;
  }

  textarea,
  select {
    font-size: 16px;
  }
}
</style>
