import { fetchEventSource } from '@microsoft/fetch-event-source'
import request from '@/config/axios'
import { config } from '@/config/axios/config'
import { formatToken, getAccessToken, getTenantId } from '@/utils/auth'
import { authorizedEventSource } from '../stream'

const transport = {
  open: fetchEventSource,
  headers: () => ({
    Authorization: formatToken(getAccessToken()),
    'tenant-id': String(getTenantId())
  })
}

export type Kind = 'writing' | 'translation' | 'mindmap'
export interface CreationRequest {
  kind: Kind
  title: string
  instructions: string
  source: string
  language: string
  style: string
}
export interface Work {
  id: string
  kind: Kind
  title: string
  createdAt: number
  status: string
  content: string
  inputTokens: number | null
  outputTokens: number | null
}
const base = '/ai-platform/creation'
export const getKinds = () => request.get<Kind[]>({ url: base + '/kinds', silent: true })
export const getWorks = (kind: Kind, after?: string) =>
  request.get<{ items: Work[]; nextCursor: string | null }>({
    url: base + '/works',
    params: { kind, after, limit: 20 }
  })
export const getWork = (id: string) => request.get<Work>({ url: base + '/works/' + id })
export const createWork = (data: CreationRequest, key: string) =>
  request.post<Work>({ url: base + '/works', data, headers: { 'Idempotency-Key': key } })
export const cancelWork = (id: string) =>
  request.post({
    url: base + '/works/' + id + '/cancel',
    headers: { 'Idempotency-Key': crypto.randomUUID() }
  })
export const archiveWork = (id: string) => request.delete({ url: base + '/works/' + id })

export async function watchWork(
  id: string,
  signal: AbortSignal,
  onText: (text: string) => void,
  onResult: (work: Work) => void
) {
  let received = false
  await authorizedEventSource(transport, {
    url: config.base_url + base + '/works/' + id + '/events',
    signal,
    refresh: () => getWork(id),
    async onopen(response) {
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
        throw new Error('无法读取作品进度')
      }
    },
    onmessage(event) {
      if (!event.data) return
      const data = JSON.parse(event.data)
      if (event.event === 'delta') onText(data.text)
      if (event.event === 'result') {
        received = true
        onResult(data)
      }
      if (event.event === 'fault') throw new Error(data.message || '作品进度暂时不可用')
    },
    onclose() {
      if (!received && !signal.aborted) throw new Error('连接中断，可重新读取作品')
    }
  })
}
