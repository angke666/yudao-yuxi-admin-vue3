// The gateway uses CommonResult, while the delegated identity endpoint returns native JSON.
export async function studioJson(
  url: string,
  headers: () => Record<string, string>,
  refresh: () => Promise<unknown>
) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const auth = headers()
    let response: Response
    try {
      response = await fetch(url, { headers: auth, cache: 'no-store' })
    } catch {
      throw new Error('无法连接工作台网关，请检查网络并重试')
    }
    const body = await response.json().catch(() => null)
    const code = response.ok ? body?.code : response.status
    if (code === 401) {
      if (attempt === 0) {
        await refresh()
        continue
      }
      throw new Error('登录已过期，请重新登录')
    }
    if (code === 403) throw new Error(body?.detail || body?.msg || '当前员工无权访问此工作台资源')
    if (code === 404) throw new Error('工作台接口未部署，请管理员核对网关路由和服务版本')
    if (!response.ok || (code !== undefined && code !== 0 && code !== 200))
      throw new Error('工作台服务暂时不可用，请稍后重试')
    if (!body) throw new Error('网关返回了无效的工作台响应')
    return body
  }
}
