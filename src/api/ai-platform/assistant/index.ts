import { fetchEventSource } from '@microsoft/fetch-event-source'
import { config } from '@/config/axios/config'
import { formatToken, getAccessToken, getTenantId } from '@/utils/auth'
import type { ChatHistory, Frame } from './conversation'
import request from '@/config/axios'
export interface ChatSession {
  id: string
  title: string
  status: string
}
const root = '/ai-platform/assistants'
const threads = (code: string) => root + '/' + encodeURIComponent(code) + '/sessions'
export interface CatalogEntry {
  code: string
  name: string
  description: string
}
export const entries = () =>
  request.get<CatalogEntry[]>({ url: root + '/catalog/entries', silent: true })
export const catalog = () => request.get<string[]>({ url: root + '/catalog' })
export const list = (code: string) => request.get<ChatSession[]>({ url: threads(code) })
export const history = (code: string, id: string) =>
  request.get<ChatHistory>({ url: threads(code) + '/' + id })
export const models = (code: string) =>
  request.get<string[]>({ url: root + '/' + encodeURIComponent(code) + '/models' })
export const begin = (code: string, text: string, key: string, model?: string) =>
  request.post<ChatSession>({
    url: threads(code),
    data: { text, model: model || undefined },
    headers: { 'Idempotency-Key': key }
  })
export const send = (code: string, id: string, text: string, key: string, model?: string) =>
  request.post<boolean>({
    url: threads(code) + '/' + id + '/messages',
    data: { text, model: model || undefined },
    headers: { 'Idempotency-Key': key }
  })

export const decide = (code: string, id: string, data: object, key: string) =>
  request.post({
    url: threads(code) + '/' + id + '/approval',
    data,
    headers: { 'Idempotency-Key': key }
  })

export async function observe(
  code: string,
  id: string,
  cursor: string | undefined,
  signal: AbortSignal,
  onmessage: (frame: Frame) => void
) {
  await fetchEventSource(config.base_url + threads(code) + '/' + id + '/events', {
    method: 'POST',
    signal,
    openWhenHidden: true,
    body: JSON.stringify({ cursor }),
    headers: {
      Authorization: formatToken(getAccessToken()),
      'tenant-id': String(getTenantId()),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    async onopen(response) {
      if (response.ok && response.headers.get('content-type')?.startsWith('text/event-stream'))
        return
      const failure = await response.json().catch(() => null)
      if (!signal.aborted && (response.status === 401 || failure?.code === 401)) {
        // The normal Axios transport coordinates refresh for concurrent requests.
        await history(code, id)
      }
      throw new Error('无法订阅会话')
    },
    onmessage(frame) {
      if (frame.data) onmessage(frame)
    },
    onerror(error) {
      throw error
    }
  })
}
