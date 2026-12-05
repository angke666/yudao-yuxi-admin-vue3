import { createSseController, sendSsePost } from '@/http/sse'
import type { Frame } from '@/http/conversation'
// #ifdef APP-PLUS
import { createSseParser } from '@/http/sse'
import { useTokenStore } from '@/store/token'
import { useUserStore } from '@/store/user'
import { getEnvBaseUrl } from '@/utils'
// #endif

export { createSseController }
export async function observe(
  url: string,
  cursor: string | undefined,
  ctrl: AbortController,
  receive: (f: Frame) => void
) {
  const options = {
    data: { cursor },
    ctrl,
    onMessage: receive,
    onJsonError(message: string) {
      throw new Error(message)
    }
  }
  // #ifndef APP-PLUS
  await sendSsePost(url, options)
  // #endif
  // #ifdef APP-PLUS
  const token = await useTokenStore().tryGetValidToken()
  if (ctrl.signal.aborted) return
  const user = useUserStore()
  const parser = createSseParser(options)
  const Xhr = plus.net.XMLHttpRequest!
  await new Promise<void>((resolve, reject) => {
    const xhr = new Xhr()
    let offset = 0,
      pending = Promise.resolve()
    const abort = () => {
      xhr.abort()
      resolve()
    }
    ctrl.signal.addEventListener('abort', abort, { once: true })
    const drain = () => {
      const text = xhr.responseText || ''
      const chunk = text.slice(offset)
      offset = text.length
      if (chunk) pending = pending.then(() => parser.push(chunk))
    }
    xhr.onprogress = drain
    xhr.onload = () => {
      ctrl.signal.removeEventListener('abort', abort)
      if (xhr.status !== 200) {
        reject(new Error('订阅失败'))
        return
      }
      drain()
      pending.then(() => parser.finish()).then(resolve, reject)
    }
    xhr.onerror = xhr.ontimeout = () => {
      ctrl.signal.removeEventListener('abort', abort)
      reject(new Error('连接中断'))
    }
    xhr.open('POST', getEnvBaseUrl() + url)
    xhr.setRequestHeader('Content-Type', 'application/json')
    xhr.setRequestHeader('Authorization', 'Bearer ' + token)
    xhr.setRequestHeader('tenant-id', String(user.visitTenantId || user.tenantId))
    xhr.send(JSON.stringify({ cursor }))
  })
  // #endif
}
