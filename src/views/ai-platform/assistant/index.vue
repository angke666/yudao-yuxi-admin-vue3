<template>
  <main class="assistant-page">
    <header
      ><h1>企业助手</h1><el-button :disabled="sending" @click="newChat">新对话</el-button></header
    >
    <div class="selectors">
      <label
        >助手<select :value="code" :disabled="sending" @change="chooseAssistant">
          <option v-for="item in codes" :key="item" :value="item">{{ names[item] || item }}</option>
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
    <div v-if="note" role="status" class="note"
      >{{ note }} <button v-if="sid" @click="openChat(sid)">重新读取</button></div
    >
    <section aria-label="对话记录" aria-live="polite">
      <p v-if="!messages.length && !note">输入问题开始对话。</p>
      <p v-if="hasEarlier">当前显示最近的对话内容。</p>
      <article v-for="(m, i) in messages" :key="i" :class="m.role"
        ><b>{{ m.role === 'user' ? '我' : '助手' }}</b
        ><p>{{ m.text }}</p></article
      >
      <p v-if="waiting">助手正在处理…</p>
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
import * as api from '@/api/ai-platform/assistant'
import { getTenantId } from '@/utils/auth'
import { useUserStore } from '@/store/modules/user'
defineOptions({ name: 'EnterpriseAssistant' })
const codes = ref<string[]>([]),
  code = ref(''),
  sid = ref(''),
  draft = ref(''),
  note = ref('')
const sessions = ref<api.ChatSession[]>([]),
  messages = ref<api.ChatMessage[]>([])
const model = ref(''),
  allowedModels = ref<string[]>([])
async function loadModels() {
  const chosen = code.value
  model.value = ''
  allowedModels.value = []
  const options = await api.models(chosen)
  if (!closed && code.value === chosen) allowedModels.value = options
}
const names: Record<string, string> = { support: '企业客服', helpdesk: '内部服务台' }
const waiting = ref(false),
  sending = ref(false),
  hasEarlier = ref(false)
let sequence = 0,
  timer: ReturnType<typeof setTimeout> | undefined,
  closed = false
function reset() {
  ++sequence
  clearTimeout(timer)
  waiting.value = false
  note.value = ''
  hasEarlier.value = false
  messages.value = []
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
async function openChat(id: string, priorAnswer = '') {
  reset()
  if (!id) return
  sid.value = id
  const n = sequence,
    selected = code.value,
    deadline = Date.now() + 150000
  const read = async () => {
    try {
      const data = await api.history(selected, id)
      if (closed || n !== sequence) return
      messages.value = data.messages
      hasEarlier.value = data.hasEarlier
      if (['failed', 'cancelled', 'requires_action'].includes(data.status)) {
        waiting.value = false
        note.value = '本轮已停止或需要人工处理'
        return
      }
      const last = data.messages[data.messages.length - 1]
      waiting.value =
        data.status === 'in_progress' ||
        data.status === 'queued' ||
        !last ||
        last.role === 'user' ||
        (!!priorAnswer && last.id === priorAnswer)
      if (waiting.value && Date.now() < deadline) timer = setTimeout(read, 1500)
      else if (waiting.value) {
        waiting.value = false
        note.value = '仍在等待回复，可稍后重新读取。'
      }
    } catch {
      if (!closed && n === sequence) {
        waiting.value = false
        note.value = '读取失败，请重新打开对话。'
      }
    }
  }
  await read()
}
async function submit() {
  const text = draft.value.trim()
  if (!text || !code.value || sending.value || waiting.value) return
  const n = sequence,
    priorAnswer = messages.value.filter((m) => m.role === 'assistant').slice(-1)[0]?.id || ''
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
    await openChat(id, priorAnswer)
    await loadList()
  } catch {
    if (!closed && n === sequence) note.value = '提交未获确认，可重试原问题。'
  } finally {
    sending.value = false
  }
}
onMounted(async () => {
  try {
    codes.value = await api.catalog()
    if (closed) return
    code.value = codes.value.includes('support') ? 'support' : codes.value[0] || ''
    if (code.value) await Promise.all([loadList(), loadModels()])
    else note.value = '当前租户尚未开通助手'
  } catch {
    note.value = '无法访问企业助手'
  }
})
onBeforeUnmount(() => {
  closed = true
  reset()
})
</script>
<style scoped>
.assistant-page {
  box-sizing: border-box;
  max-width: 780px;
  margin: auto;
  padding: 20px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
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
  box-sizing: border-box;
  width: 100%;
  margin: 5px 0 10px;
  padding: 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  background: var(--el-bg-color);
  color: inherit;
  font: inherit;
}
article {
  padding: 12px 16px;
  margin: 10px 0;
  border-radius: 8px;
  background: var(--el-fill-color-light);
}
article.user {
  background: var(--el-color-primary-light-9);
}
article p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 6px 0 0;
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
@media (max-width: 600px) {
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
