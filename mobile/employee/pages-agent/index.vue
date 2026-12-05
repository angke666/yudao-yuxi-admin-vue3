<script lang="ts" setup>
import { onHide, onShow, onUnload } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { http } from '@/http/http'
import { useAccess } from '@/hooks/useAccess'
import { useUserStore } from '@/store/user'

definePage({ style: { navigationBarTitleText: '企业助手' } })
type Session = { id: string; title: string; status: string }
type Message = { id: string; role: 'user' | 'assistant'; text: string }
const base = '/ai-platform/assistants'
const labels: Record<string, string> = { support: '企业客服', helpdesk: '内部服务台' }
const codes = ref<string[]>([]),
  code = ref(''),
  sessions = ref<Session[]>([]),
  sid = ref('')
const messages = ref<Message[]>([]),
  draft = ref(''),
  note = ref(''),
  sending = ref(false),
  waiting = ref(false)
const user = useUserStore()
const { hasAccessByCodes } = useAccess()
const models = ref<string[]>([]),
  model = ref('')
const modelLabels = computed(() => ['沿用会话或助手模型', ...models.value])
async function loadModels(n: number) {
  const chosen = code.value
  const options = await http.get<string[]>(base + '/' + encodeURIComponent(chosen) + '/models')
  if (active && n === epoch && chosen === code.value) {
    models.value = options
    if (!options.includes(model.value)) model.value = ''
  }
}
const codeLabels = computed(() => codes.value.map((v) => labels[v] || v))
let timer: ReturnType<typeof setTimeout> | undefined
let epoch = 0,
  active = false,
  identity = ''
const sessionPath = () => base + '/' + encodeURIComponent(code.value) + '/sessions'
function stop() {
  clearTimeout(timer)
  epoch++
  waiting.value = false
}
function fresh() {
  stop()
  sid.value = ''
  messages.value = []
  draft.value = ''
  note.value = ''
}
function newIntent() {
  // The identifier is scoped by the server to this actor and action.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16)
    return (c === 'x' ? n : (n & 3) | 8).toString(16)
  })
}
function currentScope() {
  return String(user.tenantId) + ':' + String(user.userInfo.id ?? user.userInfo.userId)
}
async function fetchList(n: number) {
  const list = await http.get<Session[]>(sessionPath())
  if (active && n === epoch) sessions.value = list
}
async function showSession(id: string, previous = '') {
  stop()
  sid.value = id
  const n = epoch,
    deadline = Date.now() + 150000
  const read = async () => {
    try {
      const h = await http.get<{ messages: Message[]; status: string; hasEarlier: boolean }>(
        sessionPath() + '/' + id
      )
      if (!active || n !== epoch || currentScope() !== identity) return
      messages.value = h.messages
      const last = h.messages[h.messages.length - 1]
      waiting.value =
        !['failed', 'cancelled', 'requires_action'].includes(h.status) &&
        (['in_progress', 'queued'].includes(h.status) ||
          !last ||
          last.role === 'user' ||
          (!!previous && last.id === previous))
      note.value = waiting.value
        ? '正在等待助手回复…'
        : (
            {
              failed: '本轮失败',
              cancelled: '已停止',
              requires_action: '请在工作台处理待确认事项'
            } as Record<string, string>
          )[h.status] || (h.hasEarlier ? '仅显示最近的消息' : '')
      if (waiting.value && Date.now() < deadline) timer = setTimeout(read, 1500)
      else if (waiting.value) {
        waiting.value = false
        note.value = '回复尚未完成，可重新读取'
      }
    } catch {
      if (active && n === epoch) {
        waiting.value = false
        note.value = '读取失败，可重新读取'
      }
    }
  }
  await read()
}
async function selectCode(i: number) {
  fresh()
  code.value = codes.value[i] || ''
  sessions.value = []
  models.value = []
  model.value = ''
  if (code.value) await Promise.all([fetchList(epoch), loadModels(epoch)])
}
async function start() {
  active = true
  stop()
  const scope = currentScope()
  if (identity !== scope) {
    fresh()
    codes.value = []
    code.value = ''
    sessions.value = []
    identity = scope
  }
  if (!hasAccessByCodes(['ai-platform:assistant:use'])) {
    fresh()
    codes.value = []
    code.value = ''
    sessions.value = []
    note.value = '当前员工未开通企业助手'
    return
  }
  const n = epoch
  try {
    const allowed = await http.get<string[]>(base + '/catalog')
    if (!active || n !== epoch) return
    codes.value = allowed
    if (!allowed.includes(code.value)) {
      sid.value = ''
      messages.value = []
      code.value = allowed.includes('support') ? 'support' : allowed[0] || ''
    }
    if (!code.value) {
      note.value = '当前租户尚未开通助手'
      return
    }
    await Promise.all([fetchList(n), loadModels(n)])
    if (active && n === epoch && sid.value) await showSession(sid.value)
  } catch {
    if (active && n === epoch) note.value = '无法加载助手'
  }
}
async function send() {
  const text = draft.value.trim()
  if (
    !active ||
    !code.value ||
    !text ||
    sending.value ||
    waiting.value ||
    currentScope() !== identity
  )
    return
  const n = epoch
  const key = 'yuxi:intent:' + identity + ':' + code.value + ':' + sid.value
  const previous = messages.value.filter((m) => m.role === 'assistant').slice(-1)[0]?.id || ''
  sending.value = true
  try {
    let intent = uni.getStorageSync(key)
    if (!intent || intent.text !== text || intent.model !== model.value)
      intent = { text, model: model.value, id: newIntent() }
    uni.setStorageSync(key, intent)
    const headers = { 'Idempotency-Key': intent.id }
    let id = sid.value
    if (id)
      await http.post(
        sessionPath() + '/' + id + '/messages',
        { text, model: model.value || undefined },
        undefined,
        headers
      )
    else
      id = (
        await http.post<Session>(
          sessionPath(),
          { text, model: model.value || undefined },
          undefined,
          headers
        )
      ).id
    uni.removeStorageSync(key)
    if (!active || n !== epoch) return
    draft.value = ''
    await fetchList(n)
    if (active && n === epoch) await showSession(id, previous)
  } catch {
    if (active && n === epoch) note.value = '提交未获确认，可重试原问题'
  } finally {
    sending.value = false
  }
}
onShow(start)
onHide(() => {
  active = false
  stop()
})
onUnload(() => {
  active = false
  stop()
})
</script>
<template>
  <view class="screen">
    <view class="bar"
      ><picker
        :disabled="sending"
        :range="codeLabels"
        @change="selectCode(Number($event.detail.value))"
        ><view class="control">{{ labels[code] || code || '选择助手' }} ▾</view></picker
      ><button size="mini" :disabled="sending" @click="fresh">新对话</button></view
    >
    <picker
      v-if="code"
      :disabled="sending || waiting"
      :range="modelLabels"
      @change="model = models[Number($event.detail.value) - 1] || ''"
      ><view class="control">模型 · {{ model || '沿用会话或助手模型' }} ▾</view></picker
    >
    <picker
      v-if="sessions.length"
      :disabled="sending"
      :range="sessions"
      range-key="title"
      @change="showSession(sessions[Number($event.detail.value)].id)"
      ><view class="control">最近对话 ▾</view></picker
    >
    <view v-for="m in messages" :key="m.id" class="message" :class="m.role"
      ><text class="author">{{ m.role === 'user' ? '我' : '助手' }}</text
      ><text selectable>{{ m.text }}</text></view
    >
    <view v-if="note" class="status">{{ note }}</view
    ><button v-if="sid && !waiting" size="mini" @click="showSession(sid)">重新读取</button>
    <textarea v-model="draft" :maxlength="8000" placeholder="输入问题" class="input" />
    <button
      type="primary"
      :loading="sending"
      :disabled="!draft.trim() || !code || waiting || sending"
      @click="send"
      >发送</button
    >
  </view>
</template>
<style scoped>
.screen {
  padding: 32rpx;
  color: #253348;
  background: #fff;
  min-height: 88vh;
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.bar button {
  margin: 0;
}
.control,
.message,
.input {
  padding: 20rpx;
  margin: 14rpx 0;
  border: 1px solid #d6dce4;
  border-radius: 12rpx;
}
.message {
  background: #f3f5f8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.message.user {
  background: #e9f3ff;
}
.author {
  display: block;
  font-weight: bold;
  margin-bottom: 8rpx;
}
.input {
  box-sizing: border-box;
  width: 100%;
  height: 170rpx;
}
.status {
  margin: 20rpx 0;
  color: #58697b;
}
</style>
