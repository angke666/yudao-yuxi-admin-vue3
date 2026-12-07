import { fetchEventSource } from '@microsoft/fetch-event-source'
import request from '@/config/axios'
import { config } from '@/config/axios/config'
import { formatToken, getAccessToken, getTenantId, getVisitTenantId } from '@/utils/auth'

export interface Assistant {
  code: string
  name: string
}
export interface Session {
  id: string
  title: string
  assistant: string
}
export interface Source {
  documentId: string
  name: string
  page: number | null
  excerpt: string
}
export interface Turn {
  id: string
  question: string
  answer: string
  status: 'running' | 'done' | 'failed'
  sources: Source[]
}
export interface KnowledgeFile {
  id: string
  name: string
  progress: number
  chunks: number
}

const base = '/ragflow'
export const getAssistants = () => request.get<Assistant[]>({ url: base + '/assistants' })
export const getSessions = () => request.get<Session[]>({ url: base + '/sessions' })
export const createSession = (requestId: string, assistant: string, title: string) =>
  request.post<Session>({ url: base + '/sessions', data: { requestId, assistant, title } })
export const getMessages = (id: string) =>
  request.get<Turn[]>({ url: base + '/sessions/' + id + '/messages' })
export const getDocuments = (page: number) =>
  request.get<{ total: number; items: KnowledgeFile[] }>({
    url: base + '/documents',
    params: { page, size: 20 }
  })
export const parseDocument = (id: string) =>
  request.post({ url: base + '/documents/' + id + '/parse' })
export const getFile = (id: string) =>
  request.download<Blob>({ url: base + '/documents/' + id + '/file' })
export function uploadDocument(file: File) {
  const form = new FormData()
  form.append('file', file)
  return request.post<KnowledgeFile>({
    url: base + '/documents',
    data: form,
    headersType: 'multipart/form-data',
    timeout: 120000
  })
}

export async function streamAnswer(
  id: string,
  turn: Turn,
  signal: AbortSignal,
  onDelta: (text: string) => void,
  onDone: (result: Turn) => void
) {
  let finished = false
  await fetchEventSource(config.base_url + base + '/sessions/' + id + '/messages', {
    method: 'POST',
    signal,
    openWhenHidden: true,
    headers: {
      Authorization: formatToken(getAccessToken()),
      'tenant-id': String(getTenantId()),
      ...(getVisitTenantId() ? { 'visit-tenant-id': String(getVisitTenantId()) } : {}),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    body: JSON.stringify({ requestId: turn.id, question: turn.question }),
    async onopen(response) {
      if (response.ok && response.headers.get('content-type')?.startsWith('text/event-stream'))
        return
      const error = await response.json().catch(() => ({}))
      throw new Error(error.msg || '无法开始回答，请检查登录状态和权限')
    },
    onmessage(message) {
      if (!message.data) return
      const data = JSON.parse(message.data)
      if (message.event === 'delta') onDelta(data.text)
      if (message.event === 'failure') throw new Error(data.message)
      if (message.event === 'done') {
        finished = true
        onDone(data)
      }
    },
    onclose() {
      if (!finished && !signal.aborted) throw new Error('连接已中断，请刷新会话查看记录')
    },
    onerror(error) {
      throw error
    } // 不自动重发会执行工具的用户输入
  })
}

export type AnswerFileFormat = 'docx' | 'pdf' | 'markdown' | 'txt' | 'html'
export interface AnswerArtifact {
  id: string
  format: AnswerFileFormat
  filename: string
  status: 'rendering' | 'ready' | 'failed' | 'retryable'
  size: number | null
  sha256: string | null
}

export const exportAnswer = (
  session: string,
  turn: string,
  format: AnswerFileFormat,
  signal?: AbortSignal
) =>
  request.post<AnswerArtifact>({
    url:
      base +
      '/sessions/' +
      encodeURIComponent(session) +
      '/messages/' +
      encodeURIComponent(turn) +
      '/exports',
    data: { format },
    timeout: 300000,
    signal
  })
export const getAnswerArtifact = (id: string, signal?: AbortSignal) =>
  request.get<AnswerArtifact>({ url: base + '/exports/' + encodeURIComponent(id), signal })
export const getAnswerFile = (id: string, signal?: AbortSignal) =>
  request.download<Blob>({ url: base + '/exports/' + encodeURIComponent(id) + '/content', signal })
