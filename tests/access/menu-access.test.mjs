import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyMenuAccess,
  hasAiMenus,
  isMenuAccess
} from '../../src/api/ai-platform/access/menus.ts'
import { studioJson } from '../../src/views/ai-platform/studio/entry.ts'

const all = { studio: true, creation: true, assistants: true, reviews: true }
const tree = [
  {
    name: 'Native',
    visible: true,
    children: [{ component: 'ai-platform/studio/index?section=agents', visible: true }]
  },
  {
    name: 'Business',
    visible: true,
    children: [
      { component: 'ai-platform/review/index', visible: true },
      { component: 'ai-platform/assistant/index', visible: true },
      { component: 'unknown/index', visible: false }
    ]
  }
]

test('availability only narrows existing menus and keeps authorized deep links registered', () => {
  assert(hasAiMenus(tree))
  assert.equal(isMenuAccess({ studio: true }), false)
  assert.equal(applyMenuAccess(tree, all), tree)
  const result = applyMenuAccess(tree, { ...all, studio: false, reviews: false })
  assert.equal(result.find((m) => m.name === 'Native').visible, false)
  assert.equal(result.find((m) => m.name === 'Native').children[0].visible, false)
  assert.deepEqual(
    result
      .find((m) => m.name === 'Business')
      .children.filter((m) => m.visible)
      .map((m) => m.component),
    ['ai-platform/assistant/index']
  )
  assert(tree[0].visible)
})

test('permission, provisioning and service failures stay distinguishable', async (t) => {
  for (const [status, body, text] of [
    [403, { detail: '当前员工尚未绑定 Yuxi 工作台账号' }, /尚未绑定/],
    [200, { code: 403, msg: '没有该菜单权限' }, /没有该菜单权限/],
    [502, {}, /服务暂时不可用/],
    [404, {}, /网关路由/]
  ]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(body, { status }))
    await assert.rejects(
      studioJson(
        '/fixture',
        () => ({}),
        async () => {}
      ),
      text
    )
    t.mock.restoreAll()
  }
})
test('expired session re-reads the current token once', async (t) => {
  let token = 'expired',
    count = 0
  t.mock.method(globalThis, 'fetch', async (_url, opts) =>
    opts.headers.Authorization === 'expired'
      ? Response.json({ code: 401 })
      : Response.json({ code: 0, data: ['agents:view'] })
  )
  const result = await studioJson(
    '/fixture',
    () => ({ Authorization: token }),
    async () => {
      count++
      token = 'refreshed'
    }
  )
  assert.deepEqual(result.data, ['agents:view'])
  assert.equal(count, 1)
})

test('personal usage stays in the home tenant and hides its empty parent during visits', () => {
  const menus = [
    { visible: true, children: [{ visible: true, component: 'ai-platform/usage/index' }] }
  ]
  assert.equal(hasAiMenus(menus), false)
  assert.equal(hasAiMenus(menus, true), true)
  assert.equal(applyMenuAccess(menus, all), menus)
  const visiting = applyMenuAccess(menus, all, true)
  assert.equal(visiting[0].visible, false)
  assert.equal(visiting[0].children[0].visible, false)
})
