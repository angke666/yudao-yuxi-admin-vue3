<template>
  <ContentWrap title="企业助手">
    <div class="assistant">
      <el-form :inline="true" class="assistant__toolbar" @submit.prevent>
        <el-form-item label="助手">
          <el-select
            :model-value="code"
            :disabled="sending"
            class="!w-200px"
            placeholder="选择助手"
            @change="chooseAssistant"
          >
            <el-option
              v-for="item in catalog"
              :key="item.code"
              :label="item.name"
              :value="item.code"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="模型">
          <el-select v-model="model" :disabled="sending || waiting" class="!w-200px" clearable>
            <el-option label="沿用会话或助手模型" value="" />
            <el-option v-for="m in allowedModels" :key="m" :label="m" :value="m" />
          </el-select>
        </el-form-item>
        <el-form-item label="最近对话">
          <el-select
            :model-value="sid"
            :disabled="sending"
            class="!w-240px"
            placeholder="新对话"
            @change="chooseSession"
          >
            <el-option label="新对话" value="" />
            <el-option
              v-for="item in sessions"
              :key="item.id"
              :label="item.title"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button :disabled="sending" @click="newChat">
            <Icon icon="ep:plus" class="mr-5px" />新对话
          </el-button>
        </el-form-item>
      </el-form>
      <el-text v-if="selectedEntry?.description" type="info" size="small">
        {{ selectedEntry.description }}
      </el-text>
      <el-alert v-if="note" :title="note" type="info" :closable="false" show-icon class="my-8px">
        <el-button v-if="sid" link type="primary" @click="openChat(sid)">重新读取</el-button>
      </el-alert>

      <el-scrollbar ref="scroller" class="assistant__log" @scroll="onScroll">
        <div aria-label="对话记录" aria-live="polite" class="assistant__messages">
          <el-empty
            v-if="!messages.length && !note && !loadingCatalog"
            description="输入问题开始对话"
          />
          <el-skeleton v-if="loadingCatalog" :rows="3" animated />
          <el-text v-if="hasEarlier" type="info" size="small">当前显示最近的对话内容</el-text>
          <el-descriptions
            v-for="tool in toolGroups.get(null) || []"
            :key="tool.id"
            :title="(tool.name || '工具') + ' · ' + toolState(tool.status)"
            :column="1"
            size="small"
            border
            class="assistant__tool"
          >
            <el-descriptions-item v-for="(v, k) in tool.result" :key="k" :label="String(k)">
              {{ v }}
            </el-descriptions-item>
          </el-descriptions>
          <template v-for="m in messages" :key="m.id">
            <div :class="['bubble', 'bubble--' + m.role]">
              <div class="bubble__role">{{ m.role === 'user' ? '我' : '助手' }}</div>
              <div v-if="m.role === 'user'" class="bubble__text">{{ m.text }}</div>
              <MarkdownView v-else :content="m.text" class="bubble__markdown" />
            </div>
            <el-descriptions
              v-for="tool in toolGroups.get(m.id) || []"
              :key="tool.id"
              :title="(tool.name || '工具') + ' · ' + toolState(tool.status)"
              :column="1"
              size="small"
              border
              class="assistant__tool"
            >
              <el-descriptions-item v-for="(v, k) in tool.result" :key="k" :label="String(k)">
                {{ v }}
              </el-descriptions-item>
            </el-descriptions>
          </template>
          <el-card v-if="approval" shadow="never" class="assistant__approval">
            <template #header>工具审批</template>
            <div v-for="call in approval.calls" :key="call.id" class="mb-12px">
              <el-descriptions :title="call.name" :column="1" size="small" border>
                <el-descriptions-item v-for="(v, k) in call.fields" :key="k" :label="String(k)">
                  {{ v }}
                </el-descriptions-item>
              </el-descriptions>
              <el-radio-group
                v-model="choices[call.id]"
                class="mt-8px"
                :aria-label="call.name + '审批决定'"
              >
                <el-radio v-for="v in call.choices" :key="v" :value="v">
                  {{ v === 'approve' ? '同意' : '拒绝' }}
                </el-radio>
              </el-radio-group>
            </div>
            <el-button
              type="primary"
              :disabled="sending || !reviewBody(approval, choices)"
              @click="review"
            >
              提交决定
            </el-button>
          </el-card>
          <el-text v-if="waiting && !approval" type="info">
            <Icon icon="ep:loading" class="is-loading mr-5px" />助手正在处理…
          </el-text>
        </div>
      </el-scrollbar>

      <div class="assistant__composer">
        <el-input
          v-model="draft"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 6 }"
          maxlength="8000"
          show-word-limit
          placeholder="输入问题，Enter 发送，Shift+Enter 换行"
          aria-label="问题"
          @keydown.enter.exact.prevent="submit"
        />
        <div class="assistant__actions">
          <el-button v-if="waiting && sid && !approval" :loading="stopping" @click="stop">
            <Icon icon="ep:video-pause" class="mr-5px" />停止
          </el-button>
          <el-button
            type="primary"
            :loading="sending"
            :disabled="!draft.trim() || !code || waiting"
            @click="submit"
          >
            发送
          </el-button>
        </div>
      </div>
    </div>
  </ContentWrap>
</template>
<script setup lang="ts">
import {
  useConversation,
  reviewBody,
  toolState,
  toolsByMessage
} from '@/api/ai-platform/assistant/conversation'
import * as api from '@/api/ai-platform/assistant'
import { getTenantId } from '@/utils/auth'
import { useUserStore } from '@/store/modules/user'
defineOptions({ name: 'EnterpriseAssistant' })
const message = useMessage()
const catalog = ref<api.CatalogEntry[]>([]),
  code = ref(''),
  sid = ref(''),
  draft = ref('')
const sessions = ref<api.ChatSession[]>([])
const live = useConversation()
const { messages, tools, approval, choices, waiting, hasEarlier, note } = live
const model = ref(''),
  allowedModels = ref<string[]>([])
const toolGroups = computed(() => toolsByMessage(messages.value, tools.value))
const loadingCatalog = ref(true)
const sending = ref(false),
  stopping = ref(false)
const scroller = ref()
const selectedEntry = computed(() => catalog.value.find((entry) => entry.code === code.value))
let sequence = 0,
  closed = false,
  followBottom = true

// 新内容到达时滚到底；用户上翻查看历史后暂停，回到底部再恢复。
function onScroll({ scrollTop }: { scrollTop: number }) {
  const wrap = scroller.value?.wrapRef as HTMLElement | undefined
  if (wrap) followBottom = wrap.scrollHeight - scrollTop - wrap.clientHeight < 40
}
watch(
  () => [messages.value.length, messages.value.at(-1)?.text, tools.value.length, approval.value],
  async () => {
    if (!followBottom) return
    await nextTick()
    const wrap = scroller.value?.wrapRef as HTMLElement | undefined
    if (wrap) scroller.value.setScrollTop(wrap.scrollHeight)
  }
)

async function loadModels() {
  const chosen = code.value
  model.value = ''
  allowedModels.value = []
  const options = await api.models(chosen)
  if (!closed && code.value === chosen) allowedModels.value = options
}
function reset() {
  ++sequence
  live.clear()
  sid.value = ''
  followBottom = true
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
async function chooseAssistant(value: string) {
  newChat()
  code.value = value
  sessions.value = []
  await Promise.all([loadList(), loadModels()])
}
function chooseSession(value: string) {
  draft.value = ''
  openChat(value)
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
async function stop() {
  if (!sid.value || stopping.value) return
  stopping.value = true
  try {
    await api.cancel(code.value, sid.value)
    // 终态以服务端快照为准，订阅会收到 cancelled 并结束等待。
  } catch {
    message.error('停止请求未确认，请稍后重试')
  } finally {
    stopping.value = false
  }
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
      /* 重试元数据可被替换。 */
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
  } finally {
    loadingCatalog.value = false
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
<style scoped lang="scss">
.assistant {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: calc(
    100vh - var(--top-tool-height) - var(--tags-view-height) - var(--app-footer-height) - 140px
  );
  min-height: 480px;
}

.assistant__toolbar :deep(.el-form-item) {
  margin-bottom: 8px;
}

.assistant__log {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--el-border-radius-base);
}

.assistant__messages {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
}

.bubble {
  max-width: 85%;
  padding: 10px 14px;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}

.bubble--user {
  align-self: flex-end;
  background: var(--el-color-primary-light-9);
}

.bubble__role {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.bubble__text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.bubble__markdown {
  overflow-wrap: anywhere;
}

.assistant__tool {
  max-width: 85%;
}

.assistant__composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.assistant__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
