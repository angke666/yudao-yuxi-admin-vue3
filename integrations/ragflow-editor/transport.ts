// Official canvas hooks read from the authorized snapshot supplied by the host. Writes use the host toolbar.
export type NodePreview = (
  node: string,
  formOnly: boolean,
  args: Record<string, unknown>
) => Promise<unknown>
interface Catalog {
  preview: NodePreview
  code: string
  title: string
  dsl: unknown
  resources: Record<string, unknown>
  portals: HTMLElement
}
let catalog: Catalog | null = null
export const bindCatalog = (value: Catalog | null) => {
  catalog = value
}
export const getPortal = () => catalog?.portals
export const RetcodeMessage = {}
export type ResultCode = number

async function read(
  input: string | { url: string; method?: string; data?: { params?: Record<string, unknown> } },
  options: { method?: string; data?: { params?: Record<string, unknown> } } = {}
) {
  if (!catalog) throw new Error('工作流已关闭')
  const path = new URL(typeof input === 'string' ? input : input.url, location.origin).pathname
  const method = (typeof input === 'string' ? options.method : input.method) || 'GET'
  const nodePath = '/api/v1/agents/' + encodeURIComponent(catalog.code) + '/components/'
  if (path.startsWith(nodePath)) {
    const parts = path.slice(nodePath.length).split('/')
    const action = parts[1]
    if (
      parts.length === 2 &&
      ((action === 'input-form' && method.toUpperCase() === 'GET') ||
        (action === 'debug' && method.toUpperCase() === 'POST'))
    ) {
      const body = typeof input === 'string' ? options.data : input.data
      const data = await catalog.preview(
        decodeURIComponent(parts[0]),
        action === 'input-form',
        body?.params || {}
      )
      return { data: { code: 0, data, message: '' }, status: 200, headers: {} }
    }
  }
  if (method.toUpperCase() !== 'GET') throw new Error('请通过工作台的保存、试跑和发布操作提交修改')
  let value: unknown
  if (path === '/api/v1/agents/' + encodeURIComponent(catalog.code)) {
    value = {
      id: catalog.code,
      title: catalog.title,
      canvas_type: 'agent',
      operator_permission: 1,
      dsl: structuredClone(catalog.dsl)
    }
  } else if (Object.prototype.hasOwnProperty.call(catalog.resources, path)) {
    value = structuredClone(catalog.resources[path])
  } else {
    throw new Error('该资源未在当前工作流授权')
  }
  return { data: { code: 0, data: value, message: '' }, status: 200, headers: {} }
}
const request = Object.assign(read, { get: (url: string, options = {}) => read(url, options) })
export const get = request.get
export const post = (url: string) => read(url, { method: 'POST' })
export const put = (url: string) => read(url, { method: 'PUT' })
export const drop = (url: string) => read(url, { method: 'DELETE' })
export default request
