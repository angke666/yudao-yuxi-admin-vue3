import request from '@/config/axios'
export interface ChatSession {
  id: string
  title: string
  status: string
}
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}
export interface ChatHistory {
  messages: ChatMessage[]
  status: string
  hasEarlier: boolean
}
const root = '/ai-platform/assistants'
const threads = (code: string) => root + '/' + encodeURIComponent(code) + '/sessions'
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
