<template>
  <ContentWrap>
    <div v-loading="initializing" class="assistant-layout">
      <aside class="session-nav">
        <el-button type="primary" plain :disabled="sending" @click="newConversation"
          >新对话</el-button
        >
        <div class="sessions">
          <button
            v-for="s in sessions"
            :key="s.id"
            type="button"
            :disabled="sending"
            :class="{ current: active?.id === s.id }"
            @click="select(s)"
            >{{ s.title }}</button
          >
        </div>
      </aside>
      <section class="conversation">
        <header>
          <strong>{{ active?.title || '新对话' }}</strong>
          <el-select v-model="assistant" aria-label="选择业务助手" :disabled="!!active || sending">
            <el-option v-for="a in assistants" :key="a.code" :label="a.name" :value="a.code" />
          </el-select>
        </header>
        <div ref="threadElement" class="thread" v-loading="loadingHistory">
          <el-empty
            v-if="!turns.length && !loadingHistory"
            description="输入问题，开始与当前助手对话"
          />
          <article v-for="t in turns" :key="t.id">
            <p class="question">{{ t.question }}</p>
            <div class="answer">{{ t.answer || (t.status === 'running' ? '正在回答…' : '') }}</div>
            <el-text v-if="t.status === 'failed'" type="warning">回答未完成</el-text>
            <details v-if="t.sources.length" class="sources">
              <summary>资料来源（{{ t.sources.length }}）</summary>
              <section v-for="(source, i) in t.sources" :key="i">
                <strong
                  >{{ source.name }}{{ source.page ? ' · 第 ' + source.page + ' 页' : '' }}</strong
                >
                <el-button
                  v-hasPermi="['ragflow:knowledge:read']"
                  link
                  type="primary"
                  @click="preview?.open(source.documentId, source.name, source.page)"
                  >查看原文</el-button
                >
                <p>{{ source.excerpt.replace(/<[^>]+>/g, ' ') }}</p>
              </section>
            </details>
            <div v-if="t.status === 'done' && active" class="export-action">
              <AnswerExport :key="active.id + t.id" :session="active.id" :turn="t.id" />
            </div>
          </article>
        </div>
        <form class="composer" @submit.prevent="send">
          <el-input
            v-model="question"
            type="textarea"
            :rows="3"
            :maxlength="8000"
            resize="none"
            placeholder="输入问题，Shift + Enter 换行"
            aria-label="问题"
            @keydown="onKey"
          />
          <el-button
            native-type="submit"
            type="primary"
            :loading="sending"
            :disabled="!question.trim() || !assistant || initializing || loadingHistory"
            >发送</el-button
          >
        </form>
      </section>
    </div>
  </ContentWrap>
  <DocumentPreview ref="preview" />
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import * as api from '@/api/ragflow'
import DocumentPreview from '../DocumentPreview.vue'
import AnswerExport from './AnswerExport.vue'
defineOptions({ name: 'RagflowAssistant' })
const route = useRoute()
const assistants = ref<api.Assistant[]>([])
const sessions = ref<api.Session[]>([])
const turns = ref<api.Turn[]>([])
const active = ref<api.Session>()
const assistant = ref('')
const question = ref('')
const initializing = ref(true)
const loadingHistory = ref(false)
const sending = ref(false)
const threadElement = ref<HTMLElement>()
const preview = ref<InstanceType<typeof DocumentPreview>>()
let controller: AbortController | undefined
let revision = 0
let disposed = false
function newConversation() {
  revision++
  active.value = undefined
  loadingHistory.value = false
  turns.value = []
  question.value = ''
}
function scroll() {
  nextTick(() => {
    if (threadElement.value) threadElement.value.scrollTop = threadElement.value.scrollHeight
  })
}
async function select(s: api.Session) {
  if (sending.value) return
  const current = ++revision
  active.value = s
  assistant.value = s.assistant
  turns.value = []
  question.value = ''
  loadingHistory.value = true
  try {
    const result = await api.getMessages(s.id)
    if (current === revision) {
      turns.value = result
      scroll()
    }
  } finally {
    if (current === revision) loadingHistory.value = false
  }
}
async function send() {
  const text = question.value.trim()
  if (!text || !assistant.value || sending.value || loadingHistory.value) return
  sending.value = true
  controller = new AbortController()
  const turn = reactive<api.Turn>({
    id: crypto.randomUUID(),
    question: text,
    answer: '',
    status: 'running',
    sources: []
  })
  try {
    if (!active.value) {
      const session = await api.createSession(
        crypto.randomUUID(),
        assistant.value,
        Array.from(text).slice(0, 50).join('')
      )
      if (disposed) return
      active.value = session
      sessions.value.unshift(session)
    }
    question.value = ''
    turns.value.push(turn)
    scroll()
    await api.streamAnswer(
      active.value.id,
      turn,
      controller.signal,
      (delta) => {
        turn.answer += delta
        scroll()
      },
      (done) => {
        Object.assign(turn, done)
        scroll()
      }
    )
  } catch (error) {
    turn.status = 'failed'
    if (!disposed) ElMessage.error(error instanceof Error ? error.message : '请求失败，请刷新会话')
  } finally {
    sending.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault()
    void send()
  }
}
onMounted(async () => {
  try {
    const [agents, history] = await Promise.all([api.getAssistants(), api.getSessions()])
    if (disposed) return
    assistants.value = agents
    sessions.value = history
    assistant.value = agents[0]?.code || ''
    const requested = route.query.assistant
    if (typeof requested === 'string' && agents.some((a) => a.code === requested)) {
      assistant.value = requested
    } else if (history.length) await select(history[0])
  } finally {
    initializing.value = false
  }
})
onBeforeUnmount(() => {
  disposed = true
  revision++
  controller?.abort()
})
</script>
<style scoped>
.assistant-layout {
  display: grid;
  height: min(70vh, 780px);
  min-height: 480px;
  grid-template-columns: minmax(150px, 22%) minmax(0, 1fr);
}

.session-nav {
  padding-right: 18px;
  overflow: auto;
  border-right: 1px solid var(--el-border-color-lighter);
}

.sessions {
  display: grid;
  gap: 4px;
  margin-top: 14px;
}

.sessions button {
  padding: 10px;
  overflow: hidden;
  color: var(--el-text-color-regular);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 5px;
}

.sessions button.current,
.sessions button:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.conversation {
  display: grid;
  grid-template-rows: auto 1fr auto;
  min-height: 0;
  padding-left: 20px;
}

header {
  display: flex;
  align-items: center;
  gap: 16px;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

header strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

header .el-select {
  width: 170px;
  flex: none;
}

.thread {
  padding: 14px 6px;
  overflow: auto;
}

article {
  padding-bottom: 22px;
}

.question {
  width: fit-content;
  max-width: 90%;
  padding: 9px 14px;
  margin: 0 0 16px auto;
  white-space: pre-wrap;
  background: var(--el-color-primary-light-9);
  border-radius: 8px;
  overflow-wrap: anywhere;
}

.answer {
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.sources {
  margin-top: 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.sources summary {
  color: var(--el-color-primary);
  cursor: pointer;
}

.sources section {
  padding: 8px 12px;
  margin-top: 8px;
  border-left: 2px solid var(--el-border-color);
}

.sources p {
  margin: 3px 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.export-action {
  margin-top: 8px;
}

.composer {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
}

@media (width <= 720px) {
  .assistant-layout {
    display: flex;
    flex-direction: column;
    height: 75vh;
  }

  .session-nav {
    display: flex;
    gap: 8px;
    padding: 0 0 6px;
    border: 0;
    flex: none;
  }

  .sessions {
    display: flex;
    min-width: 0;
    margin: 0;
    overflow: auto;
  }

  .sessions button {
    max-width: 150px;
    flex: none;
  }

  .conversation {
    flex: 1;
    padding: 8px 0 0;
  }
}
</style>
