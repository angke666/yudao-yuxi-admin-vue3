import request from '@/config/axios'
export interface Channel {
  latest: number
  minimum: number
  rollout: number
  url: string
  notes: string
}
export interface Settings {
  name: string
  welcome: string
  logo: string
  homeAssistant: string
  shortcuts: { label: string; target: string }[]
  agreement: string
  privacy: string
  android: Channel
  ios: Channel
}
interface Release {
  revision: number
  settings: Settings
}
export interface Entry {
  revision: number
  publisher: number
  publishedAt: string
}
const base = '/ai-platform/mobile-app'
export const read = (revision?: number) =>
  request.get<Release>({ url: base + '/settings', params: { revision } })
export const assistants = () => request.get<string[]>({ url: base + '/assistants' })
export const history = () => request.get<Entry[]>({ url: base + '/history' })
export const publish = (baseRevision: number, settings: Settings) =>
  request.post<Release>({ url: base + '/publish', data: { baseRevision, settings } })
