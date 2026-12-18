import test from 'node:test'
import assert from 'node:assert/strict'
import { authorizedEventSource } from '../../src/api/ai-platform/stream.ts'

function response(status, type = 'application/json', body = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': type } })
}

function transport(replies) {
  const seen = []
  let token = 'old'
  return {
    seen,
    rotate: () => (token = 'new'),
    headers: () => ({ Authorization: 'Bearer ' + token }),
    async open(url, init) {
      seen.push(init.headers.Authorization)
      await init.onopen(replies.shift())
      init.onmessage({ event: 'result', data: '{}', id: '' })
    }
  }
}

test('401 refreshes once and reconnects with the new token', async () => {
  const stream = transport([response(401), response(200, 'text/event-stream')])
  let refreshed = 0
  const events = []
  await authorizedEventSource(stream, {
    url: '/x',
    signal: new AbortController().signal,
    refresh: async () => {
      refreshed++
      stream.rotate()
    },
    onmessage: (event) => events.push(event.event)
  })
  assert.equal(refreshed, 1)
  assert.deepEqual(stream.seen, ['Bearer old', 'Bearer new'])
  assert.deepEqual(events, ['result'])
})

test('a second 401 after refresh fails instead of looping', async () => {
  const stream = transport([response(401), response(401)])
  let refreshed = 0
  await assert.rejects(
    authorizedEventSource(stream, {
      url: '/x',
      signal: new AbortController().signal,
      refresh: async () => refreshed++,
      onmessage: () => {}
    })
  )
  assert.equal(refreshed, 2)
  assert.equal(stream.seen.length, 2)
})

test('business 401 code inside a 200 JSON body also refreshes', async () => {
  const stream = transport([response(200, 'application/json', { code: 401 }), response(200, 'text/event-stream')])
  let refreshed = 0
  await authorizedEventSource(stream, {
    url: '/x',
    signal: new AbortController().signal,
    refresh: async () => refreshed++,
    onmessage: () => {}
  })
  assert.equal(refreshed, 1)
})

test('other failures surface without refreshing', async () => {
  const stream = transport([response(503, 'application/json', { msg: '繁忙' })])
  let refreshed = 0
  await assert.rejects(
    authorizedEventSource(stream, {
      url: '/x',
      signal: new AbortController().signal,
      refresh: async () => refreshed++,
      onmessage: () => {}
    }),
    /繁忙/
  )
  assert.equal(refreshed, 0)
})
