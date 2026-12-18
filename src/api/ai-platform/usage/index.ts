import request from '@/config/axios'

export interface UsageEntry {
  app: string
  agent: string | null
  sessionId: string | null
  engineRunId: string
  operationId: string
  totalTokens: number | null
  priceVersion: string | null
  testAmount: string | null
}

export const getMyUsagePage = (params: PageParam) =>
  request.get<PageResult<UsageEntry[]>>({ url: '/ai-platform/usage/mine/page', params })
