<script lang="ts" setup>
import { onHide, onShow, onUnload } from '@dcloudio/uni-app'
import { computed, ref } from 'vue'
import { useConversation, reviewBody, toolState } from '@/http/conversation'
import { observe, createSseController } from '@/http/assistant-stream'
import { http } from '@/http/http'
import { useAccess } from '@/hooks/useAccess'
import { useUserStore } from '@/store/user'

definePage({ style: { navigationBarTitleText: '企业助手' } })
type Session = { id: string; title: string; status: string }
const base = '/ai-platform/assistants'
const labels: Record<string, string> = { support: '企业客服', helpdesk: '内部服务台' }
const codes = ref<string[]>([]),
  code = ref(''),
  sessions = ref<Session[]>([]),
  sid = ref('')
const live = useConversation()
const { messages, tools, approval, choices, waiting, note, hasEarlier } = live
const draft = ref(''),
  sending = ref(false)
const canReview = computed(() => approval.value && reviewBody(approval.value, choices.value))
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
let epoch = 0,
  active = false,
  identity = ''
const sessionPath = () => base + '/' + encodeURIComponent(code.value) + '/sessions'
function stop() {
  live.stop()
  epoch++
  waiting.value = false
}
function fresh() {
  stop()
  sid.value = ''
  live.clear()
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
function showSession(id: string) {
  stop()
  live.clear()
  sid.value = id
  waiting.value = true
  const path = sessionPath() + '/' + id
  const ctrl = createSseController()
  live.follow(
    (cursor, receive) => observe(path + '/events', cursor, ctrl, receive),
    () => ctrl.abort(),
    () => active && currentScope() === identity
  )
}
async function review() {
  if (!approval.value || sending.value) return
  const body = reviewBody(approval.value, choices.value)
  if (!body) return
  sending.value = true
  const n = epoch
  try {
    await http.post(sessionPath() + '/' + sid.value + '/approval', body, undefined, {
      'Idempotency-Key': newIntent()
    })
  } catch {
    if (active && n === epoch) note.value = '正在核对最新审批状态'
  } finally {
    if (active && n === epoch) showSession(sid.value)
    sending.value = false
  }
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
    if (active && n === epoch) showSession(id)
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
    <view v-for="tool in tools" :key="tool.id" class="message tool-card">
      <text class="author">{{ tool.name || '工具' }} · {{ toolState(tool.status) }}</text>
      <view v-for="(v, k) in tool.result" :key="k">{{ k }} · {{ v }}</view>
    </view>
    <view v-if="approval" class="message">
      <text class="author">工具审批</text>
      <view v-for="call in approval.calls" :key="call.id">
        <text>{{ call.name }}</text>
        <view v-for="(v, k) in call.fields" :key="k">{{ k }} · {{ v }}</view>
        <button
          v-for="v in call.choices"
          :key="v"
          size="mini"
          :type="choices[call.id] === v ? 'primary' : 'default'"
          @click="choices[call.id] = v"
          >{{ v === 'approve' ? '同意' : '拒绝' }}</button
        >
      </view>
      <button size="mini" :disabled="sending || !canReview" @click="review">提交决定</button>
    </view>
    <view v-if="hasEarlier" class="status">当前显示最近的对话内容</view>
    <view v-if="waiting && !approval && !note" class="status">助手正在处理…</view>
    <view v-if="note" class="status">{{ note }}</view
    ><button v-if="sid && (!waiting || note)" size="mini" @click="showSession(sid)"
      >重新读取</button
    >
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
