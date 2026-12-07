import request from '@/config/axios'
import type { Source } from './index'

export type Kind = 'Begin' | 'Agent' | 'Retrieval' | 'Message' | 'Switch' | 'Invoke'
export type Port = 'next' | 'yes' | 'no'
export interface Fields {
  prompt?: string
  model?: string
  knowledge?: boolean
  topN?: number
  threshold?: number
  source?: string
  text?: string
  remember?: boolean
  contains?: string
  tool?: string
}
export interface StudioNode {
  id: string
  kind: string
  name: string
  x: number
  y: number
  fields: Fields
}
export interface Link {
  source: string
  target: string
  port: Port
}
export interface Graph {
  nodes: StudioNode[]
  edges: Link[]
  readOnlyReason: string
}
export interface Card {
  code: string
  name: string
  description: string
  revision: number
  publishedRevision: number
  testedRevision: number | null
  updatedAt: string
}
export interface Model {
  id: string
  name: string
  provider: string
  instance: string
  types: string[]
  selected: boolean
}
export interface Detail {
  workflow: Card
  graph: Graph
  models: Model[]
  tools: { code: string; name: string }[]
}
export interface Step {
  node: string
  kind: string
  seconds: number
  success: boolean
}
export interface Trial {
  answer: string
  sources: Source[]
  steps: Step[]
  revision: number
}
export interface Catalog {
  code: string
  name: string
  remark: string
}
export interface Draft {
  name: string
  description: string
  revision: number
  graph: Graph
}
export const kindName: Record<string, string> = {
  Begin: '开始',
  Agent: '智能体',
  Retrieval: '知识检索',
  Message: '回复',
  Switch: '条件分支',
  Invoke: '业务接口'
}
export const kindIcon: Record<string, string> = {
  Begin: 'ep:video-play',
  Agent: 'ep:chat-dot-round',
  Retrieval: 'ep:reading',
  Message: 'ep:chat-line-square',
  Switch: 'ep:share',
  Invoke: 'ep:connection'
}
const root = '/ragflow/studio/workflows'
const path = (code: string) => root + '/' + encodeURIComponent(code)
export const listWorkflows = () => request.get<Card[]>({ url: root })
export const getWorkflow = (code: string) => request.get<Detail>({ url: path(code) })
export const createWorkflow = (data: {
  code: string
  name: string
  description: string
  template: string
}) => request.post<Detail>({ url: root, data })
export const saveWorkflow = (code: string, data: Draft) =>
  request.put<Detail>({ url: path(code), data })
export const testWorkflow = (code: string, revision: number, question: string) =>
  request.post<Trial>({ url: path(code) + '/test', data: { revision, question }, timeout: 240000 })
export const publishWorkflow = (code: string, revision: number) =>
  request.post<Detail>({ url: path(code) + '/publish', data: { revision }, timeout: 120000 })
export const availableWorkflows = () => request.get<Catalog[]>({ url: '/ragflow/workflows' })
export const importEngineVersion = (code: string, revision: number) =>
  request.post<Detail>({ url: path(code) + '/import', data: { revision } })
export const runPublished = (code: string, question: string) =>
  request.post<Trial>({
    url: '/ragflow/workflows/' + encodeURIComponent(code) + '/run',
    data: { question },
    timeout: 240000
  })
export const getModels = () => request.get<Model[]>({ url: '/ragflow/models' })
export const retrieve = (question: string) =>
  request.post<Source[]>({ url: '/ragflow/knowledge/retrieval', data: { question } })

export interface OfficialCanvasDocument {
  workflow: Card
  dsl: Record<string, unknown>
  resources: Record<string, unknown>
}

export const getOfficialCanvas = (code: string) =>
  request.get<OfficialCanvasDocument>({ url: path(code) + '/canvas' })
export const saveOfficialCanvas = (code: string, revision: number, dsl: Record<string, unknown>) =>
  request.put<OfficialCanvasDocument>({ url: path(code) + '/canvas', data: { revision, dsl } })

export const previewOfficialNode = (
  code: string,
  revision: number,
  dsl: Record<string, unknown>,
  node: string,
  formOnly: boolean,
  args: Record<string, unknown>
) =>
  request.post({
    url: path(code) + '/component-preview',
    data: { revision, dsl, node, formOnly, arguments: args },
    timeout: 120000
  })
