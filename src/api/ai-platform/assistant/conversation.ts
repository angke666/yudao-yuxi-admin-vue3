// Shared with the generated employee uni-app. Transport credentials stay in each host.
import { ref } from 'vue'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}
export interface Tool {
  id: string
  name: string
  status: string
  result: Record<string, string>
  /** 工具调用之前最近一条消息的编号；实时新出现的工具为 null，归到当前最后一条消息下。 */
  after?: string | null
}

/** 按消息分组工具卡：显式关联优先，未关联的挂到最后一条消息，没有消息时归入 null 组。 */
export function toolsByMessage(messages: ChatMessage[], tools: Tool[]) {
  const groups = new Map<string | null, Tool[]>()
  const known = new Set(messages.map((m) => m.id))
  const fallback = messages.at(-1)?.id ?? null
  for (const tool of tools) {
    const key = tool.after && known.has(tool.after) ? tool.after : fallback
    groups.set(key, [...(groups.get(key) || []), tool])
  }
  return groups
}
export interface ReviewCall {
  id: string
  name: string
  fields: Record<string, string>
  choices: string[]
}
export interface Approval {
  turnId: string
  waitpointId: string
  calls: ReviewCall[]
}
export interface ChatHistory {
  messages: ChatMessage[]
  status: string
  hasEarlier: boolean
  tools: Tool[]
  approval: Approval | null
}
export interface Frame {
  event?: string
  id?: string
  data: string
}
export type Observe = (cursor: string | undefined, receive: (frame: Frame) => void) => Promise<void>
const states: Record<string, string> = {
  completed: '已完成',
  in_progress: '执行中',
  failed: '失败',
  incomplete: '未完成',
  cancelled: '已取消'
}
export const toolState = (status: string) => states[status] || status
export function useConversation() {
  const messages = ref<ChatMessage[]>([]),
    tools = ref<Tool[]>([]),
    approval = ref<Approval | null>(null)
  const choices = ref<Record<string, string>>({}),
    waiting = ref(false),
    hasEarlier = ref(false),
    note = ref('')
  let generation = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let cancel: (() => void) | undefined
  function stop() {
    generation++
    clearTimeout(retry)
    cancel?.()
    cancel = undefined
    waiting.value = false
  }
  function clear() {
    stop()
    messages.value = []
    tools.value = []
    approval.value = null
    choices.value = {}
    hasEarlier.value = false
    note.value = ''
  }
  function follow(observe: Observe, abort: () => void, isCurrent: () => boolean) {
    stop()
    waiting.value = true
    const n = generation
    const gaps = new Set<string>()
    const partial = new Map<string, string>()
    let cursor: string | undefined
    let failures = 0
    cancel = abort
    const active = () => n === generation && isCurrent()
    async function connect() {
      let renew = false
      try {
        await observe(cursor, (frame) => {
          if (!active()) return
          const data = JSON.parse(frame.data)
          if (frame.event === 'snapshot') {
            const history = data as ChatHistory
            messages.value = history.messages
            tools.value = history.tools
            hasEarlier.value = history.hasEarlier
            if (approval.value?.waitpointId !== history.approval?.waitpointId) choices.value = {}
            approval.value = history.approval
            waiting.value = ['in_progress', 'queued', 'requires_action'].includes(history.status)
            note.value =
              (
                {
                  failed: '本轮失败',
                  cancelled: '已停止',
                  requires_action: history.approval
                    ? '请处理工具审批'
                    : '此等待点需要业务客户端处理'
                } as Record<string, string>
              )[history.status] || ''
            if (!waiting.value) partial.clear()
          } else if (frame.event === 'gap') {
            gaps.add(data.run)
          } else if (frame.event === 'delta' && !gaps.has(data.run)) {
            const text = (partial.get(data.id) || '') + data.text
            partial.set(data.id, text)
            const row = messages.value.find((m) => m.id === data.id)
            if (!row) messages.value.push({ id: data.id, role: 'assistant', text })
            else if (text.startsWith(row.text)) row.text = text
            waiting.value = true
          } else if (frame.event === 'tool') {
            const index = tools.value.findIndex((t) => t.id === data.id)
            if (index < 0) tools.value.push(data)
            else tools.value[index] = data
          } else if (frame.event === 'renew') renew = true
          if (frame.id) cursor = frame.id
          if (['delta', 'tool', 'heartbeat', 'renew'].includes(frame.event || '')) failures = 0
        })
      } catch {
        // Resume the read subscription only. Inputs and approvals are never resubmitted here.
      }
      if (!active()) return
      if (!renew && ++failures >= 4) {
        note.value = '连接中断，请重新读取会话'
        return
      }
      retry = setTimeout(connect, renew ? 0 : 500 * 2 ** failures)
    }
    void connect()
  }
  return { messages, tools, approval, choices, waiting, hasEarlier, note, follow, clear, stop }
}

export function reviewBody(point: Approval, choices: Record<string, string>) {
  if (!point.calls.length || point.calls.some((call) => !call.choices.includes(choices[call.id])))
    return
  return {
    turnId: point.turnId,
    waitpointId: point.waitpointId,
    decisions: point.calls.map((call) => ({ callId: call.id, decision: choices[call.id] }))
  }
}
