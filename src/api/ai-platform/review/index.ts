import request from '@/config/axios'

export interface Review {
  id: string
  state: 'running' | 'waiting' | 'done' | 'failed'
  subject: string
  receipt: string | null
  evidence: string | null
  release: { version: string }
}
const root = '/ai-platform/reviews'
export interface ReviewSummary {
  id: string
  subject: string
  state: Review['state']
  createdAt: string
}
export const recent = (silent = false) => request.get<ReviewSummary[]>({ url: root, silent })
export const read = (id: string) => request.get<Review>({ url: root + '/' + id })
export const begin = (subject: string, key: string) =>
  request.post<Review>({ url: root, data: { subject }, headers: { 'Idempotency-Key': key } })
export const refresh = (id: string) => request.post<Review>({ url: root + '/' + id + '/refresh' })
export const approve = (id: string) => request.post<string>({ url: root + '/' + id + '/confirm' })

export interface ReviewUsage {
  engineRunId: string
  operationId: string
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  currency: string | null
  priceVersion: string | null
  testAmount: string | null
}

export const readUsage = (id: string) =>
  request.get<ReviewUsage[]>({ url: root + '/' + id + '/usage' })
