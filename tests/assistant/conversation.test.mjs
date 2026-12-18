import test from 'node:test'
import assert from 'node:assert/strict'
import { useConversation, reviewBody } from '../../src/api/ai-platform/assistant/conversation.ts'

function subscription() {
  const view = useConversation()
  let receive
  view.follow(
    (_cursor, callback) => {
      receive = callback
      return new Promise(() => {})
    },
    () => {},
    () => true
  )
  const emit = (event, data) => receive({ event, data: JSON.stringify(data) })
  const snapshot = (text, status) =>
    emit('snapshot', {
      messages: [{ id: 'm', role: 'assistant', text }],
      status,
      hasEarlier: false,
      tools: [],
      approval: null
    })
  const delta = (text) => emit('delta', { id: 'm', run: 'r', text })
  return { view, emit, snapshot, delta }
}

test('replayed prefix and live suffix converge without repeating Chinese text', () => {
  const { view, snapshot, delta } = subscription()
  snapshot('甲乙', 'in_progress')
  for (const text of ['甲', '乙', '丙']) delta(text)
  assert.equal(view.messages.value[0].text, '甲乙丙')
  view.stop()
})

test('trimmed replay cannot replace a persisted prefix with a suffix', () => {
  const { view, emit, snapshot, delta } = subscription()
  emit('gap', { run: 'r' })
  snapshot('甲乙', 'in_progress')
  delta('丙')
  assert.equal(view.messages.value[0].text, '甲乙')
  snapshot('甲乙丙', 'completed')
  assert.equal(view.messages.value[0].text, '甲乙丙')
  assert.equal(view.waiting.value, false)
  view.stop()
  delta('旧页面')
  assert.equal(view.messages.value[0].text, '甲乙丙')
})

test('all calls need an explicit permitted decision, in waitpoint order', () => {
  const point = {
    turnId: 't',
    waitpointId: 'w',
    calls: [
      { id: 'a', choices: ['reject'] },
      { id: 'b', choices: ['approve', 'reject'] }
    ]
  }
  assert.equal(reviewBody(point, { a: 'approve', b: 'approve' }), undefined)
  assert.equal(reviewBody(point, { a: 'reject' }), undefined)
  assert.deepEqual(reviewBody(point, { b: 'approve', a: 'reject' }).decisions, [
    { callId: 'a', decision: 'reject' },
    { callId: 'b', decision: 'approve' }
  ])
})

test('tool cards attach to the linked message, live tools to the latest message', async () => {
  const { toolsByMessage } = await import('../../src/api/ai-platform/assistant/conversation.ts')
  const messages = [
    { id: 'q1', role: 'user', text: '查工单' },
    { id: 'r1', role: 'assistant', text: '已查到' },
    { id: 'q2', role: 'user', text: '再查' }
  ]
  const groups = toolsByMessage(messages, [
    { id: 'a', name: 'lookup', status: 'completed', result: {}, after: 'q1' },
    { id: 'b', name: 'lookup', status: 'in_progress', result: {}, after: null },
    { id: 'c', name: 'lookup', status: 'completed', result: {}, after: 'gone' }
  ])
  assert.deepEqual(groups.get('q1').map((t) => t.id), ['a'])
  assert.deepEqual(groups.get('q2').map((t) => t.id), ['b', 'c'])
  assert.equal(groups.get(null), undefined)
  assert.deepEqual(
    toolsByMessage([], [{ id: 'x', name: 't', status: 'completed', result: {} }]).get(null).map((t) => t.id),
    ['x']
  )
})
