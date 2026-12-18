/** 鉴权事件流：每次连接重新取 token，遇到 401 先触发一次普通请求刷新登录，再重连一次。 */
export class RetryAfterRefresh extends Error {}

export interface StreamTransport {
  open: (url: string, init: any) => Promise<void>
  headers: () => Record<string, string>
}

export interface AuthorizedStream {
  url: string
  signal: AbortSignal
  method?: string
  body?: string
  refresh: () => Promise<unknown>
  onopen?: (response: Response) => Promise<void> | void
  onmessage: (event: { event: string; data: string; id: string }) => void
  onclose?: () => void
}

export async function authorizedEventSource(transport: StreamTransport, options: AuthorizedStream) {
  for (let attempt = 0; ; attempt++) {
    try {
      await transport.open(options.url, {
        method: options.method,
        body: options.body,
        signal: options.signal,
        openWhenHidden: true,
        headers: { ...transport.headers(), Accept: 'text/event-stream' },
        async onopen(response: Response) {
          if (response.ok && response.headers.get('content-type')?.startsWith('text/event-stream'))
            return options.onopen?.(response)
          const failure = await response
            .clone()
            .json()
            .catch(() => null)
          if (!options.signal.aborted && (response.status === 401 || failure?.code === 401)) {
            // 普通 Axios 请求负责协调并发刷新；成功后用新 token 重连。
            await options.refresh()
            throw new RetryAfterRefresh('登录已刷新，重新订阅')
          }
          if (options.onopen) return options.onopen(response)
          throw new Error(failure?.msg || failure?.detail || '无法订阅事件流')
        },
        onmessage: options.onmessage,
        onclose: options.onclose,
        onerror(error: unknown) {
          throw error
        }
      })
      return
    } catch (error) {
      if (!(error instanceof RetryAfterRefresh) || attempt >= 1 || options.signal.aborted)
        throw error
    }
  }
}
